/**
 * 運営からの定期チャレンジ（イベント）。静的配信だけで完結する（サーバー不要）。
 *
 * 【運用】配列の「先頭」が最新回（開催中）。新しい回は先頭に 1 件足すだけで切り替わる。
 * 2 件目以降は自動的に「過去のイベントアーカイブ」として一覧表示される。
 * id は小文字英数字とハイフンのみ（localStorage のバッジ保存キーになる）。
 */

import { EVENT_NEW } from "@/data/eventChallengesData2";

export type EventDifficulty = "beginner" | "intermediate" | "advanced";

export const DIFFICULTY_LABEL: Record<EventDifficulty, string> = {
  beginner: "★☆☆ 入門",
  intermediate: "★★☆ 実戦",
  advanced: "★★★ 上級",
};

export interface EventQuestion {
  id: string;
  question: string;
  options: [string, string, string];
  answer: 0 | 1 | 2;
  /** 💥 何が起きる？ */
  whatHappens: string;
  /** 🔍 なんで起きる？ */
  whyItHappens: string;
  /** 🛡️ どう防ぐ？ */
  howToPrevent: string;
}

export interface EventChallenge {
  id: string;
  roundLabel: string;
  title: string;
  difficulty: EventDifficulty;
  estimatedMinutes: number;
  badgeTitle: string;
  scenario: string;
  /** コード・ログ・画面の抜粋（本物の鍵や実在のサイトは使わない、架空のもの） */
  snippetLabel: string;
  codeOrLogSnippet: string;
  questions: EventQuestion[];
}

const q = (
  id: string,
  question: string,
  options: [string, string, string],
  answer: 0 | 1 | 2,
  whatHappens: string,
  whyItHappens: string,
  howToPrevent: string
): EventQuestion => ({ id, question, options, answer, whatHappens, whyItHappens, howToPrevent });

export const EVENT_CHALLENGES: EventChallenge[] = [
  /* 第 4〜8 回（第 8 回が最新）は eventChallengesData2.ts */
  ...EVENT_NEW,

  /* ---------------------------------- 第 3 回（アーカイブ） ---------------------------------- */
  {
    id: "event-r3",
    roundLabel: "第3回",
    title: "深夜の API キー漏洩と不正アクセス追跡",
    difficulty: "intermediate",
    estimatedMinutes: 15,
    badgeTitle: "深夜のキー漏洩を止めた調査員",
    scenario:
      "午前 3 時、監視ツールが「顧客データの書き出しが急増」と通知しました。調べると、昼間に開発者が誤って設定ファイルを Git に上げていたことが分かりました。コミット履歴とアクセスログを読み、被害を止めてください。",
    snippetLabel: "git log と アクセスログ（架空・抜粋）",
    codeOrLogSnippet: `$ git log --stat -3
commit 9f3c2ab  (昼 14:05)  "fix: update config"
    .env.production | 4 ++++      <- API_KEY=sk_live_EXAMPLE_0000 が含まれる
commit 51d0e77  (昼 13:40)  "feat: export button"

--- access.log ---
03:11:52 203.0.113.77 key=sk_live_EXAMPLE... GET /api/export?customer=1001  200  UA=python-requests/2.31
03:11:52 203.0.113.77 key=sk_live_EXAMPLE... GET /api/export?customer=1002  200  UA=python-requests/2.31
03:11:53 203.0.113.77 key=sk_live_EXAMPLE... GET /api/export?customer=1003  200  UA=python-requests/2.31
10:02:10 198.51.100.8  key=sk_live_EXAMPLE... GET /api/export?customer=2001  200  UA=Mozilla/5.0 (社内オフィスの IP)`,
    questions: [
      q("r3q1", "鍵（API キー）が公開リポジトリに載っていた。最初にやるべきことは？",
        ["その鍵を無効にして、新しい鍵に取り替える", "次のコミットでファイルを削除する", "リポジトリを非公開にして、様子を見る"], 0,
        "削除や非公開にしただけだと、すでにコピーされた鍵はそのまま使われ続け、データを持ち出され続けます。",
        "Git は過去の履歴を残すので、あとから消しても、昔の版を見れば鍵は読めてしまうからです。",
        "合言葉：『漏れた鍵は、消すより先に無効化して取り替える』。"),
      q("r3q2", "ログのどの行が「不正アクセスの疑いが強い」？",
        ["午前 3 時に、見慣れない IP から、顧客番号を 1 つずつ増やして連続取得している行", "昼間に、社内オフィスの IP から 1 回だけ取得している行", "どれも普通で、不正ではない"], 0,
        "顧客データが丸ごと持ち出され、個人情報の流出事故になります。",
        "鍵さえ持っていれば誰でも呼び出せるので、悪い人が機械で順番に全員分を取りに来たからです。",
        "合言葉：『時間・場所・やり方の 3 つで、ふだんと違う動きを探す』。"),
      q("r3q3", "「次のコミットで消したから、もう安全」は正しい？",
        ["正しくない。履歴に残っているので、鍵の取り替えが必要", "正しい。最新の版に無ければ安全", "リポジトリを再作成すれば、他人が持つコピーも消える"], 0,
        "安全だと思い込んで鍵を替えないと、数日後にまた不正アクセスされます。",
        "Git は全ての版を保存しており、他の人のパソコンや、すでに作られたコピーにも履歴が残るからです。",
        "合言葉：『一度外に出た秘密は、取り戻せない。使えなくする』。"),
      q("r3q4", "同じ事故をくり返さない、いちばん効果的な仕組みは？",
        ["コミット前に秘密を自動検出し、鍵は専用の保管庫から読み込む", "開発者に「気をつけて」と毎朝声をかける", "鍵を短い名前に変えて、見つかりにくくする"], 0,
        "人の注意だけに頼ると、疲れている日や急ぎの日に、また鍵がコミットされてしまいます。",
        "人間はうっかりをゼロにできないので、仕組みで止めないと再発するからです。",
        "合言葉：『うっかりは、仕組みで止める』。"),
    ],
  },

  /* ---------------------------------- 第 2 回（アーカイブ） ---------------------------------- */
  {
    id: "event-r2",
    roundLabel: "第2回",
    title: "偽の当選キャンペーンサイトを見破れ！",
    difficulty: "beginner",
    estimatedMinutes: 8,
    badgeTitle: "偽サイトを見破った目利き",
    scenario:
      "あなたのスマホに「おめでとうございます！ギフト券 10 万円に当選しました。24 時間以内に手続きしてください」というメッセージが届きました。リンク先の画面を見て、本物か偽物かを見分けましょう。",
    snippetLabel: "リンク先の画面（架空）",
    codeOrLogSnippet: `アドレス:  https://gift-campaign.example-win.test/claim   🔒
タイトル:  【公式】おめでとうございます！当選者様専用ページ
本文:     あと 23:59:12 で当選が無効になります！
入力欄:   お名前 / クレジットカード番号 / 暗証番号 / ログイン用の合言葉
ボタン:   今すぐ受け取る`,
    questions: [
      q("r2q1", "アドレスの横に鍵マーク（🔒）が付いている。これは何を意味する？",
        ["途中でのぞき見されにくいだけで、サイトが本物とは限らない", "本物のお店だと保証されている", "ウイルスに感染しないという意味"], 0,
        "鍵マークを信じて安心し、偽のお店にカード番号を渡してしまいます。",
        "鍵マークは「道の安全」を表すもので、お店が本物かどうかは別の話だからです。",
        "合言葉：『鍵マークは道の安全。お店の安全は、住所もいっしょに確認』。"),
      q("r2q2", "この画面で、あやしいと判断すべき点はどれ？",
        ["カウントダウンで急がせ、暗証番号や合言葉まで入力させようとしている", "ボタンが大きくて押しやすい", "ページのタイトルに『公式』と書いてある"], 0,
        "暗証番号や合言葉を入力すると、そのままお金や口座を乗っ取られます。",
        "あせらせて考える時間をなくし、大事な情報を一度に入力させるのが、だます人の手口だからです。",
        "合言葉：『急がせる・大事な情報を聞く、はあやしいサイン』。"),
      q("r2q3", "届いたメッセージのリンクを押す前に、正しい行動は？",
        ["押さずに、公式アプリや自分でブックマークした入口から確かめる", "とりあえず押して、入力はしないようにする", "友だちにも転送して、本物か聞く"], 0,
        "リンクを押しただけで、偽のページに誘われたり、端末に不正な設定を入れられたりすることがあります。",
        "リンクの見た目の文字と、本当の行き先は、別々にできるからです。",
        "合言葉：『押す前に、公式の入口から自分で開く』。"),
    ],
  },

  /* ---------------------------------- 第 1 回（アーカイブ） ---------------------------------- */
  {
    id: "event-r1",
    roundLabel: "第1回",
    title: "AI が書いた認証コードの隠れた権限昇格バグ",
    difficulty: "advanced",
    estimatedMinutes: 20,
    badgeTitle: "AI コードの穴を見抜いたレビュアー",
    scenario:
      "AI アシスタントが「ユーザー情報の更新 API」と「ログイン確認」を生成し、PR が出されました。一見きちんと動き、テストも通っています。マージ前のレビューで、実務レベルの穴を見抜いてください。",
    snippetLabel: "PR の差分（架空）",
    codeOrLogSnippet: `// lib/auth.ts
export function getSession(req: Request) {
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return null;
  const payload = jwt.decode(token) as { sub: string; role: string };
  return { userId: payload.sub, role: payload.role };
}

// app/api/users/[id]/route.ts
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = getSession(req);
  if (!session) return new Response("Unauthorized", { status: 401 });
  const body = await req.json();
  await db.user.update({ where: { id: params.id }, data: body });
  return Response.json({ ok: true });
}`,
    questions: [
      q("r1q1", "この更新 API の、いちばん大きな問題は？",
        ["ログイン済みなら、誰でも、他人のどの項目でも（role も）書き換えられる", "エラーメッセージが短すぎる", "JSON の読み込みが遅い"], 0,
        "ふつうのユーザーが、自分の role を admin に書き換えて、管理者になれてしまいます。",
        "「ログインしているか」だけを見て、「この人がこのデータを変えてよいか」と「どの項目を変えてよいか」を確かめていないからです。",
        "合言葉：『本人か（認可）と、書いてよい項目（許可リスト）を、サーバー側で毎回確かめる』。"),
      q("r1q2", "getSession の jwt.decode の使い方には、どんな問題がある？",
        ["署名を検証していないので、改ざんしたトークンでも通ってしまう", "トークンが長すぎる", "問題はない。decode で十分"], 0,
        "攻撃者が role を admin に書き換えた偽のトークンを作り、そのまま管理者として通されます。",
        "decode は中身を読むだけで、「発行元が本物か」を確かめる署名の検証（verify）をしていないからです。",
        "合言葉：『decode は読むだけ。信じるのは verify（署名検証）のあと』。"),
      q("r1q3", "修正として、最も適切なのは？",
        ["署名検証つきでセッションを作り、更新できる項目を許可リストで限定し、本人か管理者だけに許す", "body の中の role だけを削除する", "更新 API の URL を推測されにくい名前に変える"], 0,
        "禁止リストや URL の秘密化だけでは、別の項目や別の経路から同じ穴を突かれます。",
        "禁止リスト方式は新しい項目が増えたときに漏れやすく、URL は秘密にならないからです。",
        "合言葉：『OK の項目だけ通す（許可リスト）＋ 本人確認 ＋ 署名検証』。"),
      q("r1q4", "修正が効いたことを確かめる、最も確実なテストは？",
        ["一般ユーザーのトークンで、他人の id に {\"role\":\"admin\"} を PATCH して 403 になることを確認する", "管理者ユーザーで更新して成功することを確認する", "画面から自分の名前を変更して成功することを確認する"], 0,
        "正常系しか試さないと、穴が残っていても「テスト通過」と判断されてしまいます。",
        "セキュリティの修正は「やってはいけない操作が、ちゃんと拒否される」ことを確かめて初めて検証になるからです。",
        "合言葉：『攻撃を再現して、止まることを確かめる（Break → Fix → Verify）』。"),
    ],
  },
];
