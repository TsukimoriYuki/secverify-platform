// 実戦ラボ（Patch Sandbox / Mini Burp）の自動検証。ブラウザの Worker と同じスクリプトを node:vm で実行する。
//   node scripts/verify-labs.mjs
// 保証すること:
//   Patch: 全問で「初期コード = 少なくとも 1 件の攻撃が未遮断または正常系が失敗（= FAIL）」「模範解答 = 全 red をブロックし、全 green が通過（= PASS）」
//   Burp : 全シナリオで「脆弱ハンドラ = 攻撃が成立（isExploit）、正常系は通る」「模範解答 = 全 probe が OK」
//   索引: src/data/labIndex.ts の ID が、実データの ID・並びと一致する
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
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

console.log(failures ? `\nFAILED (${failures})` : "\nALL OK");
process.exit(failures ? 1 : 0);
