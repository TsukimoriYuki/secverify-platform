// 学習動画（全 15 本）のメタデータ。動画本体は同一オリジン（Cloudflare Pages）の /videos/v3/<id>.mp4 から配信し、Git には入れない。
// 本体は scripts/sync-lesson-videos.mjs（npm run sync:videos）で public/videos/v3/ へコピーする。ポスター（軽量 WebP）は Git 管理。

export type VideoTarget = "home" | "sql-lab" | "cli-lab" | "pcap-lab" | "mini-burp" | string;

export interface LessonVideo {
  id: string;
  title: string;
  durationLabel: string;
  description: string;
  videoPath: string;
  posterPath: string;
  /** 埋め込み先（ラボのルート、または学習モジュール ID） */
  target: VideoTarget;
}

export const LESSON_VIDEOS: readonly LessonVideo[] = [
  { id: "00_secverify_intro", title: "SecVerify 紹介：見て理解し、ブラウザで本物を叩く", durationLabel: "1分54秒", description: "学習の3ステップと、ブラウザ完結の実戦ラボを紹介します。", videoPath: "/videos/v3/00_secverify_intro.mp4", posterPath: "/videos/posters/00_secverify_intro.webp", target: "home" },
  { id: "01_sqli", title: "SQL インジェクションの仕組みと防御", durationLabel: "2分46秒", description: "入力が命令に化ける仕組みと、プレースホルダによる防御を3分で。", videoPath: "/videos/v3/01_sqli.mp4", posterPath: "/videos/posters/01_sqli.webp", target: "sql-lab" },
  { id: "02_linux_forensics", title: "Linux ログ調査と侵入痕跡の追い方", durationLabel: "3分02秒", description: "access.log / auth.log とコマンド連結で、侵入の痕跡を絞り込みます。", videoPath: "/videos/v3/02_linux_forensics.mp4", posterPath: "/videos/posters/02_linux_forensics.webp", target: "cli-lab" },
  { id: "03_packet_analysis", title: "パケット解析と通信の裏側", durationLabel: "3分08秒", description: "3 ペインの見方、フィルタ、Follow TCP Stream、DNS トンネリング。", videoPath: "/videos/v3/03_packet_analysis.mp4", posterPath: "/videos/posters/03_packet_analysis.webp", target: "pcap-lab" },
  { id: "04_http_tampering", title: "HTTP リクエスト改ざんとクライアント信頼の罠", durationLabel: "2分59秒", description: "価格・hidden・ロールの改ざんと、サーバー側検証の鉄則。", videoPath: "/videos/v3/04_http_tampering.mp4", posterPath: "/videos/posters/04_http_tampering.webp", target: "mini-burp" },
  { id: "05_xss", title: "XSS とブラウザの信頼境界", durationLabel: "2分53秒", description: "Reflected / Stored / DOM-based と、エスケープ・HttpOnly・CSP の多層防御。", videoPath: "/videos/v3/05_xss.mp4", posterPath: "/videos/posters/05_xss.webp", target: "s09" },
  { id: "06_csrf_cors", title: "CSRF と Cookie の罠、SameSite と CORS の正しい理解", durationLabel: "2分43秒", description: "CSRF トークン・SameSite と、混同しやすい CORS との違い。", videoPath: "/videos/v3/06_csrf_cors.mp4", posterPath: "/videos/posters/06_csrf_cors.webp", target: "s10" },
  { id: "07_ssrf", title: "SSRF と内部ネットワークの隔離", durationLabel: "2分50秒", description: "許可リスト・プライベート IP 遮断・内部ネットワーク分離。", videoPath: "/videos/v3/07_ssrf.mp4", posterPath: "/videos/posters/07_ssrf.webp", target: "s18" },
  { id: "08_idor_authz", title: "IDOR と認可制御：認証と認可の違い", durationLabel: "2分51秒", description: "所有者チェックと、UUID だけでは防げない理由。", videoPath: "/videos/v3/08_idor_authz.mp4", posterPath: "/videos/posters/08_idor_authz.webp", target: "s15" },
  { id: "09_jwt_session", title: "セッション管理と JWT 認証、署名検証の落とし穴", durationLabel: "2分56秒", description: "Base64 は暗号ではない。alg none・弱い鍵・失効管理。", videoPath: "/videos/v3/09_jwt_session.mp4", posterPath: "/videos/posters/09_jwt_session.webp", target: "s12" },
  { id: "10_tls_https", title: "HTTPS と TLS の仕組み", durationLabel: "3分01秒", description: "ハイブリッド暗号・証明書・HSTS で盗聴と改ざんを防ぐ。", videoPath: "/videos/v3/10_tls_https.mp4", posterPath: "/videos/posters/10_tls_https.webp", target: "s08" },
  { id: "11_dns_network", title: "DNS と TCP/IP の基礎：通信が届くまでと狙われる隙", durationLabel: "2分47秒", description: "3 ウェイハンドシェイク、ポートスキャン、DNS への攻撃。", videoPath: "/videos/v3/11_dns_network.mp4", posterPath: "/videos/posters/11_dns_network.webp", target: "f02" },
  { id: "12_command_injection", title: "OS コマンドインジェクションとパストラバーサル", durationLabel: "2分48秒", description: "shell 経由実行と引数配列、パスの正規化と基準ディレクトリ検証。", videoPath: "/videos/v3/12_command_injection.mp4", posterPath: "/videos/posters/12_command_injection.webp", target: "s17" },
  { id: "13_container_isolation", title: "コンテナ隔離と最小権限の原則", durationLabel: "2分47秒", description: "root 実行・広すぎる権限のリスクと、cap_drop などの実践原則。", videoPath: "/videos/v3/13_container_isolation.mp4", posterPath: "/videos/posters/13_container_isolation.webp", target: "s22" },
  { id: "14_incident_response", title: "インシデント対応の鉄則", durationLabel: "3分00秒", description: "隔離 → 保全 → 認証情報変更 → 永続化排除の優先順位。", videoPath: "/videos/v3/14_incident_response.mp4", posterPath: "/videos/posters/14_incident_response.webp", target: "s29" },
];

const BY_ID = new Map(LESSON_VIDEOS.map((v) => [v.id, v] as const));
export const getLessonVideo = (id: string): LessonVideo | undefined => BY_ID.get(id);
/** 埋め込み先（ラボ・モジュール ID）から動画を引く */
export const getVideoForTarget = (target: string): LessonVideo | undefined => LESSON_VIDEOS.find((v) => v.target === target);
export const LESSON_VIDEO_IDS: readonly string[] = LESSON_VIDEOS.map((v) => v.id);
