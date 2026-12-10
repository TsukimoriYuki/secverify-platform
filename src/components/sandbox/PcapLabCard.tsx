/** 演習タブから /pcap-lab（パケット解析ラボ）へ進むカード。静的出力での RSC prefetch 404 を避けるため、通常の <a> を使う。 */
export function PcapLabCard() {
  return (
    <section className="rounded-lg border border-violet-200 bg-violet-50 p-4 space-y-2" data-pcap-lab-card>
      <h2 className="text-sm font-semibold text-[#0F172A]">🦈 パケット解析ラボ（Wireshark 風・ブラウザ完結）</h2>
      <p className="text-xs leading-relaxed text-[#475569]">
        侵害時の通信キャプチャを、Wireshark 風の 3 ペイン画面で解析します。ディスプレイフィルタと Follow TCP Stream で、スキャン元・平文の認証情報・C2 通信・DNS トンネルを、5 ミッションで突き止めます。
      </p>
      <a href="/pcap-lab" data-pcap-lab-link className="inline-flex items-center rounded-md bg-[#7C3AED] px-3 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]">
        /pcap-lab を開く →
      </a>
    </section>
  );
}
