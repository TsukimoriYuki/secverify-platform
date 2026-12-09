/**
 * クリップボードへのコピー。成功したかどうかを返す（失敗時に「コピー済」と誤表示しないため）。
 * navigator.clipboard が使えない環境（非HTTPS・権限拒否など）では execCommand にフォールバックする。
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // フォールバックへ
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export type CopyStatus = "idle" | "copied" | "failed";
