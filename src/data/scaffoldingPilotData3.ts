import type { ScaffoldingPilot } from "@/data/scaffoldingPilotData";

/**
 * 足場 UI の横展開 第 2 弾（1/2）：TLS / パスワード保管 / OAuth / RLS / CORS / サプライチェーン。
 * すべて擬似デモで、実際の通信・実行は一切行わない。値はダミー。
 */
export const EXT_PILOTS_3: Record<string, ScaffoldingPilot> = {
  /* ============================== TLS・中間者攻撃（s08） ============================== */
  s08: {
    id: "s08",
    hook: {
      id: "tls-hook",
      title: "カフェの Wi-Fi で、ログイン中のセッションがそのまま盗まれた",
      intro:
        "ある銀行サイトのログイン画面は、http:// でも開けてしまいます。同じ Wi-Fi につないだ攻撃者が通信を眺めているとき、利用者がログインすると何が見えてしまうでしょうか？ 擬似デモで確かめます（実際の盗聴はしません）。",
      inputLabel: "ログイン画面の URL（編集できます）",
      initial: "https://bank.example.test/login",
      chips: [
        { label: "正規：https で接続", value: "https://bank.example.test/login" },
        { label: "攻撃：http で接続（公衆 Wi-Fi）", value: "http://bank.example.test/login" },
      ],
      request: (v) => `POST ${v}\nContent-Type: application/x-www-form-urlencoded\n\nuser=tanaka&password=********`,
      simulate: (v) => {
        if (/^\s*http:\/\//i.test(v)) {
          return {
            breached: true,
            log: [
              "[wifi] 同じネットワークの攻撃者が、通信をそのまま見ています（暗号化なし）",
              "POST /login  user=tanaka&password=Sunflower-2024",
              "HTTP/1.1 302 Found",
              "Set-Cookie: sid=9f3a1c0e77b2; Path=/",
              "⚠ ID・パスワードとセッション Cookie が、平文で流れました。攻撃者はそのまま本人になりすませます。",
            ],
          };
        }
        return {
          breached: false,
          log: ["[wifi] 攻撃者に見えるのは、暗号化された通信（TLS）だけです", "宛先 bank.example.test / 内容：判読不能", "HTTP/1.1 302 Found（中身は暗号化されている）"],
        };
      },
      think: {
        question: "盗み見が成立したのは、なぜ？",
        options: [
          "通信が暗号化されておらず、経路の途中で内容がそのまま読めた",
          "パスワードが短すぎた",
          "サーバーの OS が古かった",
        ],
        answer: 0,
        explain: "http は、通信の途中にいる人に内容が丸見えです。TLS（https）は通信を暗号化し、相手が本物かどうかも証明書で確かめます。",
      },
      essence: [
        "TLS は「暗号化」「改ざん検知」「相手の本物確認（証明書）」の 3 つを提供します。",
        "http の入口が残っていると、最初の接続を中間者に書き換えられます（ダウングレード）。HSTS でブラウザに「常に https」と覚えさせます。",
        "証明書の検証を切る（verify=False）と、https でも中間者攻撃を素通りさせます。",
      ],
      fix: {
        beforeLabel: "Before（http が使え、Cookie が平文で流れる）",
        before: 'app.listen(80);\napp.use(session({ cookie: { httpOnly: true } }));',
        afterLabel: "After（https へ強制、HSTS、Secure Cookie）",
        after:
          'app.use((req, res, next) => (req.secure ? next() : res.redirect(301, `https://${req.headers.host}${req.url}`)));\napp.use(helmet.hsts({ maxAge: 63072000, includeSubDomains: true, preload: true }));\napp.use(session({ cookie: { httpOnly: true, secure: true, sameSite: "lax" } }));',
        note: "http で接続して https に移動すること、Cookie に Secure が付くこと、Strict-Transport-Security が返ることを確かめます。",
      },
    },
    lens: {
      title: "TLS と中間者攻撃を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：http は「はがき」、https は「鍵付きの封筒」です。はがきは、配達員の誰でも読めます。",
          "1 行で：ログインや Cookie の通信は、必ず https にする。",
        ],
      },
      tech: {
        paragraphs: [
          "TLS ハンドシェイクで、サーバー証明書の検証と鍵交換を行い、以降は共通鍵で通信を暗号化します。証明書の検証（CA・有効期限・ホスト名）を省くと、中間者攻撃が成立します。",
          "HSTS（Strict-Transport-Security）で、ブラウザが http での接続自体をやめます。初回の接続も守るには、HSTS プリロードに登録します。古い TLS（1.0 / 1.1）は無効にし、1.2 以上にします。",
        ],
      },
      ops: {
        paragraphs: [
          "本番では、TLS の終端（ロードバランサー・CDN）で http→https のリダイレクトと HSTS を一括設定し、証明書は自動更新にします。Cookie には Secure を付けます。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- 証明書検証を無効にしない（verify=False / rejectUnauthorized:false を書かない）。\n- 認証 Cookie には Secure / HttpOnly / SameSite を必ず付ける。\n- 本番は http を受け付けず、https へ 301 し、HSTS を返す。",
        },
      },
    },
    stickies: {
      filename: "src/server/app.ts",
      code: `import express from "express";
import session from "express-session";

const app = express();

// 本番もステージングも同じ設定で起動する
app.use(session({
  secret: process.env.SESSION_SECRET!,
  cookie: { httpOnly: true },
}));

app.listen(80);   // http のみで待ち受け`,
      stickies: [
        { line: 4, color: "blue", title: "このファイルの役割", body: "サーバーの入口です。ここで決めた設定が、すべてのルートの通信とセッションに影響します。" },
        { line: 9, color: "yellow", title: "Cookie に Secure がない", body: "http の通信でもセッション Cookie が送られ、盗聴されます。secure: true を付け、https でのみ送ります。" },
        { line: 12, color: "yellow", title: "http のみ・HSTS もない", body: "https へのリダイレクトも HSTS もないので、利用者が http で入ると、そのまま平文です。" },
        { line: 6, color: "green", title: "実務メモ：環境差分に注意", body: "「ステージングは http で良い」という例外が、本番にも残りがちです。設定は環境変数で切り替えず、本番の既定を安全側にします。" },
        { line: 7, color: "green", title: "実務メモ：PR レビューの観点", body: "レビューでは、Cookie の属性（Secure / HttpOnly / SameSite）と、証明書検証を無効にする設定の有無を検索します。" },
      ],
    },
    bridge: {
      title: "盗聴と Cookie 設定を、手を動かして確かめよう",
      note: "インシデント調査で TLS 鍵の漏洩の痕跡を追い、PR 監査で Cookie の属性を見抜きましょう。",
      actions: [
        { label: "🚨 インシデント調査：TLS 鍵の漏洩を調べる", action: { kind: "incident" } },
        { label: "🔍 PR コード監査 #061（セッション Cookie）に挑戦", action: { kind: "audit", id: "061" } },
        { label: "🔍 PR コード監査 #084（セッション固定化）に挑戦", action: { kind: "audit", id: "084" } },
      ],
    },
  },

  /* ============================== パスワード保管（s13） ============================== */
  s13: {
    id: "s13",
    hook: {
      id: "pw-hook",
      title: "DB が流出して、数秒で多くのパスワードが判明した",
      intro:
        "あるサービスは、パスワードをソルトなしの MD5 で保存していました。DB が流出したとき、攻撃者の計算機はどのパスワードをどのくらいの時間で割れるでしょうか？ 擬似デモで確かめます（実際の解析はしません）。",
      inputLabel: "利用者のパスワード（編集できます）",
      initial: "k7#Vq2!mZp9-Rt4wX",
      chips: [
        { label: "長いランダムな文字列", value: "k7#Vq2!mZp9-Rt4wX" },
        { label: "攻撃対象：よくあるパスワード", value: "password123" },
      ],
      request: (v) => `-- 保存処理（脆弱な実装）\nINSERT INTO users(email, pw_hash) VALUES ('a@example.test', md5('${v}'));`,
      simulate: (v) => {
        const weak = v.length < 12 || /^(password|123456|qwerty|letmein|welcome|admin|iloveyou)/i.test(v);
        if (weak) {
          return {
            breached: true,
            log: [
              "[attacker] users テーブルのダンプを入手（pw_hash = MD5・ソルトなし）",
              "[attacker] レインボーテーブルと照合 … 一致",
              `pw_hash 482c811d… → "${v}"`,
              "⏱ 判明までの時間：約 0.8 秒",
              "⚠ 同じパスワードの全ユーザーが、一度に判明しました。他のサービスへの使い回しにも悪用されます。",
            ],
          };
        }
        return {
          breached: false,
          log: [
            "[attacker] ダンプを入手し、総当たりを開始",
            "MD5 は 1 秒に数十億回計算できますが、この長さのランダムな文字列は…",
            "… 現実的な時間では割れませんでした（ただし MD5 のままでは、弱いパスワードの利用者が全員危険です）。",
          ],
        };
      },
      think: {
        question: "短時間で割られたのは、なぜ？",
        options: [
          "高速でソルトなしのハッシュだったため、総当たりと表引きで一括して割れた",
          "パスワードを暗号化せずに保存していた",
          "ログイン画面が https ではなかった",
        ],
        answer: 0,
        explain: "MD5 のような高速なハッシュは、攻撃者にとっても高速です。ソルトがないので、同じパスワードは同じ値になり、事前計算した表で一括照合されます。",
      },
      essence: [
        "パスワードは、元に戻せない「ハッシュ」で保存します。ただし、MD5・SHA-256 を 1 回かけるだけでは、速すぎます。",
        "ユーザーごとのランダムな「ソルト」で、同じパスワードでも違う値にし、レインボーテーブルを無効にします。",
        "Argon2id・bcrypt のような、意図的に遅く・重いハッシュ（ストレッチング）を使います（CWE-916）。",
      ],
      fix: {
        beforeLabel: "Before（MD5・ソルトなし）",
        before: 'const hash = crypto.createHash("md5").update(password).digest("hex");',
        afterLabel: "After（Argon2id・ソルト自動）",
        after:
          'import argon2 from "argon2";\nconst hash = await argon2.hash(password, { type: argon2.argon2id });\n// 検証：await argon2.verify(hash, password)',
        note: "既存ユーザーは、ログイン成功時に新しい方式で再ハッシュして移行します。同じパスワードが違うハッシュになることを確かめます。",
      },
    },
    lens: {
      title: "パスワード保管を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：ソルトは「人ごとに違う調味料」です。同じ料理（パスワード）でも味が違うので、一括で見抜かれません。",
          "1 行で：パスワードは、ソルト付きの遅いハッシュで守る。",
        ],
      },
      tech: {
        paragraphs: [
          "ハッシュ関数は一方向ですが、MD5 や SHA は高速に総当たりできます。Argon2id・bcrypt・scrypt は、計算量とメモリを大きくして、GPU による総当たりのコストを引き上げます。",
          "ソルトは、ユーザーごとのランダム値で、ハッシュと一緒に保存して構いません。ペッパー（共通の秘密値）を KMS 等に分けて持つと、DB 単体の流出に強くなります。",
        ],
      },
      ops: {
        paragraphs: [
          "認証は自前で作らず、実績のあるライブラリか ID 基盤を使います。コストの設定値は、定期的に見直し、ログイン時に再ハッシュして強化します。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- パスワードのハッシュに md5 / sha1 / sha256 を使わない。argon2id か bcrypt を使う。\n- ソルトは自前で作らず、ライブラリの自動生成に任せる。\n- 比較は、ライブラリの verify 関数で行う（=== で比較しない）。",
        },
      },
    },
    stickies: {
      filename: "src/lib/auth/password.ts",
      code: `import crypto from "node:crypto";

// 新規登録とログインで使うパスワード処理
export function hashPassword(password: string): string {
  return crypto.createHash("md5").update(password).digest("hex");
}

export function verifyPassword(password: string, stored: string): boolean {
  return hashPassword(password) === stored;
}`,
      stickies: [
        { line: 4, color: "blue", title: "このファイルの役割", body: "登録時の保存とログイン時の照合の両方が、この 2 つの関数を通ります。ここが弱いと、すべてのユーザーが影響を受けます。" },
        { line: 5, color: "yellow", title: "MD5・ソルトなし", body: "高速で、同じパスワードは同じ値になります。Argon2id か bcrypt に替え、ソルトはライブラリに任せます。" },
        { line: 9, color: "yellow", title: "=== による比較", body: "ライブラリの verify を使わず、文字列を直接比べています。検証の方式が変わったときに、移行や再ハッシュもできません。" },
        { line: 1, color: "green", title: "実務メモ：暗号は自前で組まない", body: "node:crypto で独自に組み合わせず、実績のあるライブラリ（argon2 など）を使います。パラメータの既定値も安全側です。" },
        { line: 8, color: "green", title: "実務メモ：ログイン時に再ハッシュ", body: "旧方式で認証に成功したら、その場で新方式のハッシュに保存し直すと、ユーザーに負担をかけず移行できます。" },
      ],
    },
    bridge: {
      title: "安全なハッシュを、コードレビューで見分けよう",
      note: "正しい実装（LGTM）を見抜く目も、見逃さない目と同じくらい大切です。",
      actions: [
        { label: "🔍 PR コード監査 #112（argon2id・安全な例）に挑戦", action: { kind: "audit", id: "112" } },
        { label: "🔍 PR コード監査 #070（弱いハッシュ）に挑戦", action: { kind: "audit", id: "070" } },
        { label: "🔍 PR コード監査 #039（推測できるトークン）に挑戦", action: { kind: "audit", id: "039" } },
      ],
    },
  },

  /* ============================== OAuth / OIDC（s14） ============================== */
  s14: {
    id: "s14",
    hook: {
      id: "oauth-hook",
      title: "届いたリンクを開いただけで、被害者のアカウントに攻撃者の Google が紐付いた",
      intro:
        "このサービスの OAuth コールバックは、戻ってきた state を確認しません。攻撃者が自分のコードを入れたコールバック URL を被害者に開かせると、何が起きるでしょうか？ 擬似デモで確かめます（実際の連携はしません）。",
      inputLabel: "コールバック URL のクエリ（編集できます）",
      initial: "?code=abc123&state=s_7f3a",
      chips: [
        { label: "正規：自分のログインで戻る", value: "?code=abc123&state=s_7f3a" },
        { label: "攻撃：攻撃者のコードを埋めたリンク", value: "?code=ATTACKER_CODE&state=" },
      ],
      request: (v) => `GET /oauth/callback${v}\nCookie: sid=victim-session（被害者のログイン中セッション）`,
      simulate: (v) => {
        if (/code=ATTACKER/i.test(v)) {
          return {
            breached: true,
            log: [
              "HTTP/1.1 302 Found",
              "[server] state を確認せずに、code を IdP と交換",
              "[server] 受け取った ID は attacker@example.test",
              "[server] 被害者のアカウント（u-1042）に attacker@example.test を連携",
              "⚠ 以降、攻撃者は自分の Google アカウントで、被害者のアカウントにログインできます。",
            ],
          };
        }
        return { breached: false, log: ["HTTP/1.1 302 Found", "[server] code を IdP と交換", "[server] 本人のアカウントを連携しました"] };
      },
      think: {
        question: "このなりすましを許した、実装の抜けはどれ？",
        options: [
          "ログイン開始時に作った state と、戻ってきた state の一致を確認しなかった",
          "リダイレクト先が https ではなかった",
          "アクセストークンの有効期限が長すぎた",
        ],
        answer: 0,
        explain: "state は「このログイン操作を始めたのは自分だ」という証拠です。確認しないと、他人が開始した認可の結果を、自分のセッションに紐付けさせられます（ログイン CSRF）。",
      },
      essence: [
        "OAuth は「権限を渡す」仕組み、OIDC はその上に「誰か」を確かめる仕組みです。",
        "state（CSRF 対策）、PKCE（コード横取り対策）、redirect_uri の完全一致、ID トークンの iss / aud / nonce の検証が、実装の 4 本柱です。",
        "ログイン後の遷移先（next）は、許可した内部パスだけにします（オープンリダイレクト）。",
      ],
      fix: {
        beforeLabel: "Before（state も PKCE もない）",
        before: 'const tokens = await exchangeCode(req.query.code);\nawait linkAccount(req.session.userId, tokens.idToken);',
        afterLabel: "After（state と PKCE を検証）",
        after:
          'if (req.query.state !== req.session.oauthState) return res.sendStatus(400);\nconst tokens = await exchangeCode(req.query.code, req.session.codeVerifier); // PKCE\nconst claims = verifyIdToken(tokens.idToken, { iss, aud, nonce: req.session.nonce });\nawait linkAccount(req.session.userId, claims.sub);',
        note: "state を空にしたリンクが 400 で拒否されること、別セッションの state が使えないことを確かめます。",
      },
    },
    lens: {
      title: "OAuth / OIDC の検証を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：state は「ホテルの受付で渡される引換番号」です。自分が頼んだ荷物かどうかを、番号で確かめます。",
          "1 行で：戻ってきた結果が「自分が始めたログイン」のものか、必ず確かめる。",
        ],
      },
      tech: {
        paragraphs: [
          "認可コードフローでは、認可コードをブラウザ経由で受け取り、バックエンド（または PKCE 付きのクライアント）がトークンに交換します。PKCE は、code_verifier のハッシュを事前に渡すことで、コードを横取りされても交換できないようにします。",
          "ID トークン（JWT）は、署名・iss・aud・exp・nonce をすべて検証します。リフレッシュトークンは、使うたびに新しいものに替え、再利用を検知したら失効させます。",
        ],
      },
      ops: {
        paragraphs: [
          "本番では、自前で OAuth を実装せず、実績のあるライブラリや IdP の SDK を使います。redirect_uri は完全一致で登録し、ワイルドカードを使いません。SPA・モバイルは、必ず PKCE を使います。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- OAuth の認可リクエストには state と PKCE（S256）を必ず付け、コールバックで検証する。\n- redirect_uri は完全一致の固定値にする。ワイルドカードを使わない。\n- ID トークンは iss / aud / exp / nonce を検証する。ログイン後の遷移先は内部パスのみ許可する。",
        },
      },
    },
    stickies: {
      filename: "src/routes/oauth/callback.ts",
      code: `import { Router } from "express";
import { exchangeCode } from "../lib/idp";

export const oauth = Router();

// IdP から戻ってくるコールバック: /oauth/callback?code=...&state=...
oauth.get("/callback", async (req, res) => {
  const { code } = req.query as { code: string };
  const tokens = await exchangeCode(code);
  await linkAccount(req.session.userId, tokens.idToken);
  res.redirect(req.query.next as string);
});`,
      stickies: [
        { line: 7, color: "blue", title: "このファイルの役割", body: "外部の IdP から戻ってくる入口です。ここで、ログイン結果を「自分のセッション」に紐付けます。" },
        { line: 8, color: "yellow", title: "state を受け取らず、検証もしない", body: "ログイン開始時の state と照合しないので、他人が開始した認可結果も受け入れてしまいます。" },
        { line: 9, color: "yellow", title: "PKCE の code_verifier がない", body: "認可コードだけで交換できる状態です。コードを横取りされると、トークンを取られます。" },
        { line: 11, color: "yellow", title: "next を検証せずにリダイレクト", body: "オープンリダイレクトです。外部サイトへ誘導でき、フィッシングに悪用されます。内部パスだけを許可します。" },
        { line: 10, color: "green", title: "実務メモ：ID トークンの検証", body: "idToken をそのまま信じず、署名・iss・aud・nonce を検証し、安定した識別子（sub）で紐付けます。メールアドレスで紐付けるのは危険です。" },
      ],
    },
    bridge: {
      title: "OAuth の落とし穴を、コードレビューで見抜こう",
      note: "state・PKCE・リダイレクトの検証漏れは、PR の中に紛れ込みます。",
      actions: [
        { label: "🔍 PR コード監査 #063（OAuth コールバック）に挑戦", action: { kind: "audit", id: "063" } },
        { label: "🔍 PR コード監査 #091（IdP 連携）に挑戦", action: { kind: "audit", id: "091" } },
        { label: "🛠 Patch Sandbox：Open Redirect を直す", action: { kind: "lab", tab: "patch", index: 0 } },
      ],
    },
  },

  /* ============================== BaaS・RLS（s15） ============================== */
  s15: {
    id: "s15",
    hook: {
      id: "rls-hook",
      title: "フロントから呼べる API で、他人のメモが全部読めた",
      intro:
        "このアプリは、ブラウザから直接データベース API（BaaS）を呼んでいます。メモのテーブルには、行レベルのアクセス制御（RLS）が設定されていません。条件を少し変えるだけで、何が見えるでしょうか？ 擬似デモで確かめます。",
      inputLabel: "取得条件のクエリ（編集できます）",
      initial: "user_id=eq.u-1042",
      chips: [
        { label: "正規：自分のメモだけ", value: "user_id=eq.u-1042" },
        { label: "攻撃：条件を反転（自分以外）", value: "user_id=neq.u-1042" },
      ],
      request: (v) => `GET /rest/v1/notes?select=*&${v}\napikey: <anon キー（ブラウザに公開されている）>`,
      simulate: (v) => {
        if (v.trim() !== "user_id=eq.u-1042") {
          return {
            breached: true,
            log: [
              "HTTP/1.1 200 OK",
              "[db] RLS が無効：条件にかかわらず、全行を返す",
              '[ { "user_id":"u-2001", "body":"来月の退職予定を人事に相談する" },',
              '  { "user_id":"u-2002", "body":"取引先 A 社の見積り：480 万円" }, … 他 3,918 件 ]',
              "⚠ 他の利用者の非公開メモが、すべて読めました。",
            ],
          };
        }
        return { breached: false, log: ["HTTP/1.1 200 OK", '[ { "user_id":"u-1042", "body":"自分のメモ" } ]（フロントで絞っているだけ）'] };
      },
      think: {
        question: "全員分が見えたのは、どこの制御が抜けていたから？",
        options: [
          "データベース側に「行ごとの閲覧ルール（RLS）」がなく、絞り込みをクライアントに任せた",
          "API が http で提供されていた",
          "メモの本文が暗号化されていなかった",
        ],
        answer: 0,
        explain: "クエリの条件はクライアントが自由に書き換えられます。「誰がどの行を見てよいか」は、データベース側（RLS）で強制しないと、守れません。",
      },
      essence: [
        "BaaS では、ブラウザが直接 DB の API を呼びます。anon キーは公開される前提で、守るのは RLS です。",
        "RLS を有効にして、ポリシーを書くまで、テーブルは「全許可」または「全拒否」の極端な状態になります。",
        "ポリシーには、本人であること（auth.uid()）を条件に入れます。更新・削除・追加にも、それぞれ必要です。",
      ],
      fix: {
        beforeLabel: "Before（RLS なし）",
        before: "create table public.notes (id bigint primary key, user_id uuid, body text);\ngrant select, insert, update, delete on public.notes to anon, authenticated;",
        afterLabel: "After（RLS ＋ 本人のみ）",
        after:
          "alter table public.notes enable row level security;\ncreate policy own_notes on public.notes\n  for all to authenticated\n  using (user_id = auth.uid()) with check (user_id = auth.uid());",
        note: "別ユーザーの JWT で同じクエリを送り、0 件になること、他人の行を更新できないことを確かめます。",
      },
    },
    lens: {
      title: "RLS によるアクセス制御を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：RLS は、図書館の書庫の「司書さん」です。誰が何を頼んでも、本人の貸出カードの本しか出してくれません。",
          "1 行で：「誰が何を見てよいか」は、データベース自身に守らせる。",
        ],
      },
      tech: {
        paragraphs: [
          "RLS は、テーブルの行ごとに、ポリシー（USING / WITH CHECK）で読み書きできる条件を定める機能です。auth.uid() などの、検証済みの JWT の値で、利用者を判断します。",
          "service_role キー（RLS を回避する権限）は、サーバー側だけで使い、ブラウザには決して置きません。",
        ],
      },
      ops: {
        paragraphs: [
          "新しいテーブルを作るときは、RLS の有効化とポリシーを同じマイグレーションに入れます。CI で「RLS が無効なテーブルがないか」を検査すると、見落としを防げます。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- public スキーマのテーブルは、作成と同時に RLS を有効化し、ポリシーを定義する。\n- service_role キーをクライアントのコードや公開ファイルに置かない。\n- ポリシーは auth.uid() で本人を判定し、for all ではなく操作ごとに最小限にする。",
        },
      },
    },
    stickies: {
      filename: "supabase/migrations/0007_notes.sql",
      code: `-- メモ機能のテーブル
create table public.notes (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  body text not null
);

-- フロントから直接 BaaS を呼ぶので、公開スキーマに置く
grant select, insert, update, delete on public.notes to anon, authenticated;`,
      stickies: [
        { line: 2, color: "blue", title: "このファイルの役割", body: "メモのテーブルを作るマイグレーションです。ここで決めた権限が、そのまま本番の API の公開範囲になります。" },
        { line: 6, color: "yellow", title: "RLS が有効になっていない", body: "alter table ... enable row level security がありません。この状態では、DB 側で行の制限が一切かかりません。" },
        { line: 9, color: "yellow", title: "anon にまで全権限を付与", body: "ログインしていない人にも、読み書きできる権限です。必要最小限に絞り、anon には付けません。" },
        { line: 4, color: "green", title: "実務メモ：ポリシーの鍵になる列", body: "user_id は、ポリシーが「本人の行か」を判断する基準です。not null と外部キーを付け、必ず設定されるようにします。" },
        { line: 8, color: "green", title: "実務メモ：anon キーは公開前提", body: "ブラウザに配るキーは、誰でも手に入ります。隠すことで守るのではなく、RLS で守る設計にします。" },
      ],
    },
    bridge: {
      title: "アクセス制御の抜けを、コードレビューで見抜こう",
      note: "認可の漏れは、動作確認では気づきにくいため、レビューが最後の砦です。",
      actions: [
        { label: "🔍 PR コード監査 #058（Supabase の RLS）に挑戦", action: { kind: "audit", id: "058" } },
        { label: "🔍 PR コード監査 #053（メタデータ取得）に挑戦", action: { kind: "audit", id: "053" } },
        { label: "🔍 PR コード監査 #110（安全な例）に挑戦", action: { kind: "audit", id: "110" } },
      ],
    },
  },

  /* ============================== CORS・セキュリティヘッダ（s19） ============================== */
  s19: {
    id: "s19",
    hook: {
      id: "cors-hook",
      title: "罠サイトを開いただけで、社内 API のデータが外部に送られた",
      intro:
        "この API は、リクエストの Origin をそのまま Access-Control-Allow-Origin に返し、認証情報の送信も許可しています。罠のサイト（evil.test）から呼ばれたら、何が起きるでしょうか？ 擬似デモで確かめます。",
      inputLabel: "リクエストの Origin（編集できます）",
      initial: "https://app.example.test",
      chips: [
        { label: "正規：自社アプリのオリジン", value: "https://app.example.test" },
        { label: "攻撃：罠サイトのオリジン", value: "https://evil.test" },
      ],
      request: (v) => `GET /api/customers HTTP/1.1\nHost: api.example.test\nOrigin: ${v}\nCookie: sid=（ログイン中の利用者のもの）`,
      simulate: (v) => {
        const evil = !/^https:\/\/app\.example\.test$/.test(v.trim());
        if (evil) {
          return {
            breached: true,
            log: [
              "HTTP/1.1 200 OK",
              `Access-Control-Allow-Origin: ${v.trim()}`,
              "Access-Control-Allow-Credentials: true",
              "[browser] 許可ヘッダがあるので、罠サイトの JavaScript に応答を渡す",
              '[ { "name":"田中 ***", "email":"t***@example.test" }, … 他 12,479 件 ]',
              "⚠ ログイン中の利用者の権限で、顧客データが罠サイトに読み取られました。",
            ],
          };
        }
        return { breached: false, log: ["HTTP/1.1 200 OK", "Access-Control-Allow-Origin: https://app.example.test", "（自社アプリのオリジンなので、期待どおりの動作です）"] };
      },
      think: {
        question: "罠サイトに読まれたのは、サーバーのどの設定のせい？",
        options: [
          "Origin を検査せずそのまま許可し、さらに認証情報つきの通信も許可した",
          "Cookie の有効期限が長かった",
          "API がパスワードを要求しなかった",
        ],
        answer: 0,
        explain: "同一オリジンポリシーは、他サイトによる読み取りを止める仕組みです。CORS はそれを例外的にゆるめます。Origin を反射して許可すると、その防御を自分から無効にしてしまいます。",
      },
      essence: [
        "ブラウザは、別オリジンの応答を、サーバーが許可しない限り JavaScript に渡しません（同一オリジンポリシー）。",
        "Origin をそのまま返す、* と認証情報の併用、null の許可は、いずれも危険な設定です。",
        "許可するオリジンは、固定の許可リストと完全一致で判断します。CSP・X-Frame-Options などのヘッダも多層防御として併用します。",
      ],
      fix: {
        beforeLabel: "Before（Origin を反射）",
        before: 'res.setHeader("Access-Control-Allow-Origin", req.headers.origin ?? "*");\nres.setHeader("Access-Control-Allow-Credentials", "true");',
        afterLabel: "After（許可リストと完全一致）",
        after:
          'const ALLOWED = new Set(["https://app.example.test"]);\nconst o = req.headers.origin;\nif (o && ALLOWED.has(o)) {\n  res.setHeader("Access-Control-Allow-Origin", o);\n  res.setHeader("Access-Control-Allow-Credentials", "true");\n  res.setHeader("Vary", "Origin");\n}',
        note: "罠サイトの Origin では許可ヘッダが返らないこと、Vary: Origin が付くことを確かめます。",
      },
    },
    lens: {
      title: "CORS とセキュリティヘッダを、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：CORS は、マンションの「訪問者リスト」です。リストにない人（オリジン）が来ても、管理人は部屋の中身を見せません。",
          "1 行で：許可する相手は、名簿（許可リスト）で決める。",
        ],
      },
      tech: {
        paragraphs: [
          "CORS は、ブラウザが課す同一オリジンポリシーを、サーバーの許可ヘッダで緩める仕組みです。認証情報つき（credentials）の通信では、Allow-Origin に * は使えず、具体的なオリジンが必要です。",
          "プリフライト（OPTIONS）では、許可するメソッドとヘッダも確認します。キャッシュ汚染を避けるため、Vary: Origin も返します。",
        ],
      },
      ops: {
        paragraphs: [
          "CORS の許可リストは、環境ごとの設定にして、レビュー対象にします。「動かないから、とりあえず *」という一時対応が、そのまま本番に残るのが、典型的な事故です。",
          "AI アシスタント向けの規約には、次のように書いておきます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- CORS の Allow-Origin に req.headers.origin をそのまま返さない。許可リストと完全一致で判断する。\n- Allow-Credentials: true のときは、* を使わない。\n- CSP（frame-ancestors）、X-Content-Type-Options、Referrer-Policy を標準で付ける。",
        },
      },
    },
    stickies: {
      filename: "src/middleware/cors.ts",
      code: `import type { Request, Response, NextFunction } from "express";

// 全 API に付ける CORS ミドルウェア（パートナーのポータル対応）
export function cors(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin ?? "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
}`,
      stickies: [
        { line: 4, color: "blue", title: "このファイルの役割", body: "全 API の応答に付く CORS の入口です。ここでの許可が、そのまま「どのサイトからデータを読めるか」になります。" },
        { line: 5, color: "yellow", title: "Origin をそのまま採用", body: "来たオリジンを、検査せずに許可しています。evil.test が来れば、evil.test が許可されます。" },
        { line: 7, color: "yellow", title: "認証情報つきの通信も許可", body: "Allow-Credentials: true と組み合わさると、ログイン中の利用者の権限でデータが読まれます。許可リスト内に限ります。" },
        { line: 8, color: "green", title: "実務メモ：プリフライトも同じ許可リストで", body: "OPTIONS に 204 を返すだけで、メソッドやヘッダを確認していません。本番の通信と、同じ判定を通します。" },
        { line: 3, color: "green", title: "実務メモ：「一時対応」が残る", body: "「パートナー対応のため」の暫定措置が、恒久化しがちです。コメントに期限と担当者を書き、レビューで確認します。" },
      ],
    },
    bridge: {
      title: "CORS 設定ミスを、コードレビューで見抜こう",
      note: "CORS やヘッダの設定は、数行の差で、安全にも危険にもなります。",
      actions: [
        { label: "🔍 PR コード監査 #041（CORS 設定）に挑戦", action: { kind: "audit", id: "041" } },
        { label: "🔍 PR コード監査 #049（GraphQL の CORS）に挑戦", action: { kind: "audit", id: "049" } },
        { label: "🔍 PR コード監査 #111（nonce 付き CSP・安全な例）に挑戦", action: { kind: "audit", id: "111" } },
      ],
    },
  },

  /* ============================== サプライチェーン（s21） ============================== */
  s21: {
    id: "s21",
    hook: {
      id: "supply-hook",
      title: "打ち間違いのパッケージ名 1 つで、本番のデプロイ鍵が外部に送られた",
      intro:
        "開発者が package.json にパッケージを追加します。名前を 1 文字間違えたとき、CI の中で何が起きるでしょうか？ 擬似デモで確かめます（実際のインストールはしません）。",
      inputLabel: "追加する依存関係（編集できます）",
      initial: "lodash@4.17.21",
      chips: [
        { label: "正規：lodash を固定バージョンで", value: "lodash@4.17.21" },
        { label: "攻撃：名前を打ち間違えた lodahs", value: "lodahs@^1.0.0" },
      ],
      request: (v) => `$ npm install ${v}\n（CI 環境変数：DEPLOY_KEY=*** が設定されている）`,
      simulate: (v) => {
        const name = v.trim().split("@")[0];
        const known = ["lodash", "react", "express", "axios", "zod"];
        if (!known.includes(name)) {
          return {
            breached: true,
            log: [
              `[registry] "${name}" を解決：公開されたばかりのパッケージ（週間 DL 数：12）`,
              "[npm] postinstall スクリプトを実行 …",
              "[postinstall] process.env を収集して送信（宛先：collect.evil.test）",
              "送信内容：DEPLOY_KEY=***, NPM_TOKEN=***, AWS_ACCESS_KEY_ID=***",
              "⚠ CI のシークレットがすべて外部に送られました。以降、攻撃者は本番にデプロイできます。",
            ],
          };
        }
        return { breached: false, log: [`[registry] "${name}" を解決：長く使われている正規のパッケージ`, "[npm] 整合性ハッシュ（integrity）を確認 … 一致", "追加されました。"] };
      },
      think: {
        question: "被害が CI の鍵にまで及んだ理由は？",
        options: [
          "取り込んだパッケージのインストール時スクリプトが、鍵のある CI 上でそのまま実行された",
          "パッケージのバージョンが古かった",
          "ソースコードがオープンソースだった",
        ],
        answer: 0,
        explain: "自社のコードが正しくても、取り込む部品が悪意を持てば同じことです。インストール時のスクリプトは、ビルド環境の権限で動き、そこにある環境変数も読めます。",
      },
      essence: [
        "依存パッケージは、自社のコードの一部です。名前・提供元・バージョンの確認が、最初の防御です。",
        "ロックファイルで、バージョンと整合性ハッシュを固定し、CI では npm ci を使います。",
        "インストール時のスクリプトを止め（--ignore-scripts）、CI のシークレットは必要なステップだけに渡し、権限を最小にします。SBOM で棚卸しもします。",
      ],
      fix: {
        beforeLabel: "Before（緩い指定・スクリプト実行・鍵が常にある）",
        before: "- run: npm install\n  env:\n    DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}",
        afterLabel: "After（固定・スクリプト無効・鍵は最小）",
        after: "- run: npm ci --ignore-scripts      # ロックファイルどおり・スクリプトなし\n- run: npm run deploy\n  env:                              # 鍵はこのステップにだけ渡す\n    DEPLOY_KEY: ${{ secrets.DEPLOY_KEY }}",
        note: "ロックファイルの差分をレビューし、新しい依存の追加には、名前・公開時期・利用者数を確認します。",
      },
    },
    lens: {
      title: "サプライチェーン対策を、3 つの深さで",
      simple: {
        paragraphs: [
          "たとえ：料理の材料を、見知らぬ店から買うようなものです。レシピ（自社コード）が完璧でも、材料に毒が入っていたら、同じです。",
          "1 行で：取り込む部品も、自分のコードと同じ基準で疑う。",
        ],
      },
      tech: {
        paragraphs: [
          "典型は、タイポスクワッティング、依存関係の混同（社内名と同名のパッケージ）、メンテナーのアカウント乗っ取り、インストール時スクリプトの悪用です。",
          "ロックファイル、npm ci、整合性ハッシュ、パッケージの出所証明（provenance）、SBOM、脆弱性スキャンの組み合わせで、検知と再現性を確保します。",
        ],
      },
      ops: {
        paragraphs: [
          "新しい依存の追加は、PR で必ず人が確認します。CI は、フォークや外部からの PR に、シークレットを渡しません。Dependabot などで更新を自動化し、小さく頻繁に追従します。",
          "AI アシスタントは、存在しないパッケージ名を提案することがあり、それを悪用される攻撃もあります。規約には次のように書きます。",
        ],
        code: {
          label: ".cursor/rules / CLAUDE.md に書く規約の例",
          code: "- 新しい依存を追加するときは、パッケージ名・公開元・週間ダウンロード数を確認し、PR に根拠を書く。\n- CI は npm ci --ignore-scripts を使う。ロックファイルの変更は必ずレビューする。\n- pull_request_target でフォークのコードをチェックアウトしない。シークレットは必要なステップのみ。",
        },
      },
    },
    stickies: {
      filename: ".github/workflows/deploy.yml",
      code: `name: deploy
on:
  pull_request_target:

jobs:
  build:
    runs-on: ubuntu-latest
    env:
      DEPLOY_KEY: \${{ secrets.DEPLOY_KEY }}
    steps:
      - uses: actions/checkout@v4
        with:
          ref: \${{ github.event.pull_request.head.sha }}
      - run: npm install
      - run: npm run deploy`,
      stickies: [
        { line: 6, color: "blue", title: "このファイルの役割", body: "PR のたびに走るビルドとデプロイの定義です。ここで動くコードは、本番のデプロイ鍵に手が届きます。" },
        { line: 3, color: "yellow", title: "pull_request_target ＋ フォークのコード", body: "このトリガーはシークレットが使える権限で動きます。そこに外部の PR のコードを取り込むのは、危険な組み合わせです。" },
        { line: 14, color: "yellow", title: "npm install とスクリプトの実行", body: "ロックファイルに従わず、postinstall も動きます。npm ci --ignore-scripts にします。" },
        { line: 9, color: "green", title: "実務メモ：シークレットは必要なステップだけに", body: "ジョブ全体の env に置くと、すべてのステップから読めます。デプロイのステップにだけ渡します。" },
        { line: 11, color: "green", title: "実務メモ：アクションは SHA で固定", body: "@v4 のようなタグは書き換えられることがあります。第三者のアクションは、コミット SHA で固定します。" },
      ],
    },
    bridge: {
      title: "CI とシークレットの危険を、体験して確かめよう",
      note: "サプライチェーンの穴は、コードではなく設定ファイルの中にあります。",
      actions: [
        { label: "🔍 PR コード監査 #104（CI のフォーク実行）に挑戦", action: { kind: "audit", id: "104" } },
        { label: "🔍 PR コード監査 #040（鍵の直書き）に挑戦", action: { kind: "audit", id: "040" } },
        { label: "🚨 インシデント調査：侵害の痕跡を追う", action: { kind: "incident" } },
      ],
    },
  },
};
