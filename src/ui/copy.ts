export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* 古い方法で試す */ }
  const a = document.createElement("textarea");
  a.value = t; a.readOnly = true; a.style.cssText = "position:fixed;opacity:0;font-size:16px";
  document.body.append(a); a.select(); a.setSelectionRange(0, t.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { /* 下で知らせる */ }
  a.remove();
  return ok;
}
