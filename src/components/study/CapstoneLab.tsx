"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, XCircle, RotateCcw } from "lucide-react";
import { saveCapstoneResult, useCapstoneResult } from "@/lib/capstoneResult";

/** 決定論的なシャッフル（SSR とクライアントで順序が一致する） */
function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 卒業演習（No.30）の対話型ハンズオン。
 * ① ログから攻撃元・時刻・経路・事実/推測/不明を特定 → ② 修正方針を選ぶ → ③ CSIRT 最終報告書を組み立て → 自動採点。
 * 値は全て例示用（RFC 5737 のドキュメント用アドレス等）。
 */

const LOG = [
  "10:02:11 user=u_204 ip=203.0.113.7 GET /api/files/f_8841/preview 200 bytes=18420",
  "10:02:12 user=u_204 ip=203.0.113.7 GET /api/files/f_8842/preview 200 bytes=9120",
  "10:02:12 user=u_204 ip=203.0.113.7 GET /api/files/f_8843/preview 200 bytes=51200",
  "10:02:13 user=u_204 ip=203.0.113.7 GET /api/files/f_8844/preview 200 bytes=3320",
  "10:07:40 user=u_204 ip=203.0.113.7 POST /api/files/import url=http://169.254.169.254/latest/meta-data/ 200",
  "※ f_8841〜f_8844 の所有者は u_117 / u_117 / u_330 / u_501。u_204 は、どのファイルの所有者でもない。",
];

interface Opt {
  t: string;
  ok: boolean;
  why: string;
}
interface Q {
  id: string;
  q: string;
  opts: Opt[];
}

const PART_A: Q[] = [
  {
    id: "a1",
    q: "攻撃元（不審なアクセスの出どころ）の IP アドレスは？",
    opts: [
      { t: "203.0.113.7", ok: true, why: "u_204 の全リクエストに共通する送信元です。" },
      { t: "169.254.169.254", ok: false, why: "これは取り込み先として「指定された」宛先（クラウドのメタデータ用）で、攻撃元ではありません。" },
      { t: "10.0.0.1", ok: false, why: "ログに出てきません。ログに無い値を、根拠なく挙げてはいけません。" },
    ],
  },
  {
    id: "a2",
    q: "ログから確認できる、最初の不審なアクセスの時刻（UTC）は？",
    opts: [
      { t: "10:02:11", ok: true, why: "他人のファイル（f_8841）へ最初に 200 が返った時刻です。" },
      { t: "10:07:40", ok: false, why: "これは取り込み機能の呼び出し。最初ではありません。" },
      { t: "10:02:13", ok: false, why: "4 件目のアクセスです。最初ではありません。" },
    ],
  },
  {
    id: "a3",
    q: "侵入経路（原因）として、ログから最も強く疑えるものは？",
    opts: [
      { t: "ファイル ID の連番走査（所有者を確認しない IDOR）", ok: true, why: "4 秒間に連番の ID へアクセスし、所有者でない 4 件が 200 で返っています。" },
      { t: "SQL インジェクション", ok: false, why: "ログに SQL の断片やエラーはありません。根拠がありません。" },
      { t: "盗まれたパスワードによるログイン", ok: false, why: "ログインの記録がログに無く、判断できません（不明）。この選択肢を断定してはいけません。" },
    ],
  },
];

const FACT_ITEMS: { t: string; ans: "fact" | "guess" | "unknown"; why: string }[] = [
  { t: "u_204 が、他人のファイル 4 件の preview に 200 でアクセスした", ans: "fact", why: "ログにそのまま記録されています。" },
  { t: "u_204 は、ID が連番であることを知って走査した", ans: "guess", why: "アクセス間隔と ID の並びから「そう見える」だけで、意図まではログから断定できません。" },
  { t: "取り込み機能で、メタデータ（認証情報など）が実際に取得された", ans: "unknown", why: "ログに応答の中身がありません。調査が必要な「不明」です。" },
];

const PART_B: Q[] = [
  {
    id: "b1",
    q: "preview API の認可の修正として、最も適切なのは？",
    opts: [
      { t: "取得時に ownerId（または共有設定）を条件に加え、他人のファイルは 404 を返す", ok: true, why: "認可はサーバーで毎回確認します。存在の有無も漏らさないよう 404 にします。" },
      { t: "ファイル ID を、連番から UUID に変える", ok: false, why: "推測を難しくするだけで、認可の代わりにはなりません。漏れた ID は使えてしまいます。" },
      { t: "同じ IP からのアクセスを、1 分間に 10 回までに制限する", ok: false, why: "走査を遅らせるだけです。1 件でも見えたら事故です。" },
    ],
  },
  {
    id: "b2",
    q: "取り込み機能（SSRF）の修正として、最も適切なのは？",
    opts: [
      { t: "https のみ許可し、名前解決した IP を検証（内部・リンクローカル宛を拒否）して、その IP に接続を固定する", ok: true, why: "検証と接続の間に、DNS の応答が変わる攻撃（DNS Rebinding）も防げます。" },
      { t: "URL の文字列に「169.254」が含まれていたら拒否する", ok: false, why: "10 進・16 進表記、DNS 名、リダイレクトで、簡単に回避されます。" },
      { t: "取り込み機能の応答を、画面に出さないようにする", ok: false, why: "サーバーが内部宛へアクセスする事実は変わりません。" },
    ],
  },
];

interface Item {
  t: string;
  ok: boolean;
  why: string;
}
const REPORT: { section: string; hint: string; items: Item[] }[] = [
  {
    section: "影響範囲",
    hint: "ログで確認できた事実と、調査中の事項を、分けて書く。",
    items: [
      { t: "他人のファイル 4 件（f_8841〜f_8844）が、利用者 u_204 に閲覧された", ok: true, why: "ログで確認できた事実です。" },
      { t: "取り込み機能で取得された情報の有無は、調査中", ok: true, why: "ログからは「不明」なので、断定せず調査中と書きます。" },
      { t: "全社員の個人情報が流出した", ok: false, why: "根拠がありません。確認できた範囲を超えて断定してはいけません。" },
      { t: "被害は無かった", ok: false, why: "4 件は実際に閲覧されています。事実と異なります。" },
    ],
  },
  {
    section: "封じ込め",
    hint: "被害の拡大を止める、直近の行動。",
    items: [
      { t: "u_204 のセッションを失効し、アカウントを一時停止する", ok: true, why: "進行中のアクセスを止めます。" },
      { t: "preview API に所有者の確認を追加して、緊急でデプロイする", ok: true, why: "原因を塞ぎます。" },
      { t: "取り込み機能の内部宛リクエストを、一時的に遮断する", ok: true, why: "未確認の経路の被害拡大を止めます。" },
      { t: "ログを削除して、サーバーを再起動する", ok: false, why: "証拠を失います。調査の妨げになります。" },
    ],
  },
  {
    section: "再発防止",
    hint: "「気をつける」ではなく、仕組みにして、担当と期限を決める。",
    items: [
      { t: "他人の ID で 404 を返す認可の自動テストを追加する（開発・期限付き）", ok: true, why: "同じ欠陥の混入を、CI で止められます。" },
      { t: "ファイル閲覧の監査ログと、連番アクセスのアラートを整備する（基盤・期限付き）", ok: true, why: "次は早く気付けます。" },
      { t: "担当者に、認可に注意するよう周知する", ok: false, why: "仕組みではなく、個人の注意に頼っています。" },
      { t: "ID を UUID に変えれば、認可の確認は不要とする", ok: false, why: "推測しにくくなるだけで、認可の代わりにはなりません。" },
    ],
  },
];

/* 正解が先頭に固まらないよう、選択肢を並べ替える。単一選択は「先頭が正解」にならないことも保証する */
function shuffleQuestions(qs: Q[]): Q[] {
  return qs.map((q) => {
    const opts = seededShuffle(q.opts, q.id);
    if (opts[0].ok) [opts[0], opts[opts.length - 1]] = [opts[opts.length - 1], opts[0]];
    return { ...q, opts };
  });
}
const QUESTIONS_A = shuffleQuestions(PART_A);
const QUESTIONS_B = shuffleQuestions(PART_B);
const REPORT_SHUFFLED = REPORT.map((sec) => ({ ...sec, items: seededShuffle(sec.items, sec.section) }));

const KIND_LABEL = { fact: "事実", guess: "推測", unknown: "不明" } as const;

function Choice({
  q,
  value,
  onPick,
  checked,
}: {
  q: Q;
  value: number | undefined;
  onPick: (i: number) => void;
  checked: boolean;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-[#0F172A] mb-1.5">{q.q}</legend>
      {q.opts.map((o, i) => {
        const sel = value === i;
        const tone = checked && sel ? (o.ok ? "border-emerald-400 bg-emerald-50" : "border-red-300 bg-red-50") : sel ? "border-[#2563EB] bg-blue-50/50" : "border-slate-200 hover:bg-slate-50";
        return (
          <label key={i} className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm leading-relaxed cursor-pointer ${tone}`}>
            <input type="radio" name={q.id} checked={sel} onChange={() => onPick(i)} disabled={checked} className="mt-1" />
            <span className="text-[#334155]">
              {o.t}
              {checked && sel && (
                <span className={`block text-xs mt-1 ${o.ok ? "text-emerald-700" : "text-red-700"}`}>
                  {o.ok ? "正解。" : "不正解。"} {o.why}
                </span>
              )}
            </span>
          </label>
        );
      })}
      {checked && value !== undefined && !q.opts[value].ok && (
        <p className="text-xs text-emerald-800 bg-emerald-50 rounded px-2 py-1.5">
          正解: {q.opts.find((o) => o.ok)!.t}（{q.opts.find((o) => o.ok)!.why}）
        </p>
      )}
    </fieldset>
  );
}

export function CapstoneLab({ onPass }: { onPass?: (score: number, max: number) => void }) {
  const saved = useCapstoneResult();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [facts, setFacts] = useState<Record<number, "fact" | "guess" | "unknown">>({});
  const [report, setReport] = useState<Record<string, boolean>>({});
  const [checked, setChecked] = useState<Record<1 | 2 | 3, boolean>>({ 1: false, 2: false, 3: false });

  const aDone = QUESTIONS_A.every((q) => picks[q.id] !== undefined) && FACT_ITEMS.every((_, i) => facts[i]);
  const bDone = QUESTIONS_B.every((q) => picks[q.id] !== undefined);

  const score = useMemo(() => {
    const a = QUESTIONS_A.filter((q) => picks[q.id] !== undefined && q.opts[picks[q.id]].ok).length + FACT_ITEMS.filter((f, i) => facts[i] === f.ans).length;
    const b = QUESTIONS_B.filter((q) => picks[q.id] !== undefined && q.opts[picks[q.id]].ok).length;
    let c = 0;
    let cMax = 0;
    for (const sec of REPORT_SHUFFLED) {
      for (const it of sec.items) {
        const on = Boolean(report[`${sec.section}:${it.t}`]);
        if (it.ok) {
          cMax++;
          if (on) c++;
        } else if (on) c--; // 根拠のない記載は減点
      }
    }
    const aMax = QUESTIONS_A.length + FACT_ITEMS.length;
    const bMax = QUESTIONS_B.length;
    return { a, aMax, b, bMax, c: Math.max(0, c), cMax, total: a + b + Math.max(0, c), max: aMax + bMax + cMax };
  }, [picks, facts, report]);

  const reset = () => {
    setPicks({});
    setFacts({});
    setReport({});
    setChecked({ 1: false, 2: false, 3: false });
    setStep(1);
  };

  const pct = Math.round((score.total / score.max) * 100);
  // 3 パートの採点が終わった時点で、結果を保存する（合格なら学習履歴にも記録）。描画中ではなく、クリック時に行う
  const markChecked = (n: 1 | 2 | 3) => {
    const next = { ...checked, [n]: true };
    setChecked(next);
    if (next[1] && next[2] && next[3]) {
      const passedNow = pct >= 80;
      if (!saved?.passed && passedNow) onPass?.(score.total, score.max);
      saveCapstoneResult({ passed: passedNow, score: score.total, max: score.max, at: new Date().toISOString() });
    }
  };
  const steps = [
    [1, "調査（ログ）"],
    [2, "修正方針"],
    [3, "最終報告書"],
  ] as const;

  return (
    <section className="space-y-4 rounded-lg border border-[#2563EB]/30 bg-white p-5" aria-label="卒業演習ハンズオン">
      <div>
        <h2 className="text-sm font-semibold text-[#0F172A]">ハンズオン：調査 → 修正 → CSIRT 最終報告書</h2>
        <p className="text-xs text-[#64748B] mt-1">アクセスログから事故を読み解き、修正方針を選び、報告書を組み立てます。各パートの終わりに自動採点されます。</p>
      </div>

      {saved?.passed && (
        <div className="rounded-md bg-emerald-50 text-emerald-900 text-xs px-3 py-2 flex items-center gap-1.5" role="status">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          合格済み（{saved.score} / {saved.max}、{new Date(saved.at).toLocaleDateString("ja-JP")}）。何度でも挑戦し直せます。
        </div>
      )}

      <div className="flex gap-1.5" role="tablist" aria-label="ハンズオンの手順">
        {steps.map(([n, label]) => (
          <button
            key={n}
            type="button"
            role="tab"
            aria-selected={step === n}
            onClick={() => setStep(n)}
            className={`h-8 px-3 rounded text-xs font-semibold cursor-pointer ${step === n ? "bg-[#0F172A] text-white" : "border border-slate-200 text-[#475569] hover:bg-slate-50"}`}
          >
            {n}. {label}
          </button>
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-5">
          <pre className="rounded-md bg-[#0B1220] text-zinc-200 text-[11px] leading-relaxed p-3 overflow-x-auto" aria-label="アクセスログ（UTC・例示用）">
            {LOG.join("\n")}
          </pre>
          {QUESTIONS_A.map((q) => (
            <Choice key={q.id} q={q} value={picks[q.id]} checked={checked[1]} onPick={(i) => setPicks((p) => ({ ...p, [q.id]: i }))} />
          ))}
          <div className="space-y-2">
            <div className="text-sm font-semibold text-[#0F172A]">次の記述は、事実・推測・不明のどれか？</div>
            {FACT_ITEMS.map((f, i) => (
              <div key={i} className="rounded-md border border-slate-200 px-3 py-2 text-sm text-[#334155]">
                <div className="leading-relaxed">{f.t}</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {(Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      disabled={checked[1]}
                      onClick={() => setFacts((p) => ({ ...p, [i]: k }))}
                      aria-pressed={facts[i] === k}
                      className={`h-7 px-2.5 rounded text-xs font-medium cursor-pointer border ${facts[i] === k ? "bg-[#2563EB] text-white border-[#2563EB]" : "border-slate-300 text-[#475569] hover:bg-slate-50"}`}
                    >
                      {KIND_LABEL[k]}
                    </button>
                  ))}
                </div>
                {checked[1] && facts[i] && (
                  <p className={`text-xs mt-1.5 ${facts[i] === f.ans ? "text-emerald-700" : "text-red-700"}`}>
                    {facts[i] === f.ans ? "正解。" : `不正解（正解は「${KIND_LABEL[f.ans]}」）。`} {f.why}
                  </p>
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!aDone || checked[1]}
              onClick={() => markChecked(1)}
              className="h-9 px-4 rounded-md bg-[#0F172A] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              採点する
            </button>
            {checked[1] && (
              <>
                <span className="text-xs font-semibold text-[#0F172A]">
                  調査: {score.a} / {score.aMax}
                </span>
                <button type="button" onClick={() => setStep(2)} className="text-xs font-semibold text-[#2563EB] cursor-pointer">
                  修正方針へ →
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          {QUESTIONS_B.map((q) => (
            <Choice key={q.id} q={q} value={picks[q.id]} checked={checked[2]} onPick={(i) => setPicks((p) => ({ ...p, [q.id]: i }))} />
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!bDone || checked[2]}
              onClick={() => markChecked(2)}
              className="h-9 px-4 rounded-md bg-[#0F172A] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              採点する
            </button>
            {checked[2] && (
              <>
                <span className="text-xs font-semibold text-[#0F172A]">
                  修正: {score.b} / {score.bMax}
                </span>
                <button type="button" onClick={() => setStep(3)} className="text-xs font-semibold text-[#2563EB] cursor-pointer">
                  最終報告書へ →
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-5">
          <p className="text-xs text-[#64748B]">各セクションに載せるべき項目を選びます（根拠のない記載は減点）。選んだものが、下の「報告書プレビュー」に並びます。</p>
          {REPORT_SHUFFLED.map((sec) => (
            <fieldset key={sec.section} className="space-y-1.5">
              <legend className="text-sm font-semibold text-[#0F172A]">
                {sec.section} <span className="text-xs font-normal text-[#64748B]">— {sec.hint}</span>
              </legend>
              {sec.items.map((it) => {
                const key = `${sec.section}:${it.t}`;
                const on = Boolean(report[key]);
                const tone = checked[3] && on ? (it.ok ? "border-emerald-400 bg-emerald-50" : "border-red-300 bg-red-50") : checked[3] && it.ok ? "border-amber-300 bg-amber-50/50" : "border-slate-200";
                return (
                  <label key={key} className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm leading-relaxed cursor-pointer ${tone}`}>
                    <input type="checkbox" checked={on} disabled={checked[3]} onChange={(e) => setReport((r) => ({ ...r, [key]: e.target.checked }))} className="mt-1" />
                    <span className="text-[#334155]">
                      {it.t}
                      {checked[3] && (on || it.ok) && (
                        <span className={`block text-xs mt-1 ${it.ok ? (on ? "text-emerald-700" : "text-amber-700") : "text-red-700"}`}>
                          {it.ok ? (on ? "適切です。" : "載せるべき項目でした。") : "載せるべきではありません。"} {it.why}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ))}
          <div className="rounded-md border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#334155] space-y-1" aria-label="報告書プレビュー">
            <div className="font-semibold text-[#0F172A]">報告書プレビュー</div>
            {REPORT_SHUFFLED.map((sec) => {
              const chosen = sec.items.filter((it) => report[`${sec.section}:${it.t}`]);
              return (
                <div key={sec.section}>
                  <span className="font-semibold">{sec.section}:</span> {chosen.length ? chosen.map((c) => c.t).join(" / ") : "（未選択）"}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={checked[3]}
              onClick={() => markChecked(3)}
              className="h-9 px-4 rounded-md bg-[#0F172A] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              報告書を採点する
            </button>
            {checked[3] && (
              <span className="text-xs font-semibold text-[#0F172A]">
                報告書: {score.c} / {score.cMax}
              </span>
            )}
          </div>
        </div>
      )}

      {checked[1] && checked[2] && checked[3] && (
        <div className={`rounded-md px-4 py-3 text-sm flex items-start gap-2 ${pct >= 80 ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`} role="status">
          {pct >= 80 ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <XCircle className="w-5 h-5 shrink-0" />}
          <div className="space-y-1">
            <div className="font-semibold">
              総合 {score.total} / {score.max}（{pct}%）— {pct >= 80 ? "合格：調査から報告までを、根拠をもって一通りやり切れました。" : "あと少しです。解説を読み返して、もう一度挑戦しましょう。"}
            </div>
            <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-xs font-semibold underline cursor-pointer">
              <RotateCcw className="w-3 h-3" />
              最初からやり直す
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
