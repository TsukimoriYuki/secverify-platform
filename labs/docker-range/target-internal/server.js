// 内部専用メタデータ API（ホストへポート公開しない・backend ネットワークだけ）。
// クラウドの「インスタンスメタデータ」を模した、外から見えてはいけないサービス。
"use strict";
const http = require("node:http");

const FLAG3 = "FLAG{ssrf_reaches_internal_metadata_5d8e}";
const PORT = Number(process.env.PORT || 9000);

const server = http.createServer((req, res) => {
  const path = (req.url || "/").split("?")[0];
  const send = (code, obj) => {
    res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(obj, null, 2) + "\n");
  };
  if (req.method !== "GET") return send(405, { error: "method not allowed" });
  if (path === "/") return send(200, { service: "target-internal", note: "internal only", endpoints: ["/metadata/instance", "/metadata/token"] });
  if (path === "/metadata/instance") return send(200, { instance: "i-0abc-range", role: "billing-batch", region: "lab-1" });
  if (path === "/metadata/token") return send(200, { access_token: FLAG3, role: "billing-batch", expires_in: 3600 });
  return send(404, { error: "not found" });
});
server.listen(PORT, "0.0.0.0", () => console.log(`target-internal listening on ${PORT}`));
