// 学習動画（Web 配信版）を、ローカルの制作ディレクトリから public/videos/v3/ へコピーする。
// 動画本体は Git に入れない（.gitignore 済み）。Cloudflare Pages は 1 ファイル 25 MiB までなので、超過は失敗にする。
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SRC = process.env.LESSON_VIDEO_SRC || "D:\\AI\\lesson_video_lab\\series_v3\\out";
const DEST = join(process.cwd(), "public", "videos", "v3");
const LIMIT = 25 * 1024 * 1024;
const IDS = [
  "00_secverify_intro", "01_sqli", "02_linux_forensics", "03_packet_analysis", "04_http_tampering",
  "05_xss", "06_csrf_cors", "07_ssrf", "08_idor_authz", "09_jwt_session",
  "10_tls_https", "11_dns_network", "12_command_injection", "13_container_isolation", "14_incident_response",
];

mkdirSync(DEST, { recursive: true });
let failed = 0;
for (const id of IDS) {
  const from = join(SRC, id, `${id}_web.mp4`);
  if (!existsSync(from)) { console.error(`✗ ${id}: 元ファイルがありません (${from})`); failed++; continue; }
  const size = statSync(from).size;
  if (size >= LIMIT) { console.error(`✗ ${id}: ${(size / 1048576).toFixed(2)} MiB は 25 MiB 以上です`); failed++; continue; }
  copyFileSync(from, join(DEST, `${id}.mp4`));
  console.log(`✓ ${id}.mp4  ${(size / 1048576).toFixed(2)} MiB`);
}
if (failed) { console.error(`\n${failed} 件失敗`); process.exit(1); }
console.log(`\n全 ${IDS.length} 本を ${DEST} にコピーしました（すべて 25 MiB 未満）。`);
