import type { ReactNode } from "react";
import { mapUrl } from "../lib/logic";
import { Icon } from "./icon";

export const Ext = ({ href, className, label, children }: { href: string; className?: string; label?: string; children: ReactNode }) => (
  <a className={className} href={href} target="_blank" rel="noreferrer" aria-label={label}>{children}</a>
);
/** iPhoneのブラウザでは、Googleマップのアプリの有無などで開けないことがあるので、必ず入っている標準のマップも選べるようにする(LINEの中ではGoogleマップだけで開ける) */
const APPLE = /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && !/\bLine\//i.test(navigator.userAgent);
export function MapLinks({ q }: { q: string }) {
  const to = (url: string) => (q ? url : undefined); // 探す言葉がなくても場所は空けておき、画面の高さを変えない
  if (!APPLE) return <a className="btn quiet map-btn" aria-disabled={!q} href={to(mapUrl(q))} target="_blank" rel="noreferrer"><Icon n="map" s={17} /><span className="clip">{q ? `「${q}」を地図で開く` : "地図で開く"}</span></a>;
  return <div className="maps" role="group" aria-label="地図で開く"><p className="hint clip">{q ? `「${q}」を地図で開く` : "地図で開く"}</p><div className="row">
    <a className="btn quiet" aria-disabled={!q} href={to(mapUrl(q))} target="_blank" rel="noreferrer">Googleマップ</a>
    <a className="btn quiet" aria-disabled={!q} href={to("https://maps.apple.com/?q=" + encodeURIComponent(q))}>Appleのマップ</a></div></div>;
}
