"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { GlossaryEntry } from "@/data/glossaryData";
import { requestNavigate } from "@/lib/appNav";

/** 本文中の用語。下点線のクリック可能トークンで、押すと 3 段階（定義 → 危険な理由 → コード例）のカードを出す。 */
export function InlineTerm({ entry, children }: { entry: GlossaryEntry; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-glossary={entry.term}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline cursor-pointer rounded-sm border-0 bg-transparent p-0 font-inherit text-inherit underline decoration-dotted decoration-[#2563EB] decoration-2 underline-offset-[3px] hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2563EB]"
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[80]" role="presentation">
            <button type="button" aria-label="用語の説明を閉じる" onClick={close} className="absolute inset-0 h-full w-full cursor-default bg-[#0F172A]/20" tabIndex={-1} />
            <div
              role="dialog"
              aria-label={`用語: ${entry.term}`}
              data-testid="glossary-card"
              className="absolute inset-x-3 bottom-3 max-h-[75vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[26rem] sm:max-w-[calc(100vw-3rem)]"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-mono text-base font-bold text-[#0F172A] break-words">{entry.term}</h2>
                <button type="button" autoFocus onClick={close} aria-label="閉じる" className="-m-1 rounded p-2 text-[#64748B] hover:bg-slate-100 cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#0F172A]">{entry.short}</p>
              <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
                <p className="text-[11px] font-semibold text-amber-900">⚠ なぜ重要？</p>
                <p className="mt-0.5 text-xs leading-relaxed text-amber-950">{entry.whyItMatters}</p>
              </div>
              {entry.codeExample && (
                <div className="mt-3">
                  <p className="text-[11px] font-semibold text-emerald-800">✅ 安全なコード例</p>
                  <pre className="mt-1 overflow-x-auto rounded-md bg-[#0F172A] p-2.5 text-[11px] leading-relaxed text-slate-100"><code>{entry.codeExample}</code></pre>
                </div>
              )}
              {entry.relatedAction && (
                <button
                  type="button"
                  onClick={() => {
                    const a = entry.relatedAction!.action;
                    setOpen(false);
                    requestNavigate(a);
                  }}
                  className="mt-3 h-10 w-full rounded-md bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                >
                  関連演習を試す：{entry.relatedAction.label}
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
