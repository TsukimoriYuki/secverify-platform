// OGP 画像（1200x630）を public/og/ に事前生成する。静的エクスポート（Cloudflare Pages）では /api/og が使えないため。
// 元の動的ルートは scripts/og-route.tsx.txt に退避してある（再生成時は src/app/api/og/route.tsx に戻して dev を起動する）。
// 使い方: npm run dev を起動した状態で `node scripts/generate-og.mjs`（既定 http://localhost:3000、第 1 引数で変更可）
import fs from "node:fs";
import path from "node:path";

const base = process.argv[2] ?? "http://localhost:3000";
const root = path.resolve(import.meta.dirname, "..");
const idx = fs.readFileSync(path.join(root, "src/data/prAuditIndex.ts"), "utf8");
const auditIds = [...idx.matchAll(/^\s{2,4}"id":\s*"([^"]+)"/gm)].map((m) => m[1]);
const stages = ["0-1", "1-2", "2-1", "3-1"];
const jobs = [
  ["home", "type=home"],
  ["incident", "type=incident"],
  ...stages.map((s) => [`stage-${s}`, `type=stage&id=${s}`]),
  ...[...new Set(auditIds)].map((a) => [`audit-${a}`, `type=audit&id=${encodeURIComponent(a)}`]),
];
const dir = path.join(root, "public/og");
fs.mkdirSync(dir, { recursive: true });
let n = 0;
for (const [name, q] of jobs) {
  const res = await fetch(`${base}/api/og?${q}`);
  if (!res.ok) throw new Error(`${q}: HTTP ${res.status}`);
  fs.writeFileSync(path.join(dir, `${name}.png`), Buffer.from(await res.arrayBuffer()));
  n++;
}
console.log(`generated ${n} images in public/og`);
