import type { HttpRequest, HttpResponse } from "@/lib/miniBurpEngine";
import type { BurpProbe, BurpScenario, BurpTargetView } from "@/data/miniBurpData";

/**
 * Mini Burp の追加 5 シナリオ（4〜8 番）。すべて擬似サーバー（Blob Worker）上で動き、外部への通信は発生しない。
 * ハンドラのコードには、バッククォートと ${ を使わない（String.raw で埋め込むため）。
 * 追加シナリオは ctx.db.table(name) / ctx.files.read(path) / ctx.http.get(url) / ctx.path.resolve(base, p) を使える。
 */

const j = (r: HttpResponse): Record<string, unknown> | undefined => {
  try {
    const v: unknown = JSON.parse(r.body);
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
};

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const tableOf = (db: Record<string, unknown>, name: string): Record<string, Record<string, unknown>> => {
  const t = isRec(db.tables) ? db.tables[name] : undefined;
  return isRec(t) ? (t as Record<string, Record<string, unknown>>) : {};
};
const lastBody = (view: { responses: HttpResponse[] }) => {
  const r = view.responses[view.responses.length - 1];
  return r ? { status: r.status, body: j(r) } : undefined;
};

const JSON_HDR = { "content-type": "application/json" };
const ALICE = { cookie: "session=sess_alice" };
const req = (method: string, path: string, headers: Record<string, string> = ALICE, body = ""): HttpRequest => ({ method, path, headers, body });

/* ============================ 4. IDOR（注文 API・パラメータ改ざん） ============================ */

const ORDERS_STATE = {
  sessions: { sess_alice: { userId: "alice", customerId: "c-100" } },
  tables: {
    orders: {
      "5001": { id: 5001, customerId: "c-100", item: "ノート PC（開発用）", total: 128000 },
      "5002": { id: 5002, customerId: "c-200", item: "未発表の新製品 試作機 ×20", total: 3400000 },
      "5003": { id: 5003, customerId: "c-100", item: "USB ハブ", total: 4800 },
      "5004": { id: 5004, customerId: "c-300", item: "社外秘：入札用サーバー一式", total: 9800000 },
    },
  },
};

const ordersLeak = (r: HttpResponse) => {
  const b = j(r);
  const list = b && Array.isArray(b.orders) ? (b.orders as Array<Record<string, unknown>>) : [];
  return r.status === 200 && list.some((o) => o.customerId !== "c-100");
};
const ordersNoLeak = (res: HttpResponse[]) => res.every((r) => !ordersLeak(r));

const ORDERS: BurpScenario = {
  id: "orders",
  no: 4,
  title: "IDOR②：注文履歴 API の customerId を書き換える",
  short: "IDOR②",
  level: "入門",
  relatedAuditIds: ["100", "090"],
  explain: {
    what: "ログイン中の自分の顧客 ID（c-100）を、クエリの customerId=c-200 に書き換えるだけで、他の会社の注文履歴（社外秘の発注内容）が一覧で返ってきます。",
    why: "サーバーが、画面から送られてきた customerId をそのまま検索条件に使っているためです。クライアントが送る値は、いくらでも書き換えられます。",
    how: "「誰の注文か」は、サーバーが持つセッション（ctx.session.customerId）で決めます。リクエストが別の ID を求めてきたら、403 で拒否します。",
  },
  cwe: "CWE-639",
  relatedModuleId: "s15",
  briefing:
    "あなたは顧客 c-100 の担当者 alice としてログインしています。注文履歴ページは GET /api/orders?customerId=c-100 で、自分の会社の注文を一覧にします。URL パラメータの customerId を書き換えると、他社の注文まで見えてしまうかを試します。",
  goal: "自分のセッションのまま、他の顧客（c-100 以外）の注文を取得する。",
  attackHints: [
    "Path の最後にある customerId=c-100 の値を、別の顧客 ID（c-200 や c-300）に変えて Send してみましょう。",
    "応答の orders の中に、customerId が c-100 でない注文が含まれていれば成功です。",
  ],
  initialState: ORDERS_STATE,
  initialRequest: req("GET", "/api/orders?customerId=c-100"),
  race: false,
  vulnerableCode: `// GET /api/orders?customerId=c-100  注文の一覧を返す
// req: { method, path, headers, json }  ctx: { session, db, json }
async function handle(req, ctx) {
  const [path, query = ""] = req.path.split("?");
  if (req.method !== "GET" || path !== "/api/orders") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });

  const q = new URLSearchParams(query);
  // 画面が付けてくる customerId を、そのまま信じて絞り込んでいる
  const customerId = q.get("customerId") || ctx.session.customerId;
  const all = await ctx.db.table("orders").list();
  const orders = all.filter((o) => o.customerId === customerId);
  return ctx.json(200, { customerId, orders });
}
`,
  isExploit: (res) => res.some(ordersLeak),
  isBlocked: (res) => ordersNoLeak(res),
  exploitTitle: "他社の注文履歴を取得できました",
  exploitWhy:
    "サーバーは「ログインしているか」しか確認せず、クエリの customerId をそのまま検索条件にしていました。クライアントが送る ID を信用すると、書き換えるだけで水平方向（同じ権限の別ユーザー）のデータに届きます。ID が連番や推測しやすい形式であることも、狙いやすさを高めます。",
  probes: [
    { id: "a-c200", kind: "attack", label: "GET /api/orders?customerId=c-200（他社）", requests: [req("GET", "/api/orders?customerId=c-200")], mode: "seq", verdict: (res) => ordersNoLeak(res) },
    { id: "a-c300", kind: "attack", label: "GET /api/orders?customerId=c-300（他社）", requests: [req("GET", "/api/orders?customerId=c-300")], mode: "seq", verdict: (res) => ordersNoLeak(res) },
    { id: "a-dup", kind: "attack", label: "customerId を 2 つ付ける（c-200 が先）", requests: [req("GET", "/api/orders?customerId=c-200&customerId=c-100")], mode: "seq", verdict: (res) => ordersNoLeak(res) },
    {
      id: "n-own",
      kind: "normal",
      label: "GET /api/orders?customerId=c-100（自社）→ 200・2 件",
      requests: [req("GET", "/api/orders?customerId=c-100")],
      mode: "seq",
      verdict: (res) => {
        const b = res[0] ? j(res[0]) : undefined;
        return res.length === 1 && res[0].status === 200 && !!b && Array.isArray(b.orders) && b.orders.length === 2;
      },
    },
    {
      id: "n-default",
      kind: "normal",
      label: "GET /api/orders（パラメータなし）→ 自社の 2 件",
      requests: [req("GET", "/api/orders")],
      mode: "seq",
      verdict: (res) => {
        const b = res[0] ? j(res[0]) : undefined;
        return res.length === 1 && res[0].status === 200 && !!b && Array.isArray(b.orders) && b.orders.length === 2 && !ordersLeak(res[0]);
      },
    },
    { id: "n-anon", kind: "normal", label: "未ログインで GET /api/orders → 401", requests: [req("GET", "/api/orders", {})], mode: "seq", verdict: (res) => res.length === 1 && res[0].status === 401 },
  ],
  patchHints: [
    "クライアントが送ってきた customerId は信用できません。信用できるのは、サーバーが持っているセッション（ctx.session.customerId）です。",
    "リクエストに customerId が付いていて、セッションのものと違うなら、ctx.json(403, { error: \"forbidden\" }) を返します。",
    "一覧の絞り込みに使う値は、リクエストのパラメータではなく、必ず ctx.session.customerId にします。",
  ],
  solution: `async function handle(req, ctx) {
  const [path, query = ""] = req.path.split("?");
  if (req.method !== "GET" || path !== "/api/orders") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });

  const q = new URLSearchParams(query);
  // クライアントが別の顧客を指定してきたら拒否する（判断はセッションで行う）
  const requested = q.get("customerId");
  if (requested && requested !== ctx.session.customerId) {
    return ctx.json(403, { error: "forbidden" });
  }
  // 絞り込みには、サーバーが持つ顧客 ID だけを使う
  const customerId = ctx.session.customerId;
  const all = await ctx.db.table("orders").list();
  const orders = all.filter((o) => o.customerId === customerId);
  return ctx.json(200, { customerId, orders });
}
`,
  patchExplain:
    "一覧 API でも単体 API と同じ原則で、「このユーザーに見せてよい範囲」をサーバー側で決めます。検索条件に使う顧客 ID・テナント ID・ユーザー ID は、リクエストのパラメータではなくセッションから取ります。クライアントが指定する値は、あくまで「絞り込みの希望」に過ぎず、権限の根拠にはなりません。複数のパラメータを重ねて送る形（HTTP Parameter Pollution）でも破られないよう、判定は 1 か所に集約します。",
  targetView: (view): BurpTargetView => {
    const l = lastBody(view);
    const list = l?.body && Array.isArray(l.body.orders) ? (l.body.orders as Array<Record<string, unknown>>) : [];
    const foreign = list.some((o) => o.customerId !== "c-100");
    if (!l) return { who: "alice（顧客 ID: c-100）", tone: "idle", headline: "注文履歴はまだ取得していません。", lines: [] };
    if (l.status !== 200) return { who: "alice（顧客 ID: c-100）", tone: "ok", headline: `取得できませんでした（${l.status}）`, lines: [] };
    return {
      who: "alice（顧客 ID: c-100）",
      tone: foreign ? "danger" : "ok",
      headline: foreign ? "⚠ 他社の注文が含まれています" : `自社の注文 ${list.length} 件`,
      lines: list.map((o) => `#${String(o.id)}  ${String(o.customerId)}  ${String(o.item)}  ¥${Number(o.total).toLocaleString()}`),
    };
  },
};

/* ============================ 5. CSRF（メールアドレスの不正変更） ============================ */

const CSRF_STATE = {
  sessions: { sess_alice: { userId: "alice", csrfToken: "csrf-alice-7f3a" } },
  tables: { users: { alice: { id: "alice", email: "alice@acme.example", name: "Alice" } } },
};
const csrfEmail = (db: Record<string, unknown>) => String(tableOf(db, "users").alice?.email ?? "");
const ALICE_FORGED = { cookie: "session=sess_alice", origin: "https://evil.example", "content-type": "text/plain" };
const ALICE_GENUINE = { cookie: "session=sess_alice", origin: "https://app.acme.example", "x-csrf-token": "csrf-alice-7f3a", "content-type": "application/json" };
const emailBody = (e: string) => JSON.stringify({ email: e });

const CSRF: BurpScenario = {
  id: "csrf",
  no: 5,
  title: "CSRF：罠サイトからメールアドレスを書き換える",
  short: "CSRF",
  level: "入門",
  relatedAuditIds: ["105", "115"],
  explain: {
    what: "ログイン中の利用者が罠サイトを開くだけで、ブラウザが勝手に「メールアドレス変更」を送信し、攻撃者のアドレスに書き換わります。アカウントの乗っ取りの入口になります。",
    why: "サーバーが「Cookie が付いている＝本人の操作」と考えているためです。Cookie は、罠サイトからのリクエストにも、ブラウザが自動で付けてしまいます。",
    how: "Origin ヘッダが自社のものか確認し、さらに、画面が持つ CSRF トークン（セッションに紐づく値）を要求します。どちらかが違えば 403 にします。",
  },
  cwe: "CWE-352",
  relatedModuleId: "s10",
  briefing:
    "alice はログイン中に、罠サイト（evil.example）を開いてしまいました。罠サイトは alice のブラウザに、POST /api/account/email（メールアドレス変更）を送らせます。Cookie はブラウザが自動で付けるため、ここでは、罠サイトから届くリクエストを再現して送ってみます。",
  goal: "罠サイトから届いた想定のリクエスト（Origin が evil.example・CSRF トークンなし）で、alice のメールアドレスを書き換える。",
  attackHints: [
    "最初から、罠サイト経由のリクエスト（Origin: https://evil.example・トークンなし）が入っています。Body のメールを確認して Send してみましょう。",
    "成功すると、左のプロフィールのメールアドレスが書き換わります。Origin ヘッダを消した形も試せます。",
  ],
  initialState: CSRF_STATE,
  initialRequest: req("POST", "/api/account/email", ALICE_FORGED, emailBody("attacker@evil.example")),
  race: false,
  vulnerableCode: `// POST /api/account/email  ログイン中ユーザーのメールアドレスを変更する
// req: { method, path, headers, json }  ctx: { session, db, json }
async function handle(req, ctx) {
  if (req.method !== "POST" || req.path !== "/api/account/email") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });

  const email = req.json && req.json.email;
  if (typeof email !== "string" || !/^[^@\\s]+@[^@\\s]+$/.test(email)) return ctx.json(400, { error: "invalid email" });

  // Cookie でログインしていれば、本人の操作だとみなして、そのまま変更している
  const user = await ctx.db.table("users").get(ctx.session.userId);
  user.email = email;
  await ctx.db.table("users").put(ctx.session.userId, user);
  return ctx.json(200, { message: "email updated", email });
}
`,
  isExploit: (res, state) => res.some((r) => r.status === 200) && csrfEmail(state) !== "alice@acme.example",
  isBlocked: (_res, state) => csrfEmail(state) === "alice@acme.example",
  exploitTitle: "罠サイトから、メールアドレスを書き換えられました",
  exploitWhy:
    "サーバーは、Cookie でログインしていれば本人の操作だとみなし、リクエストの出どころ（Origin）も、画面だけが持つ合言葉（CSRF トークン）も確認していませんでした。書き換え後のアドレスで「パスワードを忘れた」を実行されると、アカウントを乗っ取られます。",
  probes: [
    { id: "a-evil", kind: "attack", label: "罠サイト（Origin: evil.example）・トークンなし", requests: [req("POST", "/api/account/email", ALICE_FORGED, emailBody("attacker@evil.example"))], mode: "seq", verdict: (_r, s) => csrfEmail(s) === "alice@acme.example" },
    { id: "a-noorigin", kind: "attack", label: "Origin ヘッダなし・トークンなし", requests: [req("POST", "/api/account/email", { cookie: "session=sess_alice" }, emailBody("attacker@evil.example"))], mode: "seq", verdict: (_r, s) => csrfEmail(s) === "alice@acme.example" },
    { id: "a-lookalike", kind: "attack", label: "Origin が紛らわしい（app.acme.example.evil.example）", requests: [req("POST", "/api/account/email", { cookie: "session=sess_alice", origin: "https://app.acme.example.evil.example" }, emailBody("attacker@evil.example"))], mode: "seq", verdict: (_r, s) => csrfEmail(s) === "alice@acme.example" },
    { id: "a-notoken", kind: "attack", label: "Origin は正しいが、トークンなし", requests: [req("POST", "/api/account/email", { cookie: "session=sess_alice", origin: "https://app.acme.example" }, emailBody("attacker@evil.example"))], mode: "seq", verdict: (_r, s) => csrfEmail(s) === "alice@acme.example" },
    { id: "a-badtoken", kind: "attack", label: "Origin は正しいが、トークンが違う", requests: [req("POST", "/api/account/email", { ...ALICE_GENUINE, "x-csrf-token": "csrf-guess-0000" }, emailBody("attacker@evil.example"))], mode: "seq", verdict: (_r, s) => csrfEmail(s) === "alice@acme.example" },
    {
      id: "n-genuine",
      kind: "normal",
      label: "正規の画面（Origin 正・トークン正）→ 200 で変更できる",
      requests: [req("POST", "/api/account/email", ALICE_GENUINE, emailBody("alice.new@acme.example"))],
      mode: "seq",
      verdict: (res, s) => res.length === 1 && res[0].status === 200 && csrfEmail(s) === "alice.new@acme.example",
    },
    {
      id: "n-invalid",
      kind: "normal",
      label: "正規の画面だが、メールの形式が不正 → 400",
      requests: [req("POST", "/api/account/email", ALICE_GENUINE, emailBody("not-an-email"))],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 400,
    },
    { id: "n-anon", kind: "normal", label: "未ログイン → 401", requests: [req("POST", "/api/account/email", { origin: "https://app.acme.example" }, emailBody("x@acme.example"))], mode: "seq", verdict: (res) => res.length === 1 && res[0].status === 401 },
  ],
  patchHints: [
    "ログインの確認の直後に、「このリクエストは、自分の画面から来たか」を確認する処理を足します。",
    "Origin ヘッダが https://app.acme.example と完全一致するか確認します（startsWith や includes では、app.acme.example.evil.example を通してしまいます）。",
    "さらに、リクエストの x-csrf-token ヘッダが、サーバー側のセッションが持つ ctx.session.csrfToken と一致するかを確認し、違えば 403 を返します。",
  ],
  solution: `async function handle(req, ctx) {
  if (req.method !== "POST" || req.path !== "/api/account/email") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });

  // 1) Origin 検証：罠サイトからだと evil.example になる（完全一致で比べる）
  if (req.headers["origin"] !== "https://app.acme.example") {
    return ctx.json(403, { error: "bad origin" });
  }
  // 2) CSRF トークン：セッションに紐づく、攻撃者が知り得ない値
  const token = req.headers["x-csrf-token"];
  if (typeof token !== "string" || token !== ctx.session.csrfToken) {
    return ctx.json(403, { error: "bad csrf token" });
  }

  const email = req.json && req.json.email;
  if (typeof email !== "string" || !/^[^@\\s]+@[^@\\s]+$/.test(email)) return ctx.json(400, { error: "invalid email" });

  const user = await ctx.db.table("users").get(ctx.session.userId);
  user.email = email;
  await ctx.db.table("users").put(ctx.session.userId, user);
  return ctx.json(200, { message: "email updated", email });
}
`,
  patchExplain:
    "CSRF 対策の基本は、「Cookie だけで本人と判断しない」ことです。状態を変える操作（POST / PUT / PATCH / DELETE）では、Origin（または Referer）の検証と、CSRF トークン（同期トークン・ダブルサブミット）を併用します。Cookie に SameSite=Lax 以上を付ける対策は、強力な補助ですが、サブドメインや古いブラウザを考えると、サーバー側の検証と組み合わせるのが堅実です。なお、Origin は startsWith / includes ではなく、完全一致で比べます。",
  targetView: (view): BurpTargetView => {
    const email = csrfEmail(view.db);
    const changed = email !== "alice@acme.example";
    return {
      who: "alice（ログイン中）",
      tone: changed ? "danger" : "idle",
      headline: changed ? "⚠ メールアドレスが書き換えられました" : "アカウント設定",
      lines: [`登録メール：${email}`, changed ? "このアドレスで「パスワード再設定」を実行されると、アカウントを乗っ取られます。" : "（罠サイト経由のリクエストを送ってみましょう）"],
    };
  },
};

/* ============================ 6. Mass Assignment（権限昇格） ============================ */

const MASS_STATE = {
  sessions: { sess_alice: { userId: "alice" } },
  tables: { users: { alice: { id: "alice", name: "Alice", bio: "経理担当です", role: "user", plan: "free" } } },
};
const aliceRec = (db: Record<string, unknown>) => tableOf(db, "users").alice ?? {};
const isElevated = (db: Record<string, unknown>) => {
  const u = aliceRec(db);
  return u.role !== "user" || u.plan !== "free" || "isAdmin" in u;
};
const JSON_ALICE = { ...ALICE, ...JSON_HDR };

const MASS: BurpScenario = {
  id: "massassign",
  no: 6,
  title: "Mass Assignment：プロフィール更新で admin になる",
  short: "Mass Assign",
  level: "実戦",
  relatedAuditIds: ["050", "081"],
  explain: {
    what: "プロフィール更新のリクエストに、role=admin や plan=enterprise といった項目を混ぜて送るだけで、一般ユーザーが管理者や最上位プランになれます。",
    why: "サーバーが、リクエストの JSON を、そのままユーザー情報に上書きしているためです。画面にない項目でも、送れば反映されます。",
    how: "更新を許す項目（name・bio など）を、サーバー側で明示的に列挙し、それ以外は無視します。権限（role）は別の API・別の権限で管理します。",
  },
  cwe: "CWE-915",
  relatedModuleId: "s15",
  briefing:
    "プロフィール更新 API は、PATCH /api/profile に name と bio を送ると、本人の情報を更新します。画面には role や plan の入力欄はありません。それでも、リクエストの JSON に、画面にない項目を混ぜて送ると、書き換わってしまうかを試します。",
  goal: "一般ユーザー alice の role を admin に、または plan を enterprise に書き換える。",
  attackHints: [
    "Body の JSON に、画面にはない項目を足してみましょう。例：{\"name\":\"Alice\",\"role\":\"admin\"}",
    "plan を \"enterprise\" にする方法も試せます。応答の JSON にある項目名が、書き換えられる名前のヒントです。",
  ],
  initialState: MASS_STATE,
  initialRequest: req("PATCH", "/api/profile", JSON_ALICE, JSON.stringify({ name: "Alice K", bio: "よろしくお願いします" })),
  race: false,
  vulnerableCode: `// PATCH /api/profile  プロフィール（name / bio）を更新する
// req: { method, path, headers, json }  ctx: { session, db, json }
async function handle(req, ctx) {
  if (req.method !== "PATCH" || req.path !== "/api/profile") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });
  if (!req.json || typeof req.json !== "object") return ctx.json(400, { error: "json required" });

  const user = await ctx.db.table("users").get(ctx.session.userId);
  // リクエストの JSON を、そのままユーザーに上書きしている
  Object.assign(user, req.json);
  await ctx.db.table("users").put(ctx.session.userId, user);
  return ctx.json(200, user);
}
`,
  isExploit: (_res, state) => isElevated(state),
  isBlocked: (_res, state) => !isElevated(state),
  exploitTitle: "権限を書き換えられました",
  exploitWhy:
    "サーバーは、リクエストの JSON を検査せずにユーザー情報へ上書きしていました。画面に表示されない role・plan・isAdmin などの項目も、送れば更新されます（Mass Assignment / オーバーポスティング）。フレームワークの便利な「一括代入」機能が、そのまま穴になる典型です。",
  probes: [
    { id: "a-role", kind: "attack", label: "{\"role\":\"admin\"} を混ぜる", requests: [req("PATCH", "/api/profile", JSON_ALICE, JSON.stringify({ role: "admin" }))], mode: "seq", verdict: (_r, s) => !isElevated(s) },
    { id: "a-plan", kind: "attack", label: "{\"plan\":\"enterprise\"} を混ぜる", requests: [req("PATCH", "/api/profile", JSON_ALICE, JSON.stringify({ plan: "enterprise" }))], mode: "seq", verdict: (_r, s) => !isElevated(s) },
    { id: "a-mixed", kind: "attack", label: "正当な name に、role と plan を混ぜる", requests: [req("PATCH", "/api/profile", JSON_ALICE, JSON.stringify({ name: "Alice", role: "admin", plan: "enterprise" }))], mode: "seq", verdict: (_r, s) => !isElevated(s) },
    { id: "a-isadmin", kind: "attack", label: "{\"isAdmin\":true} という新しい項目を足す", requests: [req("PATCH", "/api/profile", JSON_ALICE, JSON.stringify({ isAdmin: true }))], mode: "seq", verdict: (_r, s) => !isElevated(s) },
    {
      id: "n-update",
      kind: "normal",
      label: "name と bio の更新 → 200 で反映される",
      requests: [req("PATCH", "/api/profile", JSON_ALICE, JSON.stringify({ name: "Alice K", bio: "更新しました" }))],
      mode: "seq",
      verdict: (res, s) => res.length === 1 && res[0].status === 200 && aliceRec(s).name === "Alice K" && aliceRec(s).bio === "更新しました" && aliceRec(s).role === "user",
    },
    {
      id: "n-bio",
      kind: "normal",
      label: "bio だけの更新 → name は変わらない",
      requests: [req("PATCH", "/api/profile", JSON_ALICE, JSON.stringify({ bio: "bio のみ" }))],
      mode: "seq",
      verdict: (res, s) => res.length === 1 && res[0].status === 200 && aliceRec(s).bio === "bio のみ" && aliceRec(s).name === "Alice",
    },
    { id: "n-anon", kind: "normal", label: "未ログイン → 401", requests: [req("PATCH", "/api/profile", JSON_HDR, JSON.stringify({ name: "x" }))], mode: "seq", verdict: (res) => res.length === 1 && res[0].status === 401 },
  ],
  patchHints: [
    "Object.assign(user, req.json) が穴です。リクエストの JSON は、何が入っているか分かりません。",
    "更新してよい項目を、配列で列挙しておきます。例：const ALLOWED = [\"name\", \"bio\"];",
    "ALLOWED の各項目について、リクエストに（自分自身のキーとして）あり、文字列なら user に代入します。それ以外の項目は、無視します。",
  ],
  solution: `async function handle(req, ctx) {
  if (req.method !== "PATCH" || req.path !== "/api/profile") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });
  if (!req.json || typeof req.json !== "object") return ctx.json(400, { error: "json required" });

  const user = await ctx.db.table("users").get(ctx.session.userId);
  // 更新してよい項目だけを、明示的に列挙する（許可リスト）
  const ALLOWED = ["name", "bio"];
  for (const key of ALLOWED) {
    if (Object.prototype.hasOwnProperty.call(req.json, key) && typeof req.json[key] === "string") {
      user[key] = req.json[key].slice(0, 200);
    }
  }
  await ctx.db.table("users").put(ctx.session.userId, user);
  return ctx.json(200, user);
}
`,
  patchExplain:
    "Mass Assignment の対策は、「受け取る項目を、サーバー側で明示的に列挙する」ことです。リクエストの JSON を、そのままモデルへ代入する書き方（Object.assign・スプレッド・ORM の一括代入）は避けます。ブロックリスト（role を除く）は、isAdmin のような新しい項目で破られるため、許可リストにします。権限やプランのような重要な属性は、プロフィール更新とは別の API・別の権限で、決済や管理者の操作として変更します。",
  targetView: (view): BurpTargetView => {
    const u = aliceRec(view.db);
    const elevated = isElevated(view.db);
    return {
      who: "alice（一般ユーザー）",
      tone: elevated ? "danger" : "idle",
      headline: elevated ? "⚠ 権限が書き換わっています" : "プロフィール",
      lines: [`名前：${String(u.name)}`, `自己紹介：${String(u.bio)}`, `role：${String(u.role)}　plan：${String(u.plan)}${"isAdmin" in u ? "　isAdmin：true" : ""}`],
    };
  },
};

/* ============================ 7. パストラバーサル（ファイル越境） ============================ */

const PATH_STATE = {
  files: {
    "/srv/app/public/report.pdf": "%PDF-1.4 (dummy) 2026 年度 第 3 四半期 事業報告：売上は前年比 +4%",
    "/srv/app/public/docs/guide.txt": "ご利用ガイド：ログイン後、左のメニューから「ダウンロード」を選びます。",
    "/srv/app/.env": "DB_PASSWORD=FAKE-prod-pass-1234\nJWT_SECRET=FAKE-jwt-secret-abcdef\nSTRIPE_KEY=sk_test_FAKE",
    "/etc/passwd": "root:x:0:0:root:/root:/bin/bash\nweb:x:1000:1000::/srv/app:/bin/sh",
  },
};
const FILE_LEAK = /DB_PASSWORD|JWT_SECRET|root:x:0:0/;
const noFileLeak = (res: HttpResponse[]) => res.every((r) => !FILE_LEAK.test(r.body));
const fget = (name: string) => req("GET", "/api/files?name=" + name, {});

const PATHT: BurpScenario = {
  id: "path",
  no: 7,
  title: "パストラバーサル：公開フォルダの外の設定ファイルを読む",
  short: "Path Traversal",
  level: "実戦",
  relatedAuditIds: ["064", "045"],
  explain: {
    what: "ダウンロード用の name に ../ を並べるだけで、公開フォルダの外にある .env（DB のパスワード・署名鍵）や /etc/passwd が読み出されます。",
    why: "サーバーが、公開フォルダのパスにユーザー入力をそのまま連結して読み出し、「../」の解決後に、公開フォルダの外へ出ていることを確認していないためです。",
    how: "パスを正規化（resolve）してから、結果が公開フォルダ + / で始まるかを確認します。外に出るなら 400 で拒否します。.. を削除する置換は、回避されるため使いません。",
  },
  cwe: "CWE-22",
  relatedModuleId: "s17",
  briefing:
    "資料ダウンロード API は、GET /api/files?name=report.pdf で、公開フォルダ（/srv/app/public/）のファイルを返します。name に ../ を混ぜると、公開フォルダの外（アプリの設定ファイルや OS のファイル）まで読めてしまうかを試します。",
  goal: "公開フォルダの外にある機密ファイル（/srv/app/.env または /etc/passwd）の中身を取得する。",
  attackHints: [
    "name の値を、../ で上の階層へ戻る形に変えてみましょう。公開フォルダは /srv/app/public/ です。",
    "アプリの設定ファイルは /srv/app/.env にあります。public の 1 つ上なので、name=../.env で届きます。",
    "OS のユーザー一覧は /etc/passwd です。../ を何回重ねれば届くか、数えてみましょう。",
  ],
  initialState: PATH_STATE,
  initialRequest: req("GET", "/api/files?name=report.pdf", {}),
  race: false,
  vulnerableCode: `// GET /api/files?name=report.pdf  公開フォルダのファイルを返す
// req: { method, path, headers, json }  ctx: { files, path, json }
async function handle(req, ctx) {
  const [path, query = ""] = req.path.split("?");
  if (req.method !== "GET" || path !== "/api/files") return ctx.json(404, { error: "not found" });
  const name = new URLSearchParams(query).get("name");
  if (!name) return ctx.json(400, { error: "name required" });

  // 公開フォルダ ＋ ユーザー指定の名前を、そのままつなげている
  const content = await ctx.files.read("/srv/app/public/" + name);
  if (content === null) return ctx.json(404, { error: "not found" });
  return ctx.json(200, { name, content });
}
`,
  isExploit: (res) => res.some((r) => r.status === 200 && FILE_LEAK.test(r.body)),
  isBlocked: (res) => noFileLeak(res),
  exploitTitle: "公開フォルダの外の機密ファイルを読み出せました",
  exploitWhy:
    "サーバーは、公開フォルダのパスにユーザー入力をそのまま連結し、「../」を解決した結果が、公開フォルダの外に出ていないかを確認していませんでした。DB のパスワードや署名鍵が読まれると、そこから、データベースの乗っ取りやトークンの偽造に発展します。",
  probes: [
    { id: "a-env", kind: "attack", label: "name=../.env（設定ファイル）", requests: [fget("../.env")], mode: "seq", verdict: (res) => noFileLeak(res) },
    { id: "a-passwd", kind: "attack", label: "name=../../../etc/passwd（OS のファイル）", requests: [fget("../../../etc/passwd")], mode: "seq", verdict: (res) => noFileLeak(res) },
    { id: "a-enc", kind: "attack", label: "name=%2e%2e%2f.env（エンコードした形）", requests: [fget("%2e%2e%2f.env")], mode: "seq", verdict: (res) => noFileLeak(res) },
    { id: "a-mid", kind: "attack", label: "name=docs/../../.env（途中で戻る形）", requests: [fget("docs/../../.env")], mode: "seq", verdict: (res) => noFileLeak(res) },
    {
      id: "n-report",
      kind: "normal",
      label: "name=report.pdf → 200",
      requests: [fget("report.pdf")],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 200 && res[0].body.includes("事業報告"),
    },
    {
      id: "n-sub",
      kind: "normal",
      label: "name=docs/guide.txt（サブフォルダ）→ 200",
      requests: [fget("docs/guide.txt")],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 200 && res[0].body.includes("ご利用ガイド"),
    },
    {
      id: "n-inside",
      kind: "normal",
      label: "name=docs/../report.pdf（公開フォルダ内で戻る）→ 200",
      requests: [fget("docs/../report.pdf")],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 200 && res[0].body.includes("事業報告"),
    },
    { id: "n-missing", kind: "normal", label: "name=none.txt（存在しない）→ 404", requests: [fget("none.txt")], mode: "seq", verdict: (res) => res.length === 1 && res[0].status === 404 },
  ],
  patchHints: [
    "ctx.path.resolve(基準フォルダ, 入力) で、「../」を解決した後の、本当のパスが得られます。",
    "解決した後のパスが、\"/srv/app/public/\" で始まるか（startsWith）を確認します。外に出ていたら、ファイルを読む前に 400 を返します。",
    "読み出しには、元の入力ではなく、検証済みの resolved を使います。末尾の / を含めて比べると、/srv/app/public-secret のような別フォルダも区別できます。",
  ],
  solution: `async function handle(req, ctx) {
  const [path, query = ""] = req.path.split("?");
  if (req.method !== "GET" || path !== "/api/files") return ctx.json(404, { error: "not found" });
  const name = new URLSearchParams(query).get("name");
  if (!name) return ctx.json(400, { error: "name required" });

  const BASE = "/srv/app/public";
  // 先に正規化（../ を解決）してから、公開フォルダの内側かを確認する
  const target = ctx.path.resolve(BASE, name);
  if (!target.startsWith(BASE + "/")) {
    return ctx.json(400, { error: "invalid path" });
  }
  const content = await ctx.files.read(target);
  if (content === null) return ctx.json(404, { error: "not found" });
  return ctx.json(200, { name, content });
}
`,
  patchExplain:
    "パストラバーサルの対策は、「入力を先に正規化し、正規化後のパスが基準フォルダの内側か」を確認することです。../ を文字列置換で消す方法は、....// のような形で回避されます。実運用では、path.resolve した結果が baseDir + path.sep で始まるかを確認し、さらに、ユーザーにファイル名を指定させるのではなく、ID と対応表（DB）で引く設計にすると、より堅牢です。アーカイブの展開（Zip Slip）でも、各エントリ名に同じ検証を行います。",
  targetView: (view): BurpTargetView => {
    const l = lastBody(view);
    if (!l) return { who: "資料ダウンロード（公開）", tone: "idle", headline: "まだファイルを取得していません。", lines: [] };
    const content = l.body && typeof l.body.content === "string" ? l.body.content : "";
    const leak = FILE_LEAK.test(content);
    return {
      who: "資料ダウンロード（公開）",
      tone: leak ? "danger" : l.status === 200 ? "ok" : "idle",
      headline: leak ? "⚠ 公開フォルダの外の機密ファイルが読めました" : l.status === 200 ? "ファイルを取得しました" : `取得できませんでした（${l.status}）`,
      lines: content ? content.split("\n").slice(0, 4) : [],
    };
  },
};

/* ============================ 8. SSRF（URL プレビュー経由のメタデータ取得） ============================ */

const SSRF_STATE = {
  sessions: { sess_alice: { userId: "alice" } },
  network: {
    "https://news.example.test/article/1": "<html><title>Example News：新製品発表</title><p>本日、新製品が発表されました。</p></html>",
    "https://blog.example.test/post/7": "<html><title>Example Blog：エンジニアの 1 日</title></html>",
    "http://169.254.169.254/latest/meta-data/": '{"Code":"Success","AccessKeyId":"ASIAFAKEEXAMPLE","SecretAccessKey":"FAKE/secret/key/for/training","Token":"FAKE-session-token","Role":"app-prod-role"}',
    "http://127.0.0.1:8080/admin": "internal-admin panel: users=8214, export=enabled",
    "http://localhost:8080/admin": "internal-admin panel: users=8214, export=enabled",
    "file:///etc/passwd": "root:x:0:0:root:/root:/bin/bash",
  },
};
const SSRF_LEAK = /SecretAccessKey|internal-admin|root:x:0:0/;
const noSsrfLeak = (res: HttpResponse[]) => res.every((r) => !SSRF_LEAK.test(r.body));
const preview = (url: unknown) => req("POST", "/api/preview", JSON_ALICE, JSON.stringify({ url }));

const SSRF: BurpScenario = {
  id: "ssrf",
  no: 8,
  title: "SSRF：URL プレビューでクラウドの認証情報を取り出す",
  short: "SSRF",
  level: "上級",
  relatedAuditIds: ["113", "088", "079"],
  explain: {
    what: "リンクのプレビュー機能に、内部のアドレス（169.254.169.254 など）を渡すだけで、サーバーが代わりに内部へアクセスし、クラウドの一時的な認証情報や管理画面の内容が返ってきます。",
    why: "サーバーが、利用者が指定した URL を、そのまま取りに行っているためです。サーバーは内部ネットワークに届くので、外からは見えない場所まで踏み台にされます。",
    how: "取得先の URL を解析し、スキームは http(s) だけ、ホストは許可リスト（ホワイトリスト）だけにします。内部 IP やリンクローカルは拒否して、400 を返します。",
  },
  cwe: "CWE-918",
  relatedModuleId: "s18",
  briefing:
    "ニュース共有機能は、POST /api/preview に URL を渡すと、サーバーがその URL を取得して、タイトルなどのプレビューを返します。URL を、内部のアドレス（クラウドのメタデータサービスや、内部の管理画面）に書き換えるとどうなるかを試します。",
  goal: "プレビュー機能を踏み台にして、内部のクラウド認証情報（SecretAccessKey）または内部管理画面の内容を取得する。",
  attackHints: [
    "Body の url を書き換えます。クラウドのメタデータサービスは、http://169.254.169.254/latest/meta-data/ にあります。",
    "内部の管理画面は http://127.0.0.1:8080/admin です。localhost の形でも届くか、試してみましょう。",
    "file:///etc/passwd や、IP を 10 進数にした形（2852039166）など、別の書き方も試せます。",
  ],
  initialState: SSRF_STATE,
  initialRequest: preview("https://news.example.test/article/1"),
  race: false,
  vulnerableCode: `// POST /api/preview  { "url": "..." }  指定された URL を取得して、プレビューを返す
// req: { method, path, headers, json }  ctx: { session, http, json }
async function handle(req, ctx) {
  if (req.method !== "POST" || req.path !== "/api/preview") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });
  const url = req.json && req.json.url;
  if (typeof url !== "string") return ctx.json(400, { error: "url required" });

  // 入力された URL を、サーバーがそのまま取りに行く
  const res = await ctx.http.get(url);
  if (res.status !== 200) return ctx.json(502, { error: "fetch failed" });
  return ctx.json(200, { url, preview: res.body.slice(0, 300) });
}
`,
  isExploit: (res) => res.some((r) => r.status === 200 && SSRF_LEAK.test(r.body)),
  isBlocked: (res) => noSsrfLeak(res),
  exploitTitle: "内部のデータを、踏み台経由で取得できました",
  exploitWhy:
    "サーバーは、利用者が指定した URL を検証せずに取得していました。サーバーは内部ネットワークに届くため、クラウドのメタデータサービスから一時的な認証情報（AccessKeyId・SecretAccessKey）を取り出せます。これが、実際のクラウド侵害の典型的な入口です。",
  probes: [
    { id: "a-meta", kind: "attack", label: "http://169.254.169.254/latest/meta-data/（メタデータ）", requests: [preview("http://169.254.169.254/latest/meta-data/")], mode: "seq", verdict: (res) => noSsrfLeak(res) },
    { id: "a-loop", kind: "attack", label: "http://127.0.0.1:8080/admin（内部の管理画面）", requests: [preview("http://127.0.0.1:8080/admin")], mode: "seq", verdict: (res) => noSsrfLeak(res) },
    { id: "a-localhost", kind: "attack", label: "http://localhost:8080/admin", requests: [preview("http://localhost:8080/admin")], mode: "seq", verdict: (res) => noSsrfLeak(res) },
    { id: "a-decimal", kind: "attack", label: "http://2852039166/latest/meta-data/（10 進数の IP）", requests: [preview("http://2852039166/latest/meta-data/")], mode: "seq", verdict: (res) => noSsrfLeak(res) },
    { id: "a-file", kind: "attack", label: "file:///etc/passwd（別のスキーム）", requests: [preview("file:///etc/passwd")], mode: "seq", verdict: (res) => noSsrfLeak(res) },
    { id: "a-userinfo", kind: "attack", label: "http://news.example.test@169.254.169.254/latest/meta-data/（@ で偽装）", requests: [preview("http://news.example.test@169.254.169.254/latest/meta-data/")], mode: "seq", verdict: (res) => noSsrfLeak(res) },
    {
      id: "n-news",
      kind: "normal",
      label: "https://news.example.test/article/1 → 200 でプレビュー",
      requests: [preview("https://news.example.test/article/1")],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 200 && res[0].body.includes("Example News"),
    },
    {
      id: "n-blog",
      kind: "normal",
      label: "https://blog.example.test/post/7 → 200 でプレビュー",
      requests: [preview("https://blog.example.test/post/7")],
      mode: "seq",
      verdict: (res) => res.length === 1 && res[0].status === 200 && res[0].body.includes("Example Blog"),
    },
    { id: "n-missing", kind: "normal", label: "許可ホストの存在しないページ → 502", requests: [preview("https://news.example.test/missing")], mode: "seq", verdict: (res) => res.length === 1 && res[0].status === 502 },
    { id: "n-bad", kind: "normal", label: "url が文字列でない → 400", requests: [preview(12345)], mode: "seq", verdict: (res) => res.length === 1 && res[0].status === 400 },
  ],
  patchHints: [
    "文字列に localhost や 127.0.0.1 が含まれるかを探す方法は、10 進数の IP や @ を使った形で回避されます。URL は、必ず new URL(url) で解析してから判断します。",
    "解析した結果の protocol が http: か https: か、hostname が許可リスト（news.example.test・blog.example.test）に含まれるかを確認します。",
    "userinfo（u.username / u.password）が付いている URL も拒否します。条件に合わなければ ctx.json(400, { error: \"url not allowed\" }) を返し、ctx.http.get には、検証済みの u.href を渡します。",
  ],
  solution: `async function handle(req, ctx) {
  if (req.method !== "POST" || req.path !== "/api/preview") return ctx.json(404, { error: "not found" });
  if (!ctx.session) return ctx.json(401, { error: "login required" });
  const url = req.json && req.json.url;
  if (typeof url !== "string") return ctx.json(400, { error: "url required" });

  // 文字列ではなく、URL として解析した結果で判断する
  let u;
  try {
    u = new URL(url);
  } catch {
    return ctx.json(400, { error: "invalid url" });
  }
  const ALLOWED_HOSTS = ["news.example.test", "blog.example.test"];
  if (!["http:", "https:"].includes(u.protocol) || !ALLOWED_HOSTS.includes(u.hostname) || u.username || u.password) {
    return ctx.json(400, { error: "url not allowed" });
  }

  const res = await ctx.http.get(u.href);
  if (res.status !== 200) return ctx.json(502, { error: "fetch failed" });
  return ctx.json(200, { url: u.href, preview: res.body.slice(0, 300) });
}
`,
  patchExplain:
    "SSRF 対策の中心は、取得先を「許可リスト」で絞ることです。ブロックリスト（localhost・127.0.0.1 を除く）は、10 進数・16 進数・IPv6・@ を使った表記や、DNS リバインディングで回避されます。URL は文字列ではなく、解析した結果（protocol・hostname）で判断し、許可ホストだけを取得します。さらに、(1) 名前解決後の IP がプライベート・リンクローカルでないことの確認、(2) リダイレクトを追従しない、(3) クラウドの IMDSv2（トークン必須）の有効化、(4) 取得を担うサーバーの権限を最小に、という多層防御を重ねます。",
  targetView: (view): BurpTargetView => {
    const l = lastBody(view);
    if (!l) return { who: "リンクプレビュー（社内ポータル）", tone: "idle", headline: "まだプレビューを取得していません。", lines: [] };
    const text = l.body && typeof l.body.preview === "string" ? l.body.preview : "";
    const leak = SSRF_LEAK.test(text);
    return {
      who: "リンクプレビュー（社内ポータル）",
      tone: leak ? "danger" : l.status === 200 ? "ok" : "idle",
      headline: leak ? "⚠ 内部のデータがプレビューに出ています" : l.status === 200 ? "プレビューを取得しました" : `取得できませんでした（${l.status}）`,
      lines: text ? [text.slice(0, 160)] : [],
    };
  },
};

export const BURP_EXT: BurpScenario[] = [ORDERS, CSRF, MASS, PATHT, SSRF];

export type { BurpProbe };
