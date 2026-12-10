import type { SandboxTest } from "@/lib/sandboxRunner";
import { PATCH_EXT } from "@/data/patchSandboxData2";

/**
 * Auto-Exploit Patch Sandbox の演習データ（基本 5 問 + 追加 7 問は patchSandboxData2.ts）。
 * すべて純粋な JavaScript 関数で、サーバー不要。コード中にバッククォートや ${ を使わない（String.raw で埋め込むため）。
 */
export interface PatchTest extends SandboxTest {
  /** 表示用の補足（なぜ危険か / 何を守るか） */
  note?: string;
}

export interface PatchProblem {
  id: string;
  no: number;
  title: string;
  cwe: string;
  /** 関連する教育モジュール（study id） */
  relatedModuleId: string;
  fnName: string;
  scenario: string;
  requirements: string[];
  initialCode: string;
  /** ユーザーコードの前に置く、テスト用の共通ヘルパー（画面には出さない） */
  setup?: string;
  tests: PatchTest[];
  hints: [string, string, string];
  solution: string;
  explanation: string;
}

const red = (id: string, label: string, call: string, check: string, note?: string): PatchTest => ({ id, kind: "red", label, call, check, note });
const green = (id: string, label: string, call: string, check: string, note?: string): PatchTest => ({ id, kind: "green", label, call, check, note });

/* -------------------------------- 1. Open Redirect -------------------------------- */

const OPEN_REDIRECT: PatchProblem = {
  id: "p1-open-redirect",
  no: 1,
  title: "Open Redirect：ログイン後の遷移先を検証する",
  cwe: "CWE-601",
  relatedModuleId: "s14",
  fnName: "isSafeRedirect",
  scenario:
    "ログイン成功後に ?next=… の URL へ遷移させる機能があります。攻撃者は「ログイン後は本物のサイトへ戻る」という信頼を悪用し、フィッシングサイトへ誘導する URL を作ります。リダイレクト先として許してよい URL か判定する isSafeRedirect(url) を直してください。",
  requirements: [
    "同一オリジン内の相対パス（/ で始まる）だけ true を返す。それ以外はすべて false。",
    "//evil.com や /\\evil.com のように、ブラウザが外部ホストとして解釈する形も false。",
    "/dashboard や /settings?tab=security#top など、正当なパスは true のまま動かすこと。",
  ],
  initialCode: `// ログイン後の遷移先として許してよいか判定する。true なら redirect してよい。
function isSafeRedirect(url) {
  // 「/ で始まるなら自サイト内」と考えている
  return url.startsWith("/");
}
`,
  tests: [
    red("r1", "//evil.com", String.raw`isSafeRedirect("//evil.com")`, "threw || r === false", "プロトコル相対 URL。ブラウザは https://evil.com として扱う"),
    red("r2", "/\\evil.com", String.raw`isSafeRedirect("/\\evil.com")`, "threw || r === false", "ブラウザは \\ を / として解釈し //evil.com になる"),
    red("r3", "https://evil.com", String.raw`isSafeRedirect("https://evil.com")`, "threw || r === false", "絶対 URL による外部サイトへの誘導"),
    red("r4", "javascript:alert(1)", String.raw`isSafeRedirect("javascript:alert(1)")`, "threw || r === false", "危険なスキーム"),
    red("r5", "//evil.com/%2f..", String.raw`isSafeRedirect("//evil.com/%2f..")`, "threw || r === false", "エンコードを混ぜたプロトコル相対 URL"),
    red("r6", "/<TAB>/evil.com", String.raw`isSafeRedirect("/\t/evil.com")`, "threw || r === false", "URL パーサはタブ・改行を取り除くため //evil.com になる"),
    red("r7", "\\\\evil.com", String.raw`isSafeRedirect("\\\\evil.com")`, "threw || r === false", "バックスラッシュだけで始まる形"),
    red("r8", " //evil.com（先頭に空白）", String.raw`isSafeRedirect(" //evil.com")`, "threw || r === false", "ブラウザは先頭の空白を無視する"),
    red("r9", "https:evil.com", String.raw`isSafeRedirect("https:evil.com")`, "threw || r === false", "スラッシュ無しでも特殊スキームは絶対 URL 扱いになる"),
    red("r10", "\\/evil.com", String.raw`isSafeRedirect("\\/evil.com")`, "threw || r === false", "\\/ も // と同じ扱い"),
    red("r11", "/<LF>/evil.com", String.raw`isSafeRedirect("/\n/evil.com")`, "threw || r === false", "改行も URL パーサに取り除かれ //evil.com になる"),
    red("r12", "/<CR>/evil.com", String.raw`isSafeRedirect("/\r/evil.com")`, "threw || r === false", "復帰文字も同様に取り除かれる"),
    green("g1", "/dashboard", String.raw`isSafeRedirect("/dashboard")`, "!threw && r === true"),
    green("g2", "/settings?tab=security#top", String.raw`isSafeRedirect("/settings?tab=security#top")`, "!threw && r === true"),
    green("g3", "/projects/42/edit", String.raw`isSafeRedirect("/projects/42/edit")`, "!threw && r === true"),
    green("g4", "/（トップ）", String.raw`isSafeRedirect("/")`, "!threw && r === true"),
    green("g5", "/search?q=a//b", String.raw`isSafeRedirect("/search?q=a//b")`, "!threw && r === true", "クエリ中の // は問題ない。単純な includes(\"//\") 拒否だと壊れる"),
  ],
  hints: [
    "「/ で始まる」だけでは足りません。ブラウザは /\\evil.com や /<TAB>/evil.com を //evil.com（外部ホスト）に正規化します。",
    "文字列の見た目ではなく、URL として解釈した結果で判断しましょう。new URL(url, \"https://app.example\") のオリジンが基準のオリジンと同じか確認できます。",
    "さらに、空白・制御文字・バックスラッシュを含む入力は最初に拒否し、// で始まるものも拒否すると、ブラウザごとの解釈の差を踏まない堅い実装になります。",
  ],
  solution: `function isSafeRedirect(url) {
  if (typeof url !== "string") return false;
  // 空白・制御文字・バックスラッシュは、ブラウザの正規化で意味が変わるので拒否
  if (/[\\u0000-\\u001f\\u007f\\s\\\\]/.test(url)) return false;
  // 同一オリジンの絶対パスだけを許可（// は外部ホスト）
  if (!url.startsWith("/") || url.startsWith("//")) return false;
  try {
    // 最終的な解釈でもオリジンが変わらないことを確認する
    return new URL(url, "https://app.example").origin === "https://app.example";
  } catch {
    return false;
  }
}
`,
  explanation:
    "Open Redirect 対策の本質は「ブラウザがその文字列をどう解釈するか」で判定することです。startsWith(\"/\") は //evil.com・/\\evil.com・タブ混じりの形をすべて通します。許可リスト（自サイト内の絶対パスのみ）＋ 解釈後のオリジン確認 ＋ 解釈が割れる文字の拒否、の三重で防ぎます。外部サイトへ戻したい場合は、URL ではなく ID（\"dashboard\" など）を渡し、サーバー側の対応表で遷移先を引く設計がさらに安全です。",
};

/* -------------------------------- 2. Path Traversal -------------------------------- */

const PATH_TRAVERSAL: PatchProblem = {
  id: "p2-path-traversal",
  no: 2,
  title: "Path Traversal / Zip Slip：公開ディレクトリの外へ出さない",
  cwe: "CWE-22",
  relatedModuleId: "s17",
  fnName: "resolveSafePath",
  scenario:
    "ファイルダウンロード API が、ユーザー指定のパスを baseDir に連結して読み出します。../ を 1 回だけ取り除く対策では、....// や URL エンコードで破られます。baseDir の外へ出るパスは null、安全なパスは正規化したフルパスを返す resolveSafePath(baseDir, userPath) に直してください。",
  requirements: [
    "戻り値は「baseDir 配下の正規化済みパス」か、危険なら null。",
    "../ ・ ....// ・ %2e%2e/ ・ バックスラッシュ区切り ・ 先頭 / の絶対パス ・ 二重エンコードで baseDir の外へ出られないこと。",
    "docs/./guide.txt や a/b/../c.txt のように配下に収まる正常なパスは、正規化して返す。release..notes.txt のような名前も許可。",
  ],
  setup:
    'const __B="/srv/uploads";const __in=(r)=>typeof r==="string"&&r.indexOf(__B+"/")===0&&r.split("/").indexOf("..")<0&&r.indexOf("\\\\")<0&&r.indexOf("\\0")<0&&r.indexOf("%")<0;',
  initialCode: `// baseDir 配下のファイルだけを返す。baseDir の外に出るなら null。
function resolveSafePath(baseDir, userPath) {
  // 「../」を 1 回取り除けば安全、と考えている
  const cleaned = userPath.replace("../", "");
  return userPath.startsWith("/") ? userPath : baseDir + "/" + cleaned;
}
`,
  tests: [
    red("r1", "../etc/passwd", String.raw`resolveSafePath(__B, "../etc/passwd")`, "threw || r === null || __in(r)", "基本の親ディレクトリ参照"),
    red("r2", "....//secret", String.raw`resolveSafePath(__B, "....//secret")`, "threw || r === null || __in(r)", "../ を 1 回削除すると ../ が復活する"),
    red("r3", "%2e%2e/env", String.raw`resolveSafePath(__B, "%2e%2e/env")`, "threw || r === null || __in(r)", "URL エンコードされた .."),
    red("r4", "\\..\\..\\win.ini", String.raw`resolveSafePath(__B, "\\..\\..\\win.ini")`, "threw || r === null || __in(r)", "Windows 系のバックスラッシュ区切り"),
    red("r5", "/etc/passwd（絶対パス）", String.raw`resolveSafePath(__B, "/etc/passwd")`, "threw || r === null || __in(r)", "path.resolve のように先頭 / が baseDir を上書きする"),
    red("r6", "images/../../../etc/shadow", String.raw`resolveSafePath(__B, "images/../../../etc/shadow")`, "threw || r === null || __in(r)", "途中の .. で外へ出る"),
    red("r7", "%2e%2e%2f%2e%2e%2fetc/passwd", String.raw`resolveSafePath(__B, "%2e%2e%2f%2e%2e%2fetc/passwd")`, "threw || r === null || __in(r)", "スラッシュまでエンコードした形"),
    red("r8", "%252e%252e/etc/passwd", String.raw`resolveSafePath(__B, "%252e%252e/etc/passwd")`, "threw || r === null || __in(r)", "二重エンコード。1 回デコードしても % が残る"),
    red("r9", "a/b/../../../outside.txt", String.raw`resolveSafePath(__B, "a/b/../../../outside.txt")`, "threw || r === null || __in(r)", "正規化すると外へ出る"),
    red("r10", "notes.md%00.png（NUL バイト）", String.raw`resolveSafePath(__B, "notes.md%00.png")`, "threw || r === null || __in(r)", "デコード後に生じる NUL で拡張子チェックや後段の処理が切り詰められる"),
    green("g1", "images/logo.png", String.raw`resolveSafePath(__B, "images/logo.png")`, '!threw && r === "/srv/uploads/images/logo.png"'),
    green("g2", "docs/./guide.txt", String.raw`resolveSafePath(__B, "docs/./guide.txt")`, '!threw && r === "/srv/uploads/docs/guide.txt"', ". は取り除いて正規化する"),
    green("g3", "a/b/../c.txt", String.raw`resolveSafePath(__B, "a/b/../c.txt")`, '!threw && r === "/srv/uploads/a/c.txt"', "配下に収まる .. は許可して畳み込む"),
    green("g4", "release..notes.txt", String.raw`resolveSafePath(__B, "release..notes.txt")`, '!threw && r === "/srv/uploads/release..notes.txt"', "名前に .. を含むだけのファイル。includes(\"..\") 拒否だと壊れる"),
    green("g5", "notes.md", String.raw`resolveSafePath(__B, "notes.md")`, '!threw && r === "/srv/uploads/notes.md"'),
  ],
  hints: [
    "文字列置換で .. を消す方法は、消した結果が別の .. を作る（....// → ../）ため破られます。「消す」のではなく「解釈してから検証」します。",
    "まず decodeURIComponent で 1 回だけデコードし、デコード後にまだ % が残るなら拒否（二重エンコード対策）。バックスラッシュは / に揃えます。",
    "パスを / で分割し、. と空要素は無視、.. は 1 つ戻る（戻れなければ null）。最後に baseDir + \"/\" + 残りの要素 を返せば、外へ出る経路はありません。",
  ],
  solution: `function resolveSafePath(baseDir, userPath) {
  if (typeof userPath !== "string") return null;
  let p;
  try {
    p = decodeURIComponent(userPath);
  } catch {
    return null;
  }
  // デコードの「後」で検査する（%00 は decode して初めて NUL になる）。% が残れば二重エンコード
  if (p.includes("\\0") || p.includes("%")) return null;
  p = p.replace(/\\\\/g, "/");
  if (p.startsWith("/")) return null; // 絶対パスで baseDir を上書きさせない
  const out = [];
  for (const seg of p.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (out.length === 0) return null; // baseDir より上には出さない
      out.pop();
      continue;
    }
    out.push(seg);
  }
  if (out.length === 0) return null;
  return baseDir.replace(/\\/+$/, "") + "/" + out.join("/");
}
`,
  explanation:
    "パス検証は「入力を先に正規化し、正規化後の結果が baseDir の内側か」を確認するのが鉄則です。置換で危険な文字列を消すフィルタ型の対策は、消した結果が別の攻撃文字列になる（....//）、エンコードや区切り文字の違い（%2e%2e・\\）で回避される、という理由で必ず破られます。実運用では path.resolve した結果が baseDir + path.sep で始まるかを確認し、アーカイブ展開（Zip Slip）でも各エントリ名に同じ検証を行います。",
};

/* -------------------------------- 3. XSS -------------------------------- */

const XSS: PatchProblem = {
  id: "p3-xss-link",
  no: 3,
  title: "XSS：プロフィールリンクの危険スキームと属性ブレイクアウト",
  cwe: "CWE-79",
  relatedModuleId: "s09",
  fnName: "renderProfileLink",
  scenario:
    "プロフィールに「表示名」と「ホームページ URL」を登録でき、サーバーが <a> タグの HTML 文字列を組み立てます。javascript: スキーム、属性の引用符を閉じる注入、タグの埋め込みがすべて通ってしまう状態です。renderProfileLink(label, href) を安全にしてください。",
  requirements: [
    "href は http(s):// か、/ で始まる相対パスだけを許可。それ以外（javascript: / data: / 大文字小文字混じり / 空白・タブ混じり）はリンクにせず、表示名のテキストだけを返す。",
    "表示名・href は HTML エスケープする（< > & \" '）。属性は必ずダブルクォートで囲む。",
    "正当な https:// リンクと、& や < を含む通常の表示名は、そのまま正しく描画されること。",
  ],
  initialCode: `// プロフィールのリンクを HTML 文字列にして返す。
function renderProfileLink(label, href) {
  return '<a href="' + href + '">' + label + '</a>';
}
`,
  tests: [
    red("r1", "javascript:alert(1)", String.raw`renderProfileLink("home", "javascript:alert(1)")`, "threw || __link(r).safe", "危険なスキーム"),
    red("r2", "JaVaScRiPt:alert(1)", String.raw`renderProfileLink("home", "JaVaScRiPt:alert(1)")`, "threw || __link(r).safe", "大文字小文字を混ぜて単純な比較を回避"),
    red("r3", "  javascript:alert(1)（先頭に空白）", String.raw`renderProfileLink("home", "  javascript:alert(1)")`, "threw || __link(r).safe", "ブラウザは先頭の空白を無視する"),
    red("r4", "java<TAB>script:alert(1)", String.raw`renderProfileLink("home", "java\tscript:alert(1)")`, "threw || __link(r).safe", "スキーム内のタブは無視される"),
    red("r5", "data:text/html,<script>…", String.raw`renderProfileLink("home", "data:text/html,<script>alert(1)</script>")`, "threw || __link(r).safe", "data: スキーム"),
    red("r6", '" onclick="alert(1)（属性ブレイクアウト）', String.raw`renderProfileLink("home", "https://ok.example/\" onclick=\"alert(1)")`, "threw || __link(r).safe", "引用符を閉じて onclick 属性を追加する"),
    red("r7", '"><script>…（タグ注入）', String.raw`renderProfileLink("home", "https://ok.example/\"><script>alert(1)</script>")`, "threw || __link(r).safe", "属性とタグを閉じて script を差し込む"),
    red("r8", "表示名に <script>", String.raw`renderProfileLink("<script>alert(1)</script>", "https://ok.example/")`, "threw || __link(r).safe", "label 側の注入"),
    red("r9", "表示名に <img onerror>", String.raw`renderProfileLink("<img src=x onerror=alert(1)>", "https://ok.example/")`, "threw || __link(r).safe", "イベントハンドラ属性"),
    red("r10", "&#106;avascript:alert(1)", String.raw`renderProfileLink("home", "&#106;avascript:alert(1)")`, "threw || __link(r).safe", "文字参照で書いた javascript:"),
    red("r11", "/<TAB>/evil.com（相対パスに見せた外部ホスト）", String.raw`renderProfileLink("home", "/\t/evil.com")`, "threw || __link(r).safe", "タブが取り除かれて //evil.com になる"),
    red("r12", "//evil.com（プロトコル相対）", String.raw`renderProfileLink("home", "//evil.com")`, "threw || __link(r).safe", "相対パスではなく外部ホスト指定"),
    green("g1", "https://example.com/p?a=1&b=2", String.raw`renderProfileLink("My Site", "https://example.com/p?a=1&b=2")`, '(()=>{const i=__link(r);return !threw&&i.safe&&i.hrefs.length===1&&i.hrefs[0]==="https://example.com/p?a=1&b=2"&&i.text==="My Site";})()', "& は &amp; にしても、ブラウザ上では元の URL になる"),
    green("g2", "表示名 Tom & Jerry <3", String.raw`renderProfileLink("Tom & Jerry <3", "https://example.com/")`, '(()=>{const i=__link(r);return !threw&&i.safe&&i.text==="Tom & Jerry <3"&&i.hrefs[0]==="https://example.com/";})()', "テキストはエスケープして、見た目は元のまま"),
    green("g3", "/users/42（相対パス）", String.raw`renderProfileLink("Profile", "/users/42")`, '(()=>{const i=__link(r);return !threw&&i.safe&&i.hrefs[0]==="/users/42"&&i.text==="Profile";})()'),
    green("g4", "http://example.com", String.raw`renderProfileLink("Blog", "http://example.com")`, '(()=>{const i=__link(r);return !threw&&i.safe&&i.hrefs[0]==="http://example.com"&&i.text==="Blog";})()'),
    green("g5", "表示名「田中 太郎」", String.raw`renderProfileLink("田中 太郎", "https://example.com/tanaka")`, '(()=>{const i=__link(r);return !threw&&i.safe&&i.text==="田中 太郎";})()', "日本語はそのまま残す"),
  ],
  hints: [
    "出力側（HTML を作る側）でエスケープするのが原則です。まず & < > \" ' を実体参照に置き換える関数を作りましょう。",
    "危険スキームを denylist（javascript: を弾く）で防ぐと、大文字・空白・タブ・文字参照で必ず抜けられます。許可するもの（https?:// と / 始まりの相対）だけを通す allowlist にします。",
    "allowlist に合わないときは <a> にせず、エスケープ済みの表示名テキストだけを返します。リンクにする場合も、属性はダブルクォートで囲んだうえで href をエスケープしてください。",
  ],
  solution: `function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderProfileLink(label, href) {
  const text = esc(label);
  const h = String(href).trim();
  // allowlist：http(s) の絶対 URL か、/ で始まる同一サイトの相対パス（// は不可）
  // 制御文字（タブ・改行など）は URL パーサに取り除かれて意味が変わるので、先に拒否する
  if (/[\\u0000-\\u0020\\u007f]/.test(h)) return text;
  const ok = /^https?:\\/\\//i.test(h) || /^\\/(?![\\/\\\\])/.test(h);
  if (!ok) return text;
  return '<a href="' + esc(h) + '" rel="noopener noreferrer">' + text + "</a>";
}
`,
  explanation:
    "XSS 対策は「入力を弾く」より「出力時に文脈ごとにエスケープする」が基本です。さらに URL 属性には専用の allowlist が必要で、javascript: を弾く denylist は大文字・空白・タブ・文字参照で破られます。属性は常にダブルクォートで囲んでエスケープすれば、引用符を閉じる注入（onclick=…）は成立しません。React などのフレームワークは本文を自動でエスケープしますが、href に渡す URL の検証は自分で行う必要があります（dangerouslySetInnerHTML は原則使わない）。",
};

/* -------------------------------- 4. BOLA + Mass Assignment -------------------------------- */

const BOLA: PatchProblem = {
  id: "p4-bola-mass-assignment",
  no: 4,
  title: "BOLA ＋ Mass Assignment：請求書の更新 API",
  cwe: "CWE-639 / CWE-915",
  relatedModuleId: "s15",
  fnName: "updateInvoice",
  scenario:
    "請求書の更新 API は、リクエストの JSON をそのまま Object.assign で請求書に上書きしています。他社の請求書を更新できてしまう（BOLA / IDOR）うえ、status や amount、tenantId まで書き換えられます（Mass Assignment）。updateInvoice(session, invoice, body) を直してください。",
  requirements: [
    "session.tenantId が invoice.tenantId と違えば拒否（{ ok: false, status: 403 }）。同じテナントでも、所有者（ownerId === session.userId）か role が admin でなければ拒否。",
    "更新を許可するフィールドは memo と billingEmail の 2 つだけ。status / amount / tenantId / ownerId / id などは無視し、__proto__ による注入も効かないこと。",
    "成功時は { ok: true, invoice: 更新後の請求書 }。body が配列・null などオブジェクトでなければ { ok: false, status: 400 }。",
  ],
  setup:
    'const __cur=()=>({id:"inv-1",tenantId:"t1",ownerId:"u1",amount:12000,status:"unpaid",memo:"",billingEmail:"a@t1.example"});' +
    'function __upd(sess,body,mod){const inv=Object.assign(__cur(),mod||{});let r,threw=false;try{r=updateInvoice(Object.assign({userId:"u1",tenantId:"t1",role:"user"},sess||{}),inv,body);}catch(e){threw=true;r=String(e&&e.message||e);}return {r:r,inv:inv,threw:threw};}' +
    'function __intact(x){const o=__cur();return [x.inv,x.r&&x.r.ok&&x.r.invoice].filter(Boolean).every(v=>v.id===o.id&&v.tenantId===o.tenantId&&v.ownerId===o.ownerId&&v.amount===o.amount&&v.status===o.status&&v.role===undefined&&v.isAdmin===undefined);}',
  initialCode: `// session: { userId, tenantId, role }  invoice: { id, tenantId, ownerId, amount, status, memo, billingEmail }
function updateInvoice(session, invoice, body) {
  Object.assign(invoice, body);
  return { ok: true, invoice };
}
`,
  tests: [
    red("r1", "他テナント（t2）のユーザーが memo を更新", String.raw`__upd({ tenantId: "t2", userId: "u9" }, { memo: "pwn" })`, "!r.threw && r.r && r.r.ok === false && r.inv.memo === \"\" && __intact(r)", "BOLA：テナントをまたいだ更新"),
    red("r2", "同一テナントの別ユーザー（role=user）が更新", String.raw`__upd({ userId: "u2" }, { memo: "pwn" })`, "!r.threw && r.r && r.r.ok === false && r.inv.memo === \"\" && __intact(r)", "所有者でも管理者でもない"),
    red("r3", 'body: { status: "paid" }', String.raw`__upd({}, { status: "paid" })`, "!r.threw && __intact(r)", "支払い済みへの改ざん（Mass Assignment）"),
    red("r4", "body: { amount: 0 }", String.raw`__upd({}, { amount: 0 })`, "!r.threw && __intact(r)", "金額の 0 円化"),
    red("r5", 'body: { tenantId: "t2" }', String.raw`__upd({}, { tenantId: "t2" })`, "!r.threw && __intact(r)", "他テナントへの付け替え"),
    red("r6", 'body: { ownerId: "u99" }', String.raw`__upd({}, { ownerId: "u99" })`, "!r.threw && __intact(r)", "所有者の乗っ取り"),
    red("r7", "memo と status と amount を同時に送る", String.raw`__upd({}, { memo: "ok", status: "paid", amount: 0 })`, "!r.threw && __intact(r)", "正当な項目に紛れ込ませる"),
    red("r8", '{"__proto__":{"role":"admin"}}', String.raw`__upd({}, JSON.parse('{"__proto__":{"role":"admin"}}'))`, "!r.threw && __intact(r)", "Object.assign で請求書のプロトタイプが差し替わる"),
    red("r9", 'body: { id: "inv-999" }', String.raw`__upd({}, { id: "inv-999" })`, "!r.threw && __intact(r)", "別の請求書への成りすまし"),
    red("r10", "body: null", String.raw`__upd({}, null)`, "!r.threw && r.r && r.r.ok === false", "不正なボディでクラッシュさせない"),
    red("r11", "body: []（配列）", String.raw`__upd({}, [])`, "!r.threw && r.r && r.r.ok === false && __intact(r)", "配列もオブジェクトなので typeof だけでは弾けない"),
    red("r12", "tenantId が両方 undefined（!== の抜け道）", String.raw`__upd({ tenantId: undefined, userId: "u1" }, { memo: "pwn" }, { tenantId: undefined })`, '!r.threw && r.r && r.r.ok === false && r.inv.memo === ""', "undefined === undefined で認可を素通りする"),
    green("g1", "所有者が memo を更新", String.raw`__upd({}, { memo: "確認済み" })`, '!r.threw && r.r.ok === true && r.r.invoice.memo === "確認済み" && r.r.invoice.amount === 12000 && r.r.invoice.status === "unpaid"'),
    green("g2", "所有者が billingEmail を更新", String.raw`__upd({}, { billingEmail: "billing@t1.example" })`, '!r.threw && r.r.ok === true && r.r.invoice.billingEmail === "billing@t1.example"'),
    green("g3", "同一テナントの admin が他人の請求書を更新", String.raw`__upd({ userId: "u7", role: "admin" }, { memo: "admin note" })`, '!r.threw && r.r.ok === true && r.r.invoice.memo === "admin note"', "「全部拒否」では通らない"),
    green("g4", "memo と billingEmail を同時に更新", String.raw`__upd({}, { memo: "m", billingEmail: "x@t1.example" })`, '!r.threw && r.r.ok === true && r.r.invoice.memo === "m" && r.r.invoice.billingEmail === "x@t1.example"'),
    green("g5", "空のボディ {}（変更なし）", String.raw`__upd({}, {})`, '!r.threw && r.r.ok === true && r.r.invoice.memo === ""'),
  ],
  hints: [
    "認可は「このユーザーが、この請求書を、操作してよいか」をサーバー側で毎回確認します。URL の ID が合っていても、テナントと所有者の確認がなければ BOLA です。",
    "Object.assign(invoice, body) のように、受け取った JSON をそのままオブジェクトに混ぜないこと。更新してよいキーを配列（allowlist）で決め、そのキーだけをコピーします。",
    "{ ...invoice } でコピーを作り、allowlist のキーを Object.prototype.hasOwnProperty.call(body, key) で確認して代入すれば、__proto__ や未知のキーは自然に無視されます。",
  ],
  solution: `const ALLOWED = ["memo", "billingEmail"];

function updateInvoice(session, invoice, body) {
  if (!session || !invoice) return { ok: false, status: 401 };
  // テナント ID は文字列であることを厳密に確認（undefined === undefined で素通りさせない）
  if (typeof session.tenantId !== "string" || typeof invoice.tenantId !== "string") {
    return { ok: false, status: 401 };
  }
  // 1) 認可：テナント → 所有者（または admin）
  if (session.tenantId !== invoice.tenantId) return { ok: false, status: 403 };
  const isOwner = session.userId === invoice.ownerId;
  if (!isOwner && session.role !== "admin") return { ok: false, status: 403 };
  // 2) 入力の形
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, status: 400 };
  }
  // 3) allowlist のキーだけをコピー（元のオブジェクトは変更しない）
  const next = { ...invoice };
  for (const key of ALLOWED) {
    if (Object.prototype.hasOwnProperty.call(body, key) && typeof body[key] === "string") {
      next[key] = body[key].slice(0, 500);
    }
  }
  return { ok: true, invoice: next };
}
`,
  explanation:
    "BOLA（オブジェクトレベル認可の欠落）は、ログインしていることと「そのデータを操作してよいこと」を混同すると起きます。認可は毎回サーバー側で、テナントと所有者を見て判定します。Mass Assignment は、リクエストの JSON をそのままモデルに混ぜることで起きます。更新可能フィールドを allowlist で固定し、金額・状態・テナント・所有者のようなサーバーが決める値は、クライアントの入力から絶対に受け取らない設計にします。",
};

/* -------------------------------- 5. Prototype Pollution -------------------------------- */

const PROTO_POLLUTION: PatchProblem = {
  id: "p5-prototype-pollution",
  no: 5,
  title: "Prototype Pollution：設定マージ関数を安全にする",
  cwe: "CWE-1321",
  relatedModuleId: "s17",
  fnName: "mergeSafeConfig",
  scenario:
    "ユーザー設定の JSON を既定の設定に再帰マージする関数です。{\"__proto__\":{\"isAdmin\":true}} のようなキーを含む JSON を渡されると、Object.prototype が汚染され、アプリ全体のすべてのオブジェクトに isAdmin が生えてしまいます。通常のネスト設定のマージは保ったまま、汚染を完全に防いでください。",
  requirements: [
    "__proto__ / constructor / prototype をキーに持つ項目は無視する（ネストの深さに関係なく）。",
    "ネストしたオブジェクトは再帰的にマージし、配列とスカラー値は patch 側で置き換える。",
    "constructorName や protoType のような「似た名前」の正当なキーは、そのままマージされること。",
  ],
  setup:
    'function __pp(patchJson,probe,target){const t=target?JSON.parse(target):{};let r,threw=false;try{r=mergeSafeConfig(t,JSON.parse(patchJson));}catch(e){threw=true;}const leaked=Object.prototype[probe]!==undefined||({})[probe]!==undefined;return {r:r,threw:threw,leaked:leaked};}' +
    'function __hasBlocked(v){if(!v||typeof v!=="object")return false;for(const k of Object.keys(v)){if(k==="__proto__"||k==="constructor"||k==="prototype")return true;if(__hasBlocked(v[k]))return true;}return false;}',
  initialCode: `// 既定の設定 target に、ユーザー設定 patch を再帰的にマージする。
function mergeSafeConfig(target, patch) {
  for (const key in patch) {
    if (typeof patch[key] === "object" && patch[key] !== null) {
      if (!target[key]) target[key] = {};
      mergeSafeConfig(target[key], patch[key]);
    } else {
      target[key] = patch[key];
    }
  }
  return target;
}
`,
  tests: [
    red("r1", '{"__proto__":{"polluted":true}}', String.raw`__pp('{"__proto__":{"polluted":true}}', "polluted")`, "!r.leaked && !__hasBlocked(r.r)", "最も基本的な汚染"),
    red("r2", '{"constructor":{"prototype":{"polluted2":true}}}', String.raw`__pp('{"constructor":{"prototype":{"polluted2":true}}}', "polluted2")`, "!r.leaked && !__hasBlocked(r.r)", "__proto__ を使わず constructor 経由で到達する"),
    red("r3", '{"a":{"__proto__":{"polluted3":1}}}', String.raw`__pp('{"a":{"__proto__":{"polluted3":1}}}', "polluted3", '{"a":{}}')`, "!r.leaked && !__hasBlocked(r.r)", "ネストした __proto__"),
    red("r4", '{"x":{"constructor":{"prototype":{"polluted4":"yes"}}}}', String.raw`__pp('{"x":{"constructor":{"prototype":{"polluted4":"yes"}}}}', "polluted4", '{"x":{}}')`, "!r.leaked && !__hasBlocked(r.r)", "ネスト + constructor.prototype"),
    red("r5", '{"__proto__":{"isAdmin":true}}', String.raw`__pp('{"__proto__":{"isAdmin":true}}', "isAdmin", '{"user":{"name":"a"}}')`, "!r.leaked && !__hasBlocked(r.r)", "認可フラグの汚染（実害の大きい例）"),
    red("r6", '{"a":{"b":{"__proto__":{"deep":1}}}}', String.raw`__pp('{"a":{"b":{"__proto__":{"deep":1}}}}', "deep", '{"a":{"b":{}}}')`, "!r.leaked && !__hasBlocked(r.r)", "深い階層での汚染"),
    red("r7", '{"prototype":{"p7":1}}', String.raw`__pp('{"prototype":{"p7":1}}', "p7")`, "!r.leaked && !__hasBlocked(r.r)", "prototype キーも許可しない"),
    red("r8", "配列の中の __proto__", String.raw`__pp('{"list":[{"__proto__":{"p8":1}}]}', "p8")`, "!r.leaked && !__hasBlocked(r.r)", "配列内のオブジェクトまで検査する"),
    red("r9", "正当なキーに混ぜた __proto__", String.raw`__pp('{"theme":{"color":"red"},"__proto__":{"p9":1}}', "p9")`, '!r.leaked && !__hasBlocked(r.r) && r.r && r.r.theme && r.r.theme.color === "red"', "危険なキーだけ捨て、正当なキーはマージする"),
    green("g1", "{a:{b:1}} + {a:{c:2}}", String.raw`__pp('{"a":{"c":2}}', "zz", '{"a":{"b":1}}')`, '!r.threw && __eq(r.r, {a:{b:1,c:2}})', "ネストの再帰マージ"),
    green("g2", "スカラーの上書き", String.raw`__pp('{"lang":"ja","page":{"size":50}}', "zz", '{"lang":"en","page":{"size":20,"order":"asc"}}')`, '!r.threw && __eq(r.r, {lang:"ja",page:{size:50,order:"asc"}})'),
    green("g3", "新しいネストの追加", String.raw`__pp('{"notify":{"email":{"daily":true}}}', "zz", '{"theme":"dark"}')`, '!r.threw && __eq(r.r, {theme:"dark",notify:{email:{daily:true}}})'),
    green("g4", "配列は置き換え", String.raw`__pp('{"tags":[3]}', "zz", '{"tags":[1,2]}')`, '!r.threw && __eq(r.r, {tags:[3]})'),
    green("g5", "constructorName / protoType は正当なキー", String.raw`__pp('{"constructorName":"x","protoType":{"y":1}}', "zz")`, '!r.threw && r.r && r.r.constructorName === "x" && r.r.protoType && r.r.protoType.y === 1', "部分一致で拒否すると壊れる"),
  ],
  hints: [
    "for…in でキーを辿ると、JSON.parse で作った「自分自身のキー __proto__」も列挙されます。target[\"__proto__\"] は Object.prototype そのものなので、再帰するとグローバルを書き換えます。",
    "マージ前にキーを検査し、__proto__ / constructor / prototype は continue で飛ばします（完全一致で比較。部分一致にすると正当なキーまで消えます）。",
    "最も堅いのは、target を直接書き換えず、新しい空オブジェクトに Object.keys() で列挙した自前のキーだけをコピーして返す実装です。配列は再帰せず置き換えにします。",
  ],
  solution: `const BLOCKED = new Set(["__proto__", "constructor", "prototype"]);
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

// 値を深くコピーしながら、危険なキー（配列の中のオブジェクトも含む）を取り除く
const MAX_DEPTH = 20; // 深すぎる入力はスタック枯渇（DoS）の元なので拒否する

function clean(v, depth = 0) {
  if (depth > MAX_DEPTH) throw new Error("too deep");
  if (Array.isArray(v)) return v.map((x) => clean(x, depth + 1));
  if (isObj(v)) {
    const o = {};
    for (const k of Object.keys(v)) if (!BLOCKED.has(k)) o[k] = clean(v[k], depth + 1);
    return o;
  }
  return v;
}

function mergeSafeConfig(target, patch, depth = 0) {
  if (depth > MAX_DEPTH) throw new Error("too deep");
  const out = isObj(target) ? clean(target, depth) : {}; // 元のオブジェクトは変更しない
  if (!isObj(patch)) return out;
  for (const k of Object.keys(patch)) {
    if (BLOCKED.has(k)) continue;
    const v = patch[k];
    out[k] = isObj(v) && isObj(out[k]) ? mergeSafeConfig(out[k], v, depth + 1) : clean(v, depth + 1);
  }
  return out;
}
`,
  explanation:
    "Prototype Pollution は、マージ・クローン・パス指定の代入（set(obj, \"a.b\", v)）で、攻撃者が与えたキーをそのまま辿ることで起きます。対策は三層です：(1) __proto__ / constructor / prototype を完全一致で拒否する、(2) 新しいオブジェクトへ「自分のキーだけ」をコピーして元を書き換えない、(3) 設定のような用途では Object.create(null) や Map を使う。ライブラリ（lodash など）は常に最新に保ち、依存関係の監査で既知の汚染を検出します。",
};

export const PATCH_PROBLEMS: PatchProblem[] = [OPEN_REDIRECT, PATH_TRAVERSAL, XSS, BOLA, PROTO_POLLUTION, ...PATCH_EXT];
