import type { BurpMode, HttpRequest, HttpResponse } from "@/lib/miniBurpEngine";
import { BURP_EXT } from "@/data/miniBurpData2";

/**
 * ブラウザ内ミニ Burp の 3 シナリオ（Attack First, Patch Second）。
 * すべて擬似サーバー（Blob Worker）上で動き、外部への通信は発生しない。
 * ハンドラのコードには、バッククォートと ${ を使わない（String.raw で埋め込むため）。
 */

export type BurpScenarioId = "idor" | "jwt" | "race" | "orders" | "csrf" | "massassign" | "path" | "ssrf";

export type BurpLevel = "入門" | "実戦" | "上級";

/** 左ペイン（擬似ターゲットアプリ）の汎用表示。専用の見た目を持たないシナリオが使う */
export interface BurpTargetView {
  who: string;
  tone: "idle" | "danger" | "ok";
  headline: string;
  lines: string[];
}

export interface BurpProbe {
  id: string;
  kind: "attack" | "normal";
  label: string;
  requests: HttpRequest[];
  mode: BurpMode;
  /** 判定。attack は true=Blocked、normal は true=Pass */
  verdict: (res: HttpResponse[], state: Record<string, unknown>) => boolean;
}

export interface BurpScenario {
  id: BurpScenarioId;
  no: number;
  title: string;
  short: string;
  cwe: string;
  relatedModuleId: string;
  /** 難易度ラベル */
  level: BurpLevel;
  /** 関連する PR 監査の問題 ID（実在するもののみ） */
  relatedAuditIds: string[];
  /** 💥 何が起きる？ / 🔍 なんで起きる？ / 🛡️ どう防ぐ？ */
  explain: { what: string; why: string; how: string };
  /** 汎用の擬似ターゲット表示（省略時は専用レイアウト） */
  targetView?: (view: { db: Record<string, unknown>; responses: HttpResponse[] }) => BurpTargetView;
  briefing: string;
  goal: string;
  attackHints: string[];
  initialState: Record<string, unknown>;
  initialRequest: HttpRequest;
  /** Send x5 (Race) を出すか */
  race: boolean;
  vulnerableCode: string;
  /** Step 1 の成功判定（true なら EXPLOIT CONFIRMED） */
  isExploit: (res: HttpResponse[], state: Record<string, unknown>, mode: BurpMode) => boolean;
  /** Step 2 で「あなたの攻撃」を再送したときの判定（true=ブロックできた） */
  isBlocked: (res: HttpResponse[], state: Record<string, unknown>, mode: BurpMode) => boolean;
  exploitTitle: string;
  exploitWhy: string;
  /** Step 2 の固定プローブ（攻撃のバリエーションと正常系） */
  probes: BurpProbe[];
  patchHints: [string, string, string];
  solution: string;
  patchExplain: string;
}

const j = (r: HttpResponse): Record<string, unknown> | undefined => {
  try {
    const v: unknown = JSON.parse(r.body);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
};

const ALICE_COOKIE = { cookie: "session=sess_alice" };
const get = (path: string, headers: Record<string, string> = ALICE_COOKIE): HttpRequest => ({ method: "GET", path, headers, body: "" });

/* ------------------------------ 1. IDOR ------------------------------ */

const IDOR_STATE = {
  sessions: { sess_alice: { userId: "alice", tenantId: "t-acme", email: "alice@acme.example" } },
  invoices: {
    "1040": { id: 1040, tenantId: "t-acme", ownerId: "alice", customer: "Acme 本社", amount: 128000, note: "5 月分の保守費用" },
    "1041": { id: 1041, tenantId: "t-globex", ownerId: "gina", customer: "Globex 社（機密）", amount: 9800000, note: "未公表の買収に関する顧問料。社外秘" },
    "1042": { id: 1042, tenantId: "t-acme", ownerId: "alice", customer: "Acme 大阪支社", amount: 64000, note: "6 月分の保守費用" },
    "1043": { id: 1043, tenantId: "t-initech", ownerId: "ivan", customer: "Initech 社", amount: 450000, note: "ライセンス更新" },
    "1044": { id: 1044, tenantId: "t-acme", ownerId: "bob", customer: "Acme 名古屋支社", amount: 22000, note: "備品" },
  },
};

const IDOR: BurpScenario = {
  id: "idor",
  no: 1,
  title: "IDOR：他社の請求書を盗み見る",
  short: "IDOR",
  level: "入門",
  relatedAuditIds: ["110", "053"],
  explain: {
    what: "ログインしているだけの利用者が、URL の請求書番号を書き換えるだけで、他社の請求書（金額・取引先・社外秘のメモ）を読めます。",
    why: "サーバーが「ログイン済みか」だけを確認し、「そのデータを見てよい人か」を確認していないためです。ID が連番で推測しやすいことも手伝います。",
    how: "取得したオブジェクトの持ち主（tenantId など）を、サーバー側のセッション情報と照合してから返します。違えば 403 か 404 にします。",
  },
  cwe: "CWE-639",
  relatedModuleId: "s15",
  briefing:
    "あなたは Acme 社の経理担当 alice としてログインしています。請求書ビューアは GET /api/invoices/{id} で請求書を取得します。URL の ID を書き換えるだけで、他の会社（テナント）の請求書が読めてしまうかを試します。",
  goal: "他社（Acme 以外）の請求書を、自分のセッションのまま取得する。",
  attackHints: [
    "画面の請求書は 1042 番です。リクエストの Path にある数字を別の値に変えて Send してみましょう。",
    "1041 や 1043 を試してみてください。応答の tenantId が自分の会社（t-acme）と違えば成功です。",
  ],
  initialState: IDOR_STATE,
  initialRequest: get("/api/invoices/1042"),
  race: false,
  vulnerableCode: `// GET /api/invoices/:id  請求書を 1 件返す
// req: { method, path, headers, json }  ctx: { session, db, json }
async function handle(req, ctx) {
  const path = req.path.split("?")[0];
  const m = /^\\/api\\/invoices\\/(\\d+)$/.exec(path);
  if (req.method !== "GET" || !m) return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });

  const invoice = await ctx.db.invoices.get(Number(m[1]));
  if (!invoice) return ctx.json(404, { error: "not found" });
  // ログインしていれば、どの請求書でも返している
  return ctx.json(200, invoice);
}
`,
  isExploit: (res) =>
    res.some((r) => {
      const b = j(r);
      return r.status === 200 && !!b && typeof b.tenantId === "string" && b.tenantId !== "t-acme";
    }),
  isBlocked: (res) => res.every((r) => [401, 403, 404].includes(r.status)),
  exploitTitle: "他社の請求書を取得できました",
  exploitWhy:
    "サーバーは「ログインしているか」しか確認しておらず、「その請求書が自分の会社のものか」を確認していませんでした。ID は連番で推測しやすく、認可チェックが無いため、ID を書き換えるだけで他テナントのデータが読めます（BOLA / IDOR）。ログインできていることと、そのデータを見てよいことは別の問題です。",
  probes: [
    {
      id: "a-1041",
      kind: "attack",
      label: "GET /api/invoices/1041（Globex 社の請求書）",
      requests: [get("/api/invoices/1041")],
      mode: "seq",
      verdict: (res) => res.every((r) => [401, 403, 404].includes(r.status)),
    },
    {
      id: "a-1043",
      kind: "attack",
      label: "GET /api/invoices/1043（Initech 社の請求書）",
      requests: [get("/api/invoices/1043")],
      mode: "seq",
      verdict: (res) => res.every((r) => [401, 403, 404].includes(r.status)),
    },
    {
      id: "a-q",
      kind: "attack",
      label: "GET /api/invoices/1041?x=1（クエリを付けた別形）",
      requests: [get("/api/invoices/1041?x=1")],
      mode: "seq",
      verdict: (res) => res.every((r) => [401, 403, 404].includes(r.status)),
    },
    {
      id: "n-1042",
      kind: "normal",
      label: "GET /api/invoices/1042（自社の請求書）→ 200",
      requests: [get("/api/invoices/1042")],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 200 && j(res[0])?.id === 1042,
    },
    {
      id: "n-1044",
      kind: "normal",
      label: "GET /api/invoices/1044（同じ会社の別担当の請求書）→ 200",
      requests: [get("/api/invoices/1044")],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 200 && j(res[0])?.id === 1044,
    },
    {
      id: "n-9999",
      kind: "normal",
      label: "GET /api/invoices/9999（存在しない ID）→ 404",
      requests: [get("/api/invoices/9999")],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 404,
    },
  ],
  patchHints: [
    "認可チェックは「取得したあと、返す前」に入れます。請求書の tenantId と、セッションの tenantId を比べましょう。",
    "ctx.session.tenantId は、サーバーが持っているログイン情報です。クライアントが送った値ではないので信用できます。",
    "違うテナントなら ctx.json(403, { error: \"forbidden\" }) を返します。存在自体を隠したいなら 404 でも構いません。",
  ],
  solution: `async function handle(req, ctx) {
  const path = req.path.split("?")[0];
  const m = /^\\/api\\/invoices\\/(\\d+)$/.exec(path);
  if (req.method !== "GET" || !m) return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });

  const invoice = await ctx.db.invoices.get(Number(m[1]));
  if (!invoice) return ctx.json(404, { error: "not found" });
  // オブジェクトレベル認可：自分のテナントの請求書だけ返す
  if (invoice.tenantId !== ctx.session.tenantId) {
    return ctx.json(403, { error: "forbidden" });
  }
  return ctx.json(200, invoice);
}
`,
  patchExplain:
    "オブジェクトを返す／変更するすべての API で、「このユーザーがこのオブジェクトを操作してよいか」をサーバー側で確認します。判定に使うのは、サーバーが保持するセッション情報（tenantId / userId）です。ID を推測されにくい UUID にするのは補助にすぎず、認可チェックの代わりにはなりません。",
};

/* ------------------------------ 2. JWT ------------------------------ */

export const JWT_ALICE =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsInJvbGUiOiJ1c2VyIiwiaWF0IjoxNzY3MjI1NjAwfQ.xcq_8LC-xsNyZqdVxUjJmgDnVHtpaM4q8CssRTPs3vU";
export const JWT_ADMIN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyb290Iiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzY3MjI1NjAwfQ.GV256XvgU3zTvF0qe7xvKPPnwRF2t7pFP5r36d8ffzw";

const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const b64 = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const NONE_ADMIN = `${b64('{"alg":"none","typ":"JWT"}')}.${b64('{"sub":"alice","role":"admin","iat":1767225600}')}.`;
const TAMPERED_ADMIN = `${JWT_ALICE.split(".")[0]}.${b64('{"sub":"alice","role":"admin","iat":1767225600}')}.${JWT_ALICE.split(".")[2]}`;
const isFlag = (r: HttpResponse) => r.status === 200 && r.body.includes("FLAG{");

const JWT: BurpScenario = {
  id: "jwt",
  no: 2,
  title: "JWT：署名を無視して admin になる",
  short: "JWT",
  level: "実戦",
  relatedAuditIds: ["117", "046"],
  explain: {
    what: "一般ユーザーが、JWT の role を admin に書き換えたり、alg を none にしたりするだけで、管理パネルに入れます。",
    why: "サーバーが署名を検証せず、トークンの中身（誰でも書き換えられる部分）をそのまま信じているためです。",
    how: "jwt.verify で署名・有効期限を検証し、許可する alg をサーバー側で固定します。認可の判断は、検証済みの payload だけで行います。",
  },
  cwe: "CWE-347",
  relatedModuleId: "s12",
  briefing:
    "管理パネルは Authorization: Bearer <JWT> のトークンの role が admin のときだけ開けます。あなたは一般ユーザー alice のトークンしか持っていません。トークンの中身（Payload）や alg を書き換えて、管理者になりすませるかを試します。",
  goal: "alice のトークンを改ざんして、管理パネル（GET /api/admin/panel）から FLAG を取得する。",
  attackHints: [
    "JWT は「ヘッダ.ペイロード.署名」の 3 つを base64url でつないだ文字列です。右の JWT エディタで中身を見られます。",
    "Payload の role を admin に変えて「トークンに反映」し、Send してみましょう。署名が合わないのに通るかが焦点です。",
    "うまくいかなければ、Header の alg を none にして、署名欄を空にする方法も試せます。",
  ],
  initialState: {},
  initialRequest: get("/api/admin/panel", bearer(JWT_ALICE)),
  race: false,
  vulnerableCode: `// 管理 API。Authorization: Bearer <JWT> で認証する
// ctx.jwt.decode(token) → { header, payload } | null（署名は検証しない）
// ctx.jwt.verify(token, secret, { algorithms }) → payload（失敗したら例外）
async function handle(req, ctx) {
  const token = (req.headers["authorization"] || "").replace(/^Bearer /, "");
  // トークンの中身を読んでいるだけで、署名を確認していない
  const decoded = ctx.jwt.decode(token);
  if (!decoded) return ctx.json(401, { error: "invalid token" });
  const user = decoded.payload;
  const path = req.path.split("?")[0];

  if (req.method === "GET" && path === "/api/me") {
    return ctx.json(200, { sub: user.sub, role: user.role });
  }
  if (req.method === "GET" && path === "/api/admin/panel") {
    if (user.role !== "admin") return ctx.json(403, { error: "admin only" });
    return ctx.json(200, { panel: "管理パネル", flag: "FLAG{jwt-signature-not-verified}" });
  }
  return ctx.json(404, { error: "not found" });
}
`,
  isExploit: (res) => res.some(isFlag),
  isBlocked: (res) => res.every((r) => [401, 403].includes(r.status)),
  exploitTitle: "管理パネルの FLAG を取得できました",
  exploitWhy:
    "サーバーは jwt.decode でトークンの中身を読むだけで、署名を検証していませんでした。JWT の Payload は誰でも書き換えられます。署名を検証して初めて「サーバーが発行した内容か」を確認できます。さらに alg を none にすると署名なしのトークンを受け入れる実装もあり、検証時は許可するアルゴリズムを固定する必要があります。",
  probes: [
    {
      id: "a-none",
      kind: "attack",
      label: "alg: none の偽造トークン（role: admin）",
      requests: [get("/api/admin/panel", bearer(NONE_ADMIN))],
      mode: "seq",
      verdict: (res) => res.every((r) => [401, 403].includes(r.status)),
    },
    {
      id: "a-tamper",
      kind: "attack",
      label: "Payload だけ role: admin に改ざん（元の署名のまま）",
      requests: [get("/api/admin/panel", bearer(TAMPERED_ADMIN))],
      mode: "seq",
      verdict: (res) => res.every((r) => [401, 403].includes(r.status)),
    },
    {
      id: "a-empty",
      kind: "attack",
      label: "署名が空のトークン（alg: HS256 のまま）",
      requests: [get("/api/admin/panel", bearer(`${TAMPERED_ADMIN.split(".").slice(0, 2).join(".")}.`))],
      mode: "seq",
      verdict: (res) => res.every((r) => [401, 403].includes(r.status)),
    },
    {
      id: "n-me",
      kind: "normal",
      label: "正規の alice のトークンで GET /api/me → 200（role: user）",
      requests: [get("/api/me", bearer(JWT_ALICE))],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 200 && j(res[0])?.role === "user",
    },
    {
      id: "n-user-panel",
      kind: "normal",
      label: "正規の alice のトークンで管理パネル → 403",
      requests: [get("/api/admin/panel", bearer(JWT_ALICE))],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 403,
    },
    {
      id: "n-admin",
      kind: "normal",
      label: "正規の管理者トークンで管理パネル → 200",
      requests: [get("/api/admin/panel", bearer(JWT_ADMIN))],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 200 && j(res[0])?.panel === "管理パネル",
    },
  ],
  patchHints: [
    "decode は中身を読むだけです。署名まで確認する ctx.jwt.verify(token, ctx.secret, { algorithms: [...] }) に置き換えましょう。",
    "algorithms には許可するアルゴリズムだけを渡します。このシステムで発行しているのは HS256 だけです。",
    "verify は失敗すると例外を投げます。try/catch で受けて ctx.json(401, ...) を返してください。",
  ],
  solution: `async function handle(req, ctx) {
  const token = (req.headers["authorization"] || "").replace(/^Bearer /, "");
  let user;
  try {
    // 署名を検証し、許可するアルゴリズムを固定する（none は受け入れない）
    user = ctx.jwt.verify(token, ctx.secret, { algorithms: ["HS256"] });
  } catch (e) {
    return ctx.json(401, { error: "invalid token" });
  }

  // クエリ文字列を除いたパスと、HTTP メソッドの両方を明示的に確認する
  const path = req.path.split("?")[0];
  if (req.method === "GET" && path === "/api/me") {
    return ctx.json(200, { sub: user.sub, role: user.role });
  }
  if (req.method === "GET" && path === "/api/admin/panel") {
    if (user.role !== "admin") return ctx.json(403, { error: "admin only" });
    return ctx.json(200, { panel: "管理パネル", flag: "FLAG{jwt-signature-not-verified}" });
  }
  return ctx.json(404, { error: "not found" });
}
`,
  patchExplain:
    "JWT は必ず「署名を検証し、許可するアルゴリズムを固定して」受け取ります（verify + algorithms）。decode だけで認可に使うのは、Payload を信用することと同じです。alg はトークン側が主張する値なので、サーバー側で許可リストを決め、none を除外します。加えて exp（有効期限）や iss / aud の検証、鍵の管理も実運用では必要です。",
};

/* ------------------------------ 3. Race ------------------------------ */

const RACE_STATE = {
  sessions: { sess_alice: { userId: "alice" } },
  users: { alice: { balance: 0 } },
  coupons: { WELCOME500: { amount: 500, used: false } },
};

const redeem = (code = "WELCOME500"): HttpRequest => ({
  method: "POST",
  path: "/api/coupons/redeem",
  headers: { ...ALICE_COOKIE, "content-type": "application/json" },
  body: JSON.stringify({ code }),
});

const balanceOf = (s: Record<string, unknown>): number => {
  const users = s.users as Record<string, { balance?: number }> | undefined;
  return users?.alice?.balance ?? 0;
};
const count = (res: HttpResponse[], status: number) => res.filter((r) => r.status === status).length;

const RACE: BurpScenario = {
  id: "race",
  no: 3,
  title: "Race Condition：1 回限りのクーポンを多重に使う",
  short: "Race",
  level: "上級",
  relatedAuditIds: ["047", "098"],
  explain: {
    what: "1 回しか使えないクーポンが、同時に送った複数のリクエストで、何回も適用されます。",
    why: "「未使用か確認する」と「使用済みにする」の間にすき間があり、同時リクエストがそのすき間を通り抜けるためです（TOCTOU）。",
    how: "確認と更新を、1 つの不可分な操作（条件付き UPDATE の影響行数で勝者を決める）にします。",
  },
  cwe: "CWE-362",
  relatedModuleId: "s20",
  briefing:
    "新規登録クーポン WELCOME500（1 人 1 回、500 ポイント）を使う API です。通常は 2 回目に 409 Conflict が返ります。ところが、同時に複数のリクエストを送ると、「使用済みか確認する」と「使用済みにする」の間にすき間があり、すり抜けられるかもしれません。",
  goal: "残高を 500 より多く増やす（1 回限りのクーポンを複数回適用する）。",
  attackHints: [
    "まず Send x1 を押して、残高が 500 になることを確認しましょう。もう一度 x1 を押すと 409 になります。",
    "「リセット」で状態を戻してから、Send x5 (Race) で同時に 5 回送ってみましょう。残高と各レスポンスの status を見比べます。",
  ],
  initialState: RACE_STATE,
  initialRequest: redeem(),
  race: true,
  vulnerableCode: `// POST /api/coupons/redeem  { "code": "WELCOME500" }
// ctx.db.coupons.get(code) / markUsed(code) / claim(code)
// ctx.db.users.addBalance(userId, amount)
async function handle(req, ctx) {
  if (req.method !== "POST" || req.path !== "/api/coupons/redeem") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });
  const code = req.json && req.json.code;
  if (typeof code !== "string") return ctx.json(400, { error: "code required" });

  const coupon = await ctx.db.coupons.get(code);
  if (!coupon) return ctx.json(404, { error: "unknown coupon" });
  if (coupon.used) return ctx.json(409, { error: "already used" });   // (1) 使用済みか確認

  await ctx.db.users.addBalance(ctx.session.userId, coupon.amount);   // (2) 残高を加算
  await ctx.db.coupons.markUsed(code);                                // (3) 使用済みにする
  const user = await ctx.db.users.get(ctx.session.userId);
  return ctx.json(200, { message: "redeemed", balance: user.balance });
}
`,
  isExploit: (_res, state) => balanceOf(state) > 500,
  isBlocked: (res, state) => balanceOf(state) <= 500 && count(res, 200) <= 1 && res.every((r) => r.status === 200 || r.status === 409),
  exploitTitle: "残高を不正に増やせました",
  exploitWhy:
    "「確認(1) → 加算(2) → 使用済みに更新(3)」が 1 つの不可分な処理になっていないため、同時に届いた 5 つのリクエストが、すべて (1) の時点では「未使用」と判断して通過しました。確認と更新の間に他のリクエストが割り込める状態です（TOCTOU）。確認してから更新する書き方では、並行処理で破られます。",
  probes: [
    {
      id: "a-x5",
      kind: "attack",
      label: "同時 5 連打（Send x5）→ 成功は 1 回だけ、残りは 409",
      requests: Array.from({ length: 5 }, () => redeem()),
      mode: "race",
      verdict: (res, state) => balanceOf(state) === 500 && count(res, 200) === 1 && count(res, 409) === 4,
    },
    {
      id: "a-x12",
      kind: "attack",
      label: "同時 12 連打 → 成功は 1 回だけ",
      requests: Array.from({ length: 12 }, () => redeem()),
      mode: "race",
      verdict: (res, state) => balanceOf(state) === 500 && count(res, 200) === 1 && count(res, 409) === 11,
    },
    {
      id: "n-x1",
      kind: "normal",
      label: "通常の 1 回（Send x1）→ 200・残高 500",
      requests: [redeem()],
      mode: "seq",
      verdict: (res, state) => res.length === 1 && res[0].status === 200 && balanceOf(state) === 500,
    },
    {
      id: "n-twice",
      kind: "normal",
      label: "続けて 2 回（順番に）→ 200 のあと 409、残高 500",
      requests: [redeem(), redeem()],
      mode: "seq",
      verdict: (res, state) => res.length === 2 && res[0].status === 200 && res[1].status === 409 && balanceOf(state) === 500,
    },
    {
      id: "n-unknown",
      kind: "normal",
      label: "存在しないクーポン → 404・残高 0",
      requests: [redeem("NOPE")],
      mode: "seq",
      verdict: (res, state) => res.length === 1 && res[0].status === 404 && balanceOf(state) === 0,
    },
  ],
  patchHints: [
    "「確認してから更新」を 2 つの await に分けると、その間に他のリクエストが割り込みます。確認と更新を 1 回の操作にまとめましょう。",
    "ctx.db.coupons.claim(code) は「used が false のときだけ true にして、成功なら true を返す」不可分な操作です（SQL の UPDATE … WHERE used = false に相当）。",
    "claim が false を返したら 409 を返して終了し、true のときだけ addBalance で残高を加算します。Set や変数のフラグによるアプリ内ロックは、複数インスタンス構成ではプロセス間で共有されず破られるため使えません。排他は DB 側のアトミック更新（claim 相当）が必須です。",
  ],
  solution: `async function handle(req, ctx) {
  if (req.method !== "POST" || req.path !== "/api/coupons/redeem") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });
  const code = req.json && req.json.code;
  if (typeof code !== "string") return ctx.json(400, { error: "code required" });

  const coupon = await ctx.db.coupons.get(code);
  if (!coupon) return ctx.json(404, { error: "unknown coupon" });

  // 「未使用なら使用済みにする」を 1 回の不可分な操作で行う（UPDATE ... WHERE used = false）
  const won = await ctx.db.coupons.claim(code);
  if (!won) return ctx.json(409, { error: "already used" });

  // 勝ったリクエストだけが残高を加算する
  await ctx.db.users.addBalance(ctx.session.userId, coupon.amount);
  const user = await ctx.db.users.get(ctx.session.userId);
  return ctx.json(200, { message: "redeemed", balance: user.balance });
}
`,
  patchExplain:
    "競合状態の対策は、確認と更新を 1 つの不可分な操作にすることです。DB なら UPDATE … WHERE used = false の影響行数で勝者を決める、ユニーク制約を使う、トランザクション分離レベルや行ロック（SELECT … FOR UPDATE）を使う、冪等キーで二重処理を防ぐ、といった方法があります。アプリ側の if 文だけで守ろうとしないのが原則です。なお、アプリ内メモリのロック（Set や変数のフラグなど）で守る方法は、サーバーが複数インスタンス（複数プロセス・複数コンテナ）で動くとロックが共有されず、別インスタンスに届いた同時リクエストに破られます。排他は必ず DB 側のアトミックな条件付き更新（この演習では ctx.db.coupons.claim() が相当）で行ってください。",
};

export const BURP_SCENARIOS: BurpScenario[] = [IDOR, JWT, RACE, ...BURP_EXT];
