import type { NavAction } from "@/lib/appNav";
import type { GlossaryEntry } from "@/data/glossaryData";

/**
 * 用語辞書の拡充分（基礎・運用系）。glossaryData.ts が GLOSSARY に連結する。
 * relatedAction は実在する PR Audit ID／実戦ラボ番号／インシデント調査のみを指す。
 */
const audit = (label: string, id: string) => ({ label, action: { kind: "audit", id } as NavAction });
const burp = (label: string, index: number) => ({ label, action: { kind: "lab", tab: "burp", index } as NavAction });
const incident = (label: string) => ({ label, action: { kind: "incident" } as NavAction });

export const GLOSSARY_EXT_3: GlossaryEntry[] = [
  {
    term: "DNS",
    aliases: ["名前解決", "ドメインネームシステム"],
    short: "「example.test」のような名前を、通信に使う IP アドレスに変える、インターネットの電話帳。",
    whyItMatters: "名前の返事が書き換えられると、本物の名前でも、偽のサーバーにつながります。HTTPS の証明書の確認が、最後の砦になります。",
    relatedAction: audit("PR コード監査 #113（リンクプレビュー）", "113"),
  },
  {
    term: "ステータスコード",
    aliases: ["HTTPステータス"],
    short: "HTTP の返事の結果を表す 3 桁の番号。401 は「誰か分からない（未認証）」、403 は「分かるが許可しない（権限なし）」。",
    whyItMatters: "拒否したのに 200 を返すと、攻撃の試行が監視に見えません。未認証と権限なしを、正しく区別して返します。",
    relatedAction: audit("PR コード監査 #081（内部ユーザー一覧）", "081"),
  },
  {
    term: "Base64",
    aliases: ["エンコード", "base64"],
    short: "バイナリを文字に直す変換。鍵がなく、誰でも元に戻せるので、暗号化ではない。",
    whyItMatters: "「Base64 で暗号化」した値は、保存しても、守られていません。秘密には、暗号化かハッシュを使います。",
    codeExample: "// パスワードは Base64 ではなく argon2id でハッシュ化する",
    relatedAction: audit("PR コード監査 #112（argon2id）", "112"),
  },
  {
    term: "パーミッション",
    aliases: ["ファイル権限", "chmod"],
    short: "Linux で、ファイルを「誰が・読む・書く・実行する」かを決める設定。所有者・グループ・その他の 3 つに分かれる。",
    whyItMatters: "777 や 644 の設定ミスで、同じサーバーの別ユーザーが、.env などの秘密を読めます。秘密のファイルは 600 にします。",
    codeExample: "chmod 600 /srv/app/.env",
    relatedAction: audit("PR コード監査 #103（管理画面の秘密情報）", "103"),
  },
  {
    term: "環境変数",
    aliases: [".env"],
    short: "プログラムの外から渡す設定値。パスワードや API キーなどを、コードに直書きしないために使う。",
    whyItMatters: "NEXT_PUBLIC_ など、ブラウザ向けの名前を付けると、秘密の値が、公開 JavaScript に埋め込まれます。",
    relatedAction: audit("PR コード監査 #057（クライアント側の AI キー）", "057"),
  },
  {
    term: "アクセスログ",
    aliases: ["アクセスログ調査", "認証ログ"],
    short: "「いつ・誰が・どこから・何をしたか」を記録したファイル。事故の後に調べる、最大の手がかり。",
    whyItMatters: "ログを消すと、侵入の時刻も被害範囲も分からなくなります。パスワードやトークンは、ログに書きません。",
    relatedAction: incident("インシデント調査：ログから経路を追う"),
  },
  {
    term: "証拠保全",
    aliases: ["フォレンジック", "ハッシュ値の記録"],
    short: "調査の前に、ログなどの証拠をコピーして、ハッシュ値を記録し、元のデータを変えずに残すこと。",
    whyItMatters: "初動で証拠を消すと、原因の特定も、再発防止も、報告もできません。保全してから、封じ込めと調査に進みます。",
    relatedAction: incident("インシデント調査：証拠から被害範囲を追う"),
  },
  {
    term: "セッションID",
    aliases: ["session id"],
    short: "ログイン状態を保つために、サーバーが利用者に渡す、推測できない長いランダム値（入場リストバンド）。",
    whyItMatters: "盗まれると、パスワードなしで、なりすまされます。ログイン時の再発行と、Cookie の 3 点セットで守ります。",
    relatedAction: audit("PR コード監査 #084（セッション固定化）", "084"),
  },
  {
    term: "Cookie",
    aliases: ["クッキー"],
    short: "サーバーがブラウザに預け、以後のリクエストに自動で付けさせる、小さなデータ。ログイン状態の保持によく使う。",
    whyItMatters: "自動で付くので、CSRF の原因になり、属性がないと、盗難にも弱くなります。Secure・HttpOnly・SameSite を付けます。",
    relatedAction: burp("Mini Burp：CSRF シナリオ", 4),
  },
  {
    term: "クライアント側バリデーション",
    aliases: ["クライアント検証", "画面の入力チェック"],
    short: "ブラウザ（JavaScript）で行う入力チェック。使いやすさのための補助で、守りにはならない。",
    whyItMatters: "攻撃者は、画面を通さず、直接リクエストを送れます。検証と、金額・権限の決定は、サーバーで行います。",
    relatedAction: audit("PR コード監査 #102（Stripe Checkout の作成）", "102"),
  },
  {
    term: "リバースプロキシ",
    aliases: ["ゲートウェイ", "API ゲートウェイ"],
    short: "利用者とアプリの間に立ち、リクエストを中継する入口のサーバー。TLS 終端・ヘッダ整理・流量制限などを担う。",
    whyItMatters: "外から来た内部用ヘッダを、入口で消さないと、権限の偽装につながります。",
    relatedAction: audit("PR コード監査 #081（内部ユーザー一覧）", "081"),
  },
  {
    term: "ハッシュ値の照合",
    aliases: ["チェックサム", "sha256sum"],
    short: "ファイルの SHA-256 などの値を比べて、内容が同じか（改ざんされていないか）を確かめる方法。",
    whyItMatters: "証拠のコピーや、ダウンロードしたファイルの完全性の確認に使います。",
    relatedAction: incident("インシデント調査"),
  },
];
