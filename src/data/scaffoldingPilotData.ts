import { EXT_PILOTS } from "@/data/scaffoldingPilotData2";
import { EXT_PILOTS_3 } from "@/data/scaffoldingPilotData3";
import { EXT_PILOTS_4 } from "@/data/scaffoldingPilotData4";
import { EXT_PILOTS_5 } from "@/data/scaffoldingPilotData5";
import { EXT_PILOTS_6 } from "@/data/scaffoldingPilotData6";
import type { NavAction } from "@/lib/appNav";
import type { ReverseHookSpec } from "@/components/scaffolding/ReverseHookCard";
import type { DepthLensProps } from "@/components/scaffolding/DepthLens";
import type { CodeStickiesProps } from "@/components/scaffolding/CodeStickies";

/**
 * スキャフォルディング（足場）UI のパイロット教材。studyData 本体を肥大化させないよう分離し、
 * 該当モジュールを開いたときに ScaffoldingPilot が自動で読み込む。
 *   "s12"       : JWT（講座モジュール 12）
 *   "stage-3-1" : SQL インジェクション（モジュール 16 は演習ステージ 3-1）
 */
export interface PilotBridge {
  title: string;
  note: string;
  actions: { label: string; action: NavAction }[];
}

export interface ScaffoldingPilot {
  id: string;
  hook: ReverseHookSpec;
  lens: DepthLensProps;
  stickies: CodeStickiesProps;
  bridge: PilotBridge;
}

/* ============================== JWT（s12） ============================== */

const JWT_PILOT: ScaffoldingPilot = {
  id: "s12",
  hook: {
    id: "jwt-hook",
    title: "署名のないトークンで、管理者になりすませた",
    intro:
      "ある API は、ログイン後に渡される JWT の「中身」を見て管理者かどうかを決めています。トークンの role を admin に書き換え、署名を外した状態で管理者用 API を呼ぶとどうなるか、擬似リクエストで確かめてみましょう。",
    inputLabel: "トークンの header.payload（編集できます）",
    initial: '{"alg":"HS256"}.{"sub":"u-1042","role":"user"}',
    chips: [
      { label: "正規のトークン（一般ユーザー）", value: '{"alg":"HS256"}.{"sub":"u-1042","role":"user"}' },
      { label: "攻撃：alg を none にして role を admin に", value: '{"alg":"none"}.{"sub":"u-1042","role":"admin"}' },
    ],
    request: (v) => `GET /admin/users HTTP/1.1\nHost: api.example.test\nAuthorization: Bearer ${v}.<署名なし>`,
    simulate: (v) => {
      const admin = /"role"\s*:\s*"admin"/.test(v);
      const none = /"alg"\s*:\s*"none"/i.test(v);
      if (admin) {
        return {
          breached: true,
          log: [
            "HTTP/1.1 200 OK",
            "[server] jwt.decode(token) → 署名を確認せずに受理" + (none ? "（alg: none）" : ""),
            "[server] role=admin → 管理者として処理",
            '{ "users": 8214, "sample": [ {"name":"山田 ***","email":"y***@example.test"}, {"name":"佐藤 ***","email":"s***@example.test"} ] }',
            "⚠ 全社員 8,214 名の一覧が、一般ユーザーに返りました。",
          ],
        };
      }
      return { breached: false, log: ["HTTP/1.1 403 Forbidden", "[server] role=user → 管理画面には入れません"] };
    },
    think: {
      question: "この突破は、サーバーのどのミスで起きた？",
      options: [
        "トークンの署名を検証せず、中身（role）をそのまま信じた",
        "パスワードが短くて、推測された",
        "通信が https ではなかった",
      ],
      answer: 0,
      explain: "JWT の中身は誰でも読み書きできます。「発行元が本物か」を保証するのは署名だけなので、署名を検証せずに role を信じると、書き換えがそのまま通ります。",
    },
    essence: [
      "JWT は header.payload.signature の 3 部構成。payload は暗号化ではなく符号化なので、誰でも読めて、書き換えもできます。",
      "改ざんを見抜けるのは signature だけ。decode は「読む」だけで、verify が「署名を検証する」です。",
      "header の alg（none や HS256 など）は攻撃者が書き換えられるので、許可する方式はサーバー側で固定します（CWE-347）。",
    ],
    fix: {
      beforeLabel: "Before（署名を見ない）",
      before: 'const payload = jwt.decode(token);   // 署名を検証しない\nif (payload.role === "admin") next();',
      afterLabel: "After（署名・方式・発行元を検証）",
      after:
        'const payload = jwt.verify(token, PUBLIC_KEY, {\n  algorithms: ["RS256"],            // 許可する方式をサーバー側で固定\n  issuer: "https://auth.example.test",\n});\nif (payload.role === "admin") next();',
      note: "verify は、署名が合わない・期限切れ・alg が違うトークンを例外で拒否します。拒否されることを、攻撃トークンで必ず確かめます。",
    },
  },
  lens: {
    title: "JWT の署名検証を、3 つの深さで",
    simple: {
      paragraphs: [
        "たとえ：JWT は「判子つきの入館証」です。入館証に自分で『管理者』と書き足しても、受付が判子（署名）を確認すれば、偽物だと分かります。",
        "1 行で：中身より先に、署名を確かめる。",
      ],
    },
    tech: {
      paragraphs: [
        "JWT は header.payload.signature を Base64URL で連結したものです。payload は暗号化されておらず、誰でも読め、書き換えられます。改ざんを検知できるのは署名だけです。",
        "サーバーは jwt.verify() で署名・exp・iss・aud を検証し、許可する alg を固定します。alg: none の受理や、RS256 の公開鍵を HS256 の共通鍵として使わせるアルゴリズム混同は、CWE-347 の典型です。",
      ],
    },
    ops: {
      paragraphs: [
        "本番では自前で実装せず、実績のあるライブラリを使い、verify の algorithms を必ず明示します。鍵は定期的にローテーションし、アクセストークンの exp は短く（例：15 分）します。",
        "AI アシスタントにコードを書かせるときは、規約ファイルに次のルールを入れておくと、decode の誤用を防げます。",
      ],
      code: {
        label: ".cursor/rules / CLAUDE.md に書く規約の例",
        code: '- JWT は jwt.verify のみ使う。jwt.decode の結果を認可判断に使わない。\n- verify には algorithms を必ず指定する（例: ["RS256"]）。\n- exp / iss / aud を検証し、秘密鍵をコードに直書きしない。',
      },
    },
  },
  stickies: {
    filename: "src/middleware/auth.ts",
    code: `import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";

// /admin 配下の全ルートの前に通る認証ミドルウェア
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.sendStatus(401);

  const payload = jwt.decode(token) as { sub: string; role: string };
  if (payload.role !== "admin") return res.sendStatus(403);

  req.user = { id: payload.sub, role: payload.role };
  next();
}`,
    stickies: [
      { line: 4, color: "blue", title: "このファイルの役割", body: "管理者用 API への入口を守る門番です。ここが破られると、/admin 配下のすべてが無防備になります。" },
      { line: 9, color: "yellow", title: "jwt.decode は署名を検証しない", body: "decode は中身を読むだけです。攻撃者が書き換えたトークンでも、そのまま受理されます。ここは jwt.verify に替えます。" },
      { line: 10, color: "yellow", title: "role を、検証前の中身から判断している", body: "認可の根拠が「書き換え可能なデータ」になっています。verify 済みの payload の role だけを使います。" },
      { line: 6, color: "green", title: "実務メモ：PR レビューで見る点", body: "「動作確認のため decode に」というコメントが残りがちです。レビューでは jwt.decode の使用箇所を検索し、認可判断に使われていないか確認します。" },
      { line: 12, color: "green", title: "実務メモ：以降は req.user だけを信頼", body: "検証後に req.user を作り、後続のハンドラはそれだけを見る設計にすると、検証の抜けが 1 か所に集約されます。" },
    ],
  },
  bridge: {
    title: "ここまでの知識を、手を動かして確かめよう",
    note: "攻撃 → 修正 → 検証を、実際のラボとコードレビューで繰り返すと、定着します。",
    actions: [
      { label: "⚔️ Mini Burp：JWT シナリオで改ざんしてみる", action: { kind: "lab", tab: "burp", index: 1 } },
      { label: "🔍 PR コード監査 #117（JWT）に挑戦", action: { kind: "audit", id: "117" } },
      { label: "🔍 PR コード監査 #046（JWT）に挑戦", action: { kind: "audit", id: "046" } },
    ],
  },
};

/* ============================== SQL インジェクション（stage-3-1） ============================== */

const injected = (v: string) =>
  /'\s*or\s+'?\d+'?\s*=\s*'?\d+/i.test(v) || /'\s*or\s+'[^']*'\s*=\s*'/i.test(v) || /'\s*or\s+true/i.test(v) || /--/.test(v);

const SQLI_PILOT: ScaffoldingPilot = {
  id: "stage-3-1",
  hook: {
    id: "sqli-hook",
    title: "検索ボックスに 1 行入れただけで、全顧客の CSV が出てきた",
    intro:
      "顧客検索 API は、入力された名前を SQL の文字列にそのまま埋め込んでいます。名前の欄に ' OR '1'='1 と入れると、何が返ってくるでしょうか？ 擬似リクエストで確かめてみましょう（実際の通信は行いません）。",
    inputLabel: "検索する名前（編集できます）",
    initial: "tanaka",
    chips: [
      { label: "正常な検索（tanaka）", value: "tanaka" },
      { label: "攻撃：' OR '1'='1", value: "' OR '1'='1" },
    ],
    request: (v) => `GET /api/customers?name=${v}\n→ SELECT * FROM customers WHERE name = '${v}'`,
    simulate: (v) => {
      if (injected(v)) {
        return {
          breached: true,
          log: [
            "HTTP/1.1 200 OK",
            "[db] 条件が常に真になり、12,480 行がヒット",
            "id,name,email,phone",
            "1,田中 ***,t***@example.test,090-****-0001",
            "2,鈴木 ***,s***@example.test,090-****-0002",
            "3,高橋 ***,t***@example.test,090-****-0003",
            "… customers.csv（全顧客 12,480 件）をダウンロードできました",
            "⚠ 検索 1 件のつもりの API から、全顧客データが流出しました。",
          ],
        };
      }
      const hit = v.trim() === "tanaka";
      return { breached: false, log: ["HTTP/1.1 200 OK", `[db] ${hit ? 1 : 0} 行がヒット`, hit ? "1,田中 ***,t***@example.test" : "（該当なし）"] };
    },
    think: {
      question: "全件が返ったのは、なぜ？",
      options: [
        "入力値が SQL の一部として解釈され、検索条件が常に真になった",
        "データベースが壊れていた",
        "検索結果の件数制限が緩かった",
      ],
      answer: 0,
      explain: "' で文字列を閉じて OR '1'='1 を続けると、条件が「常に真」になります。値のつもりの入力が、命令の一部として読まれたことが原因です。",
    },
    essence: [
      "SQL は「命令の形」と「値」でできています。文字列連結で入力を混ぜると、値のつもりの文字が命令として読み取られます。",
      "プレースホルダー（$1 や ?）なら、命令の形を先にデータベースへ渡し、値は別に渡すので、入力が命令になりません。",
      "エスケープや禁止文字の除去は、すり抜けられやすい対策です。根本対策はパラメータ化です（CWE-89）。",
    ],
    fix: {
      beforeLabel: "Before（文字列連結）",
      before: "const sql = `SELECT * FROM customers WHERE name = '${name}'`;\nconst rows = await db.query(sql);",
      afterLabel: "After（プレースホルダー）",
      after: 'const rows = await db.query(\n  "SELECT id, name FROM customers WHERE name = $1",\n  [name]   // 値は別に渡す（命令として解釈されない）\n);',
      note: "同じ攻撃入力を送り、0 件（または 1 件）しか返らないことを確かめます。返す列も必要な分だけに絞ります。",
    },
  },
  lens: {
    title: "SQL インジェクション対策を、3 つの深さで",
    simple: {
      paragraphs: [
        "たとえ：注文用紙の「ご注文」欄に、『カレー。ついでに全員分の住所も教えて』と書いたら、店員がそのまま実行してしまった状態です。",
        "1 行で：命令と値は、混ぜずに別々に渡す。",
      ],
    },
    tech: {
      paragraphs: [
        "SQL インジェクション（CWE-89）は、入力値が SQL 文の構文として解釈されることで起きます。プレースホルダーを使ったパラメータ化クエリでは、クエリの構造が先に確定し、入力は常にデータとして扱われます。",
        "テーブル名や ORDER BY の列名のように、プレースホルダーにできない部分は、許可リストで固定した値だけを使います。",
      ],
    },
    ops: {
      paragraphs: [
        "本番では ORM（Prisma など）の標準 API を使い、生 SQL は原則禁止にします。やむを得ない場合も、タグ付きテンプレートなど、パラメータ化される書き方に限定します。DB 接続ユーザーは最小権限にし、WAF はあくまで補助です。",
        "AI アシスタント向けの規約には、次のように書いておきます。",
      ],
      code: {
        label: ".cursor/rules / CLAUDE.md に書く規約の例",
        code: "- SQL を文字列連結・テンプレートリテラルで組み立てない。必ずプレースホルダーを使う。\n- ORM の raw 系 API は、タグ付きテンプレート（パラメータ化）に限る。\n- ORDER BY / テーブル名は許可リストで固定する。\n- DB 接続ユーザーは、必要最小限の権限にする。",
      },
    },
  },
  stickies: {
    filename: "src/routes/customers.ts",
    code: `import { Router } from "express";
import { db } from "../db";

export const customers = Router();

// 顧客検索 API: /api/customers?name=tanaka
customers.get("/", async (req, res) => {
  const name = String(req.query.name ?? "");
  const sql = \`SELECT * FROM customers WHERE name = '\${name}'\`;
  const rows = await db.query(sql);
  res.json(rows);
});`,
    stickies: [
      { line: 6, color: "blue", title: "このファイルの役割", body: "顧客を名前で検索する API の入口です。画面の検索ボックスから、毎回この関数が呼ばれます。" },
      { line: 8, color: "yellow", title: "String() は型を揃えるだけ", body: "文字列に変換しても、中身が安全になるわけではありません。「' OR '1'='1」も、立派な文字列です。" },
      { line: 9, color: "yellow", title: "入力を SQL に直接連結している", body: "ここが穴です。name が命令の一部として解釈されます。プレースホルダー（$1）に置き換えます。" },
      { line: 10, color: "green", title: "実務メモ：PR レビューの観点", body: "レビューでは、クエリ文字列に変数が入っていないか（バッククォートや +）を検索します。ORM の raw 系 API の使用も要確認です。" },
      { line: 11, color: "green", title: "実務メモ：全列を返さない", body: "rows をそのまま返すと、SELECT * の全列が漏れたときの被害を広げます。必要な列だけを選び、DB 接続ユーザーも参照権限だけにします。" },
    ],
  },
  bridge: {
    title: "攻撃と修正を、手を動かして確かめよう",
    note: "演習ステージで実際に攻撃してから、PR コード監査で「見抜く力」を鍛えましょう。",
    actions: [
      { label: "🛠 演習ステージ 3-1：SQL インジェクション演習へ", action: { kind: "stage", id: "3-1" } },
      { label: "🔍 PR コード監査 #108（CWE-89）に挑戦", action: { kind: "audit", id: "108" } },
      { label: "🔍 PR コード監査 #055（CWE-89）に挑戦", action: { kind: "audit", id: "055" } },
    ],
  },
};

export const PILOTS: Record<string, ScaffoldingPilot> = {
  s12: JWT_PILOT,
  "stage-3-1": SQLI_PILOT,
  ...EXT_PILOTS,
  ...EXT_PILOTS_3,
  ...EXT_PILOTS_4,
  ...EXT_PILOTS_5,
  ...EXT_PILOTS_6,
};
