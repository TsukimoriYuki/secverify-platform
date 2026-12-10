/**
 * インシデント調査の追加ケース（Case 01・Case 02）。Case 03 は既存の卒業試験（INC-2026-089）で、challengeData.ts に残している。
 * 証拠（ログ・履歴・監査ログ）はすべて架空。IP は RFC 5737 の文書用アドレスだけを使う。
 */
export interface IncidentEvidence {
  id: string;
  title: string;
  /** 何のログか（1 行の説明） */
  caption: string;
  columns: string[];
  rows: string[][];
}

export interface IncidentOption {
  id: string;
  label: string;
}

export interface IncidentQuestion {
  id: string;
  prompt: string;
  /** どの証拠を見ればよいか（ヒントとして、誤答のあとに出す） */
  hint: string;
  options: IncidentOption[];
  answer: string;
  /** 3 行の噛み砕き解説 */
  explain: { what: string; where: string; rule: string };
}

export interface IncidentCase {
  id: string;
  no: number;
  title: string;
  level: "初級" | "中級" | "上級";
  minutes: number;
  severity: "MEDIUM" | "HIGH";
  summary: string;
  brief: string;
  evidences: IncidentEvidence[];
  questions: IncidentQuestion[];
  /** 全問正解のあとに出す、調査結果のまとめ */
  report: string[];
  relatedStudyId: string;
}

const opts = (...labels: string[]): IncidentOption[] => labels.map((label, i) => ({ id: String.fromCharCode(97 + i), label }));

/* ============================ Case 01：深夜の不正ログインとアカウント乗っ取り ============================ */

const CASE01: IncidentCase = {
  id: "case01-ato",
  no: 1,
  title: "深夜の不正ログインとアカウント乗っ取り",
  level: "初級",
  minutes: 8,
  severity: "MEDIUM",
  summary: "パスワードリスト攻撃で社員アカウントに入られ、メールの自動転送ルールを仕込まれた事案。",
  brief:
    "12 月 9 日の朝、経理の田中さん（tanaka）から「身に覚えのないメールの転送設定が入っている」と連絡がありました。認証ログ・ログイン履歴・設定変更の監査ログを読み、いつ・どこから・何をされたのかを突き止めて、初動を決めてください。",
  evidences: [
    {
      id: "auth",
      title: "認証ログ（12/8 23:58〜12/9 09:02）",
      caption: "社内ポータルのログイン試行。時刻は JST。",
      columns: ["時刻", "送信元 IP", "ユーザー", "結果", "User-Agent"],
      rows: [
        ["12/08 23:58:41", "198.51.100.20", "tanaka", "SUCCESS", "Chrome/131 (Windows)"],
        ["12/09 02:13:58", "192.0.2.77", "suzuki", "FAIL", "python-requests/2.31.0"],
        ["12/09 02:13:59", "192.0.2.77", "kato", "FAIL", "python-requests/2.31.0"],
        ["12/09 02:14:00", "192.0.2.77", "yamada", "FAIL", "python-requests/2.31.0"],
        ["12/09 02:14:01", "192.0.2.77", "watanabe", "FAIL", "python-requests/2.31.0"],
        ["12/09 02:14:02", "192.0.2.77", "tanaka", "SUCCESS", "python-requests/2.31.0"],
        ["12/09 02:14:03", "192.0.2.77", "sato", "FAIL", "python-requests/2.31.0"],
        ["12/09 02:14:04", "192.0.2.77", "nakamura", "FAIL", "python-requests/2.31.0"],
        ["12/09 02:14:05", "192.0.2.77", "kobayashi", "SUCCESS", "python-requests/2.31.0"],
        ["12/09 02:14:06", "192.0.2.77", "ito", "SUCCESS", "python-requests/2.31.0"],
        ["12/09 02:14:07", "192.0.2.77", "takahashi", "FAIL", "python-requests/2.31.0"],
        ["12/09 02:14:08", "192.0.2.77", "matsumoto", "FAIL", "python-requests/2.31.0"],
        ["12/09 06:40:12", "203.0.113.9", "suzuki", "FAIL", "Safari/17 (iPhone)"],
        ["12/09 06:40:31", "203.0.113.9", "suzuki", "SUCCESS", "Safari/17 (iPhone)"],
        ["12/09 09:02:11", "198.51.100.20", "tanaka", "SUCCESS", "Chrome/131 (Windows)"],
      ],
    },
    {
      id: "history",
      title: "tanaka さんのログイン履歴",
      caption: "アカウント画面の「最近のログイン」。国と回線は、IP から推定した値。",
      columns: ["日時", "送信元 IP", "推定された場所・回線", "端末"],
      rows: [
        ["12/08 23:58", "198.51.100.20", "日本・社内 VPN", "いつもの Windows PC"],
        ["12/09 02:14", "192.0.2.77", "海外・ホスティング事業者", "見覚えのない端末（スクリプト）"],
        ["12/09 02:19", "192.0.2.77", "海外・ホスティング事業者", "見覚えのない端末（スクリプト）"],
        ["12/09 09:02", "198.51.100.20", "日本・社内 VPN", "いつもの Windows PC"],
      ],
    },
    {
      id: "audit",
      title: "メール設定の変更ログ（監査ログ）",
      caption: "メールサービスの設定変更イベント。操作者は、ログイン済みのユーザー名で記録される。",
      columns: ["時刻", "操作したユーザー", "送信元 IP", "操作", "内容"],
      rows: [
        ["12/09 02:15:20", "tanaka", "192.0.2.77", "forward.add", "転送先 collect-9f3a@mailbox.evil.example ／ 元のメールは残す: いいえ"],
        ["12/09 02:15:44", "tanaka", "192.0.2.77", "filter.add", "件名に「請求」「振込」「パスワード」を含むメールを、転送して、受信トレイから削除"],
        ["12/09 02:16:03", "ito", "192.0.2.77", "forward.add", "転送先 collect-9f3a@mailbox.evil.example ／ 元のメールは残す: いいえ"],
        ["12/09 06:41:10", "suzuki", "203.0.113.9", "signature.update", "署名の電話番号を変更"],
      ],
    },
  ],
  questions: [
    {
      id: "q1",
      prompt: "攻撃（短時間に、多数のアカウントを順番に試す自動ログイン）が始まった時刻は、いつですか。",
      hint: "認証ログで、User-Agent が python-requests に変わり、ユーザーが 1 秒ごとに切り替わり始める最初の行を探します。",
      options: opts("12/08 23:58:41", "12/09 02:13:58", "12/09 02:14:02", "12/09 06:40:12"),
      answer: "b",
      explain: {
        what: "同じ IP が、1 秒ごとに別のユーザー名でログインを試していました。1 人に何度も試す総当たりではなく、漏れたパスワードの組み合わせを 1 つずつ試す「パスワードリスト攻撃」の動きです。",
        where: "認証ログを時刻順に見て、「同じ IP・同じ User-Agent・ユーザーが次々に変わる」最初の行を探します。02:14:02 は、最初に成功した時刻であって、攻撃の開始ではありません。",
        rule: "開始時刻は、最初の失敗から数えます。ここから前後のログを遡って確認すれば、ほかの被害も見つけやすくなります。",
      },
    },
    {
      id: "q2",
      prompt: "侵入に使われた、攻撃元の IP アドレスはどれですか。",
      hint: "「海外のホスティング事業者」と推定され、python-requests で、多数のユーザーを試している IP です。",
      options: opts("198.51.100.20", "192.0.2.77", "203.0.113.9", "10.0.0.5"),
      answer: "b",
      explain: {
        what: "192.0.2.77 が、数秒の間に 11 アカウントへログインを試し、3 件を成功させていました。198.51.100.20 は、tanaka さんがいつも使う社内 VPN、203.0.113.9 は、1 回失敗しただけの、suzuki さん本人の iPhone です。",
        where: "認証ログの「送信元 IP」を集計し、1 つの IP が「短時間・複数のユーザー・スクリプトの User-Agent」に当てはまるかを見ます。失敗 1 回だけの IP は、打ち間違いのことが多いです。",
        rule: "遮断する前に、IP が「攻撃元」か「ただの誤入力」かを、回数・速さ・端末の特徴で見分けます。普段使いの IP を遮断すると、業務が止まります。",
      },
    },
    {
      id: "q3",
      prompt: "この IP から、ログインに「成功」してしまったアカウントは、いくつありますか。",
      hint: "認証ログで、送信元が 192.0.2.77 の行のうち、結果が SUCCESS のものを数えます。",
      options: opts("1 つ（tanaka のみ）", "2 つ", "3 つ", "11 つ（試された全部）"),
      answer: "c",
      explain: {
        what: "tanaka・kobayashi・ito の 3 アカウントが、02:14:02〜02:14:06 の間に成功していました。報告のあった tanaka さんだけではなく、被害は複数アカウントに広がっています（kobayashi さんは、まだ設定変更の痕跡がないだけです）。",
        where: "認証ログを IP で絞り、結果が SUCCESS の行を数えます。さらに、監査ログに、同じ IP からの設定変更が残っているアカウントを照らし合わせます。",
        rule: "「報告があったアカウント」だけを調べて終わらせません。同じ攻撃元の成功ログインを、すべて洗い出すのが初動の基本です。",
      },
    },
    {
      id: "q4",
      prompt: "攻撃者が、ログインのあとも、メールを盗み見続けるために仕込んだ「永続化」の設定はどれですか。",
      hint: "メール設定の変更ログ（監査ログ）の、操作の列を見ます。",
      options: opts("外部アドレスへの自動転送ルールと、受信トレイから消すフィルタ", "パスワードの変更", "プロフィール画像の変更", "署名（電話番号）の更新"),
      answer: "a",
      explain: {
        what: "攻撃者は、自分の管理するアドレスへの自動転送と、「請求・振込・パスワード」を含むメールを受信トレイから消すフィルタを入れました。ログアウトされても、パスワードを変えられても、メールが外に流れ続けます。",
        where: "メール設定の変更ログで、侵入時刻（02:14）の直後に、攻撃元の IP から行われた操作を見ます。署名の更新は、別の IP（本人の iPhone）で、無関係です。",
        rule: "パスワードを変えるだけでは、侵入は止まりません。転送・フィルタ・委任・API トークンなどの「居座るための設定」を、必ずセットで確認して解除します。",
      },
    },
    {
      id: "q5",
      prompt: "初動対応として、最も適切なものはどれですか。",
      hint: "「入られた入口を閉じる」「居座りの設定を消す」「影響のあるアカウントすべてを対象にする」の 3 つがそろっているものを選びます。",
      options: opts(
        "tanaka のパスワードだけをリセットする",
        "成功した 3 アカウントのセッションを失効し、パスワードを強制リセットし、転送ルールとフィルタを解除する。失敗したアカウントには、通知と監視を行う。証跡は保全する。",
        "全社員のパスワードを、すぐに一括リセットして、ログも削除する",
        "攻撃元の IP を遮断して、様子を見る",
      ),
      answer: "b",
      explain: {
        what: "パスワードだけを変えても、攻撃者が持つ既存のセッションと転送ルールが残り、メールは流れ続けます。IP を遮断するだけでは、別の IP から再び入られます。",
        where: "認証ログ（成功したアカウントの一覧）と、監査ログ（仕込まれた設定の一覧）を、突き合わせて、対象と作業を漏れなく決めます。",
        rule: "初動は「入口を閉じる（セッション失効・パスワードリセット）」「居座りを消す（転送・フィルタ解除）」「範囲を絞って確実に（成功した全アカウント）」「証跡を残す（ログを消さない）」の 4 点セットです。多要素認証の有効化と、再利用されたパスワードの周知も、併せて進めます。",
      },
    },
  ],
  report: [
    "12/09 02:13:58 から、192.0.2.77 が、パスワードリスト攻撃を開始（python-requests・約 10 秒で 11 アカウントを試行）。",
    "02:14:02〜02:14:06 に、3 アカウントでログインに成功。02:15〜02:16 に、外部アドレスへの転送ルールとフィルタが追加された。",
    "初動：成功した 3 アカウントのセッション失効・パスワード強制リセット・転送ルール／フィルタ解除。失敗したアカウントへの通知と監視。ログの保全。",
    "再発防止：多要素認証の必須化・ログイン試行のレート制限・漏えいパスワードの照合・外部転送の既定での禁止。",
  ],
  relatedStudyId: "s28",
};

/* ============================ Case 02：公開リポジトリへの API キー誤コミット ============================ */

const CASE02: IncidentCase = {
  id: "case02-key-leak",
  no: 2,
  title: "公開リポジトリへの API キー誤コミット",
  level: "中級",
  minutes: 12,
  severity: "HIGH",
  summary: "AWS のアクセスキーを含む .env が公開リポジトリに載り、顧客データのバケットが持ち出された事案。",
  brief:
    "12 月 2 日、社外のセキュリティ研究者から「公開リポジトリに、AWS のアクセスキーが載っている」と連絡がありました。Git の履歴・クラウドの監査ログ・API ゲートウェイのログから、漏れたキー・悪用されたロール・持ち出されたバケットと件数を特定し、初動と影響の報告に必要な事実をまとめてください。",
  evidences: [
    {
      id: "git",
      title: "Git のコミット履歴とリポジトリの設定ログ",
      caption: "リポジトリ acme/report-tool の履歴（古い順）。時刻は JST。",
      columns: ["日時", "コミット / 操作", "作者", "メッセージ", "変更ファイル"],
      rows: [
        ["11/27 10:05", "a1b2c3d", "kobayashi", "feat: add report export", "src/export.ts"],
        ["11/28 17:42", "7f3e9a2", "kobayashi", "wip: connect to S3 for report upload", ".env（追加）、src/upload.ts"],
        ["11/28 17:49", "c4d5e6f", "kobayashi", "chore: remove .env", ".env（削除）"],
        ["11/28 18:30", "repo.visibility", "kobayashi", "リポジトリを Private から Public に変更", "（設定）"],
        ["11/30 14:12", "9a8b7c6", "tanabe", "docs: update README", "README.md"],
        ["12/02 09:20", "report", "（外部の研究者）", "Issue #31「.env の履歴に AWS キーがあります」", "（Issue）"],
      ],
    },
    {
      id: "env",
      title: "コミット 7f3e9a2 の .env（差分の抜粋）",
      caption: "git show 7f3e9a2 -- .env の内容。値の一部は伏せてある。",
      columns: ["行", "内容"],
      rows: [
        ["+1", "AWS_ACCESS_KEY_ID=AKIAEXAMPLE7Q2KLMN4D"],
        ["+2", "AWS_SECRET_ACCESS_KEY=************************************"],
        ["+3", "AWS_REGION=ap-northeast-1"],
        ["+4", "REPORT_BUCKET=acme-report-uploads"],
      ],
    },
    {
      id: "cloud",
      title: "クラウド監査ログ（IAM / S3）",
      caption: "アクセスキー AKIAEXAMPLE7Q2KLMN4D（IAM ユーザー ci-deployer）に関する記録。時刻は JST。件数は、同じ条件の呼び出しの合計。",
      columns: ["時間帯", "主体", "送信元 IP", "イベント", "対象", "結果", "件数"],
      rows: [
        ["11/28 18:05–18:20", "user/ci-deployer", "10.20.0.5（社内 CI）", "PutObject", "acme-report-uploads", "成功", "6"],
        ["11/29 03:12", "user/ci-deployer", "198.51.100.200", "GetCallerIdentity", "—", "成功", "1"],
        ["11/29 03:12", "user/ci-deployer", "198.51.100.200", "ListBuckets", "—", "成功", "1"],
        ["11/29 03:13", "user/ci-deployer", "198.51.100.200", "AssumeRole", "role/data-export-role", "成功", "1"],
        ["11/29 03:14–03:22", "assumed-role/data-export-role", "198.51.100.200", "GetObject", "acme-customer-exports", "成功", "312"],
        ["11/29 03:23–03:31", "assumed-role/data-export-role", "198.51.100.200", "GetObject", "acme-customer-exports", "成功", "498"],
        ["11/29 03:32–03:40", "assumed-role/data-export-role", "198.51.100.200", "GetObject", "acme-customer-exports", "成功", "474"],
        ["11/29 03:41–03:44", "assumed-role/data-export-role", "198.51.100.200", "GetObject", "acme-hr-private", "AccessDenied", "18"],
        ["11/29 03:45", "assumed-role/data-export-role", "198.51.100.200", "ListObjectsV2", "acme-customer-exports", "成功", "3"],
      ],
    },
    {
      id: "gateway",
      title: "API ゲートウェイのログ",
      caption: "社内向けのエクスポート API（/v1/export）へのアクセス。キー ID は、API ゲートウェイが記録する識別子。時刻は JST。",
      columns: ["時刻", "送信元 IP", "キー ID", "リクエスト", "ステータス"],
      rows: [
        ["11/29 03:08:19", "198.51.100.200", "(none)", "GET /v1/export/jobs", "401"],
        ["11/29 03:09:02", "198.51.100.200", "key-test-0001", "GET /v1/export/jobs", "403"],
        ["11/29 03:10:44", "198.51.100.200", "key-ci-deployer", "GET /v1/export/jobs", "200"],
        ["11/29 03:11:30", "198.51.100.200", "key-ci-deployer", "GET /v1/export/jobs/884/files", "200"],
        ["11/29 09:15:03", "10.20.0.5", "key-ci-deployer", "GET /v1/export/jobs", "200"],
      ],
    },
  ],
  questions: [
    {
      id: "q1",
      prompt: "秘密情報（アクセスキー）が、最初に Git の履歴へ入ったコミットはどれですか。",
      hint: "Git の履歴で、.env が「追加」されたコミットを探します。",
      options: opts("a1b2c3d", "7f3e9a2", "c4d5e6f", "9a8b7c6"),
      answer: "b",
      explain: {
        what: "キーは、7f3e9a2 で .env が追加されたときに、履歴へ入りました。7 分後の c4d5e6f で .env を削除しても、履歴には残り、誰でも git show で読めます。",
        where: "Git のコミット履歴で、.env が「追加」された行を探します。「削除」したコミットは、後始末であって、混入ではありません。",
        rule: "公開した時点で、履歴の全コミットが見られます。「ファイルを消したから大丈夫」は成り立たず、履歴にあった秘密情報は、すべて漏れた前提で扱います。",
      },
    },
    {
      id: "q2",
      prompt: "攻撃者が、漏れたキーを使って、最初にアクセスに成功した時刻は、いつですか。（ゲートウェイと監査ログのうち、より早いほう）",
      hint: "API ゲートウェイのログで、漏れたキーの ID（key-ci-deployer）が、攻撃元の IP から、初めて 200 になった行を探します。",
      options: opts("11/28 18:30（リポジトリの公開）", "11/29 03:10:44", "11/29 03:12（GetCallerIdentity）", "11/29 09:15:03"),
      answer: "b",
      explain: {
        what: "攻撃元の 198.51.100.200 は、03:08 に認証なし（401）、03:09 に別のキー（403）で探りを入れ、03:10:44 に、漏れたキーで初めて成功しました。クラウド側の記録（03:12）より、2 分近く早い時刻です。",
        where: "異なるログを、同じ IP で突き合わせます。ゲートウェイ（入口）のほうが、クラウドの監査ログ（奥）より早く、最初の接触を記録していることがあります。",
        rule: "「最初の悪用」は、複数のログを時刻順に並べて決めます。リポジトリを公開した時刻は、悪用の開始ではありません（公開は、悪用が可能になった時刻です）。",
      },
    },
    {
      id: "q3",
      prompt: "攻撃者が権限を引き上げるために使った、悪用されたロールはどれですか。",
      hint: "クラウド監査ログの AssumeRole の行と、その後の GetObject の「主体」の列を見ます。",
      options: opts("user/ci-deployer（キーそのもの）", "role/data-export-role", "role/backup-job-role", "root アカウント"),
      answer: "b",
      explain: {
        what: "漏れたキーは、CI 用の ci-deployer でした。攻撃者は、これを使って、より権限の強い data-export-role に AssumeRole し、顧客データのバケットを読み出しました。",
        where: "監査ログで AssumeRole のイベントを探し、その後の操作の「主体」が assumed-role/… に変わった箇所を確認します。",
        rule: "キーの権限だけでなく、そのキーが「引き受けられるロール」まで含めて、被害の範囲を考えます。CI 用のキーは、最小権限にします。",
      },
    },
    {
      id: "q4",
      prompt: "実際に、持ち出されたデータが入っていたバケットはどれですか。",
      hint: "GetObject の結果が「成功」で、攻撃元の IP から、実際にオブジェクトが読まれたバケットを探します。",
      options: opts("acme-report-uploads", "acme-hr-private", "acme-customer-exports", "acme-logs"),
      answer: "c",
      explain: {
        what: "攻撃者は、顧客データの置き場 acme-customer-exports から、読み出しに成功しています。acme-hr-private への読み出しは、AccessDenied（拒否）で、中身は読まれていません。",
        where: "監査ログの「結果」の列で、成功と AccessDenied を分けて見ます。拒否された試行は、「狙われた」証拠ですが、「持ち出された」証拠ではありません。",
        rule: "「狙われたバケット」と「持ち出されたバケット」を区別して報告します。拒否の記録も、攻撃者の関心の手がかりとして残します。",
      },
    },
    {
      id: "q5",
      prompt: "攻撃元の IP が、顧客データのバケットから、読み出しに成功した件数（GetObject）の合計はいくつですか。",
      hint: "攻撃元の IP の GetObject のうち、結果が「成功」で、対象が acme-customer-exports の行の件数を、すべて足します（AccessDenied と、社内 CI の件数は含めません）。",
      options: opts("312 件", "1,284 件", "1,302 件", "1,290 件"),
      answer: "b",
      explain: {
        what: "312 + 498 + 474 = 1,284 件が、成功した読み出しです。1,302 件は、拒否された 18 件を足した数字で、1,290 件は、社内 CI の正常な 6 件を足した数字です。",
        where: "監査ログを、「送信元 IP」「結果」「対象バケット」の 3 条件で絞ってから、件数を合計します。条件を落とすと、過大・過小に報告してしまいます。",
        rule: "影響件数は、報告書の中心です。条件を明示して集計し、「何を数えて、何を数えなかったか」も書き残します。後から条件が追加されても、再計算できるようにします。",
      },
    },
    {
      id: "q6",
      prompt: "初動対応として、最も適切なものはどれですか。",
      hint: "「まず悪用を止める」「引き受けた一時的な権限も止める」「公開を止めて履歴から消す」「範囲を確定して報告する」の順を考えます。",
      options: opts(
        "コミットを削除して force push し、様子を見る",
        "アクセスキーを無効化（失効）し、発行済みのセッションを取り消す。リポジトリを非公開にして、履歴から秘密情報を除去する。監査ログで範囲を確定して、影響報告書を作る。",
        "リポジトリを削除すれば十分なので、キーはそのまま使い続ける",
        "キーのローテーションは、翌営業日の計画に入れる",
      ),
      answer: "b",
      explain: {
        what: "履歴を書き換えても、すでに複製（fork・クローン・キャッシュ）されたコピーは消せません。キーが生きている限り、攻撃者は、何度でも入れます。",
        where: "クラウドの IAM（キーの状態・ロールの信頼ポリシー・発行済みセッション）と、Git ホスティングの設定（公開範囲・履歴の除去）を、両方確認します。",
        rule: "最優先は「キーの失効」です。次に、引き受けた一時的なセッションの取り消し、リポジトリの非公開化、履歴の除去、監査ログによる範囲の確定、の順に進めます。削除や書き換えの前に、証跡（ログ・履歴）を保全します。",
      },
    },
  ],
  report: [
    "漏えいしたもの：IAM ユーザー ci-deployer のアクセスキー AKIAEXAMPLE7Q2KLMN4D（コミット 7f3e9a2 の .env）。11/28 18:30 のリポジトリ公開後、約 8.5 時間で悪用が始まった。",
    "悪用：11/29 03:10:44 から、198.51.100.200 が、ci-deployer のキーで data-export-role に AssumeRole し、acme-customer-exports から 1,284 件を読み出した（acme-hr-private への 18 件は AccessDenied）。",
    "初動：キーの無効化・発行済みセッションの取り消し・リポジトリの非公開化と履歴の除去・監査ログによる範囲の確定。",
    "再発防止：シークレットスキャン（コミット前・リポジトリ側）・短命な認証情報（OIDC）への移行・CI 用ロールの最小権限化・AssumeRole の条件（送信元 IP）の追加。",
  ],
  relatedStudyId: "s29",
};

export const INCIDENT_CASES: IncidentCase[] = [CASE01, CASE02];
