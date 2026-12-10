// PR Audit の行番号・構造の自動検証。`npm run verify:pr` で実行する（エラーがあれば exit 1）。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const src = fs.readFileSync(path.join(root, "src/data/prAuditData.ts"), "utf8")
  .replace(/^import .*\n/, "")
  .replace(": PrAuditCase[]", "");
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pr-audit-"));
let cases;
try {
  const tmp = path.join(tmpDir, "data.mjs");
  fs.writeFileSync(tmp, src);
  ({ PR_AUDIT_CASES: cases } = await import(pathToFileURL(tmp).href));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

const errors = [];
const err = (id, msg) => errors.push(`#${id}: ${msg}`);
const TRIVIAL = /^(\}|\)|\]|\);|\};|\],?|\}\)?;?|\}\);?|\)\)?;?|,)$/;
const COMMENT = /^(\/\/|\/\*|\*|#)/;
const TODAY = new Date().toISOString().slice(0, 10);

function badLine(line) {
  const t = (line.content ?? "").trim();
  if (t === "") return "空行";
  if (COMMENT.test(t)) return "コメント行";
  if (TRIVIAL.test(t)) return "単独の閉じ括弧・記号";
  return null;
}

const ids = new Set();
for (const c of cases) {
  if (ids.has(c.id)) err(c.id, "ID 重複");
  ids.add(c.id);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.dateLabel) || Number.isNaN(Date.parse(c.dateLabel))) err(c.id, `日付が不正: ${c.dateLabel}`);
  else if (c.dateLabel > TODAY) err(c.id, `未来日付: ${c.dateLabel}`);
  const ok = c.reasonOptions.filter((o) => o.isCorrect).length;
  if (ok !== 1) err(c.id, `正解の理由が ${ok} 件`);
  if (c.reasonOptions.length !== 4) err(c.id, `reasonOptions が ${c.reasonOptions.length} 件（4 件必須）`);
  if (c.isSafe) {
    if ((c.acceptedLines ?? []).length) err(c.id, "LGTM に acceptedLines がある");
    continue;
  }
  const accepted = c.acceptedLines ?? [c.vulnerableLineNumber];
  const target = c.files?.[0]?.diffLines ?? c.diffLines;
  if (c.files && JSON.stringify(c.files[0].diffLines) !== JSON.stringify(c.diffLines)) err(c.id, "files[0] が diffLines と不一致");
  if (!accepted.includes(c.vulnerableLineNumber)) err(c.id, `vulnerableLineNumber ${c.vulnerableLineNumber} が acceptedLines に無い`);
  for (const n of new Set([c.vulnerableLineNumber, ...accepted])) {
    const l = target.find((x) => x.lineNumber === n && x.type !== "remove");
    if (!l) { err(c.id, `行 ${n} が diffLines に存在しない`); continue; }
    const why = badLine(l);
    if (why) err(c.id, `行 ${n} が${why}: ${JSON.stringify(l.content)}`);
  }
  const flagged = target.filter((l) => l.isVulnerable).map((l) => l.lineNumber);
  if (flagged.length && !flagged.includes(c.vulnerableLineNumber)) err(c.id, `isVulnerable 行 ${flagged} と vulnerableLineNumber ${c.vulnerableLineNumber} が不一致`);
}
console.log(`PR Audit: ${cases.length} 問を検査`);
if (errors.length) {
  console.error(errors.join("\n"));
  console.error(`\n${errors.length} errors`);
  process.exit(1);
}
console.log("0 errors");
