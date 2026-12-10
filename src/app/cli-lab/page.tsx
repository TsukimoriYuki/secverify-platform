import type { Metadata } from "next";
import { CliLabView } from "@/components/clilab/CliLabView";

export const metadata: Metadata = {
  title: "Linux CLI フォレンジック実験室 — SecVerify",
  description: "ブラウザ上の模擬シェルで、侵害されたサーバーのログと痕跡を grep / awk / jq などで調査する 5 ミッション。",
  robots: { index: false, follow: false },
};

export default function CliLabPage() {
  return <CliLabView />;
}
