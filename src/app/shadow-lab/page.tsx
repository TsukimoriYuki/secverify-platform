import type { Metadata } from "next";
import { ShadowLab } from "@/components/shadow/ShadowLab";

export const metadata: Metadata = {
  title: "Shadow Recon Lab — 分析者限定ルーム",
  description: "SecVerify の隠しラボ。ミニ CTF 3 問。",
  robots: { index: false, follow: false },
};

export default function ShadowLabPage() {
  return <ShadowLab />;
}
