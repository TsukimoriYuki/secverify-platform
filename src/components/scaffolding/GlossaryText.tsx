"use client";

import { useEffect, useState } from "react";
import type { GlossaryEntry } from "@/data/glossaryData";
import { InlineTerm } from "@/components/scaffolding/InlineTerm";

interface Matcher {
  re: RegExp;
  byKey: Map<string, GlossaryEntry>;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let cached: Matcher | null = null;
let loading: Promise<Matcher> | null = null;

/** 辞書は別チャンク。初回に必要になったときだけ読み込み、全ての GlossaryText で共有する */
function loadMatcher(): Promise<Matcher> {
  if (cached) return Promise.resolve(cached);
  if (!loading) {
    loading = import("@/data/glossaryData").then(({ GLOSSARY }) => {
      const byKey = new Map<string, GlossaryEntry>();
      for (const g of GLOSSARY) for (const k of [g.term, ...(g.aliases ?? [])]) byKey.set(k, g);
      const keys = [...byKey.keys()].sort((a, b) => b.length - a.length);
      // 英数字の用語は、前後が英数字のとき（部分一致の誤爆）は除外する
      const parts = keys.map((k) => (/^[\x21-\x7e]/.test(k) ? `(?<![A-Za-z0-9_])${esc(k)}(?![A-Za-z0-9_])` : esc(k)));
      cached = { re: new RegExp(parts.join("|"), "g"), byKey };
      return cached;
    });
  }
  return loading;
}

export function GlossaryText({ text }: { text: string }) {
  const [m, setM] = useState<Matcher | null>(cached);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    loadMatcher().then((x) => alive && setM(x));
    return () => {
      alive = false;
    };
  }, []);
  if (!m || !text) return <>{text}</>;

  const out: React.ReactNode[] = [];
  const seen = new Set<GlossaryEntry>();
  let last = 0;
  for (const mt of text.matchAll(m.re)) {
    const entry = m.byKey.get(mt[0]);
    if (!entry || seen.has(entry) || mt.index === undefined) continue;
    seen.add(entry);
    if (mt.index > last) out.push(text.slice(last, mt.index));
    out.push(<InlineTerm key={`${mt.index}-${mt[0]}`} entry={entry}>{mt[0]}</InlineTerm>);
    last = mt.index + mt[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}
