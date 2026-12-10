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
    domain: "HTTP / HTTPS・TLS の基本",
    prompt: "HTTPS（TLS）の安全性について、最も適切な説明はどれか。",
    options: [
      { text: "自己署名証明書でも通信は暗号化されるので、中間者攻撃は防げる。", isCorrect: false },
      { text: "HTTPS のページ内で画像や script だけ http:// から読み込んでも、ページ全体の安全性には影響しない。", isCorrect: false },
      { text: "HSTS を設定すれば、証明書の検証は不要になる。", isCorrect: false },
      { text: "証明書の検証（ホスト名・発行元・有効期限）が通って初めて、接続先が本物だと言える。暗号化だけでは相手の正しさは保証されない。", isCorrect: true },
    ],
    explanation: "TLS の本質は「暗号化」と「相手の認証（証明書の検証）」です。検証を省くと暗号化された先が攻撃者でも気付けません。http:// の混在コンテンツや、HTTP へのダウングレードも改ざんの入り口になるため、HSTS などで防ぎます。",
    moduleNo: 1,
  },
  {
    id: "xss",
    domain: "XSS・入力値の処理",
    prompt: "掲示板のコメントを dangerouslySetInnerHTML で表示している。最も適切な修正はどれか。",
    options: [
      { text: "投稿時に、ブラックリスト（<script> など）を除去する。", isCorrect: false },
      { text: "フォーム側（ブラウザ）で、HTML タグを入力できないようにする。", isCorrect: false },
      { text: "HTML として描画せず、テキストとして出力する。装飾が必要なら、許可リスト方式で無害化する。", isCorrect: true },
      { text: "CSP を設定すれば、dangerouslySetInnerHTML のままでも十分に安全になる。", isCorrect: false },
    ],
    explanation: "出力時に「ただの文字」として扱うのが基本です。ブラックリストは抜け道が多く、フォームの制限は API を直接叩かれると効きません。CSP は有効な多層防御ですが、原因の修正の代わりにはなりません。",
    moduleNo: 9,
  },
  {
    id: "auth",
    domain: "認証・セッション / JWT",
    prompt: "API が jwt.decode() で取り出した role が \"admin\" のとき、管理者として扱っている。この実装の問題はどれか。",
    options: [
      { text: "decode は署名を検証しないため、偽造した JWT でも admin として通ってしまう。", isCorrect: true },
      { text: "JWT のペイロードは暗号化されているため、decode では role を読み取れない。", isCorrect: false },
      { text: "role のような権限情報を JWT に含めること自体が、仕様で禁止されている。", isCorrect: false },
      { text: "署名アルゴリズムを RS256 にしておけば、decode でも改ざんは検出される。", isCorrect: false },
    ],
    explanation: "署名・期限・発行者・アルゴリズムを確認する verify を使います。decode は「読むだけ」で、アルゴリズムの種類に関わらず信頼の根拠になりません。",
    moduleNo: 12,
  },
  {
    id: "authz",
    domain: "認可・アクセス制御",
    prompt: "GET /api/orders/123 が、ログイン済みなら誰でも注文を返す。URL の番号を変えると他人の注文が見えた。原因と対策はどれか。",
    options: [
      { text: "注文番号が連番なので、推測されにくい UUID に変えれば解決する。", isCorrect: false },
      { text: "注文の所有者がログイン中のユーザーかを、取得時にサーバーで確認していない。", isCorrect: true },
      { text: "API にレート制限がなく、大量にアクセスできてしまうのが原因である。", isCorrect: false },
      { text: "セッション Cookie に HttpOnly が付いていないのが原因である。", isCorrect: false },
    ],
    explanation: "「ログイン済み（認証）」と「この注文を見てよい（認可）」は別です。取得時に所有者の条件を付けます。UUID 化は推測を難しくするだけで、認可の代わりにはなりません（IDOR）。",
    moduleNo: 11,
  },
  {
    id: "cloud",
    domain: "クラウド・秘密情報の管理",
    prompt: "クラウドのアクセスキーを、誤って公開リポジトリに push してしまった。最初にすべきことはどれか。",
    options: [
      { text: "force push で履歴から消し、キーはそのまま使い続ける。", isCorrect: false },
      { text: "リポジトリを非公開に戻し、不審な請求が出たら対応する。", isCorrect: false },
      { text: "キーの権限を最小限に絞れば、無効化までは不要である。", isCorrect: false },
      { text: "キーを直ちに無効化（ローテーション）し、利用履歴で不正利用がないかを確認する。", isCorrect: true },
    ],
    explanation: "公開された時点で、自動の巡回に取得されている前提で動きます。履歴の削除や非公開化では回収できず、無効化が本体です。権限の絞り込みは、その後の再発防止として行います。",
    moduleNo: 22,
  },
  {
    id: "incident",
    domain: "ログ・インシデント対応",
    prompt: "本番サーバーが侵害された疑いがある。最初の対応として最も適切なものはどれか。",
    options: [
      { text: "調査しやすくするため、まず再起動してサービスを復旧させる。", isCorrect: false },
      { text: "ネットワークから隔離し、ディスク・メモリ・ログを保全しながら、手順に沿って報告する。", isCorrect: true },
      { text: "侵入に使われた脆弱性を先にパッチ適用し、その後で報告する。", isCorrect: false },
      { text: "不審なアカウントとプロセスを全て削除し、痕跡を消してから報告する。", isCorrect: false },
    ],
    explanation: "再起動や削除は、証拠（メモリ上の情報や侵入経路）を失います。隔離して保全し、早期に報告・連携するのが初動の基本です。パッチ適用は、保全の後に行います。",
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
    const p: unknown = JSON.parse(raw);
    if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
    const r = p as Record<string, unknown>;
    const total = LEVEL_QUESTIONS.length;
    const int = (v: unknown, min: number, max: number): number | null =>
      typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
    const level = int(r.level, 1, 3);
    const recommendedNo = int(r.recommendedNo, 0, 30);
    const score = int(r.score, 0, total);
    if (level === null || recommendedNo === null || score === null) return null;
    const answeredAt =
      typeof r.answeredAt === "string" && !Number.isNaN(new Date(r.answeredAt).getTime()) ? r.answeredAt : "";
    return {
      level: level as LevelId,
      score,
      total,
      weak: Array.isArray(r.weak)
        ? (r.weak.filter((w) => LEVEL_QUESTIONS.some((q) => q.id === w)) as LevelDomainId[])
        : [],
      recommendedNo,
      answeredAt,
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
