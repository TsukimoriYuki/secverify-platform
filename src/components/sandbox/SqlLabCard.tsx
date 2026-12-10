/** 演習タブから /sql-lab（SQLite Wasm 実戦ラボ）へ進むカード。静的出力での RSC prefetch 404 を避けるため、通常の <a> を使う。 */
export function SqlLabCard() {
  return (
    <section className="rounded-lg border border-sky-200 bg-sky-50 p-4 space-y-2" data-sql-lab-card>
      <h2 className="text-sm font-semibold text-[#0F172A]">🗄️ SQLite Wasm 実戦ラボ（ブラウザ完結・インストール不要）</h2>
      <p className="text-xs leading-relaxed text-[#475569]">
        ブラウザ内で動く本物の SQLite（WebAssembly）に生の SQL を打ち込み、認証バイパス・UNION での機密奪取・ブラインド SQLi・パラメータ化クエリによる無力化を、5 ミッションで実機検証します。
      </p>
      <a
        href="/sql-lab"
        data-sql-lab-link
        className="inline-flex items-center rounded-md bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
      >
        /sql-lab を開く →
      </a>
    </section>
  );
}
