export type ViewTab = "learn" | "pr-audit" | "portfolio";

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
}

export interface PrAuditCase {
  id: string;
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
}

export interface PrAuditState {
  selectedLine: number | null;
  selectedReasonId: string | null;
  submitted: boolean;
  passed: boolean;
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
