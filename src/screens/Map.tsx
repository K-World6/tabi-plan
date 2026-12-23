import { useMemo, useRef, useState, type PointerEvent } from "react";
import { APP_NAME } from "../config";
import { today } from "../lib/dates";
import { INSET, MAP_H, MAP_W, PREFS, SHAPES } from "../lib/japan";
import { before, counted, LEVEL, PREF_STATE, prefRows, tripState, undecided, type Level, type PrefRow } from "../lib/prefs";
import { mark, useStore } from "../lib/store";
import { HomeHead, HomeNav } from "../ui/home";
import { Icon } from "../ui/icon";
import { ErrorLine, Sheet, useBusy } from "../ui/sheet";

const COLOR: Record<Level, string> = { l1: "#93d6ab", l2: "#36ab70", l4: "#108463", l10: "#e0486a", plan: "#3f8fd0", idea: "#d9a441" };
const LEVELS = Object.keys(LEVEL) as Level[];
const MAX = 6;
interface View { k: number; x: number; y: number }
const clamp = (v: View): View => {
  const k = Math.min(MAX, Math.max(1, v.k));
  return { k, x: Math.min(0, Math.max(MAP_W * (1 - k), v.x)), y: Math.min(0, Math.max(MAP_H * (1 - k), v.y)) };
};
/** 地図の点(cx,cy)を動かさずに拡大する */
const zoomAt = (v: View, k: number, cx: number, cy: number): View => {
  const n = Math.min(MAX, Math.max(1, k)), r = n / v.k;
  return clamp({ k: n, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r });
};
const year = (d: string) => `${+d.slice(0, 4)}年${+d.slice(5, 7)}月`;

export function MapScreen() {
  const { data, me } = useStore(), b = useBusy(), now = today();
  const rows = useMemo(() => prefRows(data, me, now), [data, me, now]);
  const [v, setV] = useState<View>({ k: 1, x: 0, y: 0 }), [open, setOpen] = useState<number | null>(null), [sheet, setSheet] = useState<"" | "visits" | "trips">(""), [img, setImg] = useState("");
  const svg = useRef<SVGSVGElement>(null), pts = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(false);
  const state = new Map(rows.map((r) => [r.pref, r.level])), done = rows.filter((r) => r.state === "done").length;

  // 指1本で移動(拡大中だけ)、2本で拡大
  const at = (e: PointerEvent) => { const r = svg.current!.getBoundingClientRect(), u = MAP_W / r.width; return { x: (e.clientX - r.left) * u, y: (e.clientY - r.top) * u }; };
  const down = (e: PointerEvent) => { if (!pts.current.size) moved.current = false; pts.current.set(e.pointerId, at(e)); };
  const move = (e: PointerEvent) => {
    const old = pts.current.get(e.pointerId);
    if (!old) return;
    const p = at(e), other = [...pts.current].find(([id]) => id !== e.pointerId)?.[1];
    if (!moved.current && !other && Math.hypot(p.x - old.x, p.y - old.y) < 35) return; // 押しただけの時の揺れ
    if (!moved.current) { moved.current = true; try { svg.current!.setPointerCapture(e.pointerId); } catch { /* 離れた直後 */ } }
    pts.current.set(e.pointerId, p);
    if (!other) return setV((c) => clamp({ ...c, x: c.x + p.x - old.x, y: c.y + p.y - old.y }));
    const d0 = Math.hypot(old.x - other.x, old.y - other.y) || 1, d1 = Math.hypot(p.x - other.x, p.y - other.y);
    setV((c) => zoomAt(c, c.k * (d1 / d0), (p.x + other.x) / 2, (p.y + other.y) / 2));
  };
  const up = (e: PointerEvent) => { pts.current.delete(e.pointerId); };
  const step = (f: number) => setV((c) => zoomAt(c, c.k * f, MAP_W / 2, MAP_H / 2));
  const row = open === null ? null : rows.find((r) => r.pref === open), wait = undecided(data, me).length;

  return (
    <>
      <HomeHead title="マップ" mine />
      <main className="scroll" data-scroll>
        <section className="glass mapbox">
          <div className="legend"><strong>行った <b>{done}</b><small> / 47</small></strong>
            </div>
          <div className="legend">{LEVELS.map((k) => <span key={k}><i style={{ background: COLOR[k] }} />{LEVEL[k]}</span>)}</div>
          <svg ref={svg} viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label={`日本地図。行った都道府県は${done}`} style={{ touchAction: v.k > 1 ? "none" : "pan-y" }}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
            onClick={(e) => { const c = (e.target as SVGElement).dataset?.c; if (c && !moved.current) setOpen(+c); }}>
            <g transform={`translate(${v.x} ${v.y}) scale(${v.k})`} strokeWidth={5 / Math.sqrt(v.k)}>
              <path d={INSET} className="inset" />
              {SHAPES.map((d, i) => <path key={i} d={d} data-c={i} className="pref" style={state.has(i) ? { fill: COLOR[state.get(i)!] } : undefined} />)}
            </g>
          </svg>
          <div className="zoom">
            <button className="ibtn" aria-label="縮小" disabled={v.k <= 1} onClick={() => step(1 / 1.6)}><Icon n="minus" /></button>
            <button className="ibtn" aria-label="拡大" disabled={v.k >= MAX} onClick={() => step(1.6)}><Icon n="plus" /></button>
            {v.k > 1 && <button className="btn quiet" onClick={() => setV({ k: 1, x: 0, y: 0 })}>全体</button>}
            <span className="grow" />
            <button className="btn quiet" disabled={b.busy} onClick={() => void b.run(async () => setImg(await picture(rows, done)))}>画像で保存</button>
          </div>
        </section>
        <ErrorLine text={b.error} />
        <div className="glass group">
          <button className="line-btn" onClick={() => setSheet("visits")}><span>前に行った回数を入れる</span><Icon n="fwd" s={17} /></button>
          {data.trips.length > 0 && <button className="line-btn" onClick={() => setSheet("trips")}><span>数える旅行を選ぶ</span><span className="sub">{wait > 0 && <b className="todo-n">未選択 {wait}件</b>}<Icon n="fwd" s={17} /></span></button>}
        </div>
        {rows.length > 0 ? <div className="glass group">{rows.map((r) => (
          <button key={r.pref} className="line-btn" onClick={() => setOpen(r.pref)}><span className="prefname"><i style={{ background: COLOR[r.level] }} />{PREFS[r.pref]}</span><span className="sub">{r.count ? `${r.count}回 行った` : PREF_STATE[r.state]}<Icon n="fwd" s={17} /></span></button>))}</div>
          : <p className="empty">地図の都道府県を押すと、行った回数を入れられます。旅行の「行き先」に都道府県や地名を入れても、色がつきます。</p>}
        <p className="hint pad">このマップは自分だけに見えます。旅行の「行き先」と名前から、都道府県を読み取っています。違う時は「行き先」を直してください。</p>
      </main>
      <HomeNav tab="map" />
      {open !== null && <Sheet title={PREFS[open]} onClose={() => setOpen(null)}>
        <Visits pref={open} label="このアプリを使う前に行った回数" />
        {row?.trips.length ? <div className="glass group">{row.trips.map((t) => (
          <a key={t.id} className="line-btn" href={`#/trip/${t.id}`}><span>{t.title}</span><span className="sub">{t.start_date ? `${year(t.start_date)}　` : ""}{PREF_STATE[tripState(t, now)]}<Icon n="fwd" s={17} /></span></a>))}</div>
          : <p className="hint">このアプリの旅行はまだありません。</p>}
      </Sheet>}
      {sheet === "visits" && <Sheet title="前に行った回数" onClose={() => setSheet("")}>
        <p className="hint">このアプリを使う前に行った回数です。アプリの旅行の分は自動で足されます。</p>
        <div>{PREFS.map((p, i) => <Visits key={p} pref={i} label={p} />)}</div></Sheet>}
      {sheet === "trips" && <Sheet title="数える旅行" onClose={() => setSheet("")}>
        <p className="hint">行く旅行だけを選ぶと、自分のマップに色がつきます。ほかの人の画面には影響しません。</p>
        <div>{[...data.trips].sort((x, y) => (y.start_date ?? "9999").localeCompare(x.start_date ?? "9999")).map((t) => { const on = counted(data, t, me), un = !data.went.some((w) => w.trip_id === t.id) && t.created_by !== me; return (
          <div key={t.id} className="pick"><span><strong>{t.title}</strong><span className="sub">{t.start_date ? year(t.start_date) : "日程未定"}{data.teams.length > 1 ? `　${data.teams.find((x) => x.id === t.team_id)?.name ?? ""}` : ""}</span></span>
            <span className="two-way" role="group" aria-label={t.title}><button aria-pressed={on} onClick={() => void mark({ trip_id: t.id, went: true })}>数える</button><button aria-pressed={!on && !un} onClick={() => void mark({ trip_id: t.id, went: false })}>数えない</button></span></div>); })}</div></Sheet>}
      {img && <Sheet title="画像で保存" onClose={() => setImg("")} foot={<ShareImage src={img} />}><img className="shot" src={img} alt="行った都道府県の地図" /><p className="hint">画像を長押しすると、写真に保存できます。</p></Sheet>}
    </>
  );
}

function Visits({ pref, label }: { pref: number; label: string }) {
  const n = before(useStore().data, pref), put = (d: number) => void mark({ pref: pref + 1, count: Math.min(999, Math.max(0, n + d)) });
  return <div className="pick"><span>{label}</span><span className="stepper">
    <button className="ibtn" aria-label={`${PREFS[pref]}を1回減らす`} disabled={!n} onClick={() => put(-1)}><Icon n="minus" /></button>
    <b aria-live="polite">{n}<small>回</small></b>
    <button className="ibtn" aria-label={`${PREFS[pref]}を1回増やす`} onClick={() => put(1)}><Icon n="plus" /></button></span></div>;
}

function ShareImage({ src }: { src: string }) {
  const b = useBusy();
  const [file] = useState(() => {
    const bin = atob(src.split(",")[1]);
    return new File([Uint8Array.from(bin, (c) => c.charCodeAt(0))], "tabi-map.png", { type: "image/png" });
  });
  if (!navigator.canShare?.({ files: [file] })) return null;
  return <><button className="btn main wide" disabled={b.busy} onClick={() => void b.run(async () => {
    try { await navigator.share({ files: [file] }); } catch (e) { if ((e as Error).name !== "AbortError") throw new Error("共有できませんでした。画像を長押しして保存してください"); }
  })}>共有・保存</button><ErrorLine text={b.error} /></>;
}

/** 今のテーマの色で、地図を1枚の画像にする */
async function picture(rows: PrefRow[], done: number): Promise<string> {
  const css = getComputedStyle(document.documentElement), c = (n: string) => css.getPropertyValue("--" + n).trim();
  const state = new Map(rows.map((r) => [r.pref, r.level])), W = 1200, PAD = 60, TOP = 210, mw = W - PAD * 2, mh = Math.round((mw * MAP_H) / MAP_W), H = TOP + mh + 110;
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="${mw}" height="${mh}" viewBox="0 0 ${MAP_W} ${MAP_H}"><path d="${INSET}" fill="none" stroke="${c("sub")}" stroke-opacity=".5" stroke-width="4"/>${SHAPES.map((d, i) => `<path d="${d}" stroke="${c("base")}" stroke-width="5" fill="${state.has(i) ? COLOR[state.get(i)!] : c("sub")}"${state.has(i) ? "" : ' fill-opacity=".34"'}/>`).join("")}</svg>`;
  const im = new Image();
  await new Promise((ok, ng) => { im.onload = ok; im.onerror = () => ng(new Error("画像を作れませんでした")); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml); });
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!, head = `${APP_NAME}　行った都道府県 ${done}`;
  await Promise.race([document.fonts.load('70px "Yuji Syuku"', head).catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  g.fillStyle = c("base"); g.fillRect(0, 0, W, H);
  g.fillStyle = c("ink"); g.textBaseline = "alphabetic";
  g.font = '70px "Yuji Syuku",serif'; g.fillText(APP_NAME, PAD, 125);
  g.font = "600 44px sans-serif"; g.textAlign = "right"; g.fillText(`行った都道府県 ${done} / 47`, W - PAD, 122);
  g.drawImage(im, PAD, TOP - 20, mw, mh);
  g.textAlign = "left"; g.font = "32px sans-serif";
  let x = PAD;
  for (const k of LEVELS) {
    g.fillStyle = COLOR[k]; g.fillRect(x, H - 82, 32, 32);
    g.fillStyle = c("ink"); g.fillText(LEVEL[k], x + 44, H - 54);
    x += 72 + g.measureText(LEVEL[k]).width;
  }
  return cv.toDataURL("image/png");
}
