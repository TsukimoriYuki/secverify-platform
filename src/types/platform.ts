export type ViewTab = "home" | "learn" | "practice" | "event" | "mypage";
/** 演習タブ内のサブビュー */
export type PracticeSub = "lab" | "audit" | "incident" | "stages";

/** Phase 0（基礎知識）のモジュールID */
export type FoundationId = "f01" | "f02" | "f03" | "f04" | "f05";

export interface FoundationProgress {
  /** 理解度チェックに正解した */
  passed: boolean;
  /** 解答・解説を開いた（以後の正解は復習扱いで加点なし） */
  answerRevealed?: boolean;
  hintsUsed?: number;
  attempts?: number;
  /** 最初の提出で正解したか */
  firstTryCorrect?: boolean;
}

export type PlayableStageId = "0-1" | "1-2" | "2-1" | "3-1";

export interface CurriculumStageMeta {
  id: string;
  stageGroup: number;
  stageGroupLabel: string;
  levelBadge: string;
  title: string;
  cweCode: string;
  summary: string;
  targetOutcome: string;
  playable: boolean;
  points: number;
}

export interface InvoiceLineItem {
  sku: string;
  description: string;
  quantity: number;
  unitPriceJpy: number;
  subtotalJpy: number;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  tenantId: string;
  tenantName: string;
  billingContact: string;
  billingEmail: string;
  billingAddress: string;
  corporateTaxId: string;
  issuedAt: string;
  dueAt: string;
  status: "PAID" | "OPEN" | "OVERDUE";
  paymentMethod: string;
  totalJpy: number;
  internalNotes: string;
  lineItems: InvoiceLineItem[];
}

export interface HttpExchange {
  id: string;
  timestamp: string;
  method: "GET";
  url: string;
  path: string;
  invoiceIdRequested: string;
  statusCode: number;
  statusText: string;
  latencyMs: number;
  responseBytes: number;
  requestHeaders: Record<string, string>;
  responseHeaders: Record<string, string>;
  responseBody: Record<string, unknown>;
  isCrossTenantLeak: boolean;
  wasBlockedByPatch: boolean;
}

export interface DiffLine {
  type: "context" | "add" | "remove";
  lineNoOld?: number;
  lineNoNew?: number;
  content: string;
}

export interface PatchOption {
  id: "A" | "B" | "C";
  title: string;
  summary: string;
  filePath: string;
  isCorrect: boolean;
  diffLines: DiffLine[];
  reviewFeedback: string;
}

export interface StageDigestCarte {
  stageId: PlayableStageId;
  labId: string;
  cweCode: string;
  cweName: string;
  owaspRef: string;
  ogTitle: string;
  summary: string;
  impactScope: string;
  remediationRule: string;
  uniqueSeed: string;
  shareText: string;
  cursorRuleTitle: string;
  cursorRuleStack: string;
  cursorRuleMarkdown: string;
}

export interface StageProgress {
  exploited: boolean;
  patched: boolean;
  /** 修正パッチの提出回数（正解を含む） */
  patchAttempts?: number;
  /** 1回目の提出で正解したか */
  firstTryCorrect?: boolean;
  /** 開いたヒントの最大段階（0〜3） */
  hintsUsed?: number;
}

export interface StageHint {
  /** 例: 着眼点 / 調査手順 / 入力例 */
  label: string;
  body: string;
}

/** 挑戦中に見せる最小限の情報と、答え合わせ後に見せる実務対策 */
export interface StageLabGuide {
  /** 課題ブリーフ（3行以内） */
  brief: string[];
  hints: [StageHint, StageHint, StageHint];
  /** 「再現できた」と判定される状態の説明（次のステップへの案内に使う） */
  successCriteria: string;
  /** 現在の実務での対策（優先度順） */
  practiceSteps: string[];
  /** .cursor/rules/<slug>.mdc のファイル名 */
  ruleSlug: string;
  /** .mdc の globs */
  ruleGlobs: string;
}

export interface PrDiffLine {
  lineNumber: number;
  oldLineNumber?: number;
  type: "context" | "add" | "remove";
  content: string;
  isVulnerable?: boolean;
}

export interface PrAuditReasonOption {
  id: string;
  cwe: string;
  label: string;
  description: string;
  isCorrect: boolean;
  /** 誤答を選んだときに表示する「なぜ違うのか」 */
  whyWrong?: string;
}

export interface PrAuditCase {
  id: string;
  /** 正解として認める行（主たる脆弱行を含む） */
  acceptedLines?: number[];
  auditNumber: string;
  dateLabel: string;
  prNumber: string;
  prTitle: string;
  author: string;
  sourceBranch: string;
  targetBranch: string;
  filePath: string;
  hunkHeader: string;
  additions: number;
  deletions: number;
  description: string;
  vulnerableLineNumber: number;
  points: number;
  cweCode: string;
  cweShort: string;
  cweTitle: string;
  explanation: string;
  safeReplacementCode: string;
  cursorRuleTitle: string;
  cursorRuleStack: string;
  cursorRuleMarkdown: string;
  shareText: string;
  diffLines: PrDiffLine[];
  reasonOptions: PrAuditReasonOption[];
  /** 解説に差し込む図（未設定なら攻撃→防御の簡易フロー図にフォールバック） */
  diagramUrl?: string;
  /** 解説動画（未設定なら表示しない） */
  videoUrl?: string;
  /** 復習・関連づけ先の教育モジュール（study id。例: s09） */
  relatedModuleId?: string;
  /** true: 脆弱性のない安全な PR。正解は「問題なし（Approve / LGTM）」 */
  isSafe?: boolean;
  /** 複数ファイルにまたがる PR。先頭が filePath / diffLines と同じ主ファイル。未設定なら単一ファイル */
  files?: { path: string; diffLines: PrDiffLine[] }[];
}

/** マイページの Audit Log / Streak / 正答率の元になる、実際に行った操作の記録 */
export type ActivityKind = "pr-audit" | "stage" | "foundation" | "incident" | "study" | "lab";

export interface ActivityEvent {
  id: string;
  /** ISO 8601 */
  at: string;
  kind: ActivityKind;
  /** pr-audit: 監査ID / stage: ステージID / foundation: f01〜 / incident: q1〜q3 / study: s00・s08〜 / lab: patch-… / burp-… */
  refId: string;
  /** 表示用（CWE-xxx、基礎は "Phase 0"） */
  cweCode: string;
  title: string;
  result: "PASS" | "MISSED";
  /** 解答閲覧後の提出（加点なし） */
  review?: boolean;
}

export interface PrAuditState {
  selectedLine: number | null;
  /** 選んだ行が属するファイル（files の添字。未設定は 0 = 主ファイル） */
  selectedFile?: number;
  selectedReasonId: string | null;
  submitted: boolean;
  passed: boolean;
  /** 「正解と解説を見る」で答えを開いたか。開いた後の正解は復習扱い（加点なし） */
  answerRevealed?: boolean;
}

export interface NginxLogEntry {
  id: number;
  timestamp: string;
  clientIp: string;
  method: "GET" | "POST" | "HEAD" | "PUT";
  uri: string;
  protocol: string;
  status: number;
  bytesSent: number;
  referer: string;
  userAgent: string;
  upstreamTime: string;
  raw: string;
  isSuspicious?: boolean;
  tag?: "RECON" | "EXFIL" | "NORMAL";
}

export interface PacketRecord {
  no: number;
  time: string;
  source: string;
  destination: string;
  protocol: "TCP" | "HTTP" | "TLSv1.3" | "DNS";
  length: number;
  info: string;
  srcPort: number;
  dstPort: number;
  flags?: string;
  payloadPreview: string;
  isSuspicious?: boolean;
}

export interface ChallengeAnswersState {
  q1Solved: boolean;
  q2Solved: boolean;
  q3Solved: boolean;
  q1Attempts: number;
  q2Attempts: number;
  q3Attempts: number;
}

export interface CwePortfolioEntry {
  id: string;
  completedAt: string;
  exerciseId: string;
  cweCode: string;
  cweTitle: string;
  exerciseTitle: string;
  domain: string;
  summary: string;
  impactScope: string;
  remediationPattern: string;
  uniqueSeed: string;
  points: number;
  status: "VERIFIED" | "IN_PROGRESS";
  isSessionNew?: boolean;
}

export interface CursorRuleSnippet {
  id: string;
  cweCode: string;
  title: string;
  targetStack: string;
  savedAt: string;
  ruleMarkdown: string;
  isSessionNew?: boolean;
}
