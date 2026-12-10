import { PR_AUDIT_INDEX } from "@/data/prAuditIndex";

export type LogLevel = "DETECTED" | "PATCHED" | "BLOCKED";
export interface ThreatLine {
  id: number;
  level: LogLevel;
  text: string;
}

function target(filePath: string): string {
  const m = filePath.match(/src\/app(\/.*)\/route\.ts$/);
  if (m) return m[1];
  return filePath.replace(/^src\//, "");
}

/** prAuditData.ts の実在する問題（CWE・題名・パス）から、ログ文面の元を作る。 */
export function buildThreatTemplates(): { level: LogLevel; text: string }[] {
  const out: { level: LogLevel; text: string }[] = [];
  for (const c of PR_AUDIT_INDEX) {
    if (c.isSafe) continue; // 安全な PR（LGTM）は「検知」ログに出さない
    out.push({ level: "DETECTED", text: `${c.cweCode} ${c.cweShort} -> ${target(c.filePath)}` });
    out.push({ level: "PATCHED", text: `${c.cweCode} ${c.cweShort}` });
    out.push({ level: "BLOCKED", text: `PR ${c.prNumber} ${c.cweCode} @ L${c.vulnerableLineNumber}` });
  }
  return out;
}
