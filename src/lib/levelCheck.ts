import { useSyncExternalStore } from "react";

/**
 * セキュリティレベル診断（Level Check）。
 * 6 問（6 分野 × 1 問）の結果から Lv.1〜3 を判定し、推奨の開始モジュールを返す。
 * 結果は localStorage に保存する（学習進捗とは別キー。受講の制限には使わない）。
 */

export type LevelDomainId = "http" | "xss" | "auth" | "authz" | "cloud" | "incident";
export type LevelId = 1 | 2 | 3;

export interface LevelOption {
  text: string;
  isCorrect: boolean;
}

export interface LevelQuestion {
  id: LevelDomainId;
  domain: string;
  prompt: string;
  options: LevelOption[];
  /** 答え合わせ後の一言解説 */
  explanation: string;
  /** 弱点のとき勧める学習マップ上のモジュール番号 */
  moduleNo: number;
}

export const LEVEL_QUESTIONS: LevelQuestion[] = [
  {
    id: "http",
    domain: "HTTP / HTTPS の基本",
    prompt: "アドレスバーに https の鍵マークが表示されているサイトについて、正しい説明はどれか。",
    options: [
      { text: "運営者が信頼できることを、ブラウザが保証している。", isCorrect: false },
      { text: "通信は暗号化されているが、サイト自体が本物・安全とは限らない。", isCorrect: true },
      { text: "入力した情報は、どんな場合でも第三者に漏れない。", isCorrect: false },
      { text: "このサイトを開いても、ウイルスには感染しない。", isCorrect: false },
    ],
    explanation: "鍵マークは「通信が暗号化されている」ことを示すだけです。詐欺サイトにも付けられます。",
    moduleNo: 1,
  },
  {
    id: "xss",
    domain: "XSS・入力値の処理",
    prompt: "掲示板のコメントを dangerouslySetInnerHTML で表示している。最も適切な修正はどれか。",
    options: [
      { text: "投稿時に「<」を含むコメントを拒否する。", isCorrect: false },
      { text: "危険そうな単語を、画面上で非表示にする。", isCorrect: false },
      { text: "HTML として描画せず、文字として表示する。", isCorrect: true },
      { text: "コメントの最大文字数を短くする。", isCorrect: false },
    ],
    explanation: "出力時に「ただの文字」として扱うのが基本です。入力の拒否や文字数制限だけでは、抜け道が残ります。",
    moduleNo: 9,
  },
  {
    id: "auth",
    domain: "認証・セッション / JWT",
    prompt: "API が jwt.decode() で取り出した role が \"admin\" のとき、管理者として扱っている。この実装の問題はどれか。",
    options: [
      { text: "decode は署名を検証しないため、偽造した値でも通ってしまう。", isCorrect: true },
      { text: "JWT の中身は暗号化されており、decode では読めない。", isCorrect: false },
      { text: "role は、JWT に入れてよい情報ではない。", isCorrect: false },
      { text: "JWT の有効期限は、必ず 1 年以上にする必要がある。", isCorrect: false },
    ],
    explanation: "署名・期限・発行者を確認する verify を使います。decode は「読むだけ」で、信頼の根拠になりません。",
    moduleNo: 12,
  },
  {
    id: "authz",
    domain: "認可・アクセス制御",
    prompt: "GET /api/orders/123 が、ログイン済みなら誰でも注文を返す。URL の番号を変えると他人の注文が見えた。原因はどれか。",
    options: [
      { text: "ログインの仕組みが、まだ実装されていない。", isCorrect: false },
      { text: "注文番号が、数字だけで作られている。", isCorrect: false },
      { text: "通信が、暗号化されていない。", isCorrect: false },
      { text: "その注文が本人のものか、サーバーで確認していない。", isCorrect: true },
    ],
    explanation: "「ログイン済み（認証）」と「この注文を見てよい（認可）」は別です。取得時に所有者の条件を付けます。",
    moduleNo: 15,
  },
  {
    id: "cloud",
    domain: "クラウド・秘密情報の管理",
    prompt: "クラウドのアクセスキーを、誤って公開リポジトリに push してしまった。最初にすべきことはどれか。",
    options: [
      { text: "コミット履歴から消せば、問題は解決する。", isCorrect: false },
      { text: "キーを無効化（ローテーション）し、利用履歴を確認する。", isCorrect: true },
      { text: "リポジトリを非公開にして、様子を見る。", isCorrect: false },
      { text: "気付かれにくいので、次回のリリースで直す。", isCorrect: false },
    ],
    explanation: "公開された時点で、自動の巡回に取得されている前提で動きます。履歴の削除ではなく、無効化が本体です。",
    moduleNo: 22,
  },
  {
    id: "incident",
    domain: "ログ・インシデント対応",
    prompt: "本番サーバーが侵害された疑いがある。最初の対応として最も適切なものはどれか。",
    options: [
      { text: "すぐに再起動して、状態をきれいに戻す。", isCorrect: false },
      { text: "不審なログを削除し、サーバーを作り直す。", isCorrect: false },
      { text: "調べ終わるまで、周囲には知らせない。", isCorrect: false },
      { text: "電源は切らずに隔離し、記録を取りながら報告する。", isCorrect: true },
    ],
    explanation: "再起動やログ削除は証拠を失います。隔離して保全し、早期に報告するのが初動の基本です。",
    moduleNo: 29,
  },
];

export interface LevelDefinition {
  id: LevelId;
  label: string;
  title: string;
  description: string;
  /** この診断結果のとき、学習マップ上で「スキップ可」を付けるモジュール番号の上限（0 から上限まで） */
  skipUpTo: number;
}

export const LEVELS: Record<LevelId, LevelDefinition> = {
  1: { id: 1, label: "Lv.1 入門", title: "入門", description: "まずは Web と通信の基本から。第 0 章から始めるのがおすすめです。", skipUpTo: -1 },
  2: { id: 2, label: "Lv.2 実務基礎", title: "実務基礎", description: "基本は理解できています。弱点の分野から、実務の防御を学びましょう。", skipUpTo: 5 },
  3: { id: 3, label: "Lv.3 実践・監査", title: "実践・監査", description: "実務の水準に近い状態です。弱点の確認と、PR 監査・調査の演習から進めましょう。", skipUpTo: 10 },
};

export interface LevelResult {
  level: LevelId;
  score: number;
  total: number;
  /** 間違えた分野 */
  weak: LevelDomainId[];
  /** 推奨の開始モジュール番号（学習マップ上の No.） */
  recommendedNo: number;
  answeredAt: string;
}

/** 「PR 監査」などの演習に進めるレベルの、既定の開始モジュール */
const LV3_DEFAULT_START = 24;
const LV2_DEFAULT_START = 8;

export function evaluateLevel(correctByDomain: Record<LevelDomainId, boolean>): LevelResult {
  const total = LEVEL_QUESTIONS.length;
  const score = LEVEL_QUESTIONS.filter((q) => correctByDomain[q.id]).length;
  const weakQs = LEVEL_QUESTIONS.filter((q) => !correctByDomain[q.id]);
  const basicsOk = correctByDomain.http || correctByDomain.xss;

  // 正答数と分野バランスで判定: 基礎 2 分野が両方不正解なら、正答数が多くても Lv.1
  let level: LevelId;
  if (score <= 2 || !basicsOk) level = 1;
  else if (score >= 5 && correctByDomain.http && correctByDomain.xss) level = 3;
  else level = 2;

  let recommendedNo: number;
  if (level === 1) recommendedNo = 0;
  else {
    const weakNos = weakQs.map((q) => q.moduleNo).sort((a, b) => a - b);
    recommendedNo = weakNos[0] ?? (level === 3 ? LV3_DEFAULT_START : LV2_DEFAULT_START);
  }

  return {
    level,
    score,
    total,
    weak: weakQs.map((q) => q.id),
    recommendedNo,
    answeredAt: new Date().toISOString(),
  };
}

/** 学習マップ上で「スキップ可」と表示するか（受講は常に自由） */
export function isSkippable(result: LevelResult | null, moduleNo: number): boolean {
  if (!result) return false;
  return moduleNo <= LEVELS[result.level].skipUpTo;
}

const STORAGE_KEY = "secverify_level_check_v1";

/* ---- localStorage を外部ストアとして購読する（SSR / ハイドレーションでも安全） ---- */
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let cachedRaw: string | null | undefined;
let cachedValue: LevelResult | null = null;

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function getSnapshot(): LevelResult | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  cachedValue = loadLevelResult();
  return cachedValue;
}

/** 診断結果（未診断・サーバー描画時は null）。保存・削除に追従して更新される */
export function useLevelResult(): LevelResult | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export function loadLevelResult(): LevelResult | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<LevelResult>;
    if (!p || ![1, 2, 3].includes(p.level as number) || typeof p.recommendedNo !== "number") return null;
    return {
      level: p.level as LevelId,
      score: Number(p.score ?? 0),
      total: Number(p.total ?? LEVEL_QUESTIONS.length),
      weak: Array.isArray(p.weak) ? (p.weak.filter((w) => LEVEL_QUESTIONS.some((q) => q.id === w)) as LevelDomainId[]) : [],
      recommendedNo: p.recommendedNo,
      answeredAt: String(p.answeredAt ?? ""),
    };
  } catch {
    return null;
  }
}

export function saveLevelResult(result: LevelResult): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
  } catch {
    /* 保存できない環境では、結果を画面に表示するだけにする */
  }
  emit();
}

export function clearLevelResult(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
  emit();
}
