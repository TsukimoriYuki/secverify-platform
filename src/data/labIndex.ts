// 実戦ラボの ID 索引（軽量）。巨大な演習データ本体を初期バンドルに含めずに、総数を動的に参照するために使う。
// miniBurpData / patchSandboxData の ID と一致していることは、scripts/verify-labs.mjs で検証する。
export const BURP_INDEX: readonly string[] = ["idor", "jwt", "race", "orders", "csrf", "massassign", "path", "ssrf"];

export const PATCH_INDEX: readonly string[] = [
  "p1-open-redirect",
  "p2-path-traversal",
  "p3-xss-link",
  "p4-bola-mass-assignment",
  "p5-prototype-pollution",
  "p6-redirect-fallback",
  "p7-command-injection",
  "p8-public-file-path",
  "p9-ssrf-url",
  "p10-mass-assignment-pick",
  "p11-set-by-path",
  "p12-ai-tool-guardrail",
];

/** インシデント調査のケース ID（Case 03 は既存の卒業試験） */
export const INCIDENT_CASE_INDEX: readonly string[] = ["case01-ato", "case02-key-leak", "case03-capstone"];

/** イベント（運営チャレンジ）の ID 索引。新しい順。バッジ数の満点換算に使う（EVENT_CHALLENGES と一致することは verify-labs で検証） */
export const EVENT_INDEX: readonly string[] = ["event-r8", "event-r7", "event-r6", "event-r5", "event-r4", "event-r3", "event-r2", "event-r1"];
