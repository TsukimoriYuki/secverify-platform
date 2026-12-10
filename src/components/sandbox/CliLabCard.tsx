/** 演習タブから /cli-lab（Linux CLI フォレンジック実験室）へ進むカード。静的出力での RSC prefetch 404 を避けるため、通常の <a> を使う。 */
export function CliLabCard() {
  return (
    <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 space-y-2" data-cli-lab-card>
      <h2 className="text-sm font-semibold text-[#0F172A]">💻 Linux CLI フォレンジック実験室（ブラウザ完結・インストール不要）</h2>
      <p className="text-xs leading-relaxed text-[#475569]">
        侵害された本番サーバーを、ブラウザ上の黒いシェルで調査します。grep / awk / sort / uniq / base64 / jq をパイプでつなぎ、侵入元 IP・WebShell・永続化 cron・持ち出し規模を、5 ミッションで突き止めます。
      </p>
      <a href="/cli-lab" data-cli-lab-link className="inline-flex items-center rounded-md bg-[#059669] px-3 py-2 text-xs font-semibold text-white hover:bg-[#047857]">
        /cli-lab を開く →
      </a>
    </section>
  );
}
