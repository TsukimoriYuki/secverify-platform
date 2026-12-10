/**
 * 30 分完全版スライド（12〜14 枚）の組み立て。
 * 短縮版（studyData.ts の STUDY_SLIDES）を土台に、導入・基礎・攻撃・コードの各章を差し込む。
 * 図は座標を持たず、DiagramBlock が構造データから描画する。
 */
import type { DiagramPart, DiagramRole, DiagramStep, StudyModule, StudySlide } from "./studyData";

type Hl = DiagramPart["highlight"];

/** 構造分解ボックス 1 件 */
export const P = (label: string, value: string, note?: string, highlight?: Hl): DiagramPart => ({ label, value, note, highlight });

/** concept スライド（箇条書き + 構造分解ボックス） */
export const concept = (title: string, bullets: string[], parts: DiagramPart[], note: string, caption?: string): StudySlide => ({
  type: "concept",
  title,
  bullets,
  diagram: { parts, caption },
  note,
});

type NodeT = [id: string, label: string, role: DiagramRole];
type StepT = [from: string, to: string, label: string, danger?: boolean];

/** flow スライド（ノード帯 + ステップ行） */
export const flow = (title: string, summary: string, nodes: NodeT[], steps: StepT[], note: string): StudySlide => ({
  type: "flow",
  title,
  summary,
  flow: {
    nodes: nodes.map(([id, label, role]) => ({ id, label, role })),
    steps: steps.map(([from, to, label, danger]): DiagramStep => ({ from, to, label, danger })),
  },
  note,
});

type CodeT = [label: string, code: string, highlightLine?: number];

/** compare スライド（NG コード vs 安全なコード） */
export const cmp = (title: string, bad: CodeT, good: CodeT, takeaway: string, note: string): StudySlide => ({
  type: "compare",
  title,
  badCode: { label: bad[0], code: bad[1], highlightLine: bad[2] },
  goodCode: { label: good[0], code: good[1], highlightLine: good[2] },
  takeaway,
  note,
});

/** 組み立て指示: 数値 = 短縮版の添字 / "§章名" = 以降のスライドの章 / スライド = 新規 */
export type Plan = (number | string | StudySlide)[];

export function compose(short: StudySlide[], plan: Plan): StudySlide[] {
  const out: StudySlide[] = [];
  let section: string | undefined;
  for (const item of plan) {
    if (typeof item === "string") {
      section = item.replace(/^§/, "");
      continue;
    }
    const base = typeof item === "number" ? short[item] : item;
    if (!base) throw new Error(`slide index out of range: ${String(item)}`);
    out.push({ ...base, section } as StudySlide);
  }
  return out;
}

/** 完全版スライドを生成する。short に無いモジュールは新規のみで構成する */
export function buildFullSlides(short: Record<string, StudySlide[]>): Record<string, StudySlide[]> {
  const out: Record<string, StudySlide[]> = {};
  for (const [id, build] of Object.entries(FULL_BUILDERS)) out[id] = build(short[id] ?? []);
  return out;
}

const FULL_BUILDERS: Record<string, (short: StudySlide[]) => StudySlide[]> = {};

/** 各モジュールの定義を登録する（下の module 定義から呼ぶ） */
function def(id: string, build: (short: StudySlide[]) => StudySlide[]) {
  FULL_BUILDERS[id] = build;
}

/* ================= s30 卒業総合演習（調査 → 修正 PR → CSIRT 最終報告書） ================= */
def("s30", () =>
  compose([], [
    "§導入",
    {
      type: "title",
      eyebrow: "No.30 · 約 30 分 · 卒業総合演習",
      title: "調べて、直して、報告する。1 つの事故を最後まで",
      subtitle: "ログから侵入経路を特定し、修正 PR を作り、経営層と技術者の両方に伝える最終報告書にまとめる",
      goals: ["ログから「誰が・いつ・何を」を再構成できる", "原因を直す修正 PR と、その説明文を書ける", "CSIRT 最終報告書を、読む人に合わせて書き分けられる"],
      note: "これまで学んだ全ての知識を、1 つの事故対応の流れ（調査 → 修正 → 報告）に通して使います。",
    },
    concept(
      "火事のあとの流れで考える",
      ["まず、火元と燃え広がりを調べる（調査）", "次に、火元を直して再発を防ぐ（修正）", "最後に、関係者へ報告書を出す（報告）"],
      [
        P("調査", "原因と影響範囲", "何が起きたかを、証拠から事実として確定する", "neutral"),
        P("修正", "再発しない直し方", "原因そのものを直す。表面だけ隠さない", "safe"),
        P("報告", "読む人に合わせて", "経営層には影響と判断、技術者には手順と根拠", "safe"),
      ],
      "調べずに直すと、別の穴を見逃します。直さずに報告すると、同じ事故が起きます。報告しなければ、組織は学べません。",
    ),
    concept(
      "この演習の 3 つのパート",
      ["Part A: アクセスログの調査", "Part B: 修正 PR の作成", "Part C: CSIRT 最終報告書"],
      [
        P("Part A 調査", "ログ・タイムライン", "誰が・いつ・どこから・何を・どうやって", "neutral"),
        P("Part B 修正 PR", "コード・テスト・説明文", "原因の修正と、再発防止の確認", "neutral"),
        P("Part C 報告書", "経営層向け + 技術詳細", "事実・影響・対応・再発防止", "neutral"),
      ],
      "題材は、社内向けの「ファイル共有・プレビュー」サービスです。1 つのエンドポイントに、複数の欠陥が重なっています。",
    ),
    "§Part A 調査",
    concept(
      "ログから読む 5 つの問い",
      ["誰が・いつ・どこから", "何を見た（操作した）か", "どうやって成立したか"],
      [
        P("誰が", "ユーザー ID・IP", "共有アカウントや踏み台の可能性も考える", "neutral"),
        P("いつ", "時刻（UTC に揃える）", "複数のログの時刻ずれを補正する", "neutral"),
        P("何を", "ファイル ID・API", "閲覧された範囲＝影響範囲", "neutral"),
        P("どうやって", "リクエストの形", "ID の連番・外部 URL・異常な応答サイズ", "danger"),
      ],
      "調査は、5W に沿ってタイムラインにまとめると、抜けが見つかります。まず事実だけを書き、推測は別の欄に分けます。",
    ),
    flow(
      "侵入経路の再構成：タイムライン",
      "断片のログを、時刻順に並べて 1 本の物語にする。",
      [
        ["atk", "ログイン済みの攻撃者", "attacker"],
        ["api", "プレビュー API", "server"],
        ["st", "ストレージ・内部サービス", "internal"],
        ["log", "監査ログ", "defense"],
      ],
      [
        ["atk", "api", "他人のファイル ID を、連続して指定して要求", true],
        ["api", "atk", "所有者の確認が無く、200 で内容を返してしまう", true],
        ["atk", "api", "登録した外部 URL の取得を指示（SSRF の疑い）", true],
        ["log", "api", "アクセスログの ID と件数の偏りから、異常を検知できる"],
      ],
      "同じユーザーが、短時間で、連番の ID に、連続でアクセスしている形は、IDOR の典型です。",
    ),
    flow(
      "影響範囲の特定：何が見られたか",
      "「見られた可能性」と「実際に見られた」を分けて確定する。",
      [
        ["log", "アクセスログ", "defense"],
        ["ana", "調査担当", "client"],
        ["data", "ファイル一覧", "internal"],
      ],
      [
        ["ana", "log", "攻撃者の ID・IP で、全アクセスを抽出"],
        ["log", "ana", "成功（200）したファイル ID の一覧を得る"],
        ["ana", "data", "各ファイルの所有者・機密区分を確認"],
        ["ana", "log", "ログが無い範囲は「影響なし」ではなく「確認できない」と明記"],
      ],
      "ログが無い範囲は、「影響なし」ではなく「確認できない」です。この区別が、報告書の信頼性を決めます。",
    ),
    concept(
      "証拠の扱いと、事実・推測の分け方",
      ["原本は触らず、ハッシュを記録して、コピーで調べる", "事実（観測したこと）と推測（そう考えられること）を分ける", "確認できなかったことも、記録する"],
      [
        P("事実", "10:02 に f_8841 へ 200", "ログに残っている観測", "safe"),
        P("推測", "連番の走査と考えられる", "根拠を添えて「推測」と明記", "neutral"),
        P("不明", "外部 URL の取得結果", "ログが無く確認できない", "danger"),
      ],
      "後から「断定していた」と指摘されないよう、報告書の各文が、事実・推測・不明のどれかが分かるように書きます。",
    ),
    "§Part B 修正 PR",
    flow(
      "原因の特定から、修正 PR まで",
      "直す前に、再現して、テストで固定する。",
      [
        ["dev", "あなた（開発者）", "client"],
        ["br", "修正ブランチ", "internal"],
        ["ci", "テスト・レビュー", "defense"],
        ["prod", "本番", "server"],
      ],
      [
        ["dev", "br", "検証環境で、他人のファイルが読める事象を再現"],
        ["dev", "br", "所有者を条件に加え、失敗するテストを先に書く"],
        ["br", "ci", "PR を出し、レビューと自動テストを通す"],
        ["ci", "prod", "承認後にデプロイし、再発しないことを確認"],
      ],
      "再現できない修正は、直ったのか分かりません。テストが、再発防止の証拠になります。",
    ),
    cmp(
      "コード比較 1：認可（IDOR）の修正",
      ["NG: ID だけで取得", "const file = await db.file.findUnique({ where: { id: params.id } });\nreturn file.body;", 1],
      ["OK: 所有者の条件を加える", "const file = await db.file.findFirst({\n  where: { id: params.id, ownerId: session.user.id },\n});\nif (!file) return notFound();", 2],
      "取得の条件に所有者を含める。他人のファイルは「存在しない」と同じ応答にする。",
      "【日本語訳】NG は「番号さえ合えば誰のファイルでも渡す」、OK は「持ち主が本人のものだけを探し、無ければ見つからないと返す」です。",
    ),
    cmp(
      "コード比較 2：外部取得（SSRF）と配信",
      ["NG: 登録 URL を検証せず取得・そのまま配信", "const res = await fetch(file.sourceUrl);\nreturn new Response(await res.text(), { headers: { \"content-type\": \"text/html\" } });", 1],
      ["OK: 検証して取得・安全なヘッダで配信", "const { bytes, type } = await fetchPreview(file.sourceUrl); // IP・スキーム検証\nreturn new Response(bytes, {\n  headers: { \"content-type\": type, \"content-disposition\": \"attachment\", \"x-content-type-options\": \"nosniff\" },\n});", 1],
      "外部へ取りに行く前に宛先を検証し、取得した内容は実行されない形で配信する。",
      "【日本語訳】attachment は「画面に表示せず、ダウンロードとして扱う」、nosniff は「ブラウザが種類を推測しない」という指示です。",
    ),
    cmp(
      "PR 説明文：伝わる書き方",
      ["NG: 何が直ったか分からない", "タイトル: 修正\n本文: バグを直しました。", 1],
      ["OK: 原因・修正・確認・影響を書く", "タイトル: fix: プレビュー API の所有者確認を追加（IDOR）\n原因: ID のみで取得していた\n修正: ownerId を条件に追加\n確認: 他人のファイルが 404 になるテストを追加\n影響: 共有リンクの閲覧は別経路のため変更なし", 1],
      "レビューする人が、5 分で「何が・なぜ・どう確かめたか」を理解できるように書く。",
      "PR の説明は、あとで報告書の「原因と対策」にそのまま使えます。事故対応の PR ほど、丁寧に書きます。",
    ),
    "§Part C 最終報告書",
    concept(
      "最終報告書の構成：読む人に合わせる",
      ["冒頭 1 ページ：経営層向けの要約", "本文：時系列・原因・影響・対応", "付録：技術詳細（ログ・差分・手順）"],
      [
        P("要約", "何が起き、今どうなったか", "専門用語を避け、判断に必要なことだけ", "safe"),
        P("事実", "タイムライン・影響範囲", "事実・推測・不明を区別して記載", "safe"),
        P("対策", "直接原因・根本原因・再発防止", "担当と期限を付ける", "safe"),
        P("付録", "ログ抜粋・PR へのリンク", "技術者が再現・検証できる情報", "neutral"),
      ],
      "同じ事実でも、読む人によって必要な情報が違います。経営層には「影響と判断」、技術者には「根拠と手順」を渡します。",
    ),
    concept(
      "報告書でハマる 3 つの落とし穴",
      ["人の名前で原因を書く（責任追及）", "推測を断定として書く", "再発防止が「気をつける」だけ"],
      [
        P("原因", "個人のミスではなく仕組み", "レビューで防げなかった理由まで掘る", "safe"),
        P("断定", "確認できていないことを書かない", "「不明」と明記する勇気", "danger"),
        P("再発防止", "テスト・ログ・アラート", "担当と期限のある、仕組みの対策", "safe"),
      ],
      "報告書は、責める文書ではなく、組織が学ぶ文書です。仕組みの対策に落とすと、次の事故を防げます。",
    ),
    {
      type: "checklist",
      section: "完了チェック",
      title: "卒業演習の完了チェック",
      items: [
        { point: "Part A: タイムラインと影響範囲", detail: "事実・推測・不明を分けて書いた" },
        { point: "Part B: 修正 PR", detail: "原因の修正、再現テスト、PR の説明文が揃っている" },
        { point: "Part C: 最終報告書", detail: "要約・時系列・原因・影響・再発防止（担当と期限付き）" },
        { point: "再発防止の仕組み", detail: "テスト・監査ログ・アラートへ落とし込んだ" },
      ],
      warning: "「気をつける」は再発防止ではありません。仕組み（テスト・ログ・アラート）に変えて、初めて対策です。",
      note: "おつかれさまでした。作った PR と報告書は、ポートフォリオとして整理しておくと、実務での説明に役立ちます。",
    },
  ]),
);

/* ================= 本文・演習の上書き（スライドと一貫させるもの） ================= */
export const MODULE_OVERRIDES: Record<string, Partial<StudyModule>> = {
  s30: {
    concept: [
      "事故対応は「調査 → 修正 PR → CSIRT 最終報告書」の 3 つで 1 セットです。どれが欠けても、同じ事故が繰り返されます。",
      "調査では、ログから「誰が・いつ・何を・どうやって」を再構成し、事実・推測・不明を分けて書きます。",
      "修正は再現テストとともに PR にまとめ、報告書は、経営層と技術者の両方が判断・再現できる形で書きます。",
    ],
    story:
      "【はじめに】あなたは、社内向け「ファイル共有・プレビュー」サービスのセキュリティ担当です。ある朝、「他の部署のファイルが見えた」という報告が届きました。ログを調べると、特定のユーザーが短時間に、連番のファイル ID へ大量にアクセスしていました。原因を突き止め（調査）、コードを直し（修正 PR）、経営層と技術者の両方に向けて報告書を出す（CSIRT 最終報告書）。これが、この卒業演習の流れです。時間は限られ、全てを完璧にはできません。リスクの大きいものから、根拠を示して進めます。",
    mentalModel: [
      "調査（Investigate）: ログから 5W を再構成し、タイムラインと影響範囲を確定する。事実・推測・不明を分ける。",
      "修正（Fix）: 原因を再現し、テストで固定した修正 PR を作る。説明文には、原因・修正・確認・影響を書く。",
      "報告（Report）: 経営層向けの要約、時系列、原因、影響、再発防止（担当と期限）、技術詳細の付録でまとめる。",
    ],
    attackConditions: [
      "（調査）ログに、誰が・何を・いつ見たかが残っておらず、影響範囲を確定できない。",
      "（修正）設計で想定した対策（所有者のみ閲覧可）が、コードに反映されていない。",
      "（報告）原因が個人のミスで終わり、再発防止が「気をつける」に留まっている。",
      "（全体）1 つのエンドポイントに、認可の欠如・SSRF・出力の扱いの欠陥が、重なっている。",
    ],
    checklist: [
      "Part A: ログから 5W を再構成し、タイムラインと影響範囲を、事実・推測・不明に分けて書けたか。",
      "Part B: 原因の修正、再現テスト、原因・修正・確認・影響を書いた PR の説明文が揃っているか。",
      "Part C: 経営層向けの要約と、技術者向けの詳細が揃い、再発防止に担当と期限が付いているか。",
      "再発防止を、テスト・監査ログ・アラートといった仕組みに落とし込んだか。",
      "報告書が、個人の責任追及ではなく、仕組みの改善に焦点を当てているか。",
    ],
    exercise: {
      title: "Capstone: 調査 → 修正 PR → CSIRT 最終報告書",
      scenario:
        "【進め方】3 つのパートに、それぞれ 10 分程度で取り組みます。完璧でなくて大丈夫です。根拠を示して、次の行動を決められることが目標です。\n\n「他の部署のファイルが見えた」という報告を受け、アクセスログを調べます。",
      material: {
        title: "アクセスログ（抜粋・時刻は UTC・例示用の値）",
        language: "text",
        code: "10:02:11 user=u_204 ip=203.0.113.7 GET /api/files/f_8841/preview 200 bytes=18420\n10:02:12 user=u_204 ip=203.0.113.7 GET /api/files/f_8842/preview 200 bytes=9120\n10:02:12 user=u_204 ip=203.0.113.7 GET /api/files/f_8843/preview 200 bytes=51200\n10:02:13 user=u_204 ip=203.0.113.7 GET /api/files/f_8844/preview 200 bytes=3320\n10:07:40 user=u_204 ip=203.0.113.7 POST /api/files/import url=http://169.254.169.254/latest/meta-data/ 200\n(f_8841〜f_8844 の所有者は u_117 / u_117 / u_330 / u_501。u_204 は上記ファイルの所有者ではない)",
        note: "読み取れる「事実」と、そこから言える「推測」と、ログからは分からない「不明」を、分けて考えます。",
      },
      tasks: [
        "Part A: タイムラインと影響範囲を、事実・推測・不明に分けて書く。",
        "Part B: 原因を直す修正（認可と外部取得）の方針を書き、PR 説明文（原因・修正・確認・影響）を作る。",
        "Part C: 経営層向けの要約（3〜4 行）と、再発防止策（担当と期限付き）を 2 つ書く。",
      ],
      expected: [
        "事実: u_204 が 4 秒間に連番の ID へアクセスし、他人のファイル 4 件が 200 で返っている。推測: ID の連番走査（IDOR）。不明: 取り込み機能で取得した結果（ログに応答が無い）。",
        "修正: 取得条件に ownerId を加え、他人のファイルは 404 にする。外部取得は、宛先の IP 検証（169.254.0.0/16 を含む内部宛を拒否）を行う。再現テストを追加する。",
        "要約: 認可の欠如により、ある利用者が他部署のファイル 4 件を閲覧した。修正済みで、追加の被害は確認されていない。メタデータの取得結果は調査中。",
        "再発防止: 認可の自動テスト（開発・期限を明記）、ファイル閲覧の監査ログと連番アクセスのアラート（基盤・期限を明記）。個人の責任追及で終わらせない。",
      ],
      hints: [
        "まず時刻・ユーザー・ID を表にして、規則性（連番・短時間）を探します。",
        "169.254.169.254 は、クラウドのメタデータ用の特別なアドレスです。内部宛の取得を疑います。",
        "用語メモ: IDOR=持ち主の確認が無く、他人のデータが見える問題／SSRF=サーバーに内部宛の取得をさせる問題。",
      ],
    },
    importance:
      "実務で価値が出るのは、見つけることよりも、調べて、直して、伝えるまでを、最後までやり切ることです。この流れを 1 回通して経験すると、他の章の知識が、事故対応の場面で使える形でつながります。",
    leadsTo: ["No.24 PR 監査（実コードのレビュー）", "No.26 インシデント調査（アクセスログ）", "ポートフォリオとして、PR と報告書を整理する"],
  },
};
