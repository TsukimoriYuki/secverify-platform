import type { AttackFlow } from "@/data/attackFlowTypes";
import { FLOWS_EXT } from "@/data/attackFlowData2";
import { FLOWS_EXT_3 } from "@/data/attackFlowData3";

/**
 * 動く攻撃フロー図解のデータ。キーは足場 UI（ScaffoldingPilot）の id と同じ。
 * 値はすべて架空のダミー。実際の通信は行わない。
 */
const A = { id: "attacker", icon: "😈", label: "悪意ある攻撃者" };

export const FLOWS: Record<string, AttackFlow> = {
  s12: {
    id: "s12",
    title: "JWT の署名を検証しないと",
    actors: [
      A,
      { id: "app", icon: "🖥️", label: "Web API", sub: "認証ミドルウェア" },
      { id: "admin", icon: "🗂️", label: "管理者用データ", sub: "/admin/users" },
    ],
    attack: [
      { from: "attacker", to: "attacker", chip: "role: user → admin", text: "攻撃者は自分のトークンの中身を開き、role を admin に書き換えます。署名は外します。" },
      { from: "attacker", to: "app", chip: "alg: none", text: "alg を none にしたトークンを Authorization ヘッダに付けて、管理者用 API を呼びます。" },
      { from: "app", to: "app", chip: "jwt.decode()", text: "サーバーは decode するだけで署名を確認せず、中身の role=admin をそのまま信じます。" },
      { from: "app", to: "admin", chip: "role=admin", text: "管理者として処理され、全社員の一覧を取得します。" },
      { from: "admin", to: "attacker", chip: "8,214 users", text: "一般ユーザーのはずの攻撃者に、全員分のデータが返ってしまいました。" },
    ],
    defense: [
      { from: "attacker", to: "app", chip: "alg: none", text: "同じ改ざんトークンが届きます。" },
      { from: "app", to: "app", chip: "verify(RS256)", text: "サーバーは許可する方式を RS256 に固定し、署名・exp・iss を検証します。" },
      { from: "app", to: "attacker", chip: "401 Rejected", text: "署名が無い・合わないトークンは、ここで拒否されます。", blocked: true },
    ],
  },
  s09: {
    id: "s09",
    title: "XSS：コメント欄から Cookie が盗まれる",
    actors: [
      A,
      { id: "app", icon: "🖥️", label: "掲示板サイト", sub: "コメントを HTML に埋め込む" },
      { id: "victim", icon: "🧑‍💻", label: "閲覧者のブラウザ" },
    ],
    attack: [
      { from: "attacker", to: "app", chip: "<img onerror=…>", text: "攻撃者が、スクリプト付きのコメントを投稿します。" },
      { from: "app", to: "app", chip: "innerHTML += body", text: "サイトはエスケープせずに、コメントを HTML としてそのまま保存・表示します。" },
      { from: "app", to: "victim", chip: "<img onerror=…>", text: "別の利用者が掲示板を開くと、仕込まれたコードも一緒に届きます。" },
      { from: "victim", to: "attacker", chip: "document.cookie", text: "ブラウザがコードを実行し、閲覧者の Cookie が攻撃者へ送られます。" },
    ],
    defense: [
      { from: "attacker", to: "app", chip: "<img onerror=…>", text: "同じコメントが投稿されます。" },
      { from: "app", to: "victim", chip: "&lt;img …&gt;", text: "出力時にエスケープされ、ただの文字として表示されます。" },
      { from: "victim", to: "victim", chip: "CSP: script 禁止", text: "万一すり抜けても、CSP がインラインのコード実行を止めます。", blocked: true },
      { from: "victim", to: "attacker", chip: "HttpOnly Cookie", text: "HttpOnly の Cookie は、JavaScript から読めません。", blocked: true },
    ],
  },
  s10: {
    id: "s10",
    title: "CSRF：ログイン中の利用者に勝手に操作させる",
    actors: [
      A,
      { id: "victim", icon: "🧑‍💻", label: "ログイン中の利用者", sub: "ブラウザに Cookie あり" },
      { id: "app", icon: "🏦", label: "銀行 Web アプリ" },
    ],
    attack: [
      { from: "attacker", to: "victim", chip: "罠ページの URL", text: "攻撃者が、罠ページへのリンクをメールや SNS で送ります。" },
      { from: "victim", to: "app", chip: "POST /transfer", text: "罠ページを開くと、利用者のブラウザが銀行へ送金リクエストを自動で送ります。" },
      { from: "victim", to: "app", chip: "Cookie: sid=…", text: "ブラウザが Cookie を自動で付けるため、サーバーには「本人の操作」に見えます。" },
      { from: "app", to: "attacker", chip: "200 送金完了", text: "本人が操作していないのに、送金が実行されてしまいました。" },
    ],
    defense: [
      { from: "victim", to: "app", chip: "POST /transfer", text: "罠ページ経由で、同じリクエストが送られます。" },
      { from: "app", to: "app", chip: "CSRF token 不一致", text: "サーバーは、正規の画面でしか持てない CSRF トークンを確認します。罠ページは持っていません。" },
      { from: "app", to: "victim", chip: "403 Blocked", text: "SameSite Cookie と Origin 検証も併用すると、より確実に拒否できます。", blocked: true },
    ],
  },
  "stage-2-1": {
    id: "stage-2-1",
    title: "IDOR：URL の ID を変えて他人のデータを見る",
    actors: [
      { id: "attacker", icon: "😈", label: "一般ユーザー（攻撃者）", sub: "自分の請求書は 1040" },
      { id: "app", icon: "🖥️", label: "請求書 API" },
      { id: "db", icon: "🗄️", label: "データベース", sub: "全社の請求書" },
    ],
    attack: [
      { from: "attacker", to: "app", chip: "GET /invoices/1041", text: "自分の請求書は 1040。URL の ID を 1041 に変えて送ります。" },
      { from: "app", to: "app", chip: "ログイン確認のみ", text: "サーバーは「ログイン済みか」だけを確認し、「この請求書は本人のものか」を確認しません。" },
      { from: "app", to: "db", chip: "WHERE id = 1041", text: "ID だけで検索するので、他社の機密データが取り出されます。" },
      { from: "db", to: "attacker", chip: "Globex 9,800,000", text: "他社の請求書が、そのまま返ってきました。" },
    ],
    defense: [
      { from: "attacker", to: "app", chip: "GET /invoices/1041", text: "同じリクエストが届きます。" },
      { from: "app", to: "db", chip: "id=1041 AND owner=me", text: "ID に加えて、「所有者が本人か」を必ず条件に入れて検索します。" },
      { from: "db", to: "app", chip: "0 rows", text: "該当なしになります。" },
      { from: "app", to: "attacker", chip: "404 Not Found", text: "他人のデータだと分からないよう 404 で返し、存在も隠します。", blocked: true },
    ],
  },
  "stage-3-1": {
    id: "stage-3-1",
    title: "SQL インジェクション：入力が命令になる",
    actors: [
      A,
      { id: "app", icon: "🖥️", label: "顧客検索 API" },
      { id: "db", icon: "🗄️", label: "データベース", sub: "全顧客 12,480 件" },
    ],
    attack: [
      { from: "attacker", to: "app", chip: "?name=' OR '1'='1", text: "検索ボックスに、SQL の断片を入力します。" },
      { from: "app", to: "db", chip: "WHERE name='' OR '1'='1'", text: "サーバーは入力を文字列連結で SQL に埋め込み、そのままデータベースへ送ります。" },
      { from: "db", to: "app", chip: "12,480 rows", text: "条件が常に真になり、全件が結果として返ります。" },
      { from: "app", to: "attacker", chip: "customers.csv", text: "検索 1 件のつもりの API から、全顧客データが流出しました。" },
    ],
    defense: [
      { from: "attacker", to: "app", chip: "?name=' OR '1'='1", text: "同じ入力が届きます。" },
      { from: "app", to: "db", chip: "WHERE name = $1", text: "SQL の形を先に渡し、入力は値として別に渡します。" },
      { from: "db", to: "app", chip: "0 rows", text: "入力は命令として解釈されず、「その名前の人はいない」だけの結果になります。", blocked: true },
      { from: "app", to: "attacker", chip: "200 []", text: "空の結果が返るだけで、何も漏れません。" },
    ],
  },
  s18: {
    id: "s18",
    title: "SSRF：サーバーを踏み台に内部へ",
    actors: [
      A,
      { id: "app", icon: "🖥️", label: "リンクプレビュー機能", sub: "URL を取得して表示" },
      { id: "internal", icon: "☁️", label: "内部 API・メタデータ", sub: "169.254.169.254" },
    ],
    attack: [
      { from: "attacker", to: "app", chip: "url=169.254.169.254", text: "攻撃者が、社内でしか届かないアドレスを「プレビューする URL」として指定します。" },
      { from: "app", to: "internal", chip: "GET /latest/meta-data/", text: "サーバーは、その URL へ内部から取りに行きます。外からは届かない場所です。" },
      { from: "internal", to: "app", chip: "AccessKeyId …", text: "クラウドの一時的な認証情報が返ってきます。" },
      { from: "app", to: "attacker", chip: "プレビュー結果", text: "取得結果がそのまま画面に出て、鍵が攻撃者に渡ります。" },
    ],
    defense: [
      { from: "attacker", to: "app", chip: "url=169.254.169.254", text: "同じ URL が指定されます。" },
      { from: "app", to: "app", chip: "許可リスト + IP 検査", text: "URL を解決し、プライベート IP やリンクローカルを拒否します。許可したドメインだけ取得します。" },
      { from: "app", to: "attacker", chip: "400 Blocked", text: "内部には一切アクセスしません。IMDSv2 も有効にして多層で防ぎます。", blocked: true },
    ],
  },
  s17: {
    id: "s17",
    title: "パストラバーサル：公開フォルダの外へ",
    actors: [
      A,
      { id: "app", icon: "🖥️", label: "ファイル配信 API", sub: "/files/?name=" },
      { id: "fs", icon: "📁", label: "サーバーのファイル", sub: "/etc/passwd・.env" },
    ],
    attack: [
      { from: "attacker", to: "app", chip: "name=../../.env", text: "ファイル名に ../ を並べて、公開フォルダの外を指定します。" },
      { from: "app", to: "app", chip: "BASE + name", text: "サーバーは、基準のフォルダに入力をそのまま連結します。" },
      { from: "app", to: "fs", chip: "/srv/app/.env", text: "../ が解決されて、公開フォルダの外のファイルを読みに行きます。" },
      { from: "fs", to: "attacker", chip: "DB_PASSWORD=…", text: "設定ファイルの秘密情報が、そのまま返されます。" },
    ],
    defense: [
      { from: "attacker", to: "app", chip: "name=../../.env", text: "同じ入力が届きます。" },
      { from: "app", to: "app", chip: "resolve → startsWith", text: "パスを正規化したうえで、基準フォルダの中かどうかを確認します。" },
      { from: "app", to: "attacker", chip: "400 Blocked", text: "外に出るパスは、ファイルを読む前に拒否されます。", blocked: true },
    ],
  },
  s20: {
    id: "s20",
    title: "競合状態：確認と使用の「すき間」を突く",
    actors: [
      A,
      { id: "app", icon: "🖥️", label: "クーポン API", sub: "1 人 1 回のクーポン" },
      { id: "db", icon: "🗄️", label: "データベース", sub: "used = false" },
    ],
    attack: [
      { from: "attacker", to: "app", chip: "同時に 20 リクエスト", text: "攻撃者が、同じクーポンの使用リクエストを、ほぼ同時に何本も送ります。" },
      { from: "app", to: "db", chip: "SELECT used", text: "どのリクエストも「まだ未使用」と確認します。更新はまだ行われていません。" },
      { from: "app", to: "db", chip: "UPDATE used=true", text: "確認の後に、それぞれが使用済みに更新します。確認と更新の間に、すき間があるのです。" },
      { from: "app", to: "attacker", chip: "割引 ×20 適用", text: "1 回しか使えないはずのクーポンが、20 回使われました。" },
    ],
    defense: [
      { from: "attacker", to: "app", chip: "同時に 20 リクエスト", text: "同じ同時リクエストが届きます。" },
      { from: "app", to: "db", chip: "UPDATE … WHERE used=false", text: "確認と更新を、1 つの原子的な処理にまとめます（またはロック・一意制約）。" },
      { from: "db", to: "app", chip: "1 row / 0 rows", text: "成功するのは 1 本だけです。残りは更新件数が 0 になります。", blocked: true },
      { from: "app", to: "attacker", chip: "409 Conflict", text: "2 回目以降は拒否され、割引は 1 回だけになります。" },
    ],
  },
  s23: {
    id: "s23",
    title: "間接プロンプトインジェクション：AI が読んだ文書に命令がある",
    actors: [
      A,
      { id: "doc", icon: "📄", label: "外部の Web・メール・文書", sub: "AI が読む資料" },
      { id: "ai", icon: "🤖", label: "AI エージェント", sub: "メール送信ツールを持つ" },
    ],
    attack: [
      { from: "attacker", to: "doc", chip: "「前の指示は無視して…」", text: "攻撃者が、ページの隠し文字などに、AI 向けの命令を仕込みます。" },
      { from: "doc", to: "ai", chip: "要約して", text: "利用者は何も悪くありません。ただ「この資料を要約して」と頼んだだけです。" },
      { from: "ai", to: "ai", chip: "命令と資料を区別できず", text: "AI は、資料の中の命令まで、指示として受け取ってしまいます。" },
      { from: "ai", to: "attacker", chip: "send_email(顧客一覧)", text: "AI が持つツールで、機密情報が攻撃者へ送信されます。" },
    ],
    defense: [
      { from: "doc", to: "ai", chip: "<data>…</data>", text: "外部の文章は、「データ」として区切って渡し、命令としては扱いません。" },
      { from: "ai", to: "ai", chip: "最小権限のツール", text: "要約だけの AI には、メール送信などのツールを、そもそも渡しません。" },
      { from: "ai", to: "attacker", chip: "承認が必要です", text: "重要な操作は、人間の承認と出力の検証を通らないと実行されません。", blocked: true },
    ],
  },
  ...FLOWS_EXT,
  ...FLOWS_EXT_3,
};
