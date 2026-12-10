import type { Metadata } from "next";
import { SqlLabView } from "@/components/sqllab/SqlLabView";

export const metadata: Metadata = {
  title: "SQLite Wasm 実戦ラボ — SecVerify",
  description: "ブラウザ内の本物の SQLite（sql.js / WebAssembly）で、SQL インジェクションの攻撃・偵察・防御を検証する 5 ミッション。",
  robots: { index: false, follow: false },
};

export default function SqlLabPage() {
  return <SqlLabView />;
}
