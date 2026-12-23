import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { KIND, RIDE } from "../lib/logic";
import { INSET, MAP_H, MAP_W, PREFS, SHAPES } from "../lib/japan";
import { LEVEL, type Level } from "../lib/prefs";
import { useStore } from "../lib/store";
import type { Ride } from "../lib/types";
import { THEMES, themeVars } from "../themes";
import { Icon, type IconName } from "./icon";
import { LEVEL_COLOR } from "./level";
import { Sheet } from "./sheet";

// ── 絵。本物の画面と同じ部品で描くので、選んだテーマの色になる ──
const Item = ({ t, end, icon, hot, title, sub, price, link }: { t?: string; end?: string; icon: IconName; hot?: boolean; title: string; sub?: string; price?: string; link?: boolean }) => (
  <div className="item glass"><span className="item-in">
    {t && <span className="time"><b>{t}</b>{end && <small>{end}</small>}</span>}
    <span className={"kind" + (hot ? " hot" : "")}><Icon n={icon} s={18} /></span>
    <span className="row-main"><strong>{title}</strong>{sub && <span className="sub clip">{sub}</span>}</span>
    {price && <span className="price">{price}</span>}</span>{link && <span className="ibtn open"><Icon n="link" s={19} /></span>}</div>
);
const Tick = ({ on, text }: { on?: boolean; text: string }) => <div className={"todo" + (on ? " done" : "")}><span className="tick" aria-checked={!!on}><span>{on && <Icon n="tick" s={16} />}</span></span><span className="todo-text">{text}</span></div>;
const BookLine = ({ t, end, icon, title, note }: { t: string; end?: string; icon: IconName; title: string; note?: string }) => (
  <li><time><b>{t}</b><i>{end && "〜"}</i><span>{end}</span></time><Icon n={icon} s={16} /><span className="book-main"><strong>{title}</strong>{note && <span className="note">{note}</span>}</span></li>
);
const SAMPLE: Record<string, Level> = { 北海道: "l1", 東京: "l10", 神奈川: "l4", 京都: "l4", 大阪: "l2", 長野: "l2", 沖縄: "l1", 石川: "plan", 広島: "idea" };
const Pics = ({ list }: { list: [IconName, string][] }) => <div className="guide-pics">{list.map(([n, text]) => <span key={n}><Icon n={n} s={20} />{text}</span>)}</div>;

interface Page { icon: IconName; title: string; lead: string; pic: ReactNode; tips: ReactNode[] }
const pages = (admin: boolean): Page[] => [
  { icon: "plus", title: "旅行を作る", lead: "最初の画面の「旅行を作る」から始めます。名前だけで作れて、日程は後からでも決められます。",
    pic: <div className="trip glass"><span className="plate"><b>4/2</b><i>金</i><small>1泊2日</small></span><span className="trip-main"><span className="trip-top"><strong>春の京都</strong><em>あと21日</em></span><span className="sub">自分・母・父</span><span className="stats"><span><Icon n="move" s={15} />2件</span><span><Icon n="stay" s={15} />1泊</span><span><Icon n="yen" s={15} />¥46,840</span></span></span></div>,
    tips: ["「行き先」に都道府県や地名を入れると、マップに色がつきます。", "名前や日程を直す時は、旅行を開いて、上の旅行の名前を押します。"] },
  { icon: "list", title: "行程に予定を入れる", lead: "旅行を開いて日付を選び、「予定を追加」を押します。時刻を入れると、早い順に並びます。",
    pic: <><Item t="7:20" end="9:35" icon="shinkansen" hot title="東京 → 京都" price="¥28,340" /><Item t="10:30" icon="spot" title="清水寺" sub="混む前に着きたい" link /></>,
    tips: [<>種類は6つあり、「移動」では乗り物も選べます。<Pics list={[...(["move", "stay", "spot", "onsen", "meal", "other"] as const).map((k): [IconName, string] => [k, KIND[k]]), ...(Object.keys(RIDE) as Ride[]).map((k): [IconName, string] => [k, RIDE[k]])]} /></>,
      "予定を押すと、内容を直せます。「費用」に入れた金額は、旅行の合計にも足されます。", <>「リンク」にURLを入れると <Icon n="link" s={16} /> が出て、押すと開きます。「場所」を入れると地図も開けます。</>] },
  { icon: "spot", title: "行きたい場所とやること", lead: "まだ日にちが決まらない場所は「行きたい場所」へ、持ち物や予約は「やること」へ入れます。",
    pic: <><Item icon="meal" title="湯豆腐の店" sub="母のおすすめ" /><div className="glass group"><Tick on text="新幹線の予約" /><Tick text="モバイルバッテリー" /></div></>,
    tips: ["行きたい場所を押して日付を選ぶと、その日の行程へ移ります。", "やることの丸を押すと、済みになります。印は全員に見えます。"] },
  { icon: "book", title: "しおりで見渡す", lead: "行程の左上の「しおり」を押すと、全日程が1つの画面にまとまります。",
    pic: <div className="book glass" data-cols="1" data-notes="wrap"><div className="book-days"><section><h2><b>4/2</b><span>金</span><small>1日目</small></h2><ul><BookLine t="7:20" end="9:35" icon="shinkansen" title="東京 → 京都" /><BookLine t="10:30" end="12:00" icon="spot" title="清水寺" /><BookLine t="泊" icon="stay" title="駅前の宿" note="朝食つき" /></ul></section></div></div>,
    tips: ["スクリーンショットを撮ると、1枚の画像で残せます。", "行程の下の「しおりをコピー」では、文章としてLINEなどに貼れます。"] },
  { icon: "yen", title: "費用を記録する", lead: "誰がいくら払ったかを残すと、合計と、人ごとの支払額が出ます。",
    pic: <section className="glass sum"><div className="total"><span>合計</span><b>¥46,840</b></div><div className="pay"><span><span>自分が支払い</span><b>¥28,340</b></span><span><span>母が支払い</span><b>¥18,500</b></span></div></section>,
    tips: ["予定の編集からも、「費用」の画面からも入れられます。", "「費用」の画面で「自分だけに見せる」を選ぶと、ほかの人には見えず、合計にも入りません。"] },
  { icon: "cal", title: "カレンダーで見る", lead: "下の「カレンダー」に、すべての旅行が帯で並びます。",
    pic: <div className="glass month" style={{ paddingTop: 4 }}><div className="week" style={{ borderTop: 0 }}>{[28, 29, 30, 31, 1, 2, 3].map((d, x) => <span key={d} className="cell" style={{ gridColumn: x + 1 }}><b className={x === 6 ? "sat" : x === 0 ? "sun" : ""}>{d}</b>{x > 4 && <span className="tags">{x === 5 && <Icon n="stay" s={15} />}<Icon n="move" s={15} /></span>}</span>)}<span className="band head tail" style={{ gridColumn: "6 / 8", gridRow: 2 }}>春の京都</span></div></div>,
    tips: ["日付を押すと、その日の予定が出ます。そこから行程も開けます。", <><Icon n="move" s={16} /> は移動、<Icon n="stay" s={16} /> は宿泊がある日です。</>] },
  { icon: "map", title: "行った都道府県のマップ", lead: "下の「マップ」で、行った回数に応じて色がつきます。このマップは自分だけに見えます。",
    pic: <div className="glass mapbox"><div className="legend">{(Object.keys(LEVEL) as Level[]).map((k) => <span key={k}><i style={{ background: LEVEL_COLOR[k] }} />{LEVEL[k]}</span>)}</div>
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} strokeWidth={5}><path d={INSET} className="inset" />{SHAPES.map((d, i) => { const l = SAMPLE[PREFS[i]]; return <path key={i} d={d} className="pref" style={l && { fill: LEVEL_COLOR[l] }} />; })}</svg></div>,
    tips: ["都道府県を押すと、このアプリを使う前に行った回数も入れられます。", "ほかの人が作った旅行は、「数える旅行を選ぶ」で選ぶと色がつきます。", "「画像で保存」で、地図を写真に残せます。"] },
  { icon: "invite", title: "チームで共有する", lead: "旅行は、家族や友人などのチームごとに分かれます。同じチームの人は、全員が見て直せます。",
    pic: <div className="glass sum"><p className="people-h">参加中 3人</p><div className="guide-team">{["自分", "母", "父"].map((n) => <span key={n}><span className="kind"><Icon n="user" s={18} /></span>{n}</span>)}</div></div>,
    tips: [...(admin
      ? ["旅行を開いて「招待」を押し、相手の名前を入れてリンクを作り、LINEで送ります。1本のリンクで1人が、14日以内に参加できます。", "チームを作る時は、マイページの「チームを作る」を押します。"]
      : ["旅行を開いて「メンバー」を押すと、参加している人が分かります。", "新しい人を招待できるのは管理者です。"]),
      "ほかの人が直した内容は、自動で届きます。同じ所を同時に直した時は、どちらを残すか選べます。"] },
  { icon: "user", title: "マイページと便利な使い方", lead: "右上の人の印がマイページです。表示名や、画面の色のテーマを変えられます。",
    pic: <div className="glass themes">{Object.entries(THEMES).slice(0, 3).map(([id, t]) => <span key={id}><span className="mini" style={themeVars(id) as CSSProperties}><i /><i /><u /></span>{t.name}</span>)}</div>,
    tips: ["LINEで開いている時は「ブラウザで開く」を押すと、ホーム画面に追加できます。", "電波がない所でも、最後に見た内容は読めます。直すには電波が必要です。", "この説明は、「使い方」からいつでも開けます。"] },
];

/** 初めての人向けの使い方。0 は目次 */
export function Guide({ close }: { close: () => void }) {
  const s = useStore(), list = pages(s.admin), [at, setAt] = useState(0), top = useRef<HTMLDivElement>(null), p = list[at - 1];
  useLayoutEffect(() => { top.current?.parentElement?.scrollTo(0, 0); if (at) top.current?.querySelector("h3")?.focus({ preventScroll: true }); }, [at]);
  return (
    <Sheet title="使い方" onClose={close} tall foot={at === 0
      ? <button className="btn main wide" onClick={() => setAt(1)}>順番に見る</button>
      : <div className="guide-foot"><button className="btn quiet" onClick={() => setAt(at - 1)}>{at === 1 ? "目次" : "前へ"}</button><span className="sub">{at} / {list.length}</span>
        <button className="btn main" onClick={() => (at === list.length ? close() : setAt(at + 1))}>{at === list.length ? "使ってみる" : "次へ"}</button></div>}>
      <div className="guide" ref={top}>
        {p ? <>
          <h3 tabIndex={-1}>{p.title}</h3>
          <p>{p.lead}</p>
          <div className="guide-pic" aria-hidden="true" inert><div className="guide-bg" /><div className="guide-in">{p.pic}</div></div>
          <ul>{p.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
          {at > 1 && <button className="btn quiet center" onClick={() => setAt(0)}>目次へ</button>}
        </> : <>
          <p>家族や友人と、旅の計画を一緒に作るアプリです。知りたい所だけ選んでも読めます。</p>
          <div className="glass group">{list.map((x, i) => <button key={x.title} className="line-btn" onClick={() => setAt(i + 1)}><span className="guide-name"><Icon n={x.icon} s={20} />{x.title}</span><Icon n="fwd" s={17} /></button>)}</div>
        </>}
      </div>
    </Sheet>
  );
}
