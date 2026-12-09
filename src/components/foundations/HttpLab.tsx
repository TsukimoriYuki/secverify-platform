"use client";

import React, { useMemo, useState } from "react";

type Method = "GET" | "POST" | "PUT" | "DELETE";
type Auth = "none" | "user";

const PATHS = ["/api/orders", "/api/orders/42", "/api/orders/9999", "/api/admin/users", "/api/reports/export"];

const STATUS_MEANING: Record<number, string> = {
  200: "成功です。お願いが受け付けられ、結果が返りました。",
  201: "作成に成功しました（POST で新しいデータができたとき）。",
  400: "お願いの書き方が不正です（JSON が壊れているなど）。送った側の問題です。",
  401: "あなたが誰か確認できません。ログイン（認証）が必要です。",
  403: "誰かは分かっていますが、その操作をする権限がありません。",
  404: "指定された場所にデータがありません。",
  405: "その Path では、この Method は使えません。",
  500: "サーバー側のプログラムが失敗しました。送った側のせいではありません。",
};

const STATUS_TEXT: Record<number, string> = {
  200: "OK",
  201: "Created",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  500: "Internal Server Error",
};

interface Reply {
  status: number;
  body: Record<string, unknown>;
}

function isValidJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** 学習用の疑似サーバー（実際には通信しない） */
function simulate(method: Method, path: string, auth: Auth, body: string): Reply {
  if (auth === "none") return { status: 401, body: { error: "UNAUTHENTICATED", message: "ログインが必要です" } };

  if (path === "/api/admin/users") return { status: 403, body: { error: "FORBIDDEN", message: "管理者のみ実行できます" } };
  if (path === "/api/reports/export") {
    if (method !== "GET") return { status: 405, body: { error: "METHOD_NOT_ALLOWED", allow: "GET" } };
    return { status: 500, body: { error: "INTERNAL_ERROR", message: "レポート生成中にエラーが発生しました" } };
  }
  if (path === "/api/orders/9999") return { status: 404, body: { error: "NOT_FOUND", message: "注文が見つかりません" } };

  const sendsBody = method === "POST" || method === "PUT";
  if (path === "/api/orders") {
    if (method === "GET") return { status: 200, body: { orders: [{ id: 42, item: "book", quantity: 1 }] } };
    if (method === "POST") {
      if (!isValidJson(body)) return { status: 400, body: { error: "INVALID_JSON" } };
      return { status: 201, body: { id: 43, status: "created" } };
    }
    return { status: 405, body: { error: "METHOD_NOT_ALLOWED", allow: "GET, POST" } };
  }
  // /api/orders/42
  if (method === "GET") return { status: 200, body: { id: 42, item: "book", quantity: 1 } };
  if (method === "PUT") {
    if (sendsBody && !isValidJson(body)) return { status: 400, body: { error: "INVALID_JSON" } };
    return { status: 200, body: { id: 42, status: "updated" } };
  }
  if (method === "DELETE") return { status: 403, body: { error: "FORBIDDEN", message: "一般ユーザーは注文を削除できません" } };
  return { status: 405, body: { error: "METHOD_NOT_ALLOWED", allow: "GET, PUT, DELETE" } };
}

const field =
  "h-9 px-2 rounded-md border border-slate-300 bg-[#FFFFFF] text-xs text-[#0F172A] focus:outline-none focus:border-[#2563EB]";

export function HttpLab() {
  const [method, setMethod] = useState<Method>("GET");
  const [path, setPath] = useState<string>("/api/admin/users");
  const [auth, setAuth] = useState<Auth>("none");
  const [https, setHttps] = useState<boolean>(true);
  const [body, setBody] = useState<string>('{"item":"book","quantity":1}');

  const sendsBody = method === "POST" || method === "PUT";

  const rawRequest = useMemo(() => {
    const lines = [`${method} ${path} HTTP/1.1`, "Host: shop.example.com", "Accept: application/json"];
    if (auth === "user") lines.push("Authorization: Bearer user-token-demo");
    if (sendsBody) {
      lines.push("Content-Type: application/json", `Content-Length: ${new TextEncoder().encode(body).length}`, "", body);
    }
    return lines.join("\n");
  }, [method, path, auth, body, sendsBody]);

  const reply = useMemo(() => simulate(method, path, auth, body), [method, path, auth, body]);
  const rawResponse = `HTTP/1.1 ${reply.status} ${STATUS_TEXT[reply.status]}\nContent-Type: application/json\n\n${JSON.stringify(reply.body, null, 2)}`;
  const tone = reply.status < 300 ? "text-emerald-600" : reply.status < 500 ? "text-amber-600" : "text-rose-600";

  return (
    <div className="space-y-4 text-xs">
      <p className="text-[#475569]">条件を変えると、下のリクエストと返事がすぐに変わります（学習用の疑似サーバーで、実際には通信しません）。</p>

      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-[#64748B]">Method</span>
          <select className={field} value={method} onChange={(e) => setMethod(e.target.value as Method)}>
            {(["GET", "POST", "PUT", "DELETE"] as Method[]).map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-[#64748B]">Path</span>
          <select className={`${field} font-mono`} value={path} onChange={(e) => setPath(e.target.value)}>
            {PATHS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-[#64748B]">Authorization ヘッダ</span>
          <select className={field} value={auth} onChange={(e) => setAuth(e.target.value as Auth)}>
            <option value="none">なし（未ログイン）</option>
            <option value="user">一般ユーザーのトークン</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-[#64748B]">通信</span>
          <select className={field} value={https ? "https" : "http"} onChange={(e) => setHttps(e.target.value === "https")}>
            <option value="https">HTTPS（暗号化）</option>
            <option value="http">HTTP（平文）</option>
          </select>
        </label>
      </div>

      {sendsBody ? (
        <label className="block space-y-1">
          <span className="block text-[#64748B]">JSON ボディ（壊すと 400 になります）</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            spellCheck={false}
            className="w-full p-2 rounded-md bg-[#0F172A] text-emerald-200 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#2563EB] resize-none"
          />
        </label>
      ) : (
        <p className="text-[#64748B]">GET と DELETE には、ふつうボディを付けません。</p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="space-y-1 min-w-0">
          <div className="text-[#64748B]">リクエスト（お願い）</div>
          <pre className="p-3 rounded-md bg-[#0F172A] text-slate-200 font-mono text-[11px] leading-relaxed overflow-x-auto code-scroll whitespace-pre-wrap break-all">
            {rawRequest}
          </pre>
        </div>
        <div className="space-y-1 min-w-0">
          <div className="text-[#64748B]">
            レスポンス（返事） <span className={`font-mono font-semibold ${tone}`}>{reply.status}</span>
          </div>
          <pre className="p-3 rounded-md bg-[#0F172A] text-slate-200 font-mono text-[11px] leading-relaxed overflow-x-auto code-scroll whitespace-pre-wrap break-all">
            {rawResponse}
          </pre>
        </div>
      </div>

      <p className="text-[#0F172A] leading-relaxed">
        <span className={`font-mono font-semibold ${tone}`}>{reply.status}</span> {STATUS_MEANING[reply.status]}
      </p>

      <div className="space-y-1">
        <div className="text-[#64748B]">通信の途中で盗み見ると、見える内容</div>
        <pre className="p-3 rounded-md bg-[#0F172A] font-mono text-[11px] overflow-x-auto code-scroll whitespace-pre-wrap break-all">
          {https ? (
            <span className="text-slate-400">17 03 03 01 f8 9c 4e a1 … （暗号化されていて読めません）</span>
          ) : (
            <span className="text-amber-200">{rawRequest}</span>
          )}
        </pre>
        {!https && auth === "user" && (
          <p className="text-rose-600">HTTP だと、Authorization のトークンまでそのまま見えてしまいます。</p>
        )}
      </div>
    </div>
  );
}
