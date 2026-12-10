import type { NavAction } from "@/lib/appNav";

/**
 * インライン用語辞書。講座の本文から自動で下点線リンクになり、クリックで 3 段階の説明を出す。
 * 1) short（1 行定義）→ 2) whyItMatters（なぜ危険・どの攻撃や CWE に繋がるか）→ 3) codeExample（安全なコード例）
 */
export interface GlossaryEntry {
  term: string;
  /** 本文マッチ用の表記揺れ（term 自身も照合対象） */
  aliases?: string[];
  short: string;
  whyItMatters: string;
  /** 安全なコード例（1〜3 行） */
  codeExample?: string;
  relatedAction?: { label: string; action: NavAction };
}

const audit = (label: string, id: string) => ({ label, action: { kind: "audit", id } as NavAction });
const burp = (label: string, index: number) => ({ label, action: { kind: "lab", tab: "burp", index } as NavAction });
const patch = (label: string, index: number) => ({ label, action: { kind: "lab", tab: "patch", index } as NavAction });
const stage = (label: string, id: "0-1" | "1-2" | "2-1" | "3-1") => ({ label, action: { kind: "stage", id } as NavAction });

export const GLOSSARY: GlossaryEntry[] = [
  {
    term: "JWT",
    aliases: ["JSON Web Token"],
    short: "ログイン済みであることを示す、署名付きの「会員証」データ（ヘッダ・中身・署名の 3 部構成）。",
    whyItMatters: "署名を検証しない・alg に none を許す・弱い秘密鍵を使うと、中身を書き換えて管理者になりすませます（CWE-347）。",
    codeExample: 'jwt.verify(token, key, { algorithms: ["RS256"] });',
    relatedAction: burp("Mini Burp の JWT シナリオで試す", 1),
  },
  {
    term: "RS256",
    short: "秘密鍵で署名し、公開鍵で検証する JWT の署名方式（非対称鍵）。",
    whyItMatters: "検証側に公開鍵しか置かないので、検証側が漏れても偽造できません。HS256 と取り違えさせる攻撃にも注意が必要です。",
    codeExample: 'jwt.verify(token, publicKey, { algorithms: ["RS256"] });',
  },
  {
    term: "HS256",
    short: "同じ共通鍵で署名と検証の両方を行う JWT の署名方式（対称鍵）。",
    whyItMatters: "鍵が短い・推測しやすいと総当たりで破られ、トークンを自由に偽造されます。鍵を使う全サービスが漏洩点になります。",
    codeExample: "const key = crypto.randomBytes(32); // 十分に長いランダム鍵",
  },
  {
    term: "exp",
    short: "JWT の有効期限（expiration）を表す項目。この時刻を過ぎたトークンは無効にする。",
    whyItMatters: "期限が無い・長すぎると、盗まれたトークンが永続的に使われます。検証側で exp を必ず確認します。",
    codeExample: 'jwt.sign(payload, key, { expiresIn: "15m" });',
  },
  {
    term: "OAuth",
    aliases: ["OAuth 2.0", "OAuth2"],
    short: "パスワードを渡さずに、別サービスへ限定的な権限を貸す仕組み。",
    whyItMatters: "リダイレクト先の検証漏れや state の未検証で、認可コードを横取りされアカウントを乗っ取られます（CWE-601 / CWE-352）。",
    codeExample: "// redirect_uri は完全一致で検証し、state を必ず照合する",
  },
  {
    term: "PKCE",
    short: "認可コードを横取りされても使えなくする、OAuth の追加防御（使い捨ての合言葉を添える）。",
    whyItMatters: "モバイルや SPA は秘密を持てないため、PKCE が無いと認可コードの横取りでトークンを取得されます。",
    codeExample: 'const challenge = base64url(sha256(verifier)); // code_challenge_method=S256',
  },
  {
    term: "SQLインジェクション",
    aliases: ["SQLi", "SQL インジェクション", "SQL Injection"],
    short: "入力欄に SQL の断片を混ぜ、データベースへの命令そのものを書き換えられてしまう攻撃。",
    whyItMatters: "全顧客データの流出・改ざん・削除に直結します（CWE-89）。文字列連結でクエリを組むと発生します。",
    codeExample: 'db.query("SELECT * FROM customers WHERE name = $1", [name]);',
    relatedAction: stage("SQL インジェクションの演習ステージを試す", "3-1"),
  },
  {
    term: "CWE-89",
    short: "SQL インジェクションを表す、共通の弱点番号（Common Weakness Enumeration）。",
    whyItMatters: "脆弱性診断や PR レビューの報告で使う共通言語で、OWASP Top 10 の「インジェクション」の代表例です。",
    relatedAction: audit("CWE-89 の PR 監査問題へ", "108"),
  },
  {
    term: "プレースホルダー",
    aliases: ["プレースホルダ", "バインド変数", "パラメータ化クエリ"],
    short: "SQL の「命令の形」と「入力値」を別々にデータベースへ渡す仕組み（$1 や ? の部分）。",
    whyItMatters: "入力値が命令として解釈されなくなるので、SQL インジェクションを根本から防げます。",
    codeExample: 'db.query("SELECT * FROM users WHERE id = ?", [id]);',
    relatedAction: audit("プレースホルダーの PR 監査問題へ", "055"),
  },
  {
    term: "XSS",
    aliases: ["クロスサイトスクリプティング"],
    short: "他人の入力が、見る人のブラウザ上で「命令」として実行されてしまう攻撃。",
    whyItMatters: "セッションの盗用・画面の改ざん・勝手な操作に繋がります（CWE-79）。出力時のエスケープが基本の防御です。",
    codeExample: "el.textContent = userInput; // innerHTML は使わない",
    relatedAction: patch("Patch Sandbox の XSS 問題で試す", 2),
  },
  {
    term: "CWE-79",
    short: "XSS を表す、共通の弱点番号。",
    whyItMatters: "毎年上位にくる代表的な Web の弱点で、PR レビューでは「出力を無害化せずに HTML へ入れていないか」を見ます。",
    relatedAction: audit("CWE-79 の PR 監査問題へ", "111"),
  },
  {
    term: "CSRF",
    aliases: ["クロスサイトリクエストフォージェリ"],
    short: "ログイン中のブラウザを悪用して、本人の意図しない操作（送金・設定変更）を送らせる攻撃。",
    whyItMatters: "ブラウザが Cookie を自動で付けるため、罠ページを開くだけで被害が出ます（CWE-352）。",
    codeExample: 'res.cookie("sid", id, { sameSite: "lax", httpOnly: true, secure: true });',
    relatedAction: audit("CSRF の PR 監査問題へ", "115"),
  },
  {
    term: "SameSite",
    short: "他のサイトから送られたリクエストに Cookie を付けるかを制御する Cookie の属性。",
    whyItMatters: "Lax か Strict にすると、CSRF の多くを自動で防げます。None にすると Secure も必須です。",
    codeExample: "Set-Cookie: sid=...; SameSite=Lax; Secure; HttpOnly",
  },
  {
    term: "HttpOnly",
    short: "JavaScript から Cookie を読めなくする属性。",
    whyItMatters: "XSS があっても、セッション Cookie を盗み出されにくくなります（被害の軽減）。",
    codeExample: "Set-Cookie: sid=...; HttpOnly; Secure",
  },
  {
    term: "IDOR",
    aliases: ["BOLA"],
    short: "URL や ID の数字を変えるだけで、他人のデータが見えてしまう認可漏れ。",
    whyItMatters: "ログイン確認だけで「持ち主の確認」が抜けていると、全ユーザーのデータが連番で取れます（CWE-639）。",
    codeExample: "if (invoice.ownerId !== session.userId) return res.sendStatus(403);",
    relatedAction: burp("Mini Burp の IDOR シナリオで試す", 0),
  },
  {
    term: "SSRF",
    short: "サーバーに、内部ネットワークや外部の指定先へ代わりにアクセスさせてしまう攻撃。",
    whyItMatters: "クラウドのメタデータ（IMDS）から認証情報を盗まれ、内部システムまで侵入されます（CWE-918）。",
    codeExample: "// 許可リストにあるホストだけに接続し、リダイレクトは辿らない",
    relatedAction: audit("SSRF の PR 監査問題へ", "113"),
  },
  {
    term: "IMDS",
    aliases: ["メタデータサービス"],
    short: "クラウド上のサーバーが、自分の一時的な認証情報などを取得する内部用 API（169.254.169.254）。",
    whyItMatters: "SSRF で到達されると、サーバーの権限をそのまま奪われます。IMDSv2 の強制が定番の対策です。",
    codeExample: "aws ec2 modify-instance-metadata-options --http-tokens required",
  },
  {
    term: "パストラバーサル",
    aliases: ["Path Traversal", "ディレクトリトラバーサル"],
    short: "「../」を使って、公開するつもりのないフォルダのファイルを読ませる攻撃。",
    whyItMatters: "設定ファイル・秘密鍵・他人のファイルが読まれます（CWE-22）。パスを正規化して範囲内か確認します。",
    codeExample: "if (!path.resolve(base, p).startsWith(base + path.sep)) throw new Error();",
    relatedAction: patch("Patch Sandbox の Path Traversal 問題で試す", 1),
  },
  {
    term: "TOCTOU",
    short: "「確認した時点」と「使う時点」の間のすき間に状態を変えられる弱点（Time-of-check to time-of-use）。",
    whyItMatters: "残高確認と引き落としの間に別リクエストが入り、二重利用や権限回避が起きます（CWE-367）。",
    relatedAction: audit("TOCTOU の PR 監査問題へ", "047"),
  },
  {
    term: "競合状態",
    aliases: ["Race Condition", "レースコンディション"],
    short: "同時に動く複数の処理の順番が、結果を左右してしまう不具合。",
    whyItMatters: "クーポンの多重使用・在庫のマイナス・二重決済などの事故になります（CWE-362）。確認と更新を 1 つの原子的な操作にします。",
    codeExample: "UPDATE coupons SET used = true WHERE id = $1 AND used = false;",
    relatedAction: burp("Mini Burp の Race シナリオで試す", 2),
  },
  {
    term: "CSP",
    aliases: ["Content-Security-Policy"],
    short: "ページが読み込んでよいスクリプトや通信先を、サーバーからブラウザへ宣言するヘッダ。",
    whyItMatters: "XSS が混入しても、外部スクリプトの実行や情報の送出をブラウザが止めてくれる、多層防御の一枚です。",
    codeExample: "Content-Security-Policy: default-src 'self'; script-src 'self'",
  },
  {
    term: "HSTS",
    aliases: ["Strict-Transport-Security"],
    short: "「このサイトには必ず https で接続して」とブラウザに覚えさせるヘッダ。",
    whyItMatters: "最初の http 接続を書き換えられる攻撃（ダウングレード）を防ぎます。",
    codeExample: "Strict-Transport-Security: max-age=63072000; includeSubDomains",
  },
  {
    term: "CORS",
    short: "別のサイトのスクリプトに、自分の API のレスポンスを読ませてよいかを決める仕組み。",
    whyItMatters: "Access-Control-Allow-Origin に * や反射した値を入れると、他サイトから認証付き API を読み取られます（CWE-942）。",
    codeExample: 'res.setHeader("Access-Control-Allow-Origin", "https://app.example.com");',
    relatedAction: audit("CORS の PR 監査問題へ", "049"),
  },
  {
    term: "TLS",
    aliases: ["SSL"],
    short: "通信を暗号化し、相手が本物かも確かめる仕組み（https の「s」の正体）。",
    whyItMatters: "TLS が無い・証明書の検証を無効化していると、通信内容を盗聴・改ざんされます（CWE-319）。",
    codeExample: "const agent = new https.Agent({ rejectUnauthorized: true });",
  },
  {
    term: "Argon2",
    short: "パスワード保管用の、意図的に重く作られたハッシュ方式（メモリも大量に使う）。",
    whyItMatters: "DB が漏れても、総当たりに膨大なコストがかかるので、パスワードを守りやすくなります（CWE-916）。",
    codeExample: "await argon2.hash(password, { type: argon2.argon2id });",
    relatedAction: audit("パスワード保管の PR 監査問題へ", "112"),
  },
  {
    term: "bcrypt",
    short: "パスワード保管用の、定番のハッシュ方式（ソルト付き・計算コスト調整可）。",
    whyItMatters: "MD5 や SHA-256 を 1 回かけただけの保管と違い、総当たりを大幅に遅くできます。",
    codeExample: "const hash = await bcrypt.hash(password, 12);",
  },
  {
    term: "ORM",
    aliases: ["Prisma", "オーダーエム"],
    short: "SQL を直接書かずに、プログラムのオブジェクトとしてデータベースを扱う仕組み。",
    whyItMatters: "通常の使い方なら自動でパラメータ化されて安全ですが、生 SQL を文字列連結する書き方（raw）に戻すと穴になります。",
    codeExample: "await prisma.user.findMany({ where: { name } });",
  },
  {
    term: "WAF",
    short: "Web アプリへの通信を手前で検査し、怪しいものを止める防火壁。",
    whyItMatters: "既知の攻撃パターンを遮る補助にはなりますが、すり抜けられるので、コード側の修正の代わりにはなりません。",
  },
  {
    term: "MITRE ATT&CK",
    aliases: ["ATT&CK"],
    short: "攻撃者の行動パターン（戦術・技術）を整理した、世界共通の分類表。",
    whyItMatters: "ログから攻撃の段階を説明し、検知ルールの抜けを洗い出す共通言語になります（例：T1190 公開アプリの悪用）。",
  },
  {
    term: "PCAP",
    short: "ネットワークを流れた通信をそのまま記録したファイル（Wireshark などで読む）。",
    whyItMatters: "インシデント調査で、何がいつどこへ送られたか（情報の持ち出し）を裏付ける証拠になります。",
  },
  {
    term: "SIEM",
    short: "各所のログを集めて横断的に検索・相関分析し、異常を知らせる仕組み。",
    whyItMatters: "個別のログでは気づけない攻撃の連鎖を見つけ、早期検知と調査の起点になります。",
  },
  {
    term: "CSIRT",
    short: "セキュリティ事故が起きたときに、調査・封じ込め・報告を担う専門チーム。",
    whyItMatters: "初動（隔離・証拠保全・連絡）の速さと正確さが被害の大きさを左右します。",
    relatedAction: { label: "インシデント調査を試す", action: { kind: "incident" } as NavAction },
  },
  {
    term: "プロンプトインジェクション",
    aliases: ["Prompt Injection"],
    short: "AI への入力や参照データに紛れ込ませた指示で、AI に意図しない動作をさせる攻撃。",
    whyItMatters: "AI エージェントが権限を持つと、情報の持ち出しや破壊的な操作に繋がります（OWASP LLM Top 10）。",
    codeExample: "// 外部データは「命令」ではなく「データ」として分離し、危険な操作は人の承認を挟む",
  },
  {
    term: "RAG",
    short: "AI が答える前に、社内文書などを検索して根拠として渡す仕組み（検索拡張生成）。",
    whyItMatters: "検索結果にアクセス権限の無い文書や、悪意ある指示が混ざると、情報漏洩やプロンプトインジェクションに繋がります。",
  },
  {
    term: "MCP",
    short: "AI にツールやデータを接続するための共通の取り決め（Model Context Protocol）。",
    whyItMatters: "接続先のツールに過剰な権限を与えたり、信頼できないサーバーを繋ぐと、AI 経由で内部が操作されます。",
  },
  {
    term: "CVE",
    short: "公開された脆弱性につけられる、世界共通の識別番号（例：CVE-2024-12345）。",
    whyItMatters: "依存ライブラリの CVE を継続的に確認・更新しないと、既知の穴を突かれます（サプライチェーン攻撃）。",
  },
  {
    term: "MFA",
    aliases: ["多要素認証", "2段階認証"],
    short: "パスワードに加えて、別の要素（アプリのコード・鍵など）で本人確認する方式。",
    whyItMatters: "パスワードが漏れても、第二の要素が無ければログインされにくくなります（CWE-308）。",
  },
  {
    term: "SBOM",
    short: "ソフトウェアが使う部品（ライブラリ）の一覧表。",
    whyItMatters: "新しい脆弱性が出たとき、自社が影響を受けるかを素早く特定できます。",
  },
];

export const GLOSSARY_COUNT = GLOSSARY.length;
