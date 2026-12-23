import type { ReactNode } from "react";
import { mapUrl } from "../lib/logic";
import { Icon } from "./icon";

export const Ext = ({ href, className, children }: { href: string; className?: string; children: ReactNode }) => (
  <a className={className} href={href} target="_blank" rel="noreferrer">{children}</a>
);
/** iPhoneのブラウザでは、Googleマップのアプリの有無などで開けないことがあるので、必ず入っている標準のマップも選べるようにする(LINEの中ではGoogleマップだけで開ける) */
const APPLE = /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && !/\bLine\//i.test(navigator.userAgent);
export function MapLinks({ q }: { q: string }) {
  if (!APPLE) return <Ext className="btn quiet map-btn" href={mapUrl(q)}><Icon n="map" s={17} /><span className="clip">「{q}」を地図で開く</span></Ext>;
  return <div className="maps" role="group" aria-label="地図で開く"><p className="hint clip">「{q}」を地図で開く</p><div className="row">
    <Ext className="btn quiet" href={mapUrl(q)}>Googleマップ</Ext>
    <a className="btn quiet" href={"https://maps.apple.com/?q=" + encodeURIComponent(q)}>Appleのマップ</a></div></div>;
}
