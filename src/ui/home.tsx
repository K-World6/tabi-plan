import { useState } from "react";
import { DEMO, openInBrowser } from "#entry";
import { ls } from "../lib/store";
import { Icon, type IconName } from "./icon";

export type HomeTab = "list" | "cal" | "map";
export const HOME: Record<HomeTab, string> = { list: "#/", cal: "#/cal", map: "#/map" };
let last: HomeTab = "list";
export const setHome = (t: HomeTab) => { last = t; };
/** 旅行やマイページから戻る先。カレンダーから開いたら、カレンダーへ戻る */
export const homeHref = () => HOME[last];

/** LINEの中で開いているか(見本では案内の見た目を確かめられるように出す) */
export const inLine = () => DEMO || /\bLine\//i.test(navigator.userAgent);

export function HomeHead({ title }: { title: string }) {
  const [hide, setHide] = useState(() => ls.get("open-bar") === "off");
  return (
    <>
      <header className="top"><h1 className="brush big">{title}</h1><a className="ibtn glass" href="#/me" aria-label="マイページ"><Icon n="user" s={21} /></a></header>
      {inLine() && !hide && <div className="openbar glass">
        <span>ブラウザで開くと、ブックマークやホーム画面に追加できます</span>
        <button className="btn main" onClick={() => void openInBrowser()}>ブラウザで開く</button>
        <button className="ibtn" aria-label="この案内を閉じる" onClick={() => { ls.set("open-bar", "off"); setHide(true); }}><Icon n="close" s={17} /></button>
      </div>}
    </>
  );
}

const NAV: { t: HomeTab; icon: IconName; text: string }[] = [{ t: "list", icon: "list", text: "旅行" }, { t: "cal", icon: "cal", text: "カレンダー" }, { t: "map", icon: "map", text: "マップ" }];
export const HomeNav = ({ tab }: { tab: HomeTab }) => (
  <nav className="nav">{NAV.map((n) => <a key={n.t} href={HOME[n.t]} onClick={(e) => { e.preventDefault(); location.replace(HOME[n.t]); }} aria-current={n.t === tab ? "page" : undefined}><Icon n={n.icon} s={21} />{n.text}</a>)}</nav>
);
