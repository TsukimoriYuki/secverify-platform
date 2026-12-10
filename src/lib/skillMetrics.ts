import { PR_AUDIT_INDEX } from "@/data/prAuditIndex";
import type { ProgressSnapshot } from "@/lib/activity";
import type { HabitState } from "@/lib/habitEngine";
import type { LabProgress } from "@/lib/labProgress";
import { BURP_TOTAL, PATCH_TOTAL } from "@/lib/labProgress";
import { EVENT_INDEX, INCIDENT_CASE_INDEX } from "@/data/labIndex";
import type { EventBadges } from "@/lib/eventProgress";

/**
 * 検証済みスキルシートの 5 軸スコア。入力は「このブラウザに保存された実際の学習・演習記録」だけで、
 * 重み付けは下の定数に全て書いてある（ここ以外に加点の経路は無い）。
 */

/** 3 分クエストの全ステップ数（Phase 0〜1 の 8 ユニット × 3 ステップ） */
export const QUEST_TOTAL = 24;
/** イベントバッジの満点換算の個数（開催回数。ID 索引の長さから求める） */
export const EVENT_BADGE_CAP = EVENT_INDEX.length;
const STAGE_TOTAL = 4;
/** インシデント調査のケース数（Case 01・02 + 卒業試験の Case 03）。ID 索引の長さから求める */
const INCIDENT_TOTAL = INCIDENT_CASE_INDEX.length;
const CAPSTONE_CASE_ID = "case03-capstone";

const FORENSIC_STUDY = ["s27", "s28", "s29", "s30"];
const AI_STUDY = ["s23"];
const DEFENSE_STUDY = ["s08", "s09", "s10", "s12", "s13", "s14", "s15", "s17", "s18", "s19", "s20", "s21", "s22", "s25"];

export const AXIS_LABELS = ["攻撃再現力", "コードレビュー力", "防御実装力", "フォレンジック", "AIセキュリティ対応力"] as const;

export interface SkillInputs {
  snapshot: ProgressSnapshot;
  habit: HabitState;
  labs: LabProgress;
  badges: EventBadges;
  /** 理解度チェックに合格した講座 id（s09 など） */
  studyPassed: string[];
}

export interface AxisResult {
  label: (typeof AXIS_LABELS)[number];
  /** 0〜1 */
  score: number;
  /** 根拠（画面・Markdown にそのまま出す） */
  evidence: string[];
  /** 算出式の説明 */
  formula: string;
}

export interface SkillSheet {
  axes: AxisResult[];
  counts: {
    quest: number;
    modulesDone: number;
    modulesTotal: number;
    burp: number;
    patch: number;
    prPassed: number;
    prTotal: number;
    stagesExploited: number;
    stagesPatched: number;
    incident: number;
    capstone: boolean;
    badges: number;
  };
  rank: { label: string; next: string | null };
  streak: number;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ratio = (n: number, d: number) => (d > 0 ? clamp(n / d) : 0);
const pctText = (v: number) => `${Math.round(v * 100)}%`;

export function computeSkillSheet(input: SkillInputs, streakDays: number): SkillSheet {
  const { snapshot, habit, labs, badges, studyPassed } = input;
  const passedSet = new Set(studyPassed);

  const quest = Math.min(QUEST_TOTAL, habit.completedStepIds.length);
  const burp = Math.min(BURP_TOTAL, Object.values(labs.burp).filter((e) => e.passed).length);
  const patch = Math.min(PATCH_TOTAL, Object.values(labs.patch).filter((e) => e.passed).length);

  const stages = Object.values(snapshot.stageProgress);
  const stagesExploited = stages.filter((s) => s?.exploited || s?.patched).length;
  const stagesPatched = stages.filter((s) => s?.patched).length;

  const prPassed = PR_AUDIT_INDEX.filter((c) => snapshot.prAudits[c.id]?.passed).length;
  const prTotal = PR_AUDIT_INDEX.length;
  const safeCases = PR_AUDIT_INDEX.filter((c) => c.isSafe);
  const safePassed = safeCases.filter((c) => snapshot.prAudits[c.id]?.passed).length;
  const aiCases = PR_AUDIT_INDEX.filter((c) => c.relatedModuleId && AI_STUDY.includes(c.relatedModuleId));
  const aiPassed = aiCases.filter((c) => snapshot.prAudits[c.id]?.passed).length;

  const a = snapshot.challengeAnswers;
  // 完了したケース数。Case 03（既存の卒業試験）は 3 問すべて正解で 1 ケース。途中まで解いた分は、従来どおり部分点として数える
  const capQ = Number(a.q1Solved) + Number(a.q2Solved) + Number(a.q3Solved);
  const newCases = INCIDENT_CASE_INDEX.filter((id) => id !== CAPSTONE_CASE_ID && labs.incident[id]?.passed === true).length;
  const incident = newCases + (capQ === 3 ? 1 : 0);
  const incidentScore = newCases + capQ / 3;
  const capstone = snapshot.activityLog.some((e) => e.kind === "study" && e.refId === "s30" && e.result === "PASS" && e.title.includes("ハンズオン"));

  const defenseDone = DEFENSE_STUDY.filter((id) => passedSet.has(id)).length;
  const forensicDone = FORENSIC_STUDY.filter((id) => passedSet.has(id)).length;
  const aiDone = AI_STUDY.filter((id) => passedSet.has(id)).length;
  const badgeCount = Math.min(EVENT_BADGE_CAP, Object.keys(badges).length);
  const modulesDone = passedSet.size;

  const attack = 0.4 * ratio(burp, BURP_TOTAL) + 0.35 * ratio(stagesExploited, STAGE_TOTAL) + 0.25 * ratio(quest, QUEST_TOTAL);
  const review = safeCases.length > 0 ? 0.8 * ratio(prPassed, prTotal) + 0.2 * ratio(safePassed, safeCases.length) : ratio(prPassed, prTotal);
  const defense = 0.4 * ratio(patch, PATCH_TOTAL) + 0.25 * ratio(stagesPatched, STAGE_TOTAL) + 0.2 * ratio(defenseDone, DEFENSE_STUDY.length) + 0.15 * ratio(quest, QUEST_TOTAL);
  const forensic =
    0.35 * ratio(incidentScore, INCIDENT_TOTAL) + 0.35 * ratio(forensicDone, FORENSIC_STUDY.length) + 0.2 * (capstone ? 1 : 0) + 0.1 * ratio(badgeCount, EVENT_BADGE_CAP);
  const ai = 0.5 * ratio(aiDone, AI_STUDY.length) + 0.3 * (aiCases.length ? ratio(aiPassed, aiCases.length) : 0) + 0.2 * ratio(badgeCount, EVENT_BADGE_CAP);

  const axes: AxisResult[] = [
    {
      label: "攻撃再現力",
      score: clamp(attack),
      formula: "Mini Burp 40% ＋ 演習ステージ（攻撃成功）35% ＋ 3 分クエスト 25%",
      evidence: [`Mini Burp ${burp}/${BURP_TOTAL} シナリオ`, `演習ステージ ${stagesExploited}/${STAGE_TOTAL} 攻撃成功`, `3 分クエスト ${quest}/${QUEST_TOTAL} ステップ`],
    },
    {
      label: "コードレビュー力",
      score: clamp(review),
      formula: "PR Audit 正解数 80% ＋ 「脆弱性なし（LGTM）」の見極め 20%",
      evidence: [`PR Audit ${prPassed}/${prTotal} 問クリア`, `LGTM 見極め ${safePassed}/${safeCases.length} 問`],
    },
    {
      label: "防御実装力",
      score: clamp(defense),
      formula: "Patch Sandbox 40% ＋ 演習ステージ（修正成功）25% ＋ 主要講座 20% ＋ 3 分クエスト 15%",
      evidence: [`Patch Sandbox ${patch}/${PATCH_TOTAL} 問合格`, `演習ステージ ${stagesPatched}/${STAGE_TOTAL} 修正成功`, `主要講座 ${defenseDone}/${DEFENSE_STUDY.length} 章完了`],
    },
    {
      label: "フォレンジック",
      score: clamp(forensic),
      formula: "インシデント調査 35% ＋ ログ/PCAP 系講座 35% ＋ Capstone 20% ＋ イベントバッジ 10%",
      evidence: [`インシデント調査 ${incident}/${INCIDENT_TOTAL} ケース完了（Case 03 は 3 問中 ${capQ} 問）`, `ログ・PCAP・IR 講座 ${forensicDone}/${FORENSIC_STUDY.length} 章`, `Capstone ${capstone ? "合格" : "未合格"}`, `イベントバッジ ${badgeCount}/${EVENT_BADGE_CAP}`],
    },
    {
      label: "AIセキュリティ対応力",
      score: clamp(ai),
      formula: "AI/LLM 講座 50% ＋ AI 関連 PR Audit 30% ＋ イベントバッジ 20%",
      evidence: [`AI/LLM 講座 ${aiDone}/${AI_STUDY.length} 章`, `AI 関連 PR Audit ${aiPassed}/${aiCases.length} 問`, `イベントバッジ ${badgeCount}/${EVENT_BADGE_CAP}`],
    },
  ];

  const avg = axes.reduce((s, x) => s + x.score, 0) / axes.length;
  let rank: SkillSheet["rank"];
  if (capstone && forensic >= 0.5) rank = { label: "CSIRT 実務レベル", next: null };
  else if (avg >= 0.35 && prPassed >= 20) rank = { label: "AppSec 実践レベル", next: "Capstone に合格し、フォレンジック 50% 以上で「CSIRT 実務レベル」" };
  else if (avg >= 0.12 || prPassed >= 5) rank = { label: "セキュア設計レベル", next: "5 軸平均 35% 以上＋PR Audit 20 問クリアで「AppSec 実践レベル」" };
  else rank = { label: "Phase 0 入門", next: "5 軸平均 12% 以上（または PR Audit 5 問クリア）で「セキュア設計レベル」" };

  return {
    axes,
    counts: { quest, modulesDone, modulesTotal: DEFENSE_STUDY.length + FORENSIC_STUDY.length + AI_STUDY.length, burp, patch, prPassed, prTotal, stagesExploited, stagesPatched, incident, capstone, badges: Object.keys(badges).length },
    rank,
    streak: streakDays,
  };
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function buildSkillMarkdown(sheet: SkillSheet, badges: EventBadges, now: Date = new Date(), secret: string[] = []): string {
  const c = sheet.counts;
  const lines: string[] = [];
  lines.push("## SecVerify 検証済みスキルシート", "");
  lines.push(`- 到達レベル: **${sheet.rank.label}**`);
  lines.push(`- 連続学習: ${sheet.streak} 日`);
  lines.push(`- 発行日: ${ymd(now)}`);
  lines.push("- 出典: SecVerify の演習・学習記録（このブラウザ内の実績のみから算出）", "");
  lines.push("### 5 軸スコア", "", "| 軸 | スコア | 根拠 |", "| --- | ---: | --- |");
  for (const a of sheet.axes) lines.push(`| ${a.label} | ${pctText(a.score)} | ${a.evidence.join("／")} |`);
  lines.push("", "### クリア済みの実戦ラボ", "");
  lines.push(`- Mini Burp: ${c.burp}/${BURP_TOTAL} シナリオ`);
  lines.push(`- Patch Sandbox: ${c.patch}/${PATCH_TOTAL} 問`);
  lines.push(`- インシデント調査: ${c.incident}/${INCIDENT_TOTAL} ケース`);
  lines.push(`- PR Audit: ${c.prPassed}/${c.prTotal} 問`);
  lines.push(`- Capstone（卒業総合演習）: ${c.capstone ? "合格" : "未合格"}`);
  lines.push(`- 講座（理解度チェック）: ${c.modulesDone} 章完了`, "");
  lines.push("### 獲得バッジ", "");
  const list = Object.entries(badges).sort((x, y) => y[1].at.localeCompare(x[1].at));
  if (list.length === 0) lines.push("- （まだありません）");
  for (const [, b] of list) lines.push(`- 🏅 ${b.badgeTitle}（${b.roundLabel}・${b.at.slice(0, 10)}）`);
  for (const t of secret) lines.push(`- ${t}`);
  lines.push("", "> スコアは、ブラウザに保存された実際の学習・演習クリア実績のみから算出しています。");
  return lines.join("\n");
}
