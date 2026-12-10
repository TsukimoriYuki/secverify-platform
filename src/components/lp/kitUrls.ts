/**
 * 上級者向け拡張教材（BOOTH）の外部 URL。公開できたらここだけ差し替える。
 * 空文字のあいだは「近日公開」表示になる。
 * 注意：購入者の確認などの「認証ゲート」はフロントエンドに作らない（CWE-602）。教材はあくまで外部の配布ページで受け取る。
 */
export const EXTERNAL_KIT_URLS = {
  dockerLab: "",
  aiGuardrails: "",
  csirtPack: "",
} as const;
