import type { PrAuditCase } from "@/types/platform";
import type { Hint3 } from "@/components/common/ProgressiveHint";

/**
 * PR コード監査 80 問の 3 段階ヒントを、各問の既存フィールド（ファイル・追加行・脆弱行・CWE・LGTM 判定）から自動生成する。
 * 答えそのもの（正解の理由や行番号ぴったり）は、ヒント 3 まで出さない。LGTM の問題でも、公平な見方だけを案内する。
 */
interface Family {
  think: string;
  fix: string;
}

const FAMILIES: Record<string, Family> = {
  inject: {
    think: "攻撃者の立場で、「この値に、普通の文字ではなく『命令・式・クエリ』を混ぜたら、そのまま解釈されないか？」と考えます。",
    fix: "値は、命令と混ぜずに、データとして渡す（パラメータ化・許可リスト・適切なエスケープ）形になっているかを確かめます。",
  },
  authz: {
    think: "「ログインしているだけの他人」や「一般ユーザー」が、この操作を呼んだら、止まるか？ 持ち主や権限を、誰が・どこで確かめているか？ と考えます。",
    fix: "サーバー側で、毎回、リソースの持ち主と権限を確認する処理（認可チェック）が、データを触る前に入っているかを確かめます。",
  },
  token: {
    think: "「偽物のトークン・使い回し・古い値・何度も試す操作」が来たとき、受け取る側が、本物かどうかを、きちんと確かめているか？ と考えます。",
    fix: "署名・有効期限・使用回数・試行回数・Cookie の属性などが、厳格に確認されているか（確認が抜けていないか）を確かめます。",
  },
  secret: {
    think: "「秘密の値・暗号・ログ・エラーメッセージ」から、外の人が、読めたり、推測できたりする情報が漏れていないか？ と考えます。",
    fix: "秘密は、コードやログや画面に出さず、強い方式（十分な長さ・ランダム性・適切なアルゴリズム）で扱われているかを確かめます。",
  },
  request: {
    think: "「リクエストの出どころ」と「サーバーが次に向かう先」を、利用者が自由に選べるなら、どんな悪用ができるか？ と考えます。",
    fix: "出どころ（Origin・トークン）と行き先（URL・ホスト）を、許可リストで絞る確認が入っているかを確かめます。",
  },
  output: {
    think: "「画面に出す値」が、文字としてではなく、HTML やスクリプトとして動いてしまわないか？ と考えます。",
    fix: "出力の直前に、文脈に合ったエスケープや、安全な API の利用、サニタイズが入っているかを確かめます。",
  },
  file: {
    think: "ファイル名・パス・アップロードの中身・アーカイブの中身が、想定した場所や種類の外へ出られないか？ と考えます。",
    fix: "パスの正規化と境界の確認、拡張子や中身の確認、保存先の固定が入っているかを確かめます。",
  },
  resource: {
    think: "「同時に」「大量に」「何度も」リクエストが来たとき、数や順番のすき間を突かれて、壊れたり、二重に処理されたりしないか？ と考えます。",
    fix: "回数や大きさの上限、確認と更新を 1 つにまとめる不可分な処理（ロック・条件付き更新）があるかを確かめます。",
  },
  supply: {
    think: "外から来たコードや値が、秘密や強い権限に触れる場所で、そのまま実行されたり、信用されたりしないか？ と考えます。",
    fix: "信頼できない入力を権限のある処理に渡さない、権限を最小にする、固定した版を使う、という分離が入っているかを確かめます。",
  },
  logic: {
    think: "金額・数量・状態のように、サーバーが決めるべき値を、クライアントから来た値のまま信じていないか？ と考えます。",
    fix: "重要な値は、サーバー側の正規データから再計算し、クライアントの値は照合にだけ使っているかを確かめます。",
  },
  generic: {
    think: "「この値は誰が決められる？ 信用してよい？ 失敗したらどうなる？」の 3 つを、追加された行ごとに問いかけます。",
    fix: "入力の検証・権限の確認・出力の安全化のうち、どれが、この変更で足りていないかを確かめます。",
  },
};

const MAP: Record<string, keyof typeof FAMILIES> = {
  "CWE-89": "inject", "CWE-943": "inject", "CWE-1336": "inject", "CWE-78": "inject", "CWE-94": "inject", "CWE-95": "inject",
  "CWE-113": "inject", "CWE-74": "inject", "CWE-1236": "inject", "CWE-611": "inject", "CWE-1321": "inject",
  "CWE-285": "authz", "CWE-639": "authz", "CWE-863": "authz", "CWE-862": "authz", "CWE-915": "authz", "CWE-732": "authz",
  "CWE-347": "token", "CWE-345": "token", "CWE-294": "token", "CWE-613": "token", "CWE-307": "token", "CWE-384": "token",
  "CWE-204": "token", "CWE-208": "token", "CWE-614": "token",
  "CWE-916": "secret", "CWE-327": "secret", "CWE-329": "secret", "CWE-798": "secret", "CWE-540": "secret", "CWE-532": "secret",
  "CWE-209": "secret", "CWE-338": "secret",
  "CWE-601": "request", "CWE-352": "request", "CWE-918": "request", "CWE-346": "request", "CWE-942": "request", "CWE-1385": "request",
  "CWE-79": "output",
  "CWE-22": "file", "CWE-59": "file", "CWE-434": "file",
  "CWE-400": "resource", "CWE-1333": "resource", "CWE-367": "resource", "CWE-524": "resource",
  "CWE-829": "supply",
  "CWE-472": "logic", "CWE-840": "logic",
};

export function prAuditHints(c: Pick<PrAuditCase, "filePath" | "description" | "cweCode" | "cweShort" | "vulnerableLineNumber" | "isSafe" | "additions" | "files">): Hint3 {
  const fam = FAMILIES[MAP[c.cweCode] ?? "generic"];
  const extra = c.files && c.files.length > 1 ? `（この PR は ${c.files.length} ファイルに分かれています。主ファイル以外も確認しましょう）` : "";
  if (c.isSafe) {
    return [
      `まず、PR の説明と、変更ファイル ${c.filePath} の追加行（+）${c.additions} 行を、上から順に読みます。「何を、誰の入力で、どこへ出すか」を、1 行で言えるようにしましょう。${extra}`,
      `この PR は、危ない箇所があるとは限りません。${fam.think.replace("攻撃者の立場で、", "防御する側の立場で、")}そのうえで、必要な対策が、それぞれ入っているかを見ます。`,
      `合言葉：「無理に欠陥を探さない。ただし、対策が正しく入っているかを、1 つずつ確認する」。${fam.fix}全部そろっていて、危険な操作が残っていなければ、LGTM（問題なし）も、立派な正解です。`,
    ];
  }
  const lo = Math.max(1, c.vulnerableLineNumber - 3);
  const hi = c.vulnerableLineNumber + 3;
  return [
    `変更ファイル ${c.filePath} の追加行（+）から、外から来た値を受け取る行と、その値を使って何かをする行を探します。注目する範囲の目安は、L${lo}〜L${hi} あたりです。${extra}`,
    `${fam.think}PR の説明（「${c.description.slice(0, 40)}${c.description.length > 40 ? "…" : ""}」）が実現したいことと、コードが実際にしていることの、ズレにも注目しましょう。`,
    `合言葉：「${c.cweShort}」。${fam.fix}その確認が抜けている行（L${c.vulnerableLineNumber} の周辺）が、選ぶべき行です。`,
  ];
}
