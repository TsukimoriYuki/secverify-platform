import { NginxLogEntry, PacketRecord } from "@/types/platform";

export const INCIDENT_META = {
  id: "INC-2026-089",
  title: "エッジリバースプロキシ経由の内部エクスポートAPI不正アクセス及び顧客データ持ち出し疑い",
  severity: "HIGH" as const,
  mitreAttack: "T1190",
  mitreName: "Exploit Public-Facing Application",
  affectedHost: "prod-edge-ap-01.internal (10.24.8.15)",
  detectedAt: "2026-12-09 13:47:12 JST",
  pcapFilename: "capture_user_seed_8821.pcap",
  pcapSize: "14.8 MB",
  pcapSha256: "7d9a41e8b204f61c9e8d3b21a50c4e7f91a28c6b4d1e0f3a",
  seedId: "seed_8821_f9a2",
  brief:
    "SIEMアラート [RULE-NET-408] がエッジプロキシ prod-edge-ap-01 からの異常な単発レスポンス容量（4.5MB超）を検知。直前に外部ホストからの高頻度ディレクトリ探索と内部管理系URIへのアクセスが確認されています。証拠ログとパケットキャプチャを解析し、攻撃元IP・侵害エンドポイント・流出データ種別と初動封じ込め策を特定してください。",
};

interface RawLogSeed {
  t: string;
  ip: string;
  method: "GET" | "POST" | "HEAD" | "PUT";
  uri: string;
  status: number;
  bytes: number;
  ref: string;
  ua: string;
  rt: string;
  tag: "RECON" | "EXFIL" | "NORMAL";
}

const RAW_LOG_SEEDS: RawLogSeed[] = [
  { t: "09/Dec/2026:13:41:02 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.002", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:05 +0900", ip: "203.0.113.24", method: "GET", uri: "/api/v2/projects?limit=20", status: 200, bytes: 4218, ref: "https://app.acmecorp.jp/dashboard", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "0.044", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:08 +0900", ip: "198.51.100.82", method: "GET", uri: "/assets/app.8f2a1c.js", status: 200, bytes: 128412, ref: "https://app.acmecorp.jp/", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) Safari/605.1.15", rt: "0.011", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:11 +0900", ip: "198.51.100.82", method: "GET", uri: "/api/v2/auth/session", status: 200, bytes: 512, ref: "https://app.acmecorp.jp/", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) Safari/605.1.15", rt: "0.019", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:15 +0900", ip: "203.0.113.109", method: "POST", uri: "/api/v2/auth/login", status: 200, bytes: 742, ref: "https://app.acmecorp.jp/login", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/131.0.0.0", rt: "0.128", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:19 +0900", ip: "192.0.2.41", method: "GET", uri: "/api/v2/notifications?unread=true", status: 200, bytes: 1140, ref: "https://app.acmecorp.jp/dashboard", ua: "Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0", rt: "0.029", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:24 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.001", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:29 +0900", ip: "203.0.113.24", method: "GET", uri: "/api/v2/invoices/1042", status: 200, bytes: 2894, ref: "https://app.acmecorp.jp/billing", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "0.036", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:34 +0900", ip: "198.51.100.14", method: "GET", uri: "/favicon.ico", status: 304, bytes: 0, ref: "https://app.acmecorp.jp/", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "0.003", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:41 +0900", ip: "185.220.101.47", method: "GET", uri: "/robots.txt", status: 200, bytes: 142, ref: "-", ua: "Mozilla/5.0 (compatible; Nuclei/3.3.2)", rt: "0.004", tag: "RECON" },
  { t: "09/Dec/2026:13:41:42 +0900", ip: "185.220.101.47", method: "GET", uri: "/.env", status: 404, bytes: 162, ref: "-", ua: "Mozilla/5.0 (compatible; Nuclei/3.3.2)", rt: "0.003", tag: "RECON" },
  { t: "09/Dec/2026:13:41:42 +0900", ip: "185.220.101.47", method: "GET", uri: "/.git/config", status: 403, bytes: 194, ref: "-", ua: "Mozilla/5.0 (compatible; Nuclei/3.3.2)", rt: "0.002", tag: "RECON" },
  { t: "09/Dec/2026:13:41:43 +0900", ip: "185.220.101.47", method: "GET", uri: "/wp-login.php", status: 404, bytes: 162, ref: "-", ua: "Mozilla/5.0 (compatible; Nuclei/3.3.2)", rt: "0.003", tag: "RECON" },
  { t: "09/Dec/2026:13:41:45 +0900", ip: "203.0.113.109", method: "GET", uri: "/api/v2/projects/prj_901/members", status: 200, bytes: 3420, ref: "https://app.acmecorp.jp/projects/prj_901", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/131.0.0.0", rt: "0.048", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:47 +0900", ip: "185.220.101.47", method: "GET", uri: "/actuator/env", status: 404, bytes: 162, ref: "-", ua: "Mozilla/5.0 (compatible; Nuclei/3.3.2)", rt: "0.004", tag: "RECON" },
  { t: "09/Dec/2026:13:41:48 +0900", ip: "185.220.101.47", method: "GET", uri: "/api/v1/swagger.json", status: 404, bytes: 162, ref: "-", ua: "Mozilla/5.0 (compatible; Nuclei/3.3.2)", rt: "0.005", tag: "RECON" },
  { t: "09/Dec/2026:13:41:52 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.002", tag: "NORMAL" },
  { t: "09/Dec/2026:13:41:55 +0900", ip: "198.51.100.82", method: "POST", uri: "/api/v2/telemetry/events", status: 204, bytes: 0, ref: "https://app.acmecorp.jp/dashboard", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) Safari/605.1.15", rt: "0.015", tag: "NORMAL" },
  { t: "09/Dec/2026:13:42:03 +0900", ip: "185.220.101.47", method: "GET", uri: "/admin/metrics", status: 403, bytes: 194, ref: "-", ua: "python-requests/2.31.0", rt: "0.004", tag: "RECON" },
  { t: "09/Dec/2026:13:42:04 +0900", ip: "185.220.101.47", method: "GET", uri: "/internal/health", status: 403, bytes: 194, ref: "-", ua: "python-requests/2.31.0", rt: "0.003", tag: "RECON" },
  { t: "09/Dec/2026:13:42:06 +0900", ip: "203.0.113.55", method: "GET", uri: "/api/v2/status", status: 200, bytes: 320, ref: "-", ua: "Datadog/Synthetics (ap-northeast-1)", rt: "0.012", tag: "NORMAL" },
  { t: "09/Dec/2026:13:42:09 +0900", ip: "192.0.2.88", method: "POST", uri: "/api/v2/auth/login", status: 401, bytes: 118, ref: "https://app.acmecorp.jp/login", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Mobile/15E148", rt: "0.089", tag: "NORMAL" },
  { t: "09/Dec/2026:13:42:14 +0900", ip: "192.0.2.88", method: "POST", uri: "/api/v2/auth/login", status: 200, bytes: 740, ref: "https://app.acmecorp.jp/login", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Mobile/15E148", rt: "0.132", tag: "NORMAL" },
  { t: "09/Dec/2026:13:42:18 +0900", ip: "185.220.101.47", method: "GET", uri: "/internal/v1/users", status: 403, bytes: 194, ref: "-", ua: "python-requests/2.31.0", rt: "0.005", tag: "RECON" },
  { t: "09/Dec/2026:13:42:21 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.001", tag: "NORMAL" },
  { t: "09/Dec/2026:13:42:25 +0900", ip: "203.0.113.24", method: "PUT", uri: "/api/v2/projects/prj_440/settings", status: 200, bytes: 618, ref: "https://app.acmecorp.jp/projects/prj_440/settings", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "0.067", tag: "NORMAL" },
  { t: "09/Dec/2026:13:42:31 +0900", ip: "185.220.101.47", method: "GET", uri: "/internal/v2/debug/routes", status: 404, bytes: 162, ref: "-", ua: "python-requests/2.31.0", rt: "0.007", tag: "RECON" },
  { t: "09/Dec/2026:13:42:34 +0900", ip: "185.220.101.47", method: "GET", uri: "/internal/v2/export/logs", status: 401, bytes: 109, ref: "-", ua: "python-requests/2.31.0", rt: "0.011", tag: "RECON" },
  { t: "09/Dec/2026:13:42:38 +0900", ip: "198.51.100.203", method: "GET", uri: "/assets/styles.4b90e.css", status: 200, bytes: 44120, ref: "https://app.acmecorp.jp/reports", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "0.009", tag: "NORMAL" },
  { t: "09/Dec/2026:13:42:42 +0900", ip: "198.51.100.203", method: "GET", uri: "/api/v2/reports/monthly?month=2026-11", status: 200, bytes: 18420, ref: "https://app.acmecorp.jp/reports", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "0.142", tag: "NORMAL" },
  { t: "09/Dec/2026:13:42:49 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.002", tag: "NORMAL" },
  { t: "09/Dec/2026:13:42:56 +0900", ip: "185.220.101.47", method: "HEAD", uri: "/internal/v2/export/customer-pii", status: 200, bytes: 0, ref: "-", ua: "python-requests/2.31.0", rt: "0.038", tag: "EXFIL" },
  { t: "09/Dec/2026:13:43:01 +0900", ip: "203.0.113.109", method: "GET", uri: "/api/v2/audit/recent?limit=10", status: 200, bytes: 3910, ref: "https://app.acmecorp.jp/audit", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/131.0.0.0", rt: "0.052", tag: "NORMAL" },
  { t: "09/Dec/2026:13:43:04 +0900", ip: "185.220.101.47", method: "GET", uri: "/internal/v2/export/customer-pii?format=csv&all=true", status: 200, bytes: 4829104, ref: "-", ua: "python-requests/2.31.0", rt: "1.842", tag: "EXFIL" },
  { t: "09/Dec/2026:13:43:11 +0900", ip: "192.0.2.41", method: "GET", uri: "/api/v2/projects?limit=20", status: 200, bytes: 4218, ref: "https://app.acmecorp.jp/dashboard", ua: "Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0", rt: "0.039", tag: "NORMAL" },
  { t: "09/Dec/2026:13:43:18 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.002", tag: "NORMAL" },
  { t: "09/Dec/2026:13:43:22 +0900", ip: "185.220.101.47", method: "GET", uri: "/internal/v2/export/customer-pii?format=csv&offset=25000", status: 200, bytes: 2140928, ref: "-", ua: "python-requests/2.31.0", rt: "0.974", tag: "EXFIL" },
  { t: "09/Dec/2026:13:43:27 +0900", ip: "203.0.113.55", method: "GET", uri: "/api/v2/status", status: 200, bytes: 320, ref: "-", ua: "Datadog/Synthetics (ap-northeast-1)", rt: "0.011", tag: "NORMAL" },
  { t: "09/Dec/2026:13:43:35 +0900", ip: "198.51.100.82", method: "GET", uri: "/api/v2/users/me", status: 200, bytes: 892, ref: "https://app.acmecorp.jp/settings", ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) Safari/605.1.15", rt: "0.022", tag: "NORMAL" },
  { t: "09/Dec/2026:13:43:41 +0900", ip: "203.0.113.24", method: "POST", uri: "/api/v2/webhooks/test", status: 502, bytes: 312, ref: "https://app.acmecorp.jp/integrations", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "2.004", tag: "NORMAL" },
  { t: "09/Dec/2026:13:43:48 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.002", tag: "NORMAL" },
  { t: "09/Dec/2026:13:43:54 +0900", ip: "185.220.101.47", method: "GET", uri: "/internal/v2/export/billing-keys", status: 404, bytes: 162, ref: "-", ua: "python-requests/2.31.0", rt: "0.006", tag: "RECON" },
  { t: "09/Dec/2026:13:44:02 +0900", ip: "198.51.100.14", method: "GET", uri: "/api/v2/projects?limit=20", status: 200, bytes: 4192, ref: "https://app.acmecorp.jp/dashboard", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "0.041", tag: "NORMAL" },
  { t: "09/Dec/2026:13:44:09 +0900", ip: "192.0.2.88", method: "GET", uri: "/api/v2/notifications?unread=true", status: 200, bytes: 980, ref: "https://app.acmecorp.jp/", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Mobile/15E148", rt: "0.025", tag: "NORMAL" },
  { t: "09/Dec/2026:13:44:16 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.001", tag: "NORMAL" },
  { t: "09/Dec/2026:13:44:23 +0900", ip: "203.0.113.109", method: "POST", uri: "/api/v2/telemetry/events", status: 204, bytes: 0, ref: "https://app.acmecorp.jp/audit", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/131.0.0.0", rt: "0.014", tag: "NORMAL" },
  { t: "09/Dec/2026:13:44:31 +0900", ip: "198.51.100.203", method: "GET", uri: "/api/v2/invoices?page=1", status: 200, bytes: 6412, ref: "https://app.acmecorp.jp/billing", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "0.055", tag: "NORMAL" },
  { t: "09/Dec/2026:13:44:40 +0900", ip: "203.0.113.55", method: "GET", uri: "/api/v2/status", status: 200, bytes: 320, ref: "-", ua: "Datadog/Synthetics (ap-northeast-1)", rt: "0.010", tag: "NORMAL" },
  { t: "09/Dec/2026:13:44:46 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.002", tag: "NORMAL" },
  { t: "09/Dec/2026:13:44:52 +0900", ip: "192.0.2.41", method: "GET", uri: "/api/v2/projects/prj_901/activity", status: 200, bytes: 5110, ref: "https://app.acmecorp.jp/projects/prj_901", ua: "Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0", rt: "0.049", tag: "NORMAL" },
  { t: "09/Dec/2026:13:45:05 +0900", ip: "203.0.113.24", method: "GET", uri: "/api/v2/auth/session", status: 200, bytes: 512, ref: "https://app.acmecorp.jp/dashboard", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0", rt: "0.018", tag: "NORMAL" },
  { t: "09/Dec/2026:13:45:16 +0900", ip: "10.24.0.4", method: "GET", uri: "/healthz", status: 200, bytes: 18, ref: "-", ua: "ELB-HealthChecker/2.0", rt: "0.002", tag: "NORMAL" },
];

export const NGINX_ACCESS_LOGS: NginxLogEntry[] = RAW_LOG_SEEDS.map((entry, idx) => ({
  id: idx + 1,
  timestamp: entry.t,
  clientIp: entry.ip,
  method: entry.method,
  uri: entry.uri,
  protocol: "HTTP/1.1",
  status: entry.status,
  bytesSent: entry.bytes,
  referer: entry.ref,
  userAgent: entry.ua,
  upstreamTime: entry.rt,
  isSuspicious: entry.tag !== "NORMAL",
  tag: entry.tag,
  raw: `${entry.ip} - - [${entry.t}] "${entry.method} ${entry.uri} HTTP/1.1" ${entry.status} ${entry.bytes} "${entry.ref}" "${entry.ua}" rt=${entry.rt}`,
}));

export const PCAP_PACKETS: PacketRecord[] = [
  {
    no: 1,
    time: "0.000000",
    source: "203.0.113.24",
    destination: "10.24.8.15",
    protocol: "TLSv1.3",
    length: 517,
    srcPort: 54120,
    dstPort: 443,
    info: "Application Data (GET /api/v2/projects)",
    payloadPreview: "17 03 03 01 f8 ... [Encrypted TLS 1.3 Application Data - Normal Client Session]",
  },
  {
    no: 2,
    time: "0.044210",
    source: "10.24.8.15",
    destination: "203.0.113.24",
    protocol: "TLSv1.3",
    length: 1460,
    srcPort: 443,
    dstPort: 54120,
    info: "Application Data (200 OK JSON)",
    payloadPreview: "17 03 03 05 90 ... [Encrypted TLS 1.3 Response]",
  },
  {
    no: 3,
    time: "39.104812",
    source: "185.220.101.47",
    destination: "10.24.8.15",
    protocol: "TCP",
    length: 74,
    srcPort: 49812,
    dstPort: 80,
    flags: "SYN",
    info: "49812 -> 80 [SYN] Seq=0 Win=64240 Len=0 MSS=1460",
    payloadPreview: "TCP Handshake SYN from external host 185.220.101.47 to prod-edge-ap-01:80",
    isSuspicious: true,
  },
  {
    no: 4,
    time: "39.105091",
    source: "10.24.8.15",
    destination: "185.220.101.47",
    protocol: "TCP",
    length: 74,
    srcPort: 80,
    dstPort: 49812,
    flags: "SYN, ACK",
    info: "80 -> 49812 [SYN, ACK] Seq=0 Ack=1 Win=65160 Len=0",
    payloadPreview: "TCP Handshake SYN-ACK",
  },
  {
    no: 5,
    time: "39.182301",
    source: "185.220.101.47",
    destination: "10.24.8.15",
    protocol: "HTTP",
    length: 214,
    srcPort: 49812,
    dstPort: 80,
    info: "GET /.env HTTP/1.1",
    payloadPreview:
      "GET /.env HTTP/1.1\r\nHost: api.acmecorp.jp\r\nUser-Agent: Mozilla/5.0 (compatible; Nuclei/3.3.2)\r\nAccept: */*\r\nConnection: keep-alive",
    isSuspicious: true,
  },
  {
    no: 6,
    time: "39.185904",
    source: "10.24.8.15",
    destination: "185.220.101.47",
    protocol: "HTTP",
    length: 348,
    srcPort: 80,
    dstPort: 49812,
    info: "HTTP/1.1 404 Not Found (text/html)",
    payloadPreview: "HTTP/1.1 404 Not Found\r\nServer: nginx/1.25.4\r\nContent-Length: 162",
  },
  {
    no: 7,
    time: "61.402190",
    source: "185.220.101.47",
    destination: "10.24.8.15",
    protocol: "HTTP",
    length: 248,
    srcPort: 49844,
    dstPort: 80,
    info: "GET /internal/health HTTP/1.1",
    payloadPreview:
      "GET /internal/health HTTP/1.1\r\nHost: api.acmecorp.jp\r\nUser-Agent: python-requests/2.31.0\r\nAccept: */*",
    isSuspicious: true,
  },
  {
    no: 8,
    time: "61.406011",
    source: "10.24.8.15",
    destination: "185.220.101.47",
    protocol: "HTTP",
    length: 360,
    srcPort: 80,
    dstPort: 49844,
    info: "HTTP/1.1 403 Forbidden (IP allowlist blocked)",
    payloadPreview:
      "HTTP/1.1 403 Forbidden\r\nServer: nginx/1.25.4\r\nX-Deny-Reason: internal-cidr-only\r\nContent-Length: 194",
  },
  {
    no: 9,
    time: "114.021800",
    source: "185.220.101.47",
    destination: "10.24.8.15",
    protocol: "HTTP",
    length: 298,
    srcPort: 49902,
    dstPort: 80,
    info: "HEAD /internal/v2/export/customer-pii HTTP/1.1",
    payloadPreview:
      "HEAD /internal/v2/export/customer-pii HTTP/1.1\r\nHost: api.acmecorp.jp\r\nUser-Agent: python-requests/2.31.0\r\nX-Forwarded-For: 127.0.0.1\r\nX-Real-IP: 127.0.0.1",
    isSuspicious: true,
  },
  {
    no: 10,
    time: "114.060412",
    source: "10.24.8.15",
    destination: "185.220.101.47",
    protocol: "HTTP",
    length: 286,
    srcPort: 80,
    dstPort: 49902,
    info: "HTTP/1.1 200 OK (text/csv; Content-Length: 4829104)",
    payloadPreview:
      "HTTP/1.1 200 OK\r\nContent-Type: text/csv; charset=utf-8\r\nContent-Disposition: attachment; filename=\"customers_full_20261209.csv\"\r\nContent-Length: 4829104",
    isSuspicious: true,
  },
  {
    no: 11,
    time: "122.108441",
    source: "185.220.101.47",
    destination: "10.24.8.15",
    protocol: "HTTP",
    length: 318,
    srcPort: 49902,
    dstPort: 80,
    info: "GET /internal/v2/export/customer-pii?format=csv&all=true HTTP/1.1",
    payloadPreview:
      "GET /internal/v2/export/customer-pii?format=csv&all=true HTTP/1.1\r\nHost: api.acmecorp.jp\r\nUser-Agent: python-requests/2.31.0\r\nX-Forwarded-For: 127.0.0.1\r\nAccept-Encoding: identity",
    isSuspicious: true,
  },
  {
    no: 12,
    time: "123.950220",
    source: "10.24.8.15",
    destination: "185.220.101.47",
    protocol: "HTTP",
    length: 1514,
    srcPort: 80,
    dstPort: 49902,
    info: "HTTP/1.1 200 OK (text/csv) [Segment 1/3318 - 4,829,104 bytes total]",
    payloadPreview:
      "HTTP/1.1 200 OK\r\nContent-Type: text/csv; charset=utf-8\r\nContent-Length: 4829104\r\n\r\ncustomer_id,full_name,email,phone,billing_address,corporate_tax_id\nCUS-10001,山田 太郎,t.yamada@example.co.jp,03-5555-0101,\"東京都港区六本木1-2-3\",T1010401081111\nCUS-10002,鈴木 花子,h.suzuki@example.jp,06-5555-0192,\"大阪府大阪市北区梅田2-4-9\",T2120001129944\n...",
    isSuspicious: true,
  },
  {
    no: 13,
    time: "140.219044",
    source: "185.220.101.47",
    destination: "10.24.8.15",
    protocol: "HTTP",
    length: 325,
    srcPort: 49918,
    dstPort: 80,
    info: "GET /internal/v2/export/customer-pii?format=csv&offset=25000 HTTP/1.1",
    payloadPreview:
      "GET /internal/v2/export/customer-pii?format=csv&offset=25000 HTTP/1.1\r\nHost: api.acmecorp.jp\r\nUser-Agent: python-requests/2.31.0\r\nX-Forwarded-For: 127.0.0.1",
    isSuspicious: true,
  },
  {
    no: 14,
    time: "141.193105",
    source: "10.24.8.15",
    destination: "185.220.101.47",
    protocol: "HTTP",
    length: 1514,
    srcPort: 80,
    dstPort: 49918,
    info: "HTTP/1.1 200 OK (text/csv) [Segment 1/1472 - 2,140,928 bytes total]",
    payloadPreview:
      "HTTP/1.1 200 OK\r\nContent-Type: text/csv; charset=utf-8\r\nContent-Length: 2140928\r\n\r\nCUS-25001,佐藤 健司,k.sato@corp-sample.jp,052-555-0148,\"愛知県名古屋市中区栄3-1-1\",T5180001092211\n...",
    isSuspicious: true,
  },
];

export const Q3_DATA_TYPE_OPTIONS = [
  {
    id: "customer_pii_csv",
    label: "顧客PIIデータ（氏名・メールアドレス・電話番号・住所・法人番号のCSV一括エクスポート）",
  },
  {
    id: "nginx_tls_key",
    label: "Nginx設定ファイルおよびTLSサーバー秘密鍵（/etc/nginx/ssl/privkey.pem）",
  },
  {
    id: "app_metrics",
    label: "アプリケーション稼働メトリクスおよびヘルスチェック応答ログ",
  },
  {
    id: "admin_hashes",
    label: "管理者アカウントの bcrypt パスワードハッシュおよびMFAシード",
  },
];

export const Q3_CONTAINMENT_OPTIONS = [
  {
    id: "block_ip_and_route",
    label: "エッジWAF/Nginxで攻撃元IP（185.220.101.47）を遮断し、/internal/* の外部経路および X-Forwarded-For 信頼設定を即時無効化",
  },
  {
    id: "restart_nginx",
    label: "Nginxプロセスを即時再起動してメモリ上のアクセスキャッシュのみをクリア",
  },
  {
    id: "reset_all_passwords",
    label: "全顧客アカウントのログインパスワードのみを一括強制リセット",
  },
  {
    id: "delete_dns",
    label: "本番ドメインのAレコードを削除して全サービスを即時停止",
  },
];

export const CHALLENGE_ANSWERS = {
  q1Ip: "185.220.101.47",
  q2Endpoints: [
    "/internal/v2/export/customer-pii",
    "/internal/v2/export/customer-pii?format=csv&all=true",
    "/internal/v2/export/customer-pii?format=csv&offset=25000",
  ],
  q3DataType: "customer_pii_csv",
  q3Containment: "block_ip_and_route",
  points: {
    q1: 120,
    q2: 150,
    q3: 180,
  },
};

/**
 * Generates a minimal valid libpcap (.pcap) binary file containing a synthetic
 * Ethernet/IPv4/TCP/HTTP packet with the exact incident evidence payload so
 * Wireshark / tshark can actually open the downloaded mock artifact.
 */
export function buildMockPcapBlob(): Blob {
  const httpPayloadStr =
    "GET /internal/v2/export/customer-pii?format=csv&all=true HTTP/1.1\r\n" +
    "Host: api.acmecorp.jp\r\n" +
    "User-Agent: python-requests/2.31.0\r\n" +
    "X-Forwarded-For: 127.0.0.1\r\n" +
    "X-SecVerify-Seed: user_seed_8821\r\n\r\n";

  const payloadBytes = new TextEncoder().encode(httpPayloadStr);

  // Ethernet (14) + IPv4 (20) + TCP (20) + HTTP payload
  const ethLen = 14;
  const ipLen = 20;
  const tcpLen = 20;
  const frameLen = ethLen + ipLen + tcpLen + payloadBytes.length;

  const totalLen = 24 + 16 + frameLen;
  const buffer = new ArrayBuffer(totalLen);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // PCAP Global Header (24 bytes, little-endian)
  view.setUint32(0, 0xa1b2c3d4, true); // magic number
  view.setUint16(4, 2, true); // major version
  view.setUint16(6, 4, true); // minor version
  view.setInt32(8, 0, true); // thiszone
  view.setUint32(12, 0, true); // sigfigs
  view.setUint32(16, 65535, true); // snaplen
  view.setUint32(20, 1, true); // network (LINKTYPE_ETHERNET)

  // Packet Record Header (16 bytes)
  const tsSec = 1765255384; // 2026-12-09 13:43:04 JST
  view.setUint32(24, tsSec, true);
  view.setUint32(28, 108441, true);
  view.setUint32(32, frameLen, true);
  view.setUint32(36, frameLen, true);

  let offset = 40;
  // Ethernet Header (14 bytes)
  bytes.set([0x02, 0x42, 0x0a, 0x18, 0x08, 0x0f], offset); // dst MAC
  bytes.set([0x00, 0x16, 0x3e, 0x88, 0x21, 0x47], offset + 6); // src MAC
  view.setUint16(offset + 12, 0x0800, false); // IPv4
  offset += 14;

  // IPv4 Header (20 bytes)
  bytes[offset] = 0x45; // Version 4, IHL 5
  bytes[offset + 1] = 0x00;
  view.setUint16(offset + 2, ipLen + tcpLen + payloadBytes.length, false);
  view.setUint16(offset + 4, 0x8821, false);
  view.setUint16(offset + 6, 0x4000, false); // DF
  bytes[offset + 8] = 52; // TTL
  bytes[offset + 9] = 6; // TCP
  view.setUint16(offset + 10, 0, false);
  bytes.set([185, 220, 101, 47], offset + 12); // Src IP: 185.220.101.47
  bytes.set([10, 24, 8, 15], offset + 16); // Dst IP: 10.24.8.15
  offset += 20;

  // TCP Header (20 bytes)
  view.setUint16(offset, 49902, false); // Src port
  view.setUint16(offset + 2, 80, false); // Dst port
  view.setUint32(offset + 4, 1, false); // Seq
  view.setUint32(offset + 8, 1, false); // Ack
  bytes[offset + 12] = 0x50; // Data offset 5 words
  bytes[offset + 13] = 0x18; // PSH, ACK
  view.setUint16(offset + 14, 64240, false);
  view.setUint16(offset + 16, 0, false);
  view.setUint16(offset + 18, 0, false);
  offset += 20;

  // HTTP Payload
  bytes.set(payloadBytes, offset);

  return new Blob([buffer], { type: "application/vnd.tcpdump.pcap" });
}

export function buildCsirtReportMarkdown(elapsedFormatted: string): string {
  return `# CSIRT インシデント調査報告書 (${INCIDENT_META.id})

- **案件ID**: \`${INCIDENT_META.id}\`
- **重要度**: \`HIGH\` (MITRE ATT&CK: \`${INCIDENT_META.mitreAttack}\` — ${INCIDENT_META.mitreName})
- **対象ホスト**: \`${INCIDENT_META.affectedHost}\`
- **検知日時**: ${INCIDENT_META.detectedAt}
- **トリアージ所要時間**: \`${elapsedFormatted}\`
- **証跡アーティファクト**: \`${INCIDENT_META.pcapFilename}\` (Seed: \`${INCIDENT_META.seedId}\`)

---

## 1. 事象の概要
SIEMアラート [RULE-NET-408] により、エッジリバースプロキシ \`prod-edge-ap-01\` から外部IP \`185.220.101.47\` 宛の異常な大容量HTTPレスポンス（4.83 MB / 2.14 MB）を検知。NginxアクセスログおよびPCAPパケット解析の結果、自動スキャナ（Nuclei）による偵察の後、\`python-requests/2.31.0\` を用いた内部エクスポートAPIへの不正アクセスおよび顧客データの持ち出しが発生していたことを確認した。

## 2. 影響範囲
- **侵害エンドポイント**: \`/internal/v2/export/customer-pii\`
- **流出データ種別**: 顧客PIIデータ（\`customer_id\`, \`full_name\`, \`email\`, \`phone\`, \`billing_address\`, \`corporate_tax_id\`）のCSV一括エクスポート
- **推定流出容量**: 合計 6,970,032 bytes（約 6.65 MB、2回の分割GETリクエストにより25,000件超のレコードが外部送信された可能性が高い）

## 3. 根本原因
1. 本来社内ネットワーク限定であるべき \`/internal/*\` ルートがエッジリバースプロキシ経由で外部到達可能な構成になっていた。
2. 内部API側のIP許可リスト検証が、クライアントから任意に偽装可能な \`X-Forwarded-For: 127.0.0.1\` / \`X-Real-IP: 127.0.0.1\` ヘッダを無検証で信頼していたため、アクセス制御がバイパスされた（CWE-284 / CWE-348）。

## 4. 実施した応急処置（初動封じ込め）
1. エッジWAFおよびNginxにて攻撃元IP \`185.220.101.47\` からの通信を即時遮断。
2. エッジリバースプロキシ上で \`/internal/*\` への外部公開ルーティングを即時無効化（HTTP 403/404固定）。
3. 信頼できるロードバランサ以外の \`X-Forwarded-For\` / \`X-Real-IP\` 上書きを禁止する設定へ緊急切り替え。
4. 証跡保全のため対象期間のアクセスログおよび \`${INCIDENT_META.pcapFilename}\` のSHA-256ハッシュを取得・保管。

## 5. 再発防止策
1. **ネットワーク分離**: 内部管理・エクスポートAPIをインターネット公開エッジから物理・論理分離し、VPN/Zero-Trust境界内からのみ到達可能にする。
2. **認証・認可の多層化**: IP制限のみに依存せず、内部APIに対してもmTLSまたは短命JWTによるサービス間認証を必須化する。
3. **監視・検知強化**: \`/internal/*\` への外部アクセス試行および1MB超の一括エクスポート通信に対するリアルタイム遮断・SOC即時通知ルールをSIEM/WAFへ追加する。
4. **法令・顧客対応**: 流出レコード件数の確定後、法務・個人情報保護管理責任者と連携し、監督官庁（個人情報保護委員会）への速報および影響顧客への通知手続きを実施する。
`;
}

