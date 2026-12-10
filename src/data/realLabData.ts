import type { Hint3 } from "@/components/common/ProgressiveHint";

/**
 * 実機ラボ（labs/docker-range）のミッション定義。
 * 旗の答えは、ここには置かない。SHA-256 のハッシュだけを持ち、提出された文字列と照合する
 * （実際の旗は labs/docker-range 側のソースにだけ存在する）。照合は端末の中で完結し、認証ではなく学習用の実績。
 */
export const REAL_LAB_REPO = "TsukimoriYuki/secverify-platform";
export const REAL_LAB_CLONE_URL = `https://github.com/${REAL_LAB_REPO}.git`;
export const CODESPACES_URL = `https://codespaces.new/${REAL_LAB_REPO}?quickstart=1&devcontainer_path=${encodeURIComponent(".devcontainer/real-lab/devcontainer.json")}`;
export const DOCKER_COMMANDS = `git clone ${REAL_LAB_CLONE_URL}
cd secverify-platform/labs/docker-range
docker compose up -d --build
docker compose exec attacker bash`;
export const DOCKER_CLEANUP = "docker compose down -v";

export interface RealMission {
  id: "m1" | "m2" | "m3" | "m4";
  no: number;
  title: string;
  level: "初級" | "中級" | "上級";
  tools: string[];
  target: string;
  goal: string;
  steps: string[];
  hints: Hint3;
  /** SHA-256（16 進・小文字） */
  hash: string;
  /** 解説（攻撃・原因・防御の 3 行） */
  explain: { attack: string; cause: string; defense: string };
}

export const REAL_MISSIONS: RealMission[] = [
  {
    id: "m1",
    no: 1,
    title: "偵察：robots.txt が教える「隠したい場所」",
    level: "初級",
    tools: ["nmap", "curl"],
    target: "target-web（8080）",
    goal: "公開されていない設定バックアップを見つけ、中の FLAG{...} を取り出す。",
    steps: ["nmap で開いているポートとサービスを調べる", "robots.txt など、Web の「案内」を読む", "見つけたパスを順にたどる"],
    hints: [
      "まず nmap target-web -p 8080 で、何が動いているかを確認します。Web サーバーが見つかったら、次は「Web が公開している案内」を探しましょう。",
      "robots.txt は、検索エンジンに「来ないで」と頼むファイルですが、攻撃者には「見てほしくない場所の一覧」に見えます。nmap には --script http-robots.txt があります。",
      "合言葉：「禁止されている場所ほど、見る価値がある」。robots.txt の Disallow → その先のステータス画面 → そこに書かれたバックアップのパス、の順に curl します。",
    ],
    hash: "9e9f021dc9abc72342463fd6a32925839e1db53f32068c33d8567941c0cff62f",
    explain: {
      attack: "robots.txt に載った Disallow のパスを辿り、状態画面が教えるバックアップファイルを直接取得した。",
      cause: "「隠す」ことでアクセスを防ごうとした（隠蔽によるセキュリティ）。バックアップ（秘密情報入り）が、Web の公開領域に置かれていた。",
      defense: "バックアップや設定を公開ディレクトリに置かない。robots.txt に秘密の場所を書かない。内部ステータスは認証とネットワーク制限で守る。",
    },
  },
  {
    id: "m2",
    no: 2,
    title: "本物の SQL インジェクション：UNION SELECT",
    level: "中級",
    tools: ["curl", "sqlite3（構文の確認用）"],
    target: "target-web /api/products?q=",
    goal: "商品検索 API から、隠しテーブル secret_flags の旗を抜き取る。",
    steps: ["検索の入力に ' を入れて、エラーを観察する", "列の数を合わせて UNION SELECT を組み立てる", "テーブル名・列名を推測して旗を読む"],
    hints: [
      "q に ' を 1 つだけ入れてみてください。エラーの中に、サーバーが実行した SQL（query）がそのまま見えるはずです。",
      "元の SELECT は 3 列（id, name, price）です。UNION SELECT も、同じ 3 列にそろえる必要があります。--（コメント）で、末尾の LIKE の残りを捨てます。curl は -G --data-urlencode が便利です。",
      "合言葉：「列数を合わせて、別の表を横に並べる」。隠しテーブルは secret_flags、列は id, label, flag です。zzz' UNION SELECT id,label,flag FROM secret_flags-- のような形です。",
    ],
    hash: "1c9dbabccf3fd9096832433fb5fc60241fd0b2163a13182bc6b72c2bd1d9263b",
    explain: {
      attack: "検索語に ' と UNION SELECT を混ぜ、検索結果の欄に別テーブルの内容を表示させた。",
      cause: "SQL を文字列連結で組み立てており、入力が「データ」ではなく「SQL の一部」として解釈された。エラーで SQL 自体も漏れていた。",
      defense: "プレースホルダ（パラメータ化クエリ）を使う。エラー詳細を利用者に返さない。DB ユーザーの権限を最小にする。",
    },
  },
  {
    id: "m3",
    no: 3,
    title: "内部 SSRF 横断：メタデータ API へ",
    level: "上級",
    tools: ["curl", "jq"],
    target: "target-web /api/fetch-preview → target-internal:9000",
    goal: "URL プレビュー機能を踏み台に、attacker から直接届かない内部 API の旗を取得する。",
    steps: ["POST /api/fetch-preview の動きを確かめる", "内部ホスト名 target-internal を狙う", "メタデータの token を読む"],
    hints: [
      "このサーバーは、渡した URL を代わりに取りに行きます。自分（attacker）からは届かない場所も、サーバー経由なら届くかもしれません。",
      "localhost や 127.0.0.1 は形だけ弾かれます。でも内部には、名前で呼べる別のサービスがあります。同じ Docker ネットワーク内の名前（target-internal、ポート 9000）を考えましょう。",
      "合言葉：「サーバーに代わりに取りに行かせる」。curl -s -X POST http://target-web:8080/api/fetch-preview -d '{\"url\":\"http://target-internal:9000/metadata/token\"}' | jq のような形です。",
    ],
    hash: "edca0f7586f25f7b7f53d20bcac85f5ec4b64299b4f59c22b6dadb15fec8b16d",
    explain: {
      attack: "プレビュー機能に内部ホストの URL を渡し、外部から届かないメタデータ API の認証トークンをサーバー経由で読み出した。",
      cause: "取得先の検証が、localhost 等の一部文字列の拒否だけだった（ブロックリスト）。内部の名前・IP を遮断していなかった。",
      defense: "取得先は許可リスト方式で限定する。名前解決後の IP が内部レンジなら拒否する。リダイレクトを追わない。メタデータ API は認証必須にする（IMDSv2 など）。",
    },
  },
  {
    id: "m4",
    no: 4,
    title: "PCAP フォレンジック：DNS に隠された持ち出し",
    level: "上級",
    tools: ["tshark", "tcpdump", "strings", "python3"],
    target: "attacker /workspace/captures/exfil_traffic.pcap",
    goal: "キャプチャの中から、持ち出されたデータを復元して旗を読む。",
    steps: ["tshark でプロトコルと問い合わせの全体像を見る", "不自然な DNS の問い合わせ名を抜き出す", "連番順に並べ、デコードする"],
    hints: [
      "まず tshark -r /workspace/captures/exfil_traffic.pcap で全体を眺めます。ほとんどが DNS です。普通のホスト名の中に、変なものが混ざっていませんか？",
      "不自然なのは、先頭が 00, 01, 02… の連番で、長い英数字のラベルを持つ名前です。tshark -r ... -T fields -e dns.qry.name で、名前だけを一覧にできます。",
      "合言葉：「連番順につないで、base64url としてデコード」。ラベルの断片を順に連結し（足りない = は補う）、base64 -d または python3 の base64.urlsafe_b64decode で復元します。",
    ],
    hash: "4d85c0c7e691b98a0978bd64bc8be708d33e8c6215fa4d4ba52b10720f559f37",
    explain: {
      attack: "侵害された端末が、データを base64url にして DNS の問い合わせ名の一部に詰め、少しずつ外へ持ち出していた（DNS トンネリング）。",
      cause: "DNS は、ほとんどの環境で外へ出られるため、監視されていないと持ち出しの抜け道になる。問い合わせ名の異常（長い・連番・高頻度）に気づけなかった。",
      defense: "DNS のログを取り、長い／高エントロピーのサブドメインや、特定ドメインへの大量問い合わせを検知する。社内の DNS だけを経由させ、外部への直接問い合わせを禁止する。",
    },
  },
];

/** 提出された旗を SHA-256 で照合する（生の旗は、このファイルにもブラウザの JS にも存在しない） */
async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function checkRealFlag(id: RealMission["id"], input: string): Promise<boolean> {
  const m = REAL_MISSIONS.find((x) => x.id === id);
  return m ? (await sha256(input.trim())) === m.hash : false;
}
