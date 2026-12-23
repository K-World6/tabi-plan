import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { errText } from "../lib/store";
import { Icon } from "./icon";

/** 下から出る入力用の面。中の一覧だけが動き、保存ボタンは常に見える */
export function Sheet({ title, onClose, children, foot, dirty, tall }: {
  title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; dirty?: boolean; tall?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [ask, setAsk] = useState(false);
  const close = () => (dirty && !ask ? setAsk(true) : onClose());
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true }); // 出てくる途中の面を見せようと、画面ごと上へ動かされるのを防ぐ
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key !== "Tab" || !ref.current) return;
      const f = [...ref.current.querySelectorAll<HTMLElement>("button,input,select,textarea,a[href]")].filter((x) => !x.hasAttribute("disabled"));
      const first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (e.shiftKey && (a === first || a === ref.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); back?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="veil" onPointerDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); close(); } }}>
      <div className={"sheet" + (tall ? " tall" : "")} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="sheet-head"><h2>{title}</h2><button className="ibtn" aria-label="閉じる" onClick={close}><Icon n="close" /></button></div>
        {ask && <div className="notice" role="alert"><span>入力した内容を保存せずに閉じますか？</span>
          <div className="row"><button className="btn quiet" onClick={() => setAsk(false)}>入力に戻る</button><button className="btn quiet" onClick={onClose}>保存せず閉じる</button></div></div>}
        <div className="sheet-body" data-scroll>{children}</div>
        {foot && <div className="sheet-foot">{foot}</div>}
      </div>
    </div>
  );
}

/** 押した後の待ち(0.3秒を超えたら表示)と、失敗の文をまとめて扱う */
export function useBusy() {
  const [busy, setBusy] = useState(false), [slow, setSlow] = useState(false), [error, setError] = useState("");
  const lock = useRef(false);
  const run = async (f: () => Promise<unknown>, onError?: (e: unknown) => boolean) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    const t = setTimeout(() => setSlow(true), 300);
    try { await f(); }
    catch (e) { if (!onError?.(e)) setError(errText(e)); }
    finally { clearTimeout(t); lock.current = false; setBusy(false); setSlow(false); }
  };
  return { busy, slow, error, setError, run };
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}
/** 書いた長さに合わせて、高さが広がる入力欄。同じ文字を後ろに敷いて高さを決める */
export const Grow = (p: Omit<ComponentProps<"textarea">, "value"> & { value: string }) => <span className="growing" data-text={p.value}><textarea {...p} /></span>;
export function Chips<T extends string>({ label, value, options, onPick }: {
  label: string; value: T; options: { v: T; text: string; icon?: ReactNode }[]; onPick: (v: T) => void;
}) {
  return (
    <div className="field" role="group" aria-label={label}><span>{label}</span>
      <div style={{ "--n": options.length > 6 ? 4 : options.length } as CSSProperties} className={"chips" + (options[0].icon ? " grid" : "")}>{options.map((o) => (
        <button type="button" key={o.v} className="chip" aria-pressed={o.v === value} onClick={() => onPick(o.v)}>{o.icon}{o.text}</button>
      ))}</div>
    </div>
  );
}
/** 消す操作は、同じ場所でもう一度たずねる */
export function DangerButton({ label, ask, yes, onYes, busy }: { label: string; ask: string; yes: string; onYes: () => void; busy?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="btn quiet center" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <div className="notice" role="alert"><span>{ask}</span>
      <div className="row"><button type="button" className="btn quiet" onClick={() => setOpen(false)}>やめる</button>
        <button type="button" className="btn danger" disabled={busy} onClick={onYes}>{yes}</button></div>
    </div>
  );
}
export const ErrorLine = ({ text }: { text: string }) => (text ? <p className="error" role="alert">{text}</p> : null);
