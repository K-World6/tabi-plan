import { useMemo, useState } from "react";
import { DEMO, openInBrowser } from "#entry";
import { teamView } from "../lib/logic";
import { ls, pickTeam, useStore } from "../lib/store";
import { Guide } from "./guide";
import { Icon, type IconName } from "./icon";

export type HomeTab = "list" | "cal" | "map";
export const HOME: Record<HomeTab, string> = { list: "#/", cal: "#/cal", map: "#/map" };
let last: HomeTab = "list";
export const setHome = (t: HomeTab) => { last = t; };
/** 旅行やマイページから戻る先。カレンダーから開いたら、カレンダーへ戻る */
export const homeHref = () => HOME[last];

/** LINEの中で開いているか(見本では案内の見た目を確かめられるように出す) */
export const inLine = () => DEMO || /\bLine\//i.test(navigator.userAgent);

/** 選んだチームに絞った内容 */
export function useTeamView() {
  const s = useStore();
  return useMemo(() => teamView(s.data, s.team), [s.data, s.team]);
}

export function HomeHead({ title, mine }: { title: string; mine?: boolean }) {
  const s = useStore(), teams = s.data.teams, on = teams.some((t) => t.id === s.team) ? s.team : "";
  const [hide, setHide] = useState(() => ls.get("open-bar") === "off");
  const [guide, setGuide] = useState(false);
  return (
    <>
      <header className="top"><h1 className="brush big grow">{title}</h1><button className="btn glass help" onClick={() => setGuide(true)}><Icon n="help" s={18} />使い方</button><a className="ibtn glass" href="#/me" aria-label="マイページ"><Icon n="user" s={21} /></a></header>
      {inLine() && !hide && <div className="openbar glass">
        <span>ブラウザで開くと、ブックマークやホーム画面に追加できます</span>
        <button className="btn main" onClick={() => void openInBrowser()}>ブラウザで開く</button>
        <button className="ibtn" aria-label="この案内を閉じる" onClick={() => { ls.set("open-bar", "off"); setHide(true); }}><Icon n="close" s={17} /></button>
      </div>}
      {!mine && teams.length > 1 && <div className="teams" role="group" aria-label="見るチーム">{[{ id: "", name: "すべて" }, ...teams].map((t) => (
        <button key={t.id} aria-pressed={t.id === on} onClick={() => pickTeam(t.id)}>{t.name}</button>))}</div>}
      {guide && <Guide close={() => setGuide(false)} />}
    </>
  );
}

const NAV: { t: HomeTab; icon: IconName; text: string }[] = [{ t: "list", icon: "list", text: "旅行" }, { t: "cal", icon: "cal", text: "カレンダー" }, { t: "map", icon: "map", text: "マップ" }];
export const HomeNav = ({ tab }: { tab: HomeTab }) => (
  <nav className="nav">{NAV.map((n) => <a key={n.t} href={HOME[n.t]} onClick={(e) => { e.preventDefault(); location.replace(HOME[n.t]); }} aria-current={n.t === tab ? "page" : undefined}><Icon n={n.icon} s={21} />{n.text}</a>)}</nav>
);
