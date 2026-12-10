"use client";

import { useRef } from "react";

export function CodeEditor({
  value,
  onChange,
  errorLine,
  disabled,
  height = 360,
}: {
  value: string;
  onChange: (v: string) => void;
  errorLine?: number;
  disabled?: boolean;
  height?: number;
}) {
  const gutterRef = useRef<HTMLDivElement>(null);
  const lines = value.split("\n").length;
  return (
    <div className="flex rounded-md border border-slate-300 overflow-hidden bg-[#0F172A] focus-within:ring-2 focus-within:ring-[#2563EB]/60">
      <div
        ref={gutterRef}
        aria-hidden
        className="select-none overflow-hidden text-right font-mono text-xs leading-5 py-3 pl-2 pr-2 bg-[#0B1220] text-slate-500 shrink-0"
        style={{ height }}
      >
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className={errorLine === i + 1 ? "bg-rose-600/40 text-rose-200" : ""}>
            {i + 1}
          </div>
        ))}
      </div>
      <textarea
        aria-label="コードエディタ"
        value={value}
        disabled={disabled}
        spellCheck={false}
        wrap="off"
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
        }}
        onKeyDown={(e) => {
          // Tab キーで 2 スペースを入力（フォーカス移動の代わり）。Esc を押すと次の Tab でフォーカスが外れる
          if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            const t = e.currentTarget;
            const s = t.selectionStart;
            const end = t.selectionEnd;
            const next = t.value.slice(0, s) + "  " + t.value.slice(end);
            onChange(next);
            requestAnimationFrame(() => {
              t.selectionStart = t.selectionEnd = s + 2;
            });
          }
        }}
        className="flex-1 min-w-0 resize-none bg-transparent text-slate-100 font-mono text-xs leading-5 p-3 outline-none overflow-auto whitespace-pre"
        style={{ height, tabSize: 2 }}
      />
    </div>
  );
}

