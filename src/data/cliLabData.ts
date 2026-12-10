import type { Hint3 } from "@/components/common/ProgressiveHint";
import type { MissionId } from "@/lib/cliLabEngine";

/** /cli-lab のミッション定義（/cli-lab ルートだけが読み込む。`/` の初期ロードには入らない） */
export interface CliMission {
  id: MissionId;
  no: number;
  title: string;
  level: "入門" | "実戦" | "上級" | "総合";
  goal: string;
  /** 回答欄のラベル */
  answerLabel: string;
  placeholder: string;
  hints: Hint3;
  explain: { attack: string; cause: string; defense: string };
}

export const CLI_MISSIONS: CliMission[] = [
  {
    id: "m1",
    no: 1,
    title: "初期侵入元 IP の特定",
    level: "入門",
    goal: "Web サーバーのアクセスログと SSH の認証ログを集計し、実際にサーバーへ侵入できた攻撃元の IP アドレスを特定して提出してください。大量にアクセスしてきた IP が、必ずしも侵入に成功した IP とは限りません。",
    answerLabel: "侵入に成功した攻撃元 IP",
    placeholder: "例: 192.0.2.1",
    hints: [
      "まず access.log の IP 別アクセス数を数えてみましょう（1 列目が IP）。次に auth.log で「ログイン成功」を意味する単語を探します。",
      "最多アクセスの IP は、404 を返され続けた「スキャナ」かもしれません。SSH の総当たり（Failed password）も、成功しなければ侵入ではありません。",
      "grep Accepted /var/log/auth.log で成功したログインを探し、社内（10.x.x.x）以外の IP を選びます。その IP が access.log で何をしたかも、grep で確認してみましょう。",
    ],
    explain: {
      attack: "攻撃者（203.0.113.77）は、SQL インジェクションとパストラバーサルで .env を盗み、WebShell を設置して SSH 秘密鍵を奪い、その鍵で deploy として SSH ログインに成功した。",
      cause: "アクセス数が最多の 198.51.100.23 はスキャナで、すべて 4xx で失敗していた。SSH 総当たり（192.0.2.45）も全滅。「量」ではなく、「成功（Accepted / 200）」の証跡で判断する必要があった。",
      defense: "ログの集計（IP 別・ステータス別）を日常的に自動化し、「4xx の多さ」より「成功した異常」を優先して調べる。SSH は鍵認証 + 接続元制限、鍵は Web アプリから読めない場所に置く。",
    },
  },
  {
    id: "m2",
    no: 2,
    title: "隠しバックドア（WebShell）の特定",
    level: "実戦",
    goal: "ユーザーがアップロードしたファイルを置く Web 公開ディレクトリに、攻撃者が紛れ込ませた WebShell があります。ファイルのフルパス（/ から始まる絶対パス）を特定して提出してください。",
    answerLabel: "WebShell のフルパス",
    placeholder: "例: /var/www/html/…",
    hints: [
      "Web の公開ディレクトリは /var/www/html です。ls は、既定ではドット（.）で始まる「隠しファイル」を表示しません。",
      "ls -la で隠しファイルまで表示し、更新日時（Dec 10 の未明）が、他のファイルと違うものを探します。find /var/www -name \"*.php\" も有効です。",
      "find /var/www -name \"*.php\" で PHP ファイルを列挙し、アップロード先 uploads/ にある PHP を調べます。cat して中身に system() があれば、WebShell です。",
    ],
    explain: {
      attack: "攻撃者は、アップロード機能（POST /api/upload）の検査不足を突き、uploads/ に .cache.php（隠しファイル風の名前の WebShell）を置いた。?c=コマンド で、サーバー上の任意のコマンドを実行できた。",
      cause: "upload.js が、元のファイル名・拡張子をそのまま保存し、内容も検査せず、さらに実行可能な公開ディレクトリに置いていた。",
      defense: "アップロードは、拡張子と内容を許可リストで検査し、ランダム名で、スクリプトを実行しない保存先（オブジェクトストレージ等）へ保存する。公開ディレクトリでの PHP 実行を無効化する。",
    },
  },
  {
    id: "m3",
    no: 3,
    title: "永続化 cron の Base64 ペイロードを解読",
    level: "実戦",
    goal: "/etc/cron.d/ に、攻撃者が仕込んだ永続化ジョブがあります。ジョブに埋め込まれた Base64 文字列を取り出して base64 -d でデコードし、攻撃者の C2 サーバーのドメイン名（またはトークン）を特定して提出してください。",
    answerLabel: "C2 のドメイン名（またはトークン）",
    placeholder: "例: example.test",
    hints: [
      "cron のジョブは /etc/cron.d/ のファイルにあります。ls /etc/cron.d で一覧を出し、cat /etc/cron.d/* で全部読んでみましょう。",
      "正規のジョブ（certbot・logrotate）の中で、1 つだけ echo ... | base64 -d | bash という形のジョブがあります。これが、永続化の正体です。",
      "cat /etc/cron.d/sys-health | grep base64 | awk '{print $8}' | base64 -d で、デコード結果（curl の通信先）が読めます。ドメインか、パス末尾のトークンを提出します。",
    ],
    explain: {
      attack: "sys-health という無害そうな名前の cron ジョブが、5 分ごとに root 権限で「Base64 を復号して bash に渡す」処理を実行し、C2（c2.evil-sync.example:8443）から次の命令を取得していた。",
      cause: "sudo で /etc/cron.d に書き込める権限が、侵害された deploy アカウントに与えられていた。Base64 で包むことで、ジョブ一覧を目で見ても通信先が分からない。",
      defense: "/etc/cron.d の変更を監視（FIM / auditd）し、echo | base64 -d | bash のようなパターンを検知する。deploy への sudo は、必要最小限のコマンドだけに限定する。",
    },
  },
  {
    id: "m4",
    no: 4,
    title: "JSON 持ち出しマニフェストの解析",
    level: "上級",
    goal: "攻撃者が /tmp に残した JSON（持ち出し計画のマニフェスト）を解析し、持ち出されたレコードの総件数（全テーブルの合計）、または最も機密度の高い（critical）データの target_id を特定して、どちらか 1 つを提出してください。",
    answerLabel: "総レコード件数 または critical の target_id",
    placeholder: "例: 12345 または TGT-0000",
    hints: [
      "ドット始まりのファイルは ls -la /tmp で見つかります。まず cat で全体を眺め、どんなキー（table・records・sensitivity …）があるか確認しましょう。",
      "jq は、JSON から値を取り出すコマンドです。jq '.exfil[].records' file で、各テーブルの件数が 1 行ずつ出ます。",
      "合計は jq '[.exfil[].records] | add' /tmp/.exfil_manifest.json。critical の ID は jq -r '.exfil[] | select(.sensitivity==\"critical\") | .target_id' で取り出せます。",
    ],
    explain: {
      attack: "攻撃者は mysqldump で users / orders / api_keys を抜き、gzip で圧縮して C2 へアップロードした（合計 63,248 件。特に api_keys（critical）が流出）。",
      cause: "WebShell と盗んだ鍵で DB の認証情報（.env）に到達でき、DB へ制限なく接続できた。送信先の制限（egress フィルタ）もなかった。",
      defense: "流出した件数と種類から、通知・鍵の失効・パスワード再設定の範囲を決める（api_keys は即時ローテーション）。egress を許可リスト制にし、DB の権限を分離する。",
    },
  },
  {
    id: "m5",
    no: 5,
    title: "攻撃タイムラインと最優先の封じ込め",
    level: "総合",
    goal: "ss（または netstat）で、侵害されたサーバーから外部 C2 への接続先ポートを特定し、.bash_history で攻撃者の操作を確認してください。そのうえで、最初に遮断・無効化すべき永続化ポイントとの正しい組み合わせを選んで提出します（ss / netstat の実行と、.bash_history の閲覧が前提です）。",
    answerLabel: "C2 の接続先ポートと、最初に潰す永続化",
    placeholder: "",
    hints: [
      "ss -tnp（または netstat -antp）で、外部（社外）のアドレスへの ESTAB を探します。プロセス名が怪しいもの（nginx・node・sshd 以外）に注目します。",
      "cat /home/deploy/.bash_history で、攻撃者が何を仕込んだかを順に追います。「自動で再接続する仕組み」はどれでしょうか。",
      "C2 への接続は bash（cron が起動）です。接続だけ切っても、cron が 5 分後に再接続・再感染させます。ポートは 8443。最初に無効化するのは cron ジョブです。",
    ],
    explain: {
      attack: "時系列: 03:07 SQLi → 03:09 .env 窃取 → 03:12 WebShell 設置 → 03:15 SSH 鍵窃取 → 03:21 deploy で SSH → 03:24 root の cron 永続化 → 03:40 DB ダンプ → 03:41 C2:8443 へ持ち出し。",
      cause: "cron ジョブは root 権限で、5 分ごとに C2 へ再接続して bash を起動する「自己再生」の仕組みだった。WebShell や SSH 鍵は、攻撃者が手動で操作しなければ動かない。",
      defense: "封じ込めの優先順位: ① cron の永続化を無効化 ② C2（198.51.100.200:8443）と攻撃元 IP を遮断 ③ WebShell 削除・盗まれた鍵と認証情報のローテーション。証拠は、消す前にコピーして保全する。",
    },
  },
];

/** Mission 5 の選択肢 */
export const M5_PORTS = ["22", "443", "4444", "5432", "8443"] as const;
export const M5_PERSIST: { id: string; label: string }[] = [
  { id: "cron", label: "/etc/cron.d/sys-health（root の cron ジョブ）" },
  { id: "webshell", label: "/var/www/html/uploads/.cache.php（WebShell）" },
  { id: "nginx", label: "nginx サービスの停止" },
  { id: "env", label: "/opt/webapp/.env の DB パスワード変更" },
];

export const COMMON_CHIPS: { label: string; cmd: string }[] = [
  { label: "help", cmd: "help" },
  { label: "ls -la", cmd: "ls -la " },
  { label: "cat README", cmd: "cat ~/README.txt" },
  { label: "grep（絞り込み）", cmd: "grep -i  /var/log/auth.log" },
  { label: "IP 別に集計", cmd: "awk '{print $1}' /var/log/nginx/access.log | sort | uniq -c | sort -nr | head" },
  { label: "find で探す", cmd: 'find / -name "*.php" 2>/dev/null' },
];

/** ミッションごとの「手がかり用」チップ（答えは出さず、使うコマンドの型だけを示す） */
export const MISSION_CHIPS: Record<MissionId, { label: string; cmd: string }[]> = {
  m1: [
    { label: "成功ログインを探す", cmd: "grep Accepted /var/log/auth.log" },
    { label: "失敗を数える", cmd: "grep -c Failed /var/log/auth.log" },
    { label: "404 を絞り込む", cmd: 'grep " 404 " /var/log/nginx/access.log | head' },
  ],
  m2: [
    { label: "隠しファイルも表示", cmd: "ls -la /var/www/html/uploads" },
    { label: "PHP を列挙", cmd: 'find /var/www -name "*.php"' },
    { label: "ファイルの種類", cmd: "file /var/www/html/uploads/*" },
  ],
  m3: [
    { label: "cron を全部読む", cmd: "cat /etc/cron.d/*" },
    { label: "列を取り出す", cmd: "grep base64 /etc/cron.d/sys-health | awk '{print $1}'" },
    { label: "Base64 を戻す", cmd: "echo SGVsbG8= | base64 -d" },
  ],
  m4: [
    { label: "隠しファイルを探す", cmd: "ls -la /tmp" },
    { label: "JSON を整形", cmd: "jq . /tmp/.exfil_manifest.json" },
    { label: "値を取り出す", cmd: "jq '.exfil[].records' /tmp/.exfil_manifest.json" },
  ],
  m5: [
    { label: "ネットワーク接続", cmd: "ss -tnp" },
    { label: "netstat でも可", cmd: "netstat -antp" },
    { label: "攻撃者の履歴", cmd: "cat /home/deploy/.bash_history" },
  ],
};
