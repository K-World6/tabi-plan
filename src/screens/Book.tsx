import { useLayoutEffect, useRef, useState } from "react";
import { dayTone, isUrl, md, wd } from "../lib/dates";
import { dayItems, inRange, itemIcon, itemLabel, lengthLabel, memberNames, tripDays } from "../lib/logic";
import { useStore } from "../lib/store";
import type { Item, Trip } from "../lib/types";
import { Ext } from "../ui/ext";
import { Icon } from "../ui/icon";

/** メモは、wrap=名前の横に入らなければ下の行へ、line=横に入る分だけ、off=出さない */
type Notes = "wrap" | "line" | "off";
/** 詰め方。上から試して、1画面に収まった最初のものを使う(列の数、文字の大きさ、メモの出し方、長い名前を1行で切るか) */
const FITS: [cols: 1 | 2, size: number, notes: Notes, clip?: boolean][] = [
  [1, 14, "wrap"], [1, 13.5, "wrap"], [1, 13, "wrap"], [1, 13, "line"], [1, 12.5, "line"], [1, 12, "line"], [1, 11.5, "line"], [1, 11, "line"],
  [2, 12, "wrap"], [2, 12, "off"], [2, 11, "off"], [2, 11, "off", true], [2, 10, "off", true],
];
const hm = (t: string) => t.replace(/^0/, "");

/** 全日程を1画面にまとめた「しおり」。スクリーンショットで残せるように、操作は閉じるボタンだけにする */
export function Book({ trip, items, day }: { trip: Trip; items: Item[]; day: string | null }) {
  const s = useStore(), box = useRef<HTMLElement>(null), [over, setOver] = useState(false);
  const days = tripDays(trip, items);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => {
      let ok = false;
      for (const [cols, size, notes, clip] of FITS) {
        el.dataset.cols = String(cols); el.dataset.notes = notes; el.dataset.clip = String(!!clip); el.style.fontSize = size + "px";
        ok = el.scrollHeight <= el.clientHeight + 1;
        if (ok) break;
      }
      setOver(!ok);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement!);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [items, trip]);
  const ends = items.some((i) => i.day && i.end_time); // 終了の時刻が1つもなければ、その幅を空けない
  const end = trip.end_date ?? trip.start_date;
  return (
    <>
      <header className="top book-head">
        <div className="grow"><h1 className="brush">{trip.title}</h1>
          <p className="small">{trip.start_date && <>{+trip.start_date.slice(0, 4)}年 {md(trip.start_date)}({wd(trip.start_date)}){end !== trip.start_date && `〜${md(end!)}(${wd(end!)})`}　{lengthLabel(trip)}</>}</p>
          <p className="small clip">{memberNames(s.data, trip.team_id, "").join("・")}</p></div>
        <button className="ibtn" aria-label="しおりを閉じる" onClick={() => location.replace(`#/trip/${trip.id}/plan${day ? "/" + day : ""}`)}><Icon n="close" /></button>
      </header>
      {over && <p className="hint book-over">予定が多いため、下へ続きます。</p>}
      <main className="book glass" ref={box} data-scroll>
        <div className="book-days">{days.map((d) => { const list = dayItems(items, d); return (
          <section key={d}>
            <h2><b>{md(d)}</b><span className={dayTone(d)}>{wd(d)}</span>{trip.start_date && inRange(trip, d) && <small>{days.filter((x) => inRange(trip, x)).indexOf(d) + 1}日目</small>}</h2>
            {list.length ? <ul>{list.map((i) => <li key={i.id}>
              <time><b>{i.start_time ? hm(i.start_time) : i.kind === "stay" ? "泊" : ""}</b>{ends && <><i>{i.end_time && "〜"}</i><span>{i.end_time && hm(i.end_time)}</span></>}</time>
              <Icon n={itemIcon(i)} s={16} /><span className="sr">{itemLabel(i)}</span>
              <span className="book-main"><strong>{isUrl(i.url) ? <Ext href={i.url}>{i.title || i.place}</Ext> : i.title || i.place}</strong>{i.note && <span className="note">{i.note.split("\n")[0]}</span>}</span></li>)}</ul>
              : <p className="sub">予定はまだありません</p>}
          </section>); })}</div>
      </main>
    </>
  );
}
