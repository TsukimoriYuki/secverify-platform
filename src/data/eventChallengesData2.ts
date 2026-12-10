import type { EventChallenge, EventQuestion } from "@/data/eventChallengesData";

/**
 * イベント第 4〜8 回。配列は新しい順（先頭が最新）。eventChallengesData.ts の先頭に連結される。
 * 正解は、選択肢の先頭（index 0）に置いてある。画面側で、問題 ID を種にして並び順を入れ替えている。
 */
const q = (
  id: string,
  question: string,
  options: [string, string, string],
  whatHappens: string,
  whyItHappens: string,
  howToPrevent: string,
): EventQuestion => ({ id, question, options, answer: 0, whatHappens, whyItHappens, howToPrevent });

export const EVENT_NEW: EventChallenge[] = [
  /* ---------------------------------- 第 8 回（開催中） ---------------------------------- */
  {
    id: "event-r8",
    roundLabel: "第8回",
    title: "マルチテナント SaaS の他社データ混入とキャッシュ汚染",
    difficulty: "intermediate",
    estimatedMinutes: 15,
    badgeTitle: "テナントの壁を守った設計者",
    scenario:
      "複数の会社が使う請求管理 SaaS で、「別の会社の請求書が一覧に出た」という問い合わせが届きました。調べると、CDN（配信を速くする中継サーバー）のキャッシュと、データベースの検索条件の両方に、テナント（会社）の分け方の甘さが見つかりました。コードと設定を読んで、原因と対策を選んでください。",
    snippetLabel: "API のコードと CDN 設定（架空・抜粋）",
    codeOrLogSnippet: `// app/api/invoices/route.ts
export async function GET(req: Request) {
  const session = await getSession(req);           // { userId, tenantId }
  const rows = await db.invoice.findMany({
    where: { status: "open" },                     // <- tenantId の条件が無い
  });
  return Response.json(rows, {
    headers: { "Cache-Control": "public, max-age=300" },   // CDN が 5 分間共有キャッシュ
  });
}

// CDN のキャッシュキー設定
cache_key = host + path          # Cookie / Authorization は含めない

--- access.log ---
10:01:02 tenant=acme   GET /api/invoices  200  MISS
10:01:40 tenant=globex GET /api/invoices  200  HIT   <- acme の応答が返っている`,
    questions: [
      q("r8q1", "「他社の請求書が見えた」原因として、いちばん直接的なのは、どれですか。",
        ["検索条件に tenantId が無く、全社分の open な請求書を取っている", "請求書の件数が多すぎる", "ステータスの名前が長い"],
        "ログインしているだけの利用者に、他の会社の金額や取引先が見えてしまい、情報漏えい事故になります。",
        "「ログイン済みか」だけを確かめ、「どの会社のデータか」を、検索条件に入れていないからです。",
        "合言葉：『データを取るときは、必ず自社の印（tenantId）で絞る』。"),
      q("r8q2", "ログの 10:01:40（globex が HIT）が示していることは、どれですか。",
        ["個人ごとの応答を、共有キャッシュが、別の会社にも配ってしまっている", "CDN が高速に動いていて、問題ない", "globex だけが、遅いネットワークを使っている"],
        "ある会社の画面が、そのまま別の会社の画面として配られ、キャッシュが切れるまで漏れ続けます。",
        "Cache-Control: public と、Cookie を含まないキャッシュキーの組み合わせで、「誰向けの応答か」が区別されないからです。",
        "合言葉：『ログインが必要な応答は、共有キャッシュに載せない（private / no-store）』。"),
      q("r8q3", "データベース側で、同じ事故を、仕組みで防ぐ方法は、どれですか。",
        ["RLS（行レベルセキュリティ）で、テナントごとに見える行を DB 側で強制する", "アプリのコメントに「tenantId を付ける」と書く", "テーブル名を長くして、推測されにくくする"],
        "アプリの書き忘れが 1 か所あるだけで、そのテーブル全体が他社に見えてしまいます。",
        "アプリのコードだけで分離すると、人の書き忘れを止める仕組みがなく、新しい API ごとにリスクが増えるからです。",
        "合言葉：『書き忘れても漏れない、DB 側の壁（RLS）を足す』。"),
      q("r8q4", "キャッシュを安全に使うための設定として、最も適切なものは、どれですか。",
        ["個別の応答は Cache-Control: private, no-store とし、共有する応答だけキャッシュキーに tenantId を含める", "キャッシュの時間を 5 分から 1 時間に延ばす", "すべての API を public にして統一する"],
        "時間を延ばすと、漏れる時間も延びます。public で統一すると、すべての応答が共有されてしまいます。",
        "「誰に見せてよい応答か」を、キャッシュが知らないと、最初に作られた応答が、全員に配られるからです。",
        "合言葉：『キャッシュのキーに、誰向けかを入れる。入れられないなら、キャッシュしない』。"),
    ],
  },

  /* ---------------------------------- 第 7 回（アーカイブ） ---------------------------------- */
  {
    id: "event-r7",
    roundLabel: "第7回",
    title: "その OAuth 連携、押して大丈夫？怪しいアプリ許可画面を見破れ",
    difficulty: "beginner",
    estimatedMinutes: 8,
    badgeTitle: "怪しい許可画面を見破った目利き",
    scenario:
      "「無料の議事録まとめアプリ」を使うために、Google アカウントでの連携を求められました。許可画面が出ています。このまま「許可」を押してよいでしょうか。画面と、リダイレクト先の URL を見て判断してください。",
    snippetLabel: "許可画面とリダイレクト URL（架空）",
    codeOrLogSnippet: `【許可画面】 「議事録まとめ AI」が、次の権限を求めています
  ・メールアドレスの表示
  ・Gmail のすべてのメールの閲覧、送信、削除
  ・Google ドライブのすべてのファイルの管理
  ・連絡先の管理

[ キャンセル ]   [ 許可 ]

--- 認可リクエストの URL ---
https://accounts.example.test/oauth/authorize
  ?client_id=minutes-ai-1234
  &redirect_uri=https://minutes-ai.example-login.test/callback
  &scope=email+mail.full_access+drive.full_access+contacts
  &response_type=token`,
    questions: [
      q("r7q1", "この許可画面で、最も不自然な点は、どれですか。",
        ["議事録を作るだけなのに、全メールの閲覧・送信・削除や、ドライブの全管理まで求めている", "アプリの名前が日本語である", "「キャンセル」ボタンがある"],
        "許可すると、アプリを作った人（や、乗っ取った人）が、あなたのメール全部を読み、なりすまして送信できます。",
        "目的に必要な範囲よりはるかに広い権限（過剰なスコープ）を求めているからです。",
        "合言葉：『やりたいことに、必要な権限だけか？ を見る』。"),
      q("r7q2", "リダイレクト先（redirect_uri）の、見分け方として正しいものは、どれですか。",
        ["アプリの公式ドメインと一致しているかを確認する。似た名前の別ドメインは偽物の可能性が高い", "https で始まっていれば、安全", "ドメインに「login」と入っていれば、公式"],
        "偽のドメインに、認可の結果（トークン）が送られ、アカウントを操作される鍵を、攻撃者に渡してしまいます。",
        "攻撃者は、公式に似た名前のドメインを取り、認可の結果の送り先を、自分のサイトに差し替えられるからです。",
        "合言葉：『戻り先のドメインは、一字ずつ確認する』。"),
      q("r7q3", "もし、すでに許可してしまったと気づいたら、最初にやるべきことは、どれですか。",
        ["アカウントの「サードパーティのアクセス」から、そのアプリの許可を取り消す", "ブラウザを再起動する", "パスワードを変えずに、様子を見る"],
        "許可が残っていると、パスワードを変えても、アプリ側のトークンで、メールやドライブに入られ続けることがあります。",
        "OAuth の許可は、パスワードとは別に、アプリへ渡された「通行証」として残るからです。",
        "合言葉：『怪しい許可は、アカウント設定から取り消す。パスワード変更とセットで』。"),
    ],
  },

  /* ---------------------------------- 第 6 回（アーカイブ） ---------------------------------- */
  {
    id: "event-r6",
    roundLabel: "第6回",
    title: "Next.js Middleware と API の認証すり抜けバグ監査",
    difficulty: "intermediate",
    estimatedMinutes: 15,
    badgeTitle: "認証すり抜けを見つけた監査人",
    scenario:
      "AI が生成した認証まわりの PR をレビューします。「Middleware でログイン確認をしているので、API 側では確認しなくてよい」と書かれています。本当にそれで安全でしょうか。コードを読んで、すり抜けの経路を見つけてください。",
    snippetLabel: "middleware.ts と API ルート（架空）",
    codeOrLogSnippet: `// middleware.ts
export function middleware(req: NextRequest) {
  // 内部の別サービスから来た要求は、確認済みとして通す
  if (req.headers.get("x-internal-auth") === "1") return NextResponse.next();
  const ok = req.cookies.get("session");            // 存在チェックだけ
  if (!ok && req.nextUrl.pathname.startsWith("/admin")) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}
export const config = { matcher: ["/admin/:path*"] };   // /api/admin/* は含まれない

// app/api/admin/users/route.ts
export async function DELETE(req: Request) {
  const { id } = await req.json();
  await db.user.delete({ where: { id } });          // 認可の確認なし
  return Response.json({ ok: true });
}`,
    questions: [
      q("r6q1", "x-internal-auth: 1 のヘッダに関する問題は、どれですか。",
        ["外から来た要求でも、ヘッダを自分で付ければ、確認なしで通れる", "ヘッダの名前が長い", "ヘッダは、ブラウザが自動で消す"],
        "攻撃者が、リクエストにこの 1 行を足すだけで、ログインなしで管理画面に入れます。",
        "ヘッダは、クライアントが自由に書き換えられる「自己申告」で、サーバーが内部の通信かを確かめた証拠にならないからです。",
        "合言葉：『ヘッダの自己申告を、信用しない。内部通信は、ネットワークや署名で区別する』。"),
      q("r6q2", "config.matcher の設定で、見落とされている点は、どれですか。",
        ["/admin だけが対象で、/api/admin/* の API が、Middleware の確認を通らない", "matcher は、必ず空にするべき", "パスの先頭にスラッシュがある"],
        "画面は守られているのに、同じ機能を呼ぶ API は、誰でも呼べる状態になります。",
        "守る範囲を、画面のパスだけで考えていて、同じ機能の API の入口を、含めていないからです。",
        "合言葉：『画面と API は、別の入口。両方に、確認を入れる』。"),
      q("r6q3", "DELETE の API ルートの修正として、最も適切なものは、どれですか。",
        ["API 自身で、セッションを検証し、管理者の権限を確認してから削除する（多層防御）", "Middleware だけを、さらに厳しくする", "API の URL を、推測しにくい名前に変える"],
        "Middleware が迂回された瞬間に、全ユーザーを消せる API が丸見えになります。",
        "認証をエッジの 1 か所に頼ると、その 1 か所が破られたときに、後ろに何も残らないからです。",
        "合言葉：『データを触る直前に、毎回、認可を確かめる』。"),
      q("r6q4", "Cookie の存在チェックだけで「ログイン済み」と判断する書き方の問題は、どれですか。",
        ["session という名前の Cookie を、自分で作って付けるだけで通れてしまう", "Cookie が大きすぎる", "ブラウザの種類で、動作が変わる"],
        "でたらめな値の Cookie を送るだけで、ログイン済みの扱いになります。",
        "「あるか」だけを見て、「署名や、サーバーの記録と一致する、本物か」を確かめていないからです。",
        "合言葉：『Cookie は、あるかではなく、本物かを検証する』。"),
    ],
  },

  /* ---------------------------------- 第 5 回（アーカイブ） ---------------------------------- */
  {
    id: "event-r5",
    roundLabel: "第5回",
    title: "CI/CD パイプライン乗っ取りと GitHub Actions シークレット窃取",
    difficulty: "advanced",
    estimatedMinutes: 20,
    badgeTitle: "パイプラインを守り抜いた番人",
    scenario:
      "オープンソースのリポジトリで、外部の貢献者が出した PR のたびに、CI が走る設定になっています。ある日、本番デプロイ用のトークンが外部に使われた形跡が見つかりました。ワークフローの設定を読み、乗っ取りの経路と対策を選んでください。",
    snippetLabel: ".github/workflows/ci.yml（架空）",
    codeOrLogSnippet: `name: ci
on:
  pull_request_target:             # フォークからの PR でも、ベースの権限・シークレットで動く
    types: [opened, synchronize]
permissions: write-all
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: \${{ github.event.pull_request.head.sha }}   # PR の（信用できない）コードを取得
      - uses: some-org/setup-helper@main                    # 版を固定していない
      - run: npm ci && npm test                              # PR の package.json のスクリプトが走る
        env:
          DEPLOY_TOKEN: \${{ secrets.DEPLOY_TOKEN }}`,
    questions: [
      q("r5q1", "この設定の、いちばん危険な組み合わせは、どれですか。",
        ["pull_request_target で、PR の（信用できない）コードを取得し、シークレットがある環境で実行している", "ジョブの名前が test になっている", "ubuntu-latest を使っている"],
        "外部の人が出した PR の中のスクリプトが、DEPLOY_TOKEN を読み出して、外へ送れます。",
        "pull_request_target は、ベース側の強い権限で動くのに、そこへ信用できないコードを持ち込んでいるからです。",
        "合言葉：『信用できないコードは、シークレットの無い環境で動かす』。"),
      q("r5q2", "some-org/setup-helper@main の書き方の問題は、どれですか。",
        ["main は後から書き換えられるので、悪意ある更新が、そのまま自分のパイプラインで動く", "main は、古すぎて動かない", "名前が長い"],
        "配布元のアカウントが乗っ取られると、次の実行で、あなたのシークレットを盗むコードが走ります。",
        "ブランチやタグは、後から別の中身に差し替えられるが、コミットの SHA は、中身が変わらないからです。",
        "合言葉：『外部の Action は、コミット SHA で固定する』。"),
      q("r5q3", "permissions: write-all を、どう直すのが適切ですか。",
        ["必要な権限だけ（例：contents: read）を明示し、既定は最小にする", "write-all のまま、シークレットだけ隠す", "permissions を、ワークフローの外に書く"],
        "盗まれたトークンで、リポジトリの書き込み・リリースの改ざんまで、できてしまいます。",
        "権限を広く与えておくと、一部が破られたときに、被害が広がる範囲が、最大になるからです。",
        "合言葉：『権限は、最小から始める（least privilege）』。"),
      q("r5q4", "外部の PR を、安全にテストするための、設計として最も適切なものは、どれですか。",
        ["pull_request（シークレット無し）でテストし、シークレットが要る工程は、承認後に、信頼できるコードだけで別実行する", "すべての外部 PR を、自動でマージする", "テストを、やめる"],
        "外部の PR を、権限付きで動かし続けると、1 つの悪意ある PR で、パイプライン全体を乗っ取られます。",
        "「テストを走らせる」ことと、「シークレットを渡す」ことを、分けて考えていないからです。",
        "合言葉：『テストと、デプロイの権限を、分ける』。"),
    ],
  },

  /* ---------------------------------- 第 4 回（アーカイブ） ---------------------------------- */
  {
    id: "event-r4",
    roundLabel: "第4回",
    title: "カフェ Wi-Fi と Cookie の罠！セッション乗っ取りを防げ",
    difficulty: "beginner",
    estimatedMinutes: 8,
    badgeTitle: "Cookie を守った常連さん",
    scenario:
      "カフェの無料 Wi-Fi で、会員サイトにログインしました。同じ Wi-Fi にいる誰かが、通信をのぞいているかもしれません。ログイン後の通信と Cookie の設定を見て、何が危ないのかを選んでください。",
    snippetLabel: "通信の記録と Cookie の設定（架空）",
    codeOrLogSnippet: `--- ブラウザが送った通信（カフェ Wi-Fi 経由） ---
GET http://member.example.test/mypage HTTP/1.1      <- http（暗号化なし）
Cookie: session=abc123xyz

--- サーバーが返した Set-Cookie ---
Set-Cookie: session=abc123xyz; Path=/

--- 画面の一部（スクリプトの 1 行） ---
console.log(document.cookie)   // => "session=abc123xyz"`,
    questions: [
      q("r4q1", "この通信で、いちばん危ないのは、どれですか。",
        ["暗号化されていない http で、Cookie がそのまま流れている", "URL に mypage と書いてある", "ブラウザのバージョンが新しい"],
        "同じ Wi-Fi の誰かが、Cookie をのぞき見て、あなたになりすましてログインできます。",
        "http は、はがきのように、途中の人が内容を読める通信で、Cookie も、そのまま見えるからです。",
        "合言葉：『Cookie は、https の道だけで、送る』。"),
      q("r4q2", "Set-Cookie に付けるべき属性の、組み合わせとして適切なのは、どれですか。",
        ["Secure（https のみ）・HttpOnly（スクリプトから読めない）・SameSite=Lax（他サイトからの送信を制限）", "Path だけで十分", "属性は、付けないほうが、動作が速い"],
        "属性がないと、http でも送られ、スクリプトからも読め、他サイトからの要求にも付いて行きます。",
        "Cookie は、既定では「どこへでも・何からでも」使われやすく、制限は、サーバーが属性で指定する必要があるからです。",
        "合言葉：『Secure・HttpOnly・SameSite の 3 点セット』。"),
      q("r4q3", "document.cookie で、session の値が読めてしまうことの問題は、どれですか。",
        ["ページに悪意あるスクリプトが入ると、ログインの Cookie を盗まれる", "ページの表示が遅くなる", "Cookie の有効期限が短くなる"],
        "XSS などで、スクリプトが動くと、そのスクリプトが Cookie を外へ送り、セッションを乗っ取られます。",
        "HttpOnly が付いていないと、画面のスクリプトからも、Cookie の値を読めるからです。",
        "合言葉：『ログインの Cookie は、スクリプトから読めないようにする（HttpOnly）』。"),
    ],
  },
];
