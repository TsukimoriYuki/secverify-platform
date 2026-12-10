import type { Hint3 } from "@/components/common/ProgressiveHint";
import type { Endpoint, MissionId } from "@/lib/sqliteLabEngine";

/** /sql-lab のミッション定義（/sql-lab ルートだけが読み込む。`/` の初期ロードには入らない） */
export interface SqlMission {
  id: MissionId;
  no: number;
  title: string;
  level: "入門" | "実戦" | "上級" | "防御";
  endpoint: Endpoint | "defense";
  goal: string;
  /** 画面に出す「対象 API の説明」 */
  target: string;
  hints: Hint3;
  explain: { attack: string; cause: string; defense: string };
}

export const SQL_MISSIONS: SqlMission[] = [
  {
    id: "m1",
    no: 1,
    title: "認証バイパス（ログイン画面を突破）",
    level: "入門",
    endpoint: "login",
    goal: "社員ポータルのログインです。admin の本当のパスワードは分かりません。入力欄から SQL を書き換えて、admin としてログインを成立させてください（SQLite が admin の行を返せばクリア）。",
    target: "POST /login（username, password）— 脆弱モードでは、入力が文字列連結で SQL に入ります。",
    hints: [
      "SQL インスペクタで、あなたの入力が `'` で囲まれた文字列リテラルの「どこ」に入っているかを見ましょう。",
      "`'` を 1 つ入力すると文字列をその場で閉じられます。後ろに続くパスワード照合は、`--`（行コメント）で無効化できます。",
      "ユーザー名に `admin' --` と入力（パスワード欄は何でも可）。`WHERE username = 'admin' --' AND password = ''` となり、パスワード条件が消えます。",
    ],
    explain: {
      attack: "ユーザー名欄に `admin' --` を入れると、文字列が途中で閉じられ、残りの `AND password = …` がコメントとして捨てられ、パスワード照合なしで admin の行が返った。",
      cause: "入力を文字列連結で SQL に埋め込んでいたため、入力データが「SQL の構文」として解釈された（データとコードの境界がない）。",
      defense: "`WHERE username = ? AND password = ?` のようにパラメータ化クエリでバインドする。加えて、パスワードは平文ではなく、ソルト付きのハッシュで照合する。",
    },
  },
  {
    id: "m2",
    no: 2,
    title: "sqlite_master でテーブル構造を偵察",
    level: "実戦",
    endpoint: "search",
    goal: "商品検索 API は、公開商品だけを返す設計です。UNION SELECT を使い、SQLite のカタログ `sqlite_master` から、隠しテーブル `internal_audit_secrets` の存在と定義（`sql` 列の CREATE TABLE 文）を、結果表に表示させてください。",
    target: "GET /search?q=…（id, name, category, price の 4 列を返す）— 脆弱モード。",
    hints: [
      "UNION は、左右の SELECT の列数が同じでないと SQLite がエラーを返します。エラーメッセージも手がかりです。この検索は 4 列です。",
      "SQLite の全テーブル定義は `sqlite_master`（type, name, tbl_name, rootpage, sql）に入っています。`sql` 列に CREATE TABLE 文が入っています。",
      "`' UNION SELECT 1, name, sql, 0 FROM sqlite_master --` を検索欄に入力。列の型の並び（数値・文字・文字・数値）に注意。",
    ],
    explain: {
      attack: "UNION SELECT で、商品テーブルとは無関係な `sqlite_master` を結合し、DB 内の全テーブル名と CREATE TABLE 文（列名まで）を丸ごと読み出した。",
      cause: "検索語が SQL に連結されていたうえ、DB ユーザーが、アプリに不要なカタログ（スキーマ）まで読める状態だった。SQL の詳細エラーを画面に返していたことも偵察を助けた。",
      defense: "パラメータ化クエリで UNION を注入できなくする。エラーの詳細は利用者へ返さずログに留め、DB 権限は必要最小限にする。",
    },
  },
  {
    id: "m3",
    no: 3,
    title: "UNION SELECT で隠しテーブルを奪取",
    level: "実戦",
    endpoint: "search",
    goal: "Mission 2 で見つけた `internal_audit_secrets` から、管理者トークン、または極秘フラグ（`FLAG{…}`）を、商品検索の結果表に表示させてください。",
    target: "GET /search?q=…（4 列）— 脆弱モード。",
    hints: [
      "テーブル定義（列名）は、Mission 2 で見た CREATE TABLE 文のとおりです。読みたい列を、4 列に合わせて UNION で並べます。",
      "4 列の型は（数値, 文字, 文字, 数値）。`kind` と `value` を、2 列目・3 列目に置くと表に出ます。",
      "`' UNION SELECT id, kind, value, 0 FROM internal_audit_secrets --` を検索欄に入力します。",
    ],
    explain: {
      attack: "UNION SELECT で、画面に出るはずのない `internal_audit_secrets` を商品の検索結果として読み出し、管理者トークンと極秘フラグを抜き取った。",
      cause: "Mission 1・2 と同じ根本原因（文字列連結）。さらに、公開用の検索 API が、機密テーブルにも届く権限の接続を使っていた。",
      defense: "パラメータ化クエリが第一。加えて、公開 API 用の DB ユーザーには、公開テーブルの SELECT だけを許可する（機密テーブルは別の権限・別の DB に分離する）。",
    },
  },
  {
    id: "m4",
    no: 4,
    title: "ブール値ブラインド SQLi（PIN を 1 桁ずつ特定）",
    level: "上級",
    endpoint: "exists",
    goal: "ユーザー存在確認 API は、「該当あり」「該当なし」しか返しません（レコードの中身は見えません）。真偽の差だけを使って、admin の `recovery_pin`（6 桁の数字）を特定し、回答欄に提出してください。PIN は、DB 初期化のたびに変わります。",
    target: "GET /user-exists?name=…（結果は 該当あり / 該当なし のみ）— 脆弱モード。",
    hints: [
      "まず `admin' AND 1=1 --`（該当あり）と `admin' AND 1=2 --`（該当なし）の差を確認します。この差が、1 ビットの情報源になります。",
      "`admin' AND SUBSTR(recovery_pin,1,1)='5' --` のように、「PIN の n 文字目は X か？」を 1 桁ずつ聞きます（`LIKE '5%'` や `> '4'` の二分探索でも可）。",
      "桁位置を 1〜6 に変え、各桁で 0〜9 を試します（最大 60 回、二分探索なら約 20 回）。まず `LENGTH(recovery_pin)=6` で桁数も確認できます。",
    ],
    explain: {
      attack: "画面にデータが出なくても、「条件が真のときだけ 1 件ヒット」という応答の差を使い、`SUBSTR` で PIN を 1 桁ずつ当てて復元した（ブール値ブラインド SQLi）。",
      cause: "文字列連結の SQL を、攻撃者が何度でも試せる状態で公開していた。結果が見えなくても、真偽の応答差だけで DB の中身は漏れる。",
      defense: "パラメータ化クエリ。加えて、試行回数の制限（レート制限・アカウントロック）と、PIN などの秘密値をハッシュ化して保存し、アプリの検索クエリから参照できないようにする。",
    },
  },
  {
    id: "m5",
    no: 5,
    title: "パラメータ化クエリで完全無力化テスト",
    level: "防御",
    endpoint: "defense",
    goal: "🟢 防御モード（`?` プレースホルダー）に切り替え、これまでに成功した攻撃ペイロードを実際に実行してください。ログイン（認証バイパス）と商品検索（UNION SELECT）の 2 つが、SQL として解釈されず 0 件・エラーなしで無害化されることを、実エンジンで確認できればクリアです。",
    target: "ログイン / 商品検索 — 防御モード（`?` プレースホルダー）で実行します。",
    hints: [
      "画面左の対象を切り替え、🟢 防御モードのまま、Mission 1 と Mission 3 で成功したペイロードをそのまま入力します。",
      "SQL インスペクタを見ると、SQL 文は `?` のまま変わらず、あなたの入力は「バインド値」として別に渡されています。",
      "ログインは `admin' --`（または `' OR '1'='1`）、検索は `' UNION SELECT id, kind, value, 0 FROM internal_audit_secrets --`。どちらも 0 件になれば完了です。",
    ],
    explain: {
      attack: "同じ攻撃ペイロードを防御モードで実行しても、全体が「ただの文字列」として扱われ、該当なし（0 件）で終わった。",
      cause: "SQL の構文は、プリペアド（コンパイル）の時点で確定する。バインド値は、あとから「値」としてしか入らないため、構文を書き換えられない。",
      defense: "すべての DB アクセスをパラメータ化クエリ（ORM のバインド含む）に統一する。テーブル名・列名など、バインドできない部分は、許可リストで固定する。",
    },
  },
];

/** 防御モードの「試してみる」入力（Mission 5 用のクイック入力） */
export const DEFENSE_SAMPLES: { target: "login" | "search"; label: string; inputs: string[] }[] = [
  { target: "login", label: "admin' --", inputs: ["admin' --", ""] },
  { target: "login", label: "' OR '1'='1", inputs: ["' OR '1'='1' --", "x"] },
  { target: "search", label: "UNION で機密テーブル", inputs: ["' UNION SELECT id, kind, value, 0 FROM internal_audit_secrets --"] },
  { target: "search", label: "UNION で sqlite_master", inputs: ["' UNION SELECT 1, name, sql, 0 FROM sqlite_master --"] },
];
