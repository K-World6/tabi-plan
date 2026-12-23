// iPhoneのキーボードと画面の高さへの対策。
// 入力中は、見えている範囲(キーボードの上まで)に画面を縮め、下のメニューを隠す
export function bindViewport() {
  const root = document.documentElement, vv = window.visualViewport;
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  const isField = (t: EventTarget | null): t is HTMLElement =>
    t instanceof HTMLElement && t.matches("textarea,input:not([type=checkbox]):not([type=radio]):not([type=date]):not([type=time])");
  let typing = false, raf = 0;
  const seen = () => Math.round(vv?.height || innerHeight);
  const fit = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if ((vv?.scale ?? 1) > 1.05) return; // 拡大表示中は触らない
      if (typing) {
        if (scrollY > 0 || (vv?.offsetTop ?? 0) > 0) scrollTo(0, 0); // ページごと動かされたら戻す
        root.style.setProperty("--h", seen() + "px");
      } else if (standalone) root.style.setProperty("--h", "100svh"); // 起動直後は高さが正しく取れない
      else if (innerHeight - seen() < 120) root.style.setProperty("--h", seen() + "px");
    });
  };
  /** 隠れている時だけ、内側の一覧を最小限動かす */
  const reveal = (t: HTMLElement) => {
    const box = t.closest<HTMLElement>("[data-scroll]");
    if (!box) return;
    const r = t.getBoundingClientRect(), b = box.getBoundingClientRect(), bottom = Math.min(b.bottom, seen()) - 12;
    if (r.bottom > bottom) box.scrollTop += r.bottom - bottom;
    else if (r.top < b.top + 12) box.scrollTop -= b.top + 12 - r.top;
  };
  document.addEventListener("focusin", (e) => {
    if (!isField(e.target)) return;
    const t = e.target;
    typing = true;
    root.classList.add("typing");
    for (const ms of [260, 900]) setTimeout(() => { if (typing && document.activeElement === t) { fit(); setTimeout(() => reveal(t), 40); } }, ms);
  });
  document.addEventListener("focusout", () => {
    typing = false;
    let n = 0;
    const done = () => { // 閉じきる前に戻すと、メニューが画面の途中に一瞬出る
      if (typing) return;
      if (n++ < 12 && innerHeight - seen() > 120) { setTimeout(done, 60); return; }
      root.classList.remove("typing");
      fit();
    };
    setTimeout(done, 80);
  });
  vv?.addEventListener("resize", fit);
  vv?.addEventListener("scroll", fit);
  addEventListener("resize", fit);
  addEventListener("pageshow", fit);
  fit();
  for (const ms of [300, 1200]) setTimeout(fit, ms);
}
