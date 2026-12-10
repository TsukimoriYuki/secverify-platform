// 意図的に脆弱な Web API（学習専用・隔離ネットワークの中だけで動かす）。
// Mission 1: 偵察・設定不備 / Mission 2: 本物の SQL インジェクション / Mission 3: SSRF
"use strict";
const http = require("node:http");
const { DatabaseSync } = require("node:sqlite");

const FLAG1 = "FLAG{recon_robots_lead_to_backup_7f3a}";
const FLAG2 = "FLAG{union_select_pulls_secret_flags_91c2}";
const PORT = Number(process.env.PORT || 8080);

// 実際の SQLite（/tmp の実ファイル）。起動のたびに作り直す。
const db = new DatabaseSync(process.env.DB_PATH || "/tmp/shop.db");
db.exec(`
  DROP TABLE IF EXISTS products;
  DROP TABLE IF EXISTS secret_flags;
  CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price INTEGER);
  CREATE TABLE secret_flags (id INTEGER PRIMARY KEY, label TEXT, flag TEXT);
  INSERT INTO products (name, price) VALUES ('USB Cable', 800), ('Mechanical Keyboard', 12800), ('Webcam', 5400), ('Laptop Stand', 3200);
  INSERT INTO secret_flags (label, flag) VALUES ('mission2', '${FLAG2}');
`);

const BACKUP = `# deploy config (leaked backup) -- 本来は公開してはいけないファイル
APP_ENV=production
DB_HOST=db.internal.example
ADMIN_NOTE=${FLAG1}
`;

function readBody(req) {
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > 8192) return req.destroy();
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", () => resolve(""));
  });
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url || "/", "http://target-web");
  const json = (code, obj) => {
    res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(obj, null, 2) + "\n");
  };
  const text = (code, body, type = "text/plain; charset=utf-8") => {
    res.writeHead(code, { "content-type": type });
    res.end(body);
  };

  if (req.method === "GET" && u.pathname === "/") {
    return text(200, "<h1>Range Shop</h1><p>GET /api/products?q=keyboard</p><p>POST /api/fetch-preview {\"url\": \"...\"}</p>\n", "text/html; charset=utf-8");
  }
  // --- Mission 1: robots.txt が「隠したいはずの場所」を教えてしまう ---
  if (req.method === "GET" && u.pathname === "/robots.txt") {
    return text(200, "User-agent: *\nDisallow: /internal-status\nDisallow: /api/\n");
  }
  if (req.method === "GET" && u.pathname === "/internal-status") {
    return json(200, { status: "ok", build: "2026.12.1", notes: "backup rotation enabled", backups: ["/backup/config.bak"] });
  }
  if (req.method === "GET" && u.pathname === "/backup/config.bak") return text(200, BACKUP);

  // --- Mission 2: 文字列連結の SQL（脆弱） ---
  if (req.method === "GET" && u.pathname === "/api/products") {
    const q = u.searchParams.get("q") ?? "";
    const sql = "SELECT id, name, price FROM products WHERE name LIKE '%" + q + "%'";
    try {
      return json(200, { items: db.prepare(sql).all() });
    } catch (e) {
      // 詳細なエラーをそのまま返す（これも脆弱性：攻撃者への手がかり）
      return json(500, { error: String(e && e.message), query: sql });
    }
  }

  // --- Mission 3: SSRF（内部ホストの遮断がない。localhost だけ形だけ拒否） ---
  if (req.method === "POST" && u.pathname === "/api/fetch-preview") {
    let target;
    try {
      target = new URL(JSON.parse((await readBody(req)) || "{}").url);
    } catch {
      return json(400, { error: "url (http/https) is required" });
    }
    if (!/^https?:$/.test(target.protocol)) return json(400, { error: "only http/https" });
    if (["localhost", "127.0.0.1"].includes(target.hostname)) return json(403, { error: "blocked host" });
    try {
      const r = await fetch(target, { signal: AbortSignal.timeout(3000), redirect: "manual" });
      const body = (await r.text()).slice(0, 2000);
      return json(200, { status: r.status, preview: body });
    } catch (e) {
      return json(502, { error: "fetch failed", detail: String(e && e.message) });
    }
  }
  return json(404, { error: "not found" });
});
server.listen(PORT, "0.0.0.0", () => console.log(`target-web listening on ${PORT}`));
