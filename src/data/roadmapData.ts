import { FoundationId, PlayableStageId } from "@/types/platform";

/** 受講可能モジュールの遷移先 */
export type ModuleTarget =
  | { kind: "foundation"; id: FoundationId }
  | { kind: "study"; id: string }
  | { kind: "stage"; id: PlayableStageId }
  | { kind: "pr-audit" }
  | { kind: "incident" };

export interface ModuleSyllabus {
  /** このモジュールで身につく実務スキル（3点） */
  skills: [string, string, string];
  /** 想定する演習形式・使用ツール */
  format: string;
  /** 答え合わせ後に習得する、2026年時点で標準的な対策トピック */
  modernPractices: string[];
}

export interface RoadmapModule {
  no: number;
  title: string;
  standard: string;
  target?: ModuleTarget;
  /** 学習時間の目安（受講可能なもののみ） */
  minutes?: number;
  syllabus?: ModuleSyllabus;
}

export interface RoadmapPhase {
  id: number;
  name: string;
  goal: string;
  standards: string;
  modules: RoadmapModule[];
}

export const TOTAL_MODULES = 31; // 第0章 + 30 モジュール

export const ROADMAP_PHASES: RoadmapPhase[] = [
  {
    id: 0,
    name: "Phase 0　IT・Web・ネットワークの土台",
    goal: "Webの通信・名前解決・暗号・ログの基本を、実験器で触って説明できる。",
    standards: "RFC 9110 / NIST SP 800-63",
    modules: [
      { no: 0, title: "第0章：セキュリティって何？ Webと通信の超入門", standard: "入門（NIST CSF / OWASP）", target: { kind: "study", id: "s00" }, minutes: 30 },
      { no: 1, title: "HTTP / HTTPS の仕組み", standard: "RFC 9110", target: { kind: "foundation", id: "f01" }, minutes: 5 },
      { no: 2, title: "ネットワークとDNSの基礎", standard: "RFC 1918 / RFC 1035", target: { kind: "foundation", id: "f02" }, minutes: 5 },
      { no: 3, title: "暗号化・ハッシュ・エンコードの違い", standard: "NIST FIPS 180-4", target: { kind: "foundation", id: "f03" }, minutes: 5 },
      { no: 4, title: "Cookie・セッション・トークンの正体", standard: "RFC 6265 / RFC 7519", target: { kind: "foundation", id: "f04" }, minutes: 5 },
      { no: 5, title: "Linux・権限・ログの読み方", standard: "POSIX / CIS Benchmarks", target: { kind: "foundation", id: "f05" }, minutes: 5 },
    ],
  },
  {
    id: 1,
    name: "Phase 1　クライアントと通信の防御",
    goal: "ブラウザ側の制御を信用せず、秘密情報と通信を守る実装ができる。",
    standards: "OWASP Top 10 / CWE",
    modules: [
      { no: 6, title: "クライアント制御の限界と価格改ざん", standard: "CWE-472 / OWASP A04:2021", target: { kind: "stage", id: "0-1" }, minutes: 15 },
      { no: 7, title: "秘密鍵の露出とクレデンシャル管理", standard: "CWE-798 / OWASP A05:2021", target: { kind: "stage", id: "1-2" }, minutes: 15 },
      {
        no: 8, title: "通信盗聴とTLS/HTTPSの防御", standard: "CWE-319 / NIST SP 800-52", target: { kind: "study", id: "s08" }, minutes: 30,
        syllabus: {
          skills: ["平文通信が盗聴・改ざんされる経路を説明できる", "TLS の証明書検証と HSTS の役割を設定から読み取れる", "混在コンテンツと証明書エラーの原因を切り分けられる"],
          format: "通信キャプチャの閲覧と、Nginx / CDN のTLS設定レビュー。使用ツール：ブラウザ開発者ツール、openssl s_client。",
          modernPractices: ["TLS 1.3 を既定にし、1.0 / 1.1 は無効化する", "HSTS（preload を含む）と Secure Cookie の併用", "証明書の自動更新（ACME）と有効期限の監視"],
        },
      },
      {
        no: 9, title: "クロスサイトスクリプティング（XSS）", standard: "CWE-79 / OWASP A03:2021", target: { kind: "study", id: "s09" }, minutes: 30,
        syllabus: {
          skills: ["反射型・蓄積型・DOM 型の違いを実例で見分けられる", "出力先（HTML / 属性 / URL / JS）ごとの正しいエスケープを選べる", "CSP で被害を限定する設計を書ける"],
          format: "脆弱な掲示板アプリでの再現と修正の選択。使用ツール：ブラウザ開発者ツール、CSP レポート。",
          modernPractices: ["フレームワークの自動エスケープを回避しない（dangerouslySetInnerHTML の監査）", "Trusted Types と nonce ベースの CSP", "HttpOnly Cookie でセッション窃取の被害を抑える"],
        },
      },
      {
        no: 10, title: "クロスサイトリクエストフォージェリ（CSRF）", standard: "CWE-352 / OWASP A01:2021", target: { kind: "study", id: "s10" }, minutes: 30,
        syllabus: {
          skills: ["ブラウザが Cookie を自動送信する仕組みと CSRF の成立条件を説明できる", "SameSite 属性と CSRF トークンの役割分担を判断できる", "状態を変更する GET を見つけて修正できる"],
          format: "外部サイトからの送信を模した再現ラボと、修正の選択。使用ツール：ブラウザ開発者ツール。",
          modernPractices: ["SameSite=Lax を既定にし、必要な箇所だけ緩める", "Origin / Fetch Metadata ヘッダの検証", "状態を変える操作は POST と CSRF トークンで保護する"],
        },
      },
    ],
  },
  {
    id: 2,
    name: "Phase 2　認証・認可・セッション設計",
    goal: "誰であるかと何をしてよいかを分けて設計し、権限の抜けを見つけられる。",
    standards: "OWASP ASVS V2-V4",
    modules: [
      { no: 11, title: "認証と認可の分離・IDOR", standard: "CWE-639 / OWASP A01:2021", target: { kind: "stage", id: "2-1" }, minutes: 15 },
      {
        no: 12, title: "セッション管理とJWTの罠", standard: "CWE-384 / RFC 8725", target: { kind: "study", id: "s12" }, minutes: 30,
        syllabus: {
          skills: ["セッション固定・トークン窃取・失効できない JWT の問題を説明できる", "署名アルゴリズムの検証漏れ（alg の扱い）を見抜ける", "有効期限・ローテーション・失効の設計を選べる"],
          format: "JWT の改ざん・期限切れ・失効の挙動を確かめるラボ。使用ツール：jwt.io 相当のデコーダ、ブラウザ開発者ツール。",
          modernPractices: ["短命アクセストークン＋ローテーションするリフレッシュトークン", "サーバー側セッション管理を基本にし、JWT は必要な場面に限る", "ログイン時のセッション ID 再発行"],
        },
      },
      {
        no: 13, title: "パスワード保管と安全な乱数", standard: "CWE-916 / CWE-338 / NIST SP 800-63B", target: { kind: "study", id: "s13" }, minutes: 30,
        syllabus: {
          skills: ["ソルト・ストレッチングの意味を説明できる", "暗号論的に安全な乱数とそうでない乱数を使い分けられる", "パスワード要件を NIST の考え方で設計できる"],
          format: "ハッシュ方式の比較と、リセットトークン生成コードの修正。使用ツール：Node.js crypto、argon2 / bcrypt。",
          modernPractices: ["Argon2id（または bcrypt）で保存し、独自実装はしない", "リセットトークンはハッシュ化して保存し、短い期限と1回限りの利用にする", "漏洩パスワードの照合と、定期変更の強制を前提にしない運用"],
        },
      },
      {
        no: 14, title: "OAuth 2.0 / OIDC とMFAの実装", standard: "RFC 9700 / OpenID Connect Core", target: { kind: "study", id: "s14" }, minutes: 30,
        syllabus: {
          skills: ["認可コードフローと PKCE の流れを図に書ける", "redirect_uri・state・nonce の検証漏れを見抜ける", "MFA の方式ごとの強さ（パスキーを含む）を比較できる"],
          format: "認可コードフローの再現とレビュー。使用ツール：ブラウザ開発者ツール、Auth.js などの実装。",
          modernPractices: ["Authorization Code + PKCE を標準にし、Implicit フローは使わない", "redirect_uri は完全一致で検証する", "パスキー（WebAuthn）を優先し、SMS 認証は最終手段にする"],
        },
      },
      {
        no: 15, title: "データベース・BaaSのアクセス制御（RLS）", standard: "CWE-285 / OWASP A01:2021", target: { kind: "study", id: "s15" }, minutes: 30,
        syllabus: {
          skills: ["行レベルセキュリティ（RLS）の有無で何が変わるかを説明できる", "公開用キーとサービスキーの権限の違いを見分けられる", "ポリシーの書き漏れによる全件閲覧を再現できる"],
          format: "BaaS を想定した設定レビューとポリシー作成。使用ツール：PostgreSQL（RLS）、SQL エディタ。",
          modernPractices: ["全テーブルで RLS を有効にし、既定は拒否にする", "サービスロールキーをクライアントに置かない", "ポリシーのテスト（想定外ユーザーでの読み取り確認）を CI に入れる"],
        },
      },
    ],
  },
  {
    id: 3,
    name: "Phase 3　サーバーサイド攻撃と堅牢な実装",
    goal: "入力がサーバー内部で解釈される場所を洗い出し、構造的に防げる。",
    standards: "OWASP Top 10 / CWE Top 25",
    modules: [
      { no: 16, title: "SQLインジェクション", standard: "CWE-89 / OWASP A03:2021", target: { kind: "stage", id: "3-1" }, minutes: 20 },
      {
        no: 17, title: "OSコマンド実行とパストラバーサル", standard: "CWE-78 / CWE-22", target: { kind: "study", id: "s17" }, minutes: 30,
        syllabus: {
          skills: ["シェルを経由する呼び出しと経由しない呼び出しの違いを説明できる", "../ を使ったファイル読み取りを再現できる", "許可リストと正規化後のパス検証を実装できる"],
          format: "ファイル配信 API の再現と修正。使用ツール：Node.js child_process / path、curl。",
          modernPractices: ["シェルを使わず引数配列で実行する（execFile）", "パスは resolve した後でベースディレクトリ配下かを検証する", "ファイル名の許可リストとコンテナの読み取り専用マウント"],
        },
      },
      {
        no: 18, title: "SSRF（サーバー側リクエスト偽造）", standard: "CWE-918 / OWASP A10:2021", target: { kind: "study", id: "s18" }, minutes: 30,
        syllabus: {
          skills: ["URL を取得する機能が内部ネットワークへの踏み台になる理由を説明できる", "メタデータ API（169.254.169.254）が狙われる理由を説明できる", "DNS リバインディングやリダイレクトを考慮した対策を選べる"],
          format: "画像取得・Webhook 機能の再現と修正。使用ツール：curl、ローカルの疑似メタデータサーバー。",
          modernPractices: ["許可リスト方式の送信先制限（名前解決後の IP も検証）", "クラウドの IMDSv2 を必須にする", "取得専用の隔離ネットワークからのみ外部へ出す"],
        },
      },
      {
        no: 19, title: "CORS設定とセキュリティヘッダ", standard: "CWE-942 / OWASP A05:2021", target: { kind: "study", id: "s19" }, minutes: 30,
        syllabus: {
          skills: ["同一オリジンポリシーと CORS の関係を説明できる", "Origin の無検証反射と credentials 併用の危険を見抜ける", "CSP・X-Content-Type-Options など基本ヘッダを設定できる"],
          format: "設定レビューと修正の選択。使用ツール：ブラウザ開発者ツール、securityheaders 相当の確認。",
          modernPractices: ["オリジンは許可リストの完全一致で判定する", "CSP は report-only で始めて段階的に強化する", "Permissions-Policy と COOP / COEP で不要な機能を閉じる"],
        },
      },
      {
        no: 20, title: "競合状態（Race Condition）とレート制限", standard: "CWE-362 / CWE-770", target: { kind: "study", id: "s20" }, minutes: 30,
        syllabus: {
          skills: ["確認と更新の間に割り込まれる二重利用の仕組みを説明できる", "トランザクションと一意制約で整合性を守れる", "ログイン・API のレート制限を設計できる"],
          format: "クーポン二重利用の再現と修正。使用ツール：並列リクエスト送信、PostgreSQL のトランザクション。",
          modernPractices: ["残高・在庫の更新は 1 つのアトミックな SQL にまとめる", "冪等キーで二重送信を防ぐ", "IP ではなくアカウントと操作単位でも制限する"],
        },
      },
    ],
  },
  {
    id: 4,
    name: "Phase 4　モダン開発・クラウド・AIセキュリティ",
    goal: "依存関係・クラウド設定・AI 機能まで含めて、レビューで穴を指摘できる。",
    standards: "OWASP SAMM / LLM Top 10",
    modules: [
      {
        no: 21, title: "サプライチェーンと依存関係監査", standard: "CWE-1104 / SLSA", target: { kind: "study", id: "s21" }, minutes: 30,
        syllabus: {
          skills: ["脆弱な依存関係と悪意あるパッケージの違いを説明できる", "ロックファイルと SBOM の役割を説明できる", "依存関係アップデートの優先度を判断できる"],
          format: "実際の監査結果の読み解き。使用ツール：npm audit、OSV-Scanner、Dependabot。",
          modernPractices: ["ロックファイルをコミットし、CI では固定バージョンでインストールする", "インストール時スクリプトの制限とパッケージの出所確認", "SBOM の生成と脆弱性情報との継続的な照合"],
        },
      },
      {
        no: 22, title: "クラウド・コンテナの設定ミス対策", standard: "CIS Benchmarks / CWE-732", target: { kind: "study", id: "s22" }, minutes: 30,
        syllabus: {
          skills: ["公開ストレージ・過剰な IAM 権限を設定から見つけられる", "コンテナを root で動かす危険を説明できる", "最小権限のポリシーを書ける"],
          format: "設定ファイル（IaC）のレビュー。使用ツール：Terraform、Trivy、Checkov。",
          modernPractices: ["IaC のスキャンを PR の必須チェックにする", "長期アクセスキーを避け、短期の一時認証情報を使う", "コンテナは非 root・読み取り専用ファイルシステムで動かす"],
        },
      },
      {
        no: 23, title: "AI / LLMアプリのセキュリティ（OWASP LLM Top 10）", standard: "OWASP LLM Top 10", target: { kind: "study", id: "s23" }, minutes: 30,
        syllabus: {
          skills: ["プロンプトインジェクション（直接・間接）の仕組みを説明できる", "LLM の出力をそのまま実行・表示する危険を見抜ける", "ツール呼び出しの権限を最小化できる"],
          format: "疑似チャットボットでの再現と対策の選択。使用ツール：ブラウザ、ログ確認。",
          modernPractices: ["モデルに与える権限とデータを最小化し、重要操作は人の承認を挟む", "出力は信頼できない入力として検証・エスケープする", "システムプロンプトに秘密を置かず、入出力ログを監視する"],
        },
      },
      { no: 24, title: "実務コードレビュー（PR監査）技法", standard: "CWE Top 25", target: { kind: "pr-audit" }, minutes: 25 },
      {
        no: 25, title: "脅威モデリング入門（STRIDE）", standard: "STRIDE / OWASP Threat Dragon", target: { kind: "study", id: "s25" }, minutes: 30,
        syllabus: {
          skills: ["データフロー図から信頼境界を引ける", "STRIDE の6分類で脅威を洗い出せる", "対策の優先度をリスクで決められる"],
          format: "小さな Web アプリの設計図に対する脅威の洗い出し。使用ツール：OWASP Threat Dragon（または紙とペン）。",
          modernPractices: ["設計の段階で脅威を洗い出し、チケットとして管理する", "変更のたびにデータフロー図を見直す", "対策の結果を自動テストやルールにして残す"],
        },
      },
    ],
  },
  {
    id: 5,
    name: "Phase 5　検知・フォレンジック・卒業総合演習",
    goal: "ログとパケットから侵入経路を特定し、初動判断と報告書までまとめられる。",
    standards: "NIST SP 800-61 / MITRE ATT&CK",
    modules: [
      { no: 26, title: "アクセスログ調査と攻撃チェーン追跡", standard: "MITRE ATT&CK", target: { kind: "incident" }, minutes: 30 },
      {
        no: 27, title: "パケット解析（Wireshark / PCAP実戦）", standard: "MITRE ATT&CK T1190", target: { kind: "study", id: "s27" }, minutes: 30,
        syllabus: {
          skills: ["表示フィルタで目的の通信だけを絞り込める", "TCP ストリームを追跡して要求と応答を復元できる", "送信量から持ち出しの規模を見積もれる"],
          format: "実 PCAP の解析。使用ツール：Wireshark / tshark。",
          modernPractices: ["TLS 通信は端末側のキーログや復号プロキシで見る前提を理解する", "ファイルのハッシュで証跡の完全性を残す", "検知ルール（Suricata など）に調査結果を反映する"],
        },
      },
      {
        no: 28, title: "クラウド監査ログと侵害痕跡（IoC）", standard: "MITRE ATT&CK Cloud", target: { kind: "study", id: "s28" }, minutes: 30,
        syllabus: {
          skills: ["クラウドの管理操作ログから不審な操作を見つけられる", "IoC と TTP の違いを説明できる", "アクセスキーの不正利用を時系列で追える"],
          format: "監査ログ（JSON）の検索と時系列整理。使用ツール：jq、SIEM のクエリ。",
          modernPractices: ["管理操作ログを全リージョンで有効にし、改ざんできない場所へ保管する", "異常な地域・時間・権限変更のアラート化", "疑わしい認証情報は調査より先に失効する"],
        },
      },
      {
        no: 29, title: "インシデントレスポンス実務（NIST SP 800-61）", standard: "NIST SP 800-61 Rev.3", target: { kind: "study", id: "s29" }, minutes: 30,
        syllabus: {
          skills: ["準備・検知・封じ込め・根絶・復旧・事後対応の流れを説明できる", "証拠保全と封じ込めの優先順位を判断できる", "関係者への報告の時機と内容を整理できる"],
          format: "シナリオ形式の初動判断。使用ツール：Markdown の報告書テンプレート。",
          modernPractices: ["連絡体制と判断基準を事前に決めておく", "対応の記録を時系列で残し、事後レビューで改善に回す", "法令・契約上の報告期限を確認する"],
        },
      },
      {
        no: 30, title: "卒業総合演習（Capstone：調査→修正PR→CSIRT最終報告書）", standard: "総合", target: { kind: "study", id: "s30" }, minutes: 30,
        syllabus: {
          skills: ["ログから侵入経路を特定し、影響範囲を説明できる", "原因となるコードを直す修正 PR を作れる", "経営層と技術者の両方に向けた報告書を書ける"],
          format: "調査から修正、報告までを通しで行う総合演習。使用ツール：これまでの全ツール。",
          modernPractices: ["修正内容を AI 開発環境のルール（.cursor/rules / CLAUDE.md）へ反映する", "再発防止策を検知ルールとテストに落とし込む", "ポートフォリオとして成果物を整理する"],
        },
      },
    ],
  },
];

export const ALL_MODULES: RoadmapModule[] = ROADMAP_PHASES.flatMap((p) => p.modules);
export const AVAILABLE_MODULES: RoadmapModule[] = ALL_MODULES.filter((m) => m.target);

export function moduleLabel(m: RoadmapModule): string {
  return `${String(m.no).padStart(2, "0")}. ${m.title}`;
}

/** Phase 0 の各モジュールに付く得点 */
export const FOUNDATION_POINTS = 50;
