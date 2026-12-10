import type { PrAuditCase } from "@/types/platform";

/**
 * PR Audit の問題本体（約 1 MB）は初期バンドルに含めず、必要になったときに取得する。
 * 一度読み込んだらメモリに保持する。
 */
let cache: Promise<PrAuditCase[]> | null = null;

export function loadPrAuditCases(): Promise<PrAuditCase[]> {
  cache ??= import("@/data/prAuditData").then((m) => m.PR_AUDIT_CASES);
  return cache;
}
