import type { Metadata } from "next";
import { PcapLabView } from "@/components/pcaplab/PcapLabView";

export const metadata: Metadata = {
  title: "パケット解析ラボ（Wireshark 風）— SecVerify",
  description: "Wireshark 風の 3 ペイン画面で、ディスプレイフィルタと Follow TCP Stream を使い、侵害時の通信を解析する 5 ミッション。",
  robots: { index: false, follow: false },
};

export default function PcapLabPage() {
  return <PcapLabView />;
}
