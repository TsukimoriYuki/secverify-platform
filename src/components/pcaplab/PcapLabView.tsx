"use client";

import { LessonVideoPlayer } from "@/components/video/LessonVideoPlayer";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Filter, ShieldAlert, Waves, X } from "lucide-react";
import { ProgressiveHint } from "@/components/common/ProgressiveHint";
import { buildCapture, PCAP_COMMON_CHIPS, PCAP_M5_ACTIONS, PCAP_M5_TARGETS, PCAP_MISSIONS, type Packet, type PcapMission, type PcapMissionId, type TreeNode } from "@/data/pcapLabData";
import { asciiOf, compileFilter, decodeBase64, decodeHex, followTcpStream, hexRows, judgePcap, judgePcapM5, type FollowResult, type Verdict } from "@/lib/pcapFilterEngine";
import { markPcapLabSolved, PCAP_LAB_BADGE, PCAP_LAB_TOTAL, pcapLabCount, usePcapLab } from "@/lib/pcapLabProgress";

const LEVEL_TONE: Record<PcapMission["level"], string> = {
  入門: "bg-emerald-50 text-emerald-700 border-emerald-200",
  実戦: "bg-amber-50 text-amber-700 border-amber-200",
  上級: "bg-rose-50 text-rose-700 border-rose-200",
  総合: "bg-sky-50 text-sky-700 border-sky-200",
};
/** Wireshark の既定カラールールに近い配色 */
function rowTone(p: Packet): string {
  if (p.fields["tcp.flags.reset"]?.[0] === 1) return "bg-[#A40000]/15 text-[#7A0000]";
  if (p.fields["tcp.flags.syn"]?.[0] === 1) return "bg-[#A0A0A0]/25 text-[#0F172A]";
  switch (p.protocol) {
    case "HTTP":
      return "bg-[#E4FFC7] text-[#0F172A]";
    case "DNS":
      return "bg-[#DAEEFF] text-[#0F172A]";
    case "TLS":
      return "bg-[#E7E6FF] text-[#0F172A]";
    case "ICMP":
      return "bg-[#FCE0FF] text-[#0F172A]";
    default:
      return "bg-[#F4F0FF] text-[#0F172A]";
  }
}
const PROTO_BADGE: Record<Packet["protocol"], string> = {
  TCP: "text-violet-700",
  HTTP: "text-green-700",
  DNS: "text-sky-700",
  TLS: "text-indigo-700",
  ICMP: "text-fuchsia-700",
};
const fieldCls = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]";

function TreeItem({ node, onApply }: { node: TreeNode; onApply: (f: string) => void }) {
  const label = (
    <span className="inline-flex min-w-0 items-start gap-1">
      <span className="break-all">{node.text}</span>
      {node.filter && (
        <button
          type="button"
          title={`フィルタとして適用: ${node.filter}`}
          aria-label={`フィルタとして適用: ${node.filter}`}
          data-pcap-apply-field={node.filter}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onApply(node.filter!);
          }}
          className="shrink-0 cursor-pointer rounded border border-slate-300 bg-white px-1 text-[10px] leading-4 text-slate-500 hover:border-[#2563EB] hover:text-[#2563EB]"
        >
          ⊕
        </button>
      )}
    </span>
  );
  if (!node.children?.length) return <li className="py-px">{label}</li>;
  return (
    <li className="py-px">
      <details>
        <summary className="cursor-pointer select-none">{label}</summary>
        <ul className="ml-4 border-l border-slate-200 pl-2">
          {node.children.map((c, i) => (
            <TreeItem key={i} node={c} onApply={onApply} />
          ))}
        </ul>
      </details>
    </li>
  );
}

export function PcapLabView() {
  const state = usePcapLab();
  const n = pcapLabCount(state);
  const packets = useMemo(() => buildCapture(), []);
  const [draft, setDraft] = useState("");
  const [applied, setApplied] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [hl, setHl] = useState<[number, number] | null>(null);
  const [follow, setFollow] = useState<FollowResult | null>(null);
  const [followed, setFollowed] = useState<Set<number>>(() => new Set());
  const [usedDns, setUsedDns] = useState(false);
  const [active, setActive] = useState<PcapMissionId>("m1");
  const [answer, setAnswer] = useState("");
  const [target, setTarget] = useState("");
  const [action, setAction] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [decIn, setDecIn] = useState("");
  const [decOut, setDecOut] = useState<{ ok: boolean; text: string } | null>(null);
  const tableRef = useRef<HTMLDivElement | null>(null);

  const live = useMemo(() => compileFilter(draft), [draft]);
  const result = useMemo(() => {
    const c = compileFilter(applied);
    return c.ok ? packets.filter(c.test) : packets;
  }, [applied, packets]);
  const pk = selected === null ? null : (packets.find((p) => p.no === selected) ?? null);
  const rows = useMemo(() => (pk ? hexRows(pk.rawHex) : []), [pk]);
  const mission = PCAP_MISSIONS.find((m) => m.id === active) ?? PCAP_MISSIONS[0];
  const solved = state.solved[mission.id];

  const applyFilter = (text: string) => {
    const c = compileFilter(text);
    setDraft(text);
    if (!c.ok) return;
    setApplied(text);
    if (c.fields.some((f) => f === "dns" || f.startsWith("dns."))) setUsedDns(true);
  };

  const select = (no: number) => {
    setSelected(no);
    setHl(null);
  };

  const onTableKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    if (result.length === 0) return;
    const idx = result.findIndex((p) => p.no === selected);
    const next = e.key === "ArrowDown" ? Math.min(result.length - 1, idx + 1) : Math.max(0, idx === -1 ? 0 : idx - 1);
    select(result[next].no);
    tableRef.current?.querySelector(`[data-pcap-row="${result[next].no}"]`)?.scrollIntoView({ block: "nearest" });
  };

  const doFollow = () => {
    if (!pk || pk.streamId === null) return;
    const r = followTcpStream(packets, pk.streamId);
    if (!r) return;
    setFollow(r);
    setFollowed((prev) => new Set(prev).add(r.streamId));
    applyFilter(`tcp.stream == ${r.streamId}`);
  };

  const selectMission = (id: PcapMissionId) => {
    setActive(id);
    setAnswer("");
    setTarget("");
    setAction("");
    setVerdict(null);
  };

  const submit = () => {
    const v: Verdict =
      mission.id === "m5"
        ? target && action
          ? judgePcapM5({ followed, usedDns }, packets, target, action)
          : { ok: false, message: "遮断する通信先と、最優先の対策の両方を選んでください。" }
        : judgePcap(mission.id, answer);
    setVerdict(v);
    if (v.ok) markPcapLabSolved(mission.id);
  };

  const decode = (mode: "hex" | "b64") => {
    const r = mode === "hex" ? decodeHex(decIn) : decodeBase64(decIn);
    setDecOut(r.ok ? { ok: true, text: r.text } : { ok: false, text: r.error });
  };

  const filterTone = draft.trim() === "" ? "border-slate-300 bg-white" : live.ok ? "border-emerald-500 bg-emerald-50" : "border-rose-500 bg-rose-50";

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]" data-testid="pcap-lab">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link href="/" prefetch={false} data-pcap-lab-back className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden /> SecVerify 本体へ戻る
          </Link>
          <h1 className="flex items-center gap-2 text-base font-semibold sm:text-lg">
            <Waves className="h-5 w-5 text-[#7C3AED]" aria-hidden /> 🦈 パケット解析ラボ
          </h1>
          <span className="ml-auto text-xs font-semibold text-[#7C3AED]" data-pcap-lab-count>
            クリア {n}/{PCAP_LAB_TOTAL}
          </span>
        </div>
        {n === PCAP_LAB_TOTAL && (
          <p className="border-t border-violet-200 bg-violet-50 px-4 py-2 text-center text-sm font-semibold text-violet-900" data-pcap-lab-badge>
            🎉 全ミッション達成！ 実績バッジ「{PCAP_LAB_BADGE}」を獲得しました（マイページとスキルシートに反映されます）。
          </p>
        )}
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:px-6">
        <LessonVideoPlayer videoId="03_packet_analysis" variant="collapsible" />
        <p className="text-sm leading-relaxed text-[#475569]">
          侵害が起きた時間帯の社内ネットワークのキャプチャ（{packets.length} パケット）を、Wireshark 風の画面で解析します。ディスプレイフィルタで絞り込み、パケットの階層構造とバイト列を読み、<strong>Follow TCP Stream</strong> で会話を復元してください。
        </p>
        <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>学習用の架空のキャプチャです（外部 IP は文書用アドレス）。ブラウザ内で解析するだけで、実際の通信やファイルの読み込みは行いません。</span>
        </p>

        <nav className="flex gap-2 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="ミッション">
          {PCAP_MISSIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active === m.id}
              data-pcap-tab={m.id}
              onClick={() => selectMission(m.id)}
              className={`-mb-px inline-flex cursor-pointer items-center gap-1 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold ${active === m.id ? "border-[#7C3AED] text-[#0F172A]" : "border-transparent text-slate-500 hover:text-[#0F172A]"}`}
            >
              {state.solved[m.id] && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />}
              M{m.no}
            </button>
          ))}
        </nav>

        <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
          {/* 左：ミッション・回答・ヒント・デコーダ */}
          <div className="min-w-0 space-y-4">
            <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4" data-mission-id={mission.id} data-mission-solved={solved ? "1" : "0"}>
              <header className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold">
                  Mission {mission.no}　{mission.title}
                </h2>
                <span className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${LEVEL_TONE[mission.level]}`}>{mission.level}</span>
                {solved && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700" data-pcap-clear>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> CLEAR
                  </span>
                )}
              </header>
              <p className="text-sm leading-relaxed text-[#475569]">{mission.goal}</p>

              <form
                className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                {mission.id === "m5" ? (
                  <div className="space-y-3" data-pcap-m5>
                    <fieldset className="space-y-1">
                      <legend className="text-xs font-semibold text-slate-600">最初に遮断する通信先（IP:ポート）</legend>
                      <div className="flex flex-wrap gap-1.5">
                        {PCAP_M5_TARGETS.map((t) => (
                          <label key={t} className={`cursor-pointer rounded-md border px-2 py-1 font-mono text-[11px] ${target === t ? "border-[#7C3AED] bg-violet-50 text-[#6D28D9]" : "border-slate-300 bg-white"}`}>
                            <input type="radio" name="m5-target" value={t} checked={target === t} onChange={() => setTarget(t)} className="sr-only" data-pcap-m5-target={t} />
                            {t}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <fieldset className="space-y-1">
                      <legend className="text-xs font-semibold text-slate-600">最優先で行う対策</legend>
                      <div className="space-y-1">
                        {PCAP_M5_ACTIONS.map((a) => (
                          <label key={a.id} className={`block cursor-pointer rounded-md border px-2 py-1.5 text-xs ${action === a.id ? "border-[#7C3AED] bg-violet-50 text-[#6D28D9]" : "border-slate-300 bg-white"}`}>
                            <input type="radio" name="m5-action" value={a.id} checked={action === a.id} onChange={() => setAction(a.id)} className="sr-only" data-pcap-m5-action={a.id} />
                            {a.label}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <p className="text-[11px] text-slate-500" data-pcap-m5-progress>
                      調査状況：C2 の Follow {followed.size > 0 ? "済" : "未"}（追跡したストリーム {followed.size} 本）／ dns フィルタ {usedDns ? "済" : "未"}
                    </p>
                  </div>
                ) : (
                  <label className="block text-xs font-semibold text-slate-600">
                    {mission.answerLabel}
                    <input
                      data-pcap-answer
                      value={answer}
                      onChange={(e) => {
                        setAnswer(e.target.value);
                        setVerdict(null);
                      }}
                      placeholder={mission.placeholder}
                      maxLength={200}
                      autoComplete="off"
                      spellCheck={false}
                      className={fieldCls}
                    />
                  </label>
                )}
                <button type="submit" data-pcap-submit className="cursor-pointer rounded-md bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700">
                  提出する
                </button>
                {verdict && !verdict.ok && (
                  <p className="text-xs font-semibold text-rose-700" role="alert" data-pcap-result="ng">
                    ❌ {verdict.message}
                  </p>
                )}
                {verdict?.ok && (
                  <p className="text-xs font-semibold text-emerald-700" role="status" data-pcap-result="ok">
                    ✅ 正解！ キャプチャから見つけた証跡と一致しました。
                  </p>
                )}
              </form>

              <ProgressiveHint hints={mission.hints} resetKey={mission.id} />

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-600">このミッションで使えるフィルタ（クリックで適用）</p>
                <div className="flex flex-wrap gap-1.5">
                  {mission.chips.map((c) => (
                    <button key={c.label} type="button" data-pcap-chip={c.filter} title={c.filter} onClick={() => applyFilter(c.filter)} className="cursor-pointer rounded border border-violet-200 bg-violet-50 px-2 py-1 font-mono text-[11px] text-violet-800 hover:bg-violet-100">
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {solved && (
                <dl className="space-y-1.5 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-950" data-pcap-explain>
                  <div>
                    <dt className="inline font-semibold">⚔️ 攻撃：</dt>
                    <dd className="inline">{mission.explain.attack}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">🔍 原因：</dt>
                    <dd className="inline">{mission.explain.cause}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">🛡️ 防御：</dt>
                    <dd className="inline">{mission.explain.defense}</dd>
                  </div>
                </dl>
              )}
            </section>

            <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-4" aria-label="デコーダ">
              <h2 className="text-sm font-semibold">🔓 デコーダ（Base64 / Hex → 文字列）</h2>
              <textarea
                data-pcap-decoder-in
                value={decIn}
                onChange={(e) => setDecIn(e.target.value)}
                rows={2}
                maxLength={2000}
                spellCheck={false}
                placeholder="例: YWRtaW46… または 5641554c…"
                className={`${fieldCls} resize-y text-xs`}
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" data-pcap-decode="b64" onClick={() => decode("b64")} className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold hover:bg-slate-50">
                  Base64 → 文字列
                </button>
                <button type="button" data-pcap-decode="hex" onClick={() => decode("hex")} className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold hover:bg-slate-50">
                  Hex → 文字列
                </button>
              </div>
              {decOut && (
                <p className={`break-all rounded border px-2 py-1 font-mono text-xs ${decOut.ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-800"}`} data-pcap-decoded={decOut.ok ? "ok" : "ng"}>
                  {decOut.text}
                </p>
              )}
            </section>
          </div>

          {/* 右：Wireshark 風 3 ペイン */}
          <section className="min-w-0 space-y-2 rounded-lg border border-slate-300 bg-white p-2 sm:p-3" aria-label="パケット解析">
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                applyFilter(draft);
              }}
            >
              <Filter className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
              <input
                data-pcap-filter
                data-pcap-filter-state={draft.trim() === "" ? "empty" : live.ok ? "ok" : "err"}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="ディスプレイフィルタを適用 … <Enter>"
                aria-label="ディスプレイフィルタ"
                aria-invalid={!live.ok}
                maxLength={500}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className={`min-w-0 flex-1 rounded border px-2 py-1.5 font-mono text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB] ${filterTone}`}
              />
              <button type="submit" data-pcap-apply disabled={!live.ok} className="shrink-0 cursor-pointer rounded bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:cursor-not-allowed disabled:opacity-40">
                適用
              </button>
              <button
                type="button"
                data-pcap-clear-filter
                onClick={() => applyFilter("")}
                aria-label="フィルタを解除"
                className="shrink-0 cursor-pointer rounded border border-slate-300 bg-white p-1.5 text-slate-500 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </form>
            {!live.ok && (
              <p className="text-[11px] font-semibold text-rose-700" data-pcap-filter-error>
                {live.error}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500">早見：</span>
              {PCAP_COMMON_CHIPS.map((c) => (
                <button key={c.label} type="button" data-pcap-chip={c.filter} title={c.filter} onClick={() => applyFilter(c.filter)} className="cursor-pointer rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-slate-100">
                  {c.label}
                </button>
              ))}
              <span className="ml-auto text-[11px] text-slate-500" data-pcap-count>
                表示 {result.length} / {packets.length}
                {applied.trim() && (
                  <>
                    {" "}
                    ・ <code className="break-all">{applied}</code>
                  </>
                )}
              </span>
            </div>

            {/* ペイン 1：パケット一覧 */}
            <div ref={tableRef} tabIndex={0} onKeyDown={onTableKey} className="h-64 overflow-auto rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2563EB] sm:h-72" aria-label="パケット一覧（↑↓で選択）" data-pcap-list>
              <table className="w-full min-w-[46rem] border-collapse font-mono text-[11.5px]">
                <thead className="sticky top-0 z-10 bg-slate-100 text-left text-slate-600">
                  <tr>
                    <th className="px-2 py-1 font-semibold">No.</th>
                    <th className="px-2 py-1 font-semibold">Time</th>
                    <th className="px-2 py-1 font-semibold">Source</th>
                    <th className="px-2 py-1 font-semibold">Destination</th>
                    <th className="px-2 py-1 font-semibold">Protocol</th>
                    <th className="px-2 py-1 font-semibold">Length</th>
                    <th className="px-2 py-1 font-semibold">Info</th>
                  </tr>
                </thead>
                <tbody>
                  {result.map((p) => {
                    const sel = p.no === selected;
                    return (
                      <tr key={p.no} data-pcap-row={p.no} onClick={() => select(p.no)} aria-selected={sel} className={`cursor-pointer whitespace-nowrap ${sel ? "bg-[#1D4ED8] text-white" : rowTone(p)}`}>
                        <td className="px-2 py-0.5 text-right">{p.no}</td>
                        <td className="px-2 py-0.5">{p.time.toFixed(6)}</td>
                        <td className="px-2 py-0.5">{p.srcIp}</td>
                        <td className="px-2 py-0.5">{p.dstIp}</td>
                        <td className={`px-2 py-0.5 font-semibold ${sel ? "" : PROTO_BADGE[p.protocol]}`}>{p.protocol}</td>
                        <td className="px-2 py-0.5 text-right">{p.length}</td>
                        <td className="px-2 py-0.5">{p.info}</td>
                      </tr>
                    );
                  })}
                  {result.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-2 py-6 text-center text-slate-500">
                        条件に一致するパケットはありません。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* ペイン 2・3 */}
            <div className="grid gap-2 lg:grid-cols-2">
              <div className="min-w-0 rounded border border-slate-300" data-pcap-tree>
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-2 py-1">
                  <span className="text-[11px] font-semibold text-slate-600">{pk ? `パケット詳細（Frame ${pk.no}）` : "パケット詳細"}</span>
                  <button
                    type="button"
                    data-pcap-follow-btn
                    onClick={doFollow}
                    disabled={!pk || pk.streamId === null}
                    className="cursor-pointer rounded bg-[#0F172A] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Follow TCP Stream
                  </button>
                </div>
                <div className="h-72 overflow-auto p-2 font-mono text-[11.5px] leading-relaxed">
                  {!pk && <p className="text-slate-500">一覧からパケットを選ぶと、Frame / Ethernet / IPv4 / TCP・UDP / アプリ層の階層構造が表示されます（⊕ でその値をフィルタに適用）。</p>}
                  {pk && (
                    <ul key={pk.no}>
                      {pk.layers.map((l, i) => (
                        <li key={l.key} data-pcap-layer={l.key}>
                          <details open={i === pk.layers.length - 1}>
                            <summary
                              className={`cursor-pointer select-none rounded px-0.5 font-semibold ${hl && hl[0] === l.range[0] && hl[1] === l.range[1] ? "bg-amber-100" : ""}`}
                              onClick={() => setHl(l.range)}
                            >
                              {l.title}
                            </summary>
                            <ul className="ml-4 border-l border-slate-200 pl-2">
                              {l.nodes.map((nd, j) => (
                                <TreeItem key={j} node={nd} onApply={applyFilter} />
                              ))}
                            </ul>
                          </details>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="min-w-0 rounded border border-slate-300" data-pcap-hex>
                <div className="border-b border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600">
                  バイト列（Hex / ASCII）{hl && pk ? `　選択レイヤー: ${hl[0]}〜${hl[1] - 1} バイト目` : ""}
                </div>
                <div className="h-72 overflow-auto p-2">
                  {!pk && <p className="font-mono text-[11.5px] text-slate-500">パケットを選ぶと、生のバイト列が 16 バイト幅で表示されます。</p>}
                  {pk && (
                    <pre className="m-0 font-mono text-[11.5px] leading-relaxed">
                      {rows.map((r) => (
                        <div key={r.offset} className="whitespace-pre">
                          <span className="text-slate-400">{r.offset}  </span>
                          {r.bytes.map((b, i) => {
                            const on = hl !== null && r.start + i >= hl[0] && r.start + i < hl[1];
                            return (
                              <span key={i} className={on ? "bg-amber-200" : ""}>
                                {b.toString(16).padStart(2, "0")}
                                {i === 7 ? "  " : " "}
                              </span>
                            );
                          })}
                          {" ".repeat((16 - r.bytes.length) * 3 + (r.bytes.length <= 8 ? 1 : 0))}
                          <span className="text-slate-500"> </span>
                          {r.bytes.map((b, i) => {
                            const on = hl !== null && r.start + i >= hl[0] && r.start + i < hl[1];
                            return (
                              <span key={i} className={on ? "bg-amber-200" : "text-slate-700"}>
                                {asciiOf(b)}
                              </span>
                            );
                          })}
                        </div>
                      ))}
                    </pre>
                  )}
                </div>
              </div>
            </div>

            {follow && (
              <section className="space-y-2 rounded border-2 border-slate-800 bg-white p-2" data-pcap-follow={follow.streamId} aria-label="Follow TCP Stream">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xs font-semibold">Follow TCP Stream（tcp.stream == {follow.streamId}）</h3>
                  <span className="font-mono text-[11px] text-slate-600">
                    <span className="text-rose-700">{follow.client}</span> → <span className="text-blue-700">{follow.server}</span>
                  </span>
                  <button type="button" data-pcap-follow-close onClick={() => setFollow(null)} className="ml-auto cursor-pointer rounded border border-slate-300 px-2 py-0.5 text-[11px] font-semibold hover:bg-slate-50">
                    閉じる
                  </button>
                </div>
                <div className="max-h-72 overflow-auto rounded border border-slate-200 bg-slate-50 p-2 font-mono text-[11.5px] leading-relaxed">
                  {follow.segs.length === 0 && <p className="text-slate-500">このストリームには、ペイロード（データ）がありません。</p>}
                  {follow.segs.map((s, i) => (
                    <pre key={i} data-pcap-seg={s.dir} title={`Frame ${s.frames.join(", ")}`} className={`m-0 whitespace-pre-wrap break-all ${s.dir === "client" ? "bg-rose-50 text-rose-800" : "bg-blue-50 text-blue-800"}`}>
                      {s.text}
                    </pre>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  <span className="text-rose-700">■ クライアント → サーバー {follow.clientBytes} bytes</span>　<span className="text-blue-700">■ サーバー → クライアント {follow.serverBytes} bytes</span>　（同じ向きの連続セグメントは結合して表示）
                </p>
              </section>
            )}
            <p className="text-[11px] text-slate-500">一覧は ↑↓ キーでも選べます。レイヤー名をクリックすると、そのバイト範囲が黄色で強調されます。</p>
          </section>
        </div>
      </main>
    </div>
  );
}
