"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import { TopNav } from "@/components/TopNav";
import { HomeView } from "@/components/home/HomeView";
import { MyPageView } from "@/components/mypage/MyPageView";
import { LearnView } from "@/components/LearnView";
import dynamic from "next/dynamic";
import { IncidentHub } from "@/components/incident/IncidentHub";
import { FoundationView } from "@/components/foundations/FoundationView";
import type { StudyProgress } from "@/components/study/StudyView";
import { StudyViewLoader } from "@/components/study/StudyViewLoader";

// 問題本体（PR Audit）は約 0.7MB のため、別チャンクとして遅延読み込みする
const DailyPrAuditView = dynamic(() => import("@/components/DailyPrAuditView").then((m) => m.DailyPrAuditView), {
  ssr: false,
  loading: () => <p className="px-6 py-16 text-center text-sm text-zinc-400">PR 監査の問題を読み込み中…</p>,
});
// 実戦ラボ（Patch Sandbox / Mini Burp）は初期バンドルに含めず、タブを開いたときに読み込む
const SandboxHub = dynamic(() => import("@/components/sandbox/SandboxHub").then((m) => m.SandboxHub), {
  ssr: false,
  loading: () => <p className="px-6 py-16 text-center text-sm text-zinc-400">実戦ラボを読み込み中…</p>,
});
// 一本道クエストパス（入門レッスン本体を含む）は、タブを開いたときに読み込む
const UnifiedLearnView = dynamic(() => import("@/components/learn/UnifiedLearnView").then((m) => m.UnifiedLearnView), {
  ssr: false,
  loading: () => <p className="px-6 py-16 text-center text-sm text-zinc-400">学習ロードマップを読み込み中…</p>,
});
// イベント（問題データ込み）も、タブを開いたときに読み込む
const EventView = dynamic(() => import("@/components/event/EventView").then((m) => m.EventView), {
  ssr: false,
  loading: () => <p className="px-6 py-16 text-center text-sm text-zinc-400">イベントを読み込み中…</p>,
});
import { STUDY_INDEX } from "@/data/studyIndex";
import {
  ActivityEvent,
  ChallengeAnswersState,
  CursorRuleSnippet,
  CwePortfolioEntry,
  FoundationId,
  FoundationProgress,
  PlayableStageId,
  PrAuditCase,
  PrAuditState,
  StageProgress,
  ViewTab,
  PracticeSub,
} from "@/types/platform";
import { LEARNER_PROFILE } from "@/data/profileData";
import { CURRICULUM_STAGES, STAGE_DIGEST_MAP } from "@/data/curriculumData";
import { PR_AUDIT_INDEX } from "@/data/prAuditIndex";
import { CHALLENGE_ANSWERS, INCIDENT_META } from "@/data/challengeData";
import { FOUNDATION_DEFS, getFoundation } from "@/data/foundationData";
import { AVAILABLE_MODULES, FOUNDATION_POINTS, ModuleTarget, moduleLabel } from "@/data/roadmapData";
import { parseDeepLink } from "@/lib/share";
import { useNavigateListener } from "@/lib/appNav";
import { SiteCredit } from "@/components/SiteCredit";
import { sanitizeActivityLog } from "@/lib/activity";
import type { LabPassInfo } from "@/components/sandbox/PatchSandboxView";

const STORAGE_KEY = "secverify_platform_state_v3";
const PLAYABLE_STAGE_IDS: PlayableStageId[] = ["0-1", "1-2", "2-1", "3-1"];

interface PersistedState {
  introDismissed: boolean;
  foundationProgress: Partial<Record<FoundationId, FoundationProgress>>;
  /** 教科書型モジュール（No.8〜30）の理解度チェック進捗（id は s08 など） */
  studyProgress: Record<string, StudyProgress>;
  stageProgress: Record<PlayableStageId, StageProgress>;
  prAudits: Record<string, PrAuditState>;
  challengeAnswers: ChallengeAnswersState;
  extraCweEntries: CwePortfolioEntry[];
  extraCursorRules: CursorRuleSnippet[];
  /** 実際に行った操作の記録（マイページの Streak / Audit Log の元データ） */
  activityLog: ActivityEvent[];
}

const DEFAULT_STAGE_PROGRESS: Record<PlayableStageId, StageProgress> = {
  "0-1": { exploited: false, patched: false },
  "1-2": { exploited: false, patched: false },
  "2-1": { exploited: false, patched: false },
  "3-1": { exploited: false, patched: false },
};

const DEFAULT_PERSISTED_STATE: PersistedState = {
  introDismissed: false,
  foundationProgress: {},
  studyProgress: {},
  stageProgress: DEFAULT_STAGE_PROGRESS,
  prAudits: {},
  challengeAnswers: {
    q1Solved: false,
    q2Solved: false,
    q3Solved: false,
    q1Attempts: 0,
    q2Attempts: 0,
    q3Attempts: 0,
  },
  extraCweEntries: [],
  extraCursorRules: [],
  activityLog: [],
};

let cachedRaw: string | null = null;
let cachedSnapshot: PersistedState = DEFAULT_PERSISTED_STATE;
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((l) => l());
}

function subscribeStore(listener: () => void) {
  listeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) emitChange();
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function getClientSnapshot(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;
    if (!raw) {
      cachedSnapshot = DEFAULT_PERSISTED_STATE;
      return cachedSnapshot;
    }
    const parsedRaw: unknown = JSON.parse(raw);
    // 配列・null・数値などの不正な型は丸ごと既定値へ戻す（ランタイムクラッシュ防止）
    if (!isPlainObject(parsedRaw)) {
      cachedSnapshot = DEFAULT_PERSISTED_STATE;
      return cachedSnapshot;
    }
    const parsed = parsedRaw as Partial<Record<keyof PersistedState, unknown>>;
    const rec = <T,>(v: unknown, fallback: T): T => (isPlainObject(v) ? (v as T) : fallback);
    const stageRaw = rec<Record<string, unknown>>(parsed.stageProgress, {});
    const stageProgress = { ...DEFAULT_STAGE_PROGRESS };
    for (const k of Object.keys(DEFAULT_STAGE_PROGRESS) as PlayableStageId[]) {
      if (isPlainObject(stageRaw[k])) stageProgress[k] = { ...DEFAULT_STAGE_PROGRESS[k], ...(stageRaw[k] as object) };
    }
    cachedSnapshot = {
      introDismissed: parsed.introDismissed === true,
      foundationProgress: rec(parsed.foundationProgress, {}),
      studyProgress: rec(parsed.studyProgress, {}),
      stageProgress,
      prAudits: rec(parsed.prAudits, {}),
      challengeAnswers: isPlainObject(parsed.challengeAnswers)
        ? ({ ...DEFAULT_PERSISTED_STATE.challengeAnswers, ...(parsed.challengeAnswers as object) } as ChallengeAnswersState)
        : DEFAULT_PERSISTED_STATE.challengeAnswers,
      extraCweEntries: Array.isArray(parsed.extraCweEntries)
        ? (parsed.extraCweEntries.filter(
            (e) => isPlainObject(e) && typeof (e as Record<string, unknown>).id === "string" && typeof (e as Record<string, unknown>).completedAt === "string",
          ) as CwePortfolioEntry[])
        : [],
      extraCursorRules: Array.isArray(parsed.extraCursorRules)
        ? (parsed.extraCursorRules.filter((e) => isPlainObject(e)) as unknown as CursorRuleSnippet[])
        : [],
      activityLog: sanitizeActivityLog(parsed.activityLog),
    };
    return cachedSnapshot;
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

function getServerSnapshot(): PersistedState {
  return DEFAULT_PERSISTED_STATE;
}

// URL クエリ（?stage=2-1 / ?audit=041 / ?tab=portfolio）はシェア用ページからの
// ディープリンクにのみ使う。サーバー描画時は空文字、ハイドレーション後に実値へ切り替わる。
const subscribeLocationNoop = () => () => {};
const getLocationSearch = () => window.location.search;
const getServerLocationSearch = () => "";

/** 獲得可能な最大スコア（公開中コンテンツの合計）。架空の上限値は使わない。 */
const MAX_SCORE =
  PLAYABLE_STAGE_IDS.reduce(
    (sum, id) => sum + (CURRICULUM_STAGES.find((s) => s.id === id)?.points ?? 0),
    0
  ) +
  PR_AUDIT_INDEX.reduce((sum, c) => sum + c.points, 0) +
  CHALLENGE_ANSWERS.points.q1 +
  CHALLENGE_ANSWERS.points.q2 +
  CHALLENGE_ANSWERS.points.q3 +
  FOUNDATION_DEFS.length * FOUNDATION_POINTS;

function updatePersistedState(updater: (prev: PersistedState) => PersistedState) {
  const next = updater(getClientSnapshot());
  try {
    const serialized = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
    cachedSnapshot = next;
  } catch {
    cachedSnapshot = next;
  }
  emitChange();
}

const ACTIVITY_LIMIT = 600;

function withEvent(
  prev: PersistedState,
  ev: Omit<ActivityEvent, "id" | "at">
): ActivityEvent[] {
  const at = new Date().toISOString();
  const next: ActivityEvent = { ...ev, id: `${at}-${ev.kind}-${ev.refId}`, at };
  return [next, ...prev.activityLog].slice(0, ACTIVITY_LIMIT);
}

function formatNowShort(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function formatDateOnly(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function PlatformShell() {
  const locationSearch = useSyncExternalStore(
    subscribeLocationNoop,
    getLocationSearch,
    getServerLocationSearch
  );
  const deepLink = useMemo(() => parseDeepLink(locationSearch), [locationSearch]);

  const [tabOverride, setActiveTab] = useState<ViewTab | null>(null);
  /** 演習タブのサブビュー（未指定なら ディープリンク → 実戦ラボ） */
  const [subOverride, setPracticeSub] = useState<PracticeSub | null>(null);
  const [stageOverride, setSelectedStageId] = useState<string | null>(null);

  const [auditJump, setAuditJump] = useState<{ id: string; n: number } | null>(null);
  const [openFoundation, setOpenFoundation] = useState<FoundationId | null>(null);
  const [openStudy, setOpenStudy] = useState<string | null>(null);
  /** マイページ等からレベル診断を開くための合図（値が変わるたびに学習マップ側でモーダルを開く） */
  const [levelCheckSignal, setLevelCheckSignal] = useState(0);

  // 既定はホーム。ディープリンク（?stage= / ?audit= / ?tab=）のときは該当画面を直接開く
  const activeTab: ViewTab = tabOverride ?? deepLink.tab ?? "home";
  const practiceSub: PracticeSub = subOverride ?? deepLink.sub ?? "lab";
  const goPractice = (sub: PracticeSub) => {
    setPracticeSub(sub);
    setActiveTab("practice");
  };
  // PR Audit（約 459KB のデータ込み）は初回に開くまでマウントしない。開いた後は状態を保つため mounted のまま隠す
  const [prAuditVisited, setPrAuditVisited] = useState(false);
  if (activeTab === "practice" && practiceSub === "audit" && !prAuditVisited) setPrAuditVisited(true);
  const selectedStageId = stageOverride ?? deepLink.stageId ?? "0-1";

  const state = useSyncExternalStore(
    subscribeStore,
    getClientSnapshot,
    getServerSnapshot
  );

  const {
    foundationProgress,
    studyProgress,
    stageProgress,
    prAudits,
    challengeAnswers,
    extraCweEntries,
    extraCursorRules,
    activityLog,
  } = state;

  const prAuditCompletedCount = PR_AUDIT_INDEX.filter(
    (c) => prAudits[c.id]?.passed
  ).length;

  const challengeSolvedCount =
    Number(challengeAnswers.q1Solved) +
    Number(challengeAnswers.q2Solved) +
    Number(challengeAnswers.q3Solved);

  const doneByNo = useMemo(() => {
    const out: Record<number, boolean> = {};
    for (const m of AVAILABLE_MODULES) {
      const t = m.target;
      if (!t) continue;
      if (t.kind === "foundation") out[m.no] = Boolean(foundationProgress[t.id]?.passed);
      else if (t.kind === "study") out[m.no] = Boolean(studyProgress[t.id]?.passed);
      else if (t.kind === "stage") out[m.no] = Boolean(stageProgress[t.id]?.patched);
      else if (t.kind === "pr-audit") out[m.no] = prAuditCompletedCount === PR_AUDIT_INDEX.length;
      else out[m.no] = challengeSolvedCount === 3;
    }
    return out;
  }, [foundationProgress, studyProgress, stageProgress, prAuditCompletedCount, challengeSolvedCount]);

  const mapCompletedCount = AVAILABLE_MODULES.filter((m) => doneByNo[m.no]).length;

  const totalScore = useMemo(() => {
    let score = LEARNER_PROFILE.initialScore;
    for (const id of PLAYABLE_STAGE_IDS) {
      if (stageProgress[id]?.patched) {
        const meta = CURRICULUM_STAGES.find((s) => s.id === id);
        score += meta?.points ?? 100;
      }
    }
    for (const audit of PR_AUDIT_INDEX) {
      // 初回の自力正解のみ加点（解答を見た後の正解は復習扱い）
      if (prAudits[audit.id]?.passed && !prAudits[audit.id]?.answerRevealed) {
        score += audit.points;
      }
    }
    for (const def of FOUNDATION_DEFS) {
      // 最初の答え合わせで自力正解したときだけ加点（解説を見たあとの正解は復習扱い）
      if (foundationProgress[def.id]?.firstTryCorrect) score += FOUNDATION_POINTS;
    }
    if (challengeAnswers.q1Solved) score += CHALLENGE_ANSWERS.points.q1;
    if (challengeAnswers.q2Solved) score += CHALLENGE_ANSWERS.points.q2;
    if (challengeAnswers.q3Solved) score += CHALLENGE_ANSWERS.points.q3;
    return score;
  }, [foundationProgress, stageProgress, prAudits, challengeAnswers]);

  // 初期データは空。表示されるのは、このブラウザで実際に完了した演習の記録のみ。
  const cweEntries = extraCweEntries;
  const cursorRules = extraCursorRules;

  const handleMarkStageExploited = (stageId: PlayableStageId) => {
    updatePersistedState((prev) => {
      if (prev.stageProgress[stageId]?.exploited) return prev;
      return {
        ...prev,
        stageProgress: {
          ...prev.stageProgress,
          [stageId]: {
            ...prev.stageProgress[stageId],
            exploited: true,
          },
        },
      };
    });
  };

  const handleCompleteStageRemediation = (stageId: PlayableStageId) => {
    updatePersistedState((prev) => {
      if (prev.stageProgress[stageId]?.patched) return prev;
      const digest = STAGE_DIGEST_MAP[stageId];
      const meta = CURRICULUM_STAGES.find((s) => s.id === stageId);

      const newCwe: CwePortfolioEntry = {
        id: `cwe-live-stage-${stageId}`,
        completedAt: formatNowShort(),
        exerciseId: digest.labId,
        cweCode: digest.cweCode,
        cweTitle: digest.cweName,
        exerciseTitle: `Stage ${stageId}: ${meta?.title ?? digest.cweName}`,
        domain: meta?.levelBadge ?? "セキュア実装",
        summary: digest.summary,
        impactScope: digest.impactScope,
        remediationPattern: digest.remediationRule,
        uniqueSeed: digest.uniqueSeed,
        points: meta?.points ?? 120,
        status: "VERIFIED",
        isSessionNew: true,
      };

      const newRule: CursorRuleSnippet = {
        id: `rule-stage-${stageId}`,
        cweCode: digest.cweCode,
        title: digest.cursorRuleTitle,
        targetStack: digest.cursorRuleStack,
        savedAt: formatDateOnly(),
        ruleMarkdown: digest.cursorRuleMarkdown,
        isSessionNew: true,
      };

      return {
        ...prev,
        stageProgress: {
          ...prev.stageProgress,
          [stageId]: {
            ...prev.stageProgress[stageId],
            exploited: true,
            patched: true,
          },
        },
        extraCweEntries: prev.extraCweEntries.some((e) => e.id === newCwe.id)
          ? prev.extraCweEntries
          : [newCwe, ...prev.extraCweEntries],
        extraCursorRules: prev.extraCursorRules.some((r) => r.id === newRule.id)
          ? prev.extraCursorRules
          : [newRule, ...prev.extraCursorRules],
      };
    });
  };

  const handleRecordStageHint = (stageId: PlayableStageId, level: number) => {
    updatePersistedState((prev) => {
      const cur = prev.stageProgress[stageId];
      if ((cur?.hintsUsed ?? 0) >= level) return prev;
      return {
        ...prev,
        stageProgress: { ...prev.stageProgress, [stageId]: { ...cur, hintsUsed: level } },
      };
    });
  };

  const handleRecordStageAttempt = (stageId: PlayableStageId, correct: boolean) => {
    updatePersistedState((prev) => {
      const cur = prev.stageProgress[stageId];
      if (cur?.patched) return prev;
      const attempts = (cur?.patchAttempts ?? 0) + 1;
      const meta = CURRICULUM_STAGES.find((st) => st.id === stageId);
      return {
        ...prev,
        activityLog: withEvent(prev, {
          kind: "stage",
          refId: stageId,
          cweCode: STAGE_DIGEST_MAP[stageId].cweCode,
          title: `Stage ${stageId}: ${meta?.title ?? STAGE_DIGEST_MAP[stageId].cweName}`,
          result: correct ? "PASS" : "MISSED",
        }),
        stageProgress: {
          ...prev.stageProgress,
          [stageId]: {
            ...cur,
            patchAttempts: attempts,
            firstTryCorrect: correct ? attempts === 1 : cur?.firstTryCorrect,
          },
        },
      };
    });
  };

  const handleRecordFoundationHint = (id: FoundationId, level: number) => {
    updatePersistedState((prev) => {
      const cur = prev.foundationProgress[id];
      if ((cur?.hintsUsed ?? 0) >= level) return prev;
      return {
        ...prev,
        foundationProgress: {
          ...prev.foundationProgress,
          [id]: { passed: false, ...cur, hintsUsed: level },
        },
      };
    });
  };

  const handleSubmitFoundation = (id: FoundationId, correct: boolean) => {
    updatePersistedState((prev) => {
      const cur = prev.foundationProgress[id];
      if (cur?.passed) return prev;
      const attempts = (cur?.attempts ?? 0) + 1;
      const first = attempts === 1;
      const nextProgress: FoundationProgress = {
        ...cur,
        passed: correct,
        attempts,
        // 答え合わせで解説が開くため、以降の正解は復習扱い
        answerRevealed: true,
        firstTryCorrect: first ? correct : Boolean(cur?.firstTryCorrect),
      };
      let nextEntries = prev.extraCweEntries;
      if (correct) {
        const def = getFoundation(id);
        const scored = Boolean(nextProgress.firstTryCorrect);
        const entry: CwePortfolioEntry = {
          id: `cwe-live-foundation-${id}`,
          completedAt: formatNowShort(),
          exerciseId: `FOUNDATION-${id.toUpperCase()}`,
          cweCode: "Phase 0",
          cweTitle: "基礎知識",
          exerciseTitle: `基礎 ${String(def.no).padStart(2, "0")}. ${def.title}${scored ? "" : "（復習）"}`,
          domain: "IT・Web・ネットワークの土台",
          summary: def.concept[0],
          impactScope: `直結するモジュール: ${def.leadsTo.join(" / ")}`,
          remediationPattern: def.importance,
          uniqueSeed: `foundation_${id}`,
          points: scored ? FOUNDATION_POINTS : 0,
          status: "VERIFIED",
          isSessionNew: true,
        };
        if (!prev.extraCweEntries.some((e) => e.id === entry.id)) nextEntries = [entry, ...prev.extraCweEntries];
      }
      const fdef = getFoundation(id);
      return {
        ...prev,
        activityLog: withEvent(prev, {
          kind: "foundation",
          refId: id,
          cweCode: "Phase 0",
          title: `基礎 ${String(fdef.no).padStart(2, "0")}. ${fdef.title}`,
          result: correct ? "PASS" : "MISSED",
          review: cur?.answerRevealed ? true : undefined,
        }),
        foundationProgress: { ...prev.foundationProgress, [id]: nextProgress },
        extraCweEntries: nextEntries,
      };
    });
  };

  const handleSubmitStudy = (id: string, correct: boolean) => {
    updatePersistedState((prev) => {
      const cur = prev.studyProgress[id];
      if (cur?.passed) return prev;
      const sdef = STUDY_INDEX.find((d) => d.id === id) ?? { no: 0, title: id };
      return {
        ...prev,
        activityLog: correct
          ? withEvent(prev, {
              kind: "study",
              refId: id,
              cweCode: "Study",
              title: `学習 ${String(sdef.no).padStart(2, "0")}. ${sdef.title}`,
              result: "PASS",
            })
          : prev.activityLog,
        studyProgress: { ...prev.studyProgress, [id]: { passed: correct, attempts: (cur?.attempts ?? 0) + 1 } },
      };
    });
  };

  const goTop = () => window.scrollTo({ top: 0 });

  /** 実戦ラボの初回合格を、マイページの活動記録（SOC ヒートマップ・Streak）に残す */
  const handleLabPass = (info: LabPassInfo) => {
    updatePersistedState((prev) => ({
      ...prev,
      activityLog: withEvent(prev, {
        kind: "lab",
        refId: info.id,
        cweCode: info.cwe,
        title: info.title,
        result: "PASS",
      }),
    }));
  };

  /** 卒業演習ハンズオン合格を、マイページの学習履歴に残す（結果そのものは capstoneResult に保存） */
  const handleCapstonePass = (score: number, max: number) => {
    updatePersistedState((prev) => ({
      ...prev,
      activityLog: withEvent(prev, {
        kind: "study",
        refId: "s30",
        cweCode: "Study",
        title: `卒業演習ハンズオン 合格（${score} / ${max}）`,
        result: "PASS",
      }),
    }));
  };

  /** 指定の PR Audit 問題を開く（教育モジュールからの「対応する問題に挑戦」） */
  const handleOpenAudit = (id: string) => {
    setAuditJump((j) => ({ id, n: (j?.n ?? 0) + 1 }));
    goPractice("audit");
    goTop();
  };

  /** この単元に対応する PR Audit 問題（未解答を優先して、最初の 1 問へ誘導する） */
  const relatedAuditFor = (studyId: string) => {
    const list = PR_AUDIT_INDEX.filter((c) => c.relatedModuleId === studyId);
    const unsolved = list.filter((c) => !prAudits[c.id]?.passed);
    return { total: list.length, unsolved: unsolved.length, firstId: (unsolved[0] ?? list[0])?.id ?? null };
  };

  const handleOpenModule = (target: ModuleTarget) => {
    if (target.kind === "foundation") {
      setActiveTab("learn");
      setOpenStudy(null);
      setOpenFoundation(target.id);
    } else if (target.kind === "study") {
      setActiveTab("learn");
      setOpenFoundation(null);
      setOpenStudy(target.id);
    } else if (target.kind === "stage") {
      setSelectedStageId(target.id);
      goPractice("stages");
    } else if (target.kind === "pr-audit") {
      goPractice("audit");
    } else {
      goPractice("incident");
    }
    goTop();
  };

  const handleBackToMap = () => {
    setOpenFoundation(null);
    setOpenStudy(null);
    setActiveTab("learn");
    goTop();
  };

  // 用語辞書や橋渡しボタンからの遷移リクエスト（演習の該当問題・PR 監査・ステージへ）
  useNavigateListener((a) => {
    if (a.kind === "lab") goPractice("lab");
    else if (a.kind === "audit") handleOpenAudit(a.id);
    else if (a.kind === "stage") {
      setSelectedStageId(a.id);
      goPractice("stages");
    } else goPractice("incident");
    goTop();
  });

  const handleStartLevelCheck = () => {
    setOpenFoundation(null);
    setOpenStudy(null);
    setLevelCheckSignal((n) => n + 1);
    setActiveTab("learn");
    window.scrollTo({ top: 0 });
  };

  const handleSelectTab = (tab: ViewTab) => {
    if (tab === "learn") {
      setOpenFoundation(null);
      setOpenStudy(null);
    }
    setActiveTab(tab);
  };

  const studyNext = (id: string): { label: string; run: () => void } => {
    if (id === "s00") {
      const f1 = FOUNDATION_DEFS[0];
      return { label: `次へ：${String(f1.no).padStart(2, "0")}. ${f1.title}`, run: () => handleOpenModule({ kind: "foundation", id: f1.id }) };
    }
    const idx = STUDY_INDEX.findIndex((d) => d.id === id);
    const nextDef = STUDY_INDEX[idx + 1];
    if (nextDef) {
      return {
        label: `次へ：${String(nextDef.no).padStart(2, "0")}. ${nextDef.title}`,
        run: () => handleOpenModule({ kind: "study", id: nextDef.id }),
      };
    }
    return { label: "学習マップへ", run: handleBackToMap };
  };

  const foundationNext = (id: FoundationId): { label: string; run: () => void } => {
    const idx = FOUNDATION_DEFS.findIndex((d) => d.id === id);
    const nextDef = FOUNDATION_DEFS[idx + 1];
    if (nextDef) {
      return {
        label: `次へ：${String(nextDef.no).padStart(2, "0")}. ${nextDef.title}`,
        run: () => handleOpenModule({ kind: "foundation", id: nextDef.id }),
      };
    }
    const m6 = AVAILABLE_MODULES.find((m) => m.no === 6);
    return {
      label: m6 ? `次へ：${moduleLabel(m6)}` : "学習マップへ",
      run: () => (m6?.target ? handleOpenModule(m6.target) : handleBackToMap()),
    };
  };

  const handleUpdatePrAudit = (auditId: string, nextPr: PrAuditState) => {
    updatePersistedState((prev) => {
      const justSubmitted = nextPr.submitted && !prev.prAudits[auditId]?.submitted;
      const auditCase = justSubmitted ? PR_AUDIT_INDEX.find((c) => c.id === auditId) : undefined;
      return {
        ...prev,
        activityLog: auditCase
          ? withEvent(prev, {
              kind: "pr-audit",
              refId: auditId,
              cweCode: auditCase.cweCode,
              title: auditCase.prTitle,
              result: nextPr.passed ? "PASS" : "MISSED",
              review: prev.prAudits[auditId]?.answerRevealed ? true : undefined,
            })
          : prev.activityLog,
        prAudits: {
          ...prev.prAudits,
          [auditId]: nextPr,
        },
      };
    });
  };

  const handleCompletePrAudit = (auditCase: PrAuditCase) => {
    updatePersistedState((prev) => {
      const reviewOnly = Boolean(prev.prAudits[auditCase.id]?.answerRevealed);
      const newCwe: CwePortfolioEntry = {
        id: `cwe-live-pr-${auditCase.id}`,
        completedAt: formatNowShort(),
        exerciseId: `PR-AUDIT-${auditCase.id}`,
        cweCode: auditCase.cweCode,
        cweTitle: auditCase.cweTitle,
        exerciseTitle: `1行PR監査 #${auditCase.id}: ${auditCase.prTitle}${reviewOnly ? "（復習）" : ""}`,
        domain: "セキュアコードレビュー",
        summary: auditCase.explanation,
        impactScope: reviewOnly
          ? auditCase.isSafe
            ? `解答・解説を確認したうえで、${auditCase.cweCode} への対策が正しく入った PR（${auditCase.filePath}）を復習。`
            : `解答・解説を確認したうえで ${auditCase.cweCode} の脆弱性行（${auditCase.filePath} ${auditCase.vulnerableLineNumber}行目）を復習。`
          : auditCase.isSafe
          ? `マージ前のコードレビューで、${auditCase.cweCode} への対策が正しく入った PR（${auditCase.filePath}）を、過検知せずに Approve。`
          : `マージ前のコードレビューで ${auditCase.cweCode} の脆弱性行（${auditCase.filePath} ${auditCase.vulnerableLineNumber}行目）を自力で特定し差し戻し。`,
        remediationPattern: `${auditCase.cweCode} に基づく安全な実装パターンを適用。`,
        uniqueSeed: `seed_8821_pr${auditCase.id}`,
        points: reviewOnly ? 0 : auditCase.points,
        status: "VERIFIED",
        isSessionNew: true,
      };

      const newRule: CursorRuleSnippet = {
        id: `rule-pr-${auditCase.id}`,
        cweCode: auditCase.cweCode,
        title: auditCase.cursorRuleTitle,
        targetStack: auditCase.cursorRuleStack,
        savedAt: formatDateOnly(),
        ruleMarkdown: auditCase.cursorRuleMarkdown,
        isSessionNew: true,
      };

      return {
        ...prev,
        extraCweEntries: prev.extraCweEntries.some((e) => e.id === newCwe.id)
          ? prev.extraCweEntries
          : [newCwe, ...prev.extraCweEntries],
        extraCursorRules: prev.extraCursorRules.some((r) => r.id === newRule.id)
          ? prev.extraCursorRules
          : [newRule, ...prev.extraCursorRules],
      };
    });
  };

  const handleAttemptChallenge = (q: "q1" | "q2" | "q3") => {
    updatePersistedState((prev) => ({
      ...prev,
      challengeAnswers: {
        ...prev.challengeAnswers,
        q1Attempts:
          q === "q1"
            ? prev.challengeAnswers.q1Attempts + 1
            : prev.challengeAnswers.q1Attempts,
        q2Attempts:
          q === "q2"
            ? prev.challengeAnswers.q2Attempts + 1
            : prev.challengeAnswers.q2Attempts,
        q3Attempts:
          q === "q3"
            ? prev.challengeAnswers.q3Attempts + 1
            : prev.challengeAnswers.q3Attempts,
      },
    }));
  };

  const handleSolveChallengeQuestion = (
    q: "q1" | "q2" | "q3",
    elapsedFormatted: string
  ) => {
    updatePersistedState((prev) => {
      const nextAns: ChallengeAnswersState = {
        ...prev.challengeAnswers,
        q1Solved: q === "q1" ? true : prev.challengeAnswers.q1Solved,
        q2Solved: q === "q2" ? true : prev.challengeAnswers.q2Solved,
        q3Solved: q === "q3" ? true : prev.challengeAnswers.q3Solved,
      };

      const wasAll =
        prev.challengeAnswers.q1Solved &&
        prev.challengeAnswers.q2Solved &&
        prev.challengeAnswers.q3Solved;
      const isAll = nextAns.q1Solved && nextAns.q2Solved && nextAns.q3Solved;

      let nextCweEntries = prev.extraCweEntries;
      if (!wasAll && isAll) {
        const newIncidentEntry: CwePortfolioEntry = {
          id: "cwe-live-inc-089",
          completedAt: formatNowShort(),
          exerciseId: INCIDENT_META.id,
          cweCode: `CWE-284 / ${INCIDENT_META.mitreAttack}`,
          cweTitle: "Reverse Proxy Header Spoofing & Internal API Exposure",
          exerciseTitle: INCIDENT_META.title,
          domain: "ログ・フォレンジック / CSIRT",
          summary: `攻撃元 198.51.100.47 による X-Forwarded-For 偽装と内部エクスポートAPIからのデータ持ち出しを ${elapsedFormatted} で特定し、CSIRT報告書（推奨初動対応つき）を作成。`,
          impactScope:
            "顧客の個人情報（氏名・メール・電話番号・住所）と取引先企業情報（法人番号を含む）の CSV 一括流出の疑い。",
          remediationPattern:
            "推奨: 攻撃元IPのエッジ遮断、/internal/* の外部公開ルートと X-Forwarded-For 信頼設定の無効化、流出範囲の確定と通知要否の判断。",
          uniqueSeed: INCIDENT_META.seedId,
          points:
            CHALLENGE_ANSWERS.points.q1 +
            CHALLENGE_ANSWERS.points.q2 +
            CHALLENGE_ANSWERS.points.q3,
          status: "VERIFIED",
          isSessionNew: true,
        };
        if (!prev.extraCweEntries.some((e) => e.id === newIncidentEntry.id)) {
          nextCweEntries = [newIncidentEntry, ...prev.extraCweEntries];
        }
      }

      const alreadySolved = prev.challengeAnswers[`${q}Solved` as "q1Solved"];
      return {
        ...prev,
        activityLog: alreadySolved
          ? prev.activityLog
          : withEvent(prev, {
              kind: "incident",
              refId: q,
              cweCode: "T1190",
              title: `${INCIDENT_META.id} ${q.toUpperCase()}`,
              result: "PASS",
            }),
        challengeAnswers: nextAns,
        extraCweEntries: nextCweEntries,
      };
    });
  };

  const [resetKey, setResetKey] = useState(0);

  const handleResetDemo = () => {
    const ok = window.confirm(
      "すべての進捗（スコア・基礎学習・ステージ・PR監査・インシデント調査・マイカルテ）をこのブラウザから消去して最初からやり直します。よろしいですか？"
    );
    if (!ok) return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    cachedRaw = null;
    cachedSnapshot = DEFAULT_PERSISTED_STATE;
    setActiveTab(null);
    setPracticeSub(null);
    setOpenFoundation(null);
    setOpenStudy(null);
    setSelectedStageId(null);
    setResetKey((k) => k + 1);
    emitChange();
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F172A]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        mapCompletedCount={mapCompletedCount}
        mapTotal={AVAILABLE_MODULES.length}
        totalScore={totalScore}
        maxScore={MAX_SCORE}
      />

      <main className="pt-12">
        {activeTab === "practice" && <PracticeBar sub={practiceSub} onSelect={(sub) => { setPracticeSub(sub); goTop(); }} />}
        {activeTab === "home" && (
          <HomeView
            onOpenTab={(tab) => {
              handleSelectTab(tab);
              goTop();
            }}
            onOpenAudit={(id) => {
              setAuditJump((j) => ({ id, n: (j?.n ?? 0) + 1 }));
              goPractice("audit");
              goTop();
            }}
          />
        )}

        <div className={activeTab === "mypage" ? "block" : "hidden"}>
          <MyPageView
            snapshot={{ prAudits, stageProgress, foundationProgress, challengeAnswers, extraCweEntries, activityLog }}
            totalScore={totalScore}
            maxScore={MAX_SCORE}
            active={activeTab === "mypage"}
            onOpenAudit={(id) => {
              setAuditJump((j) => ({ id, n: (j?.n ?? 0) + 1 }));
              goPractice("audit");
              goTop();
            }}
            onOpenModule={handleOpenModule}
            studyDone={STUDY_INDEX.filter((m) => studyProgress[m.id]?.passed).length}
            studyTotal={STUDY_INDEX.length}
            studyPassed={STUDY_INDEX.filter((m) => studyProgress[m.id]?.passed).map((m) => m.id)}
            onStartLevelCheck={handleStartLevelCheck}
            onOpenLab={() => {
              goPractice("lab");
              goTop();
            }}
          />
        </div>

        <div className={activeTab === "learn" ? "block" : "hidden"}>
          {openStudy ? (
            <StudyViewLoader
              key={`s-${openStudy}-${resetKey}`}
              studyId={openStudy}
              progress={studyProgress[openStudy]}
              onBackToMap={handleBackToMap}
              onSubmit={(correct) => handleSubmitStudy(openStudy, correct)}
              next={studyNext(openStudy)}
              relatedAudit={relatedAuditFor(openStudy)}
              onOpenAudit={handleOpenAudit}
              onCapstonePass={handleCapstonePass}
            />
          ) : openFoundation ? (
            <FoundationView
              key={`f-${openFoundation}-${resetKey}`}
              def={getFoundation(openFoundation)}
              progress={foundationProgress[openFoundation]}
              onBackToMap={handleBackToMap}
              onRecordHint={(level) => handleRecordFoundationHint(openFoundation, level)}
              onSubmit={(correct) => handleSubmitFoundation(openFoundation, correct)}
              next={foundationNext(openFoundation)}
            />
          ) : activeTab === "learn" ? (
            <UnifiedLearnView
              key={`learn-${resetKey}`}
              doneByNo={doneByNo}
              onOpenModule={handleOpenModule}
              onOpenPractice={(sub) => {
                goPractice(sub);
                goTop();
              }}
              onOpenAudit={handleOpenAudit}
              levelCheckSignal={levelCheckSignal}
            />
          ) : null}
        </div>

        <div className={activeTab === "practice" && practiceSub === "stages" ? "block" : "hidden"}>
          <LearnView
            key={`learn-${resetKey}`}
            selectedStageId={selectedStageId}
            onSelectStage={setSelectedStageId}
            stageProgress={stageProgress}
            onMarkStageExploited={handleMarkStageExploited}
            onCompleteStageRemediation={handleCompleteStageRemediation}
            onRecordStageHint={handleRecordStageHint}
            onRecordStageAttempt={handleRecordStageAttempt}
            onOpenPrAudit={() => {
              goPractice("audit");
              window.scrollTo({ top: 0 });
            }}
            onOpenChallenge={() => {
              goPractice("incident");
              window.scrollTo({ top: 0 });
            }}
            onOpenFoundation={(id) => handleOpenModule({ kind: "foundation", id })}
          />
        </div>

        {(prAuditVisited || (activeTab === "practice" && practiceSub === "audit")) && (
          <div className={activeTab === "practice" && practiceSub === "audit" ? "block" : "hidden"}>
            <DailyPrAuditView
              key={`pr-${resetKey}`}
              initialAuditId={deepLink.auditId}
              jumpRequest={auditJump}
              onOpenStudy={(id) => handleOpenModule({ kind: "study", id })}
              prAudits={prAudits}
              onUpdatePrAudit={handleUpdatePrAudit}
              onCompletePrAudit={handleCompletePrAudit}
            />
          </div>
        )}

        {activeTab === "practice" && practiceSub === "lab" && (
          <SandboxHub onPass={handleLabPass} onOpenStudy={(id) => handleOpenModule({ kind: "study", id })} />
        )}

        {activeTab === "event" && <EventView />}

        <div className={activeTab === "practice" && practiceSub === "incident" ? "block" : "hidden"}>
          <IncidentHub
            onLabPass={handleLabPass}
            onOpenStudy={(id) => handleOpenModule({ kind: "study", id })}
            key={`ch-${resetKey}`}
            isActive={activeTab === "practice" && practiceSub === "incident"}
            totalScore={totalScore}
            maxScore={MAX_SCORE}
            answersState={challengeAnswers}
            cweEntries={cweEntries}
            cursorRules={cursorRules}
            onSolveQuestion={handleSolveChallengeQuestion}
            onAttemptQuestion={handleAttemptChallenge}
            onResetDemo={handleResetDemo}
          />
        </div>
      </main>
      <SiteCredit />
    </div>
  );
}

const PRACTICE_TABS: { id: PracticeSub; label: string }[] = [
  { id: "lab", label: "⚔️ 実戦ラボ" },
  { id: "audit", label: "🔍 PRコード監査（80問）" },
  { id: "incident", label: "🚨 インシデント調査" },
  { id: "stages", label: "🛠 演習ステージ" },
];

/** 演習タブ上部のサブタブ切り替え */
function PracticeBar({ sub, onSelect }: { sub: PracticeSub; onSelect: (s: PracticeSub) => void }) {
  return (
    <div className="bg-sv-0 border-b border-white/10 sticky top-12 z-40">
      <div role="tablist" aria-label="演習の切り替え" className="max-w-5xl mx-auto px-3 sm:px-6 flex items-center gap-1 overflow-x-auto dark-scroll">
        {PRACTICE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={sub === t.id}
            onClick={() => onSelect(t.id)}
            className={`h-11 px-3 text-xs whitespace-nowrap border-b-2 cursor-pointer ${sub === t.id ? "border-cyan-300 text-zinc-50 font-semibold" : "border-transparent text-zinc-400 hover:text-zinc-100"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}
