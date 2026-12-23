import { useState } from "react";
import { openInBrowser } from "#entry";
import { CONTACT_URL, OPERATOR } from "../config";
import { openInvites, teamMembers } from "../lib/logic";
import { api, run as call, set, toast, useStore } from "../lib/store";
import type { AdminProfile } from "../lib/types";
import { chooseTheme, themeId, THEMES, themeVars } from "../themes";
import { Ext } from "../ui/ext";
import { Guide } from "../ui/guide";
import { Icon } from "../ui/icon";
import { homeHref, inLine } from "../ui/home";
import { DangerButton, ErrorLine, Field, Sheet, useBusy } from "../ui/sheet";
import { TeamForm, TeamSheet } from "../ui/team";
import { Privacy, Terms } from "./Legal";

export function MyPage() {
  const s = useStore(), b = useBusy();
  const [theme, setTheme] = useState(themeId), [open, setOpen] = useState<"name" | "terms" | "privacy" | "admin" | "team" | "guide" | null>(null), [teamId, setTeamId] = useState("");
  const team = s.data.teams.find((t) => t.id === teamId);
  const [name, setName] = useState(s.myName), [all, setAll] = useState<AdminProfile[]>([]);
  const close = () => setOpen(null);
  const load = () => b.run(async () => setAll(await api().listAllMembers()));
  const Line = ({ text, value, on }: { text: string; value?: string; on: () => void }) => <button className="line-btn" onClick={on}><span>{text}</span><span className="sub">{value}<Icon n="fwd" s={17} /></span></button>;
  return (
    <>
      <header className="top trip-head"><a className="ibtn" href={homeHref()} aria-label="戻る"><Icon n="back" s={24} /></a><h1 className="brush">マイページ</h1></header>
      <main className="scroll" data-scroll>
        <div className="glass group"><Line text="表示名" value={s.myName} on={() => { setName(s.myName); setOpen("name"); }} /></div>
        {(s.data.teams.length > 0 || s.admin) && <><h2 className="sec">チーム</h2><div className="glass group">
          {s.data.teams.map((t) => <Line key={t.id} text={t.name} value={`${teamMembers(s.data, t.id).length}人${((n) => (n ? `・招待中 ${n}人` : ""))(openInvites(s.data, t.id).filter((i) => !i.dead).length)}`} on={() => setTeamId(t.id)} />)}
          {s.admin && <Line text="チームを作る" on={() => setOpen("team")} />}</div></>}
        <h2 className="sec">テーマ</h2>
        <div className="glass themes" role="radiogroup" aria-label="テーマ">{Object.entries(THEMES).map(([id, t]) => (
          <button key={id} role="radio" aria-checked={id === theme} onClick={() => { chooseTheme(id); setTheme(id); }}>
            <span className="mini" style={themeVars(id) as React.CSSProperties}><i /><i /><u /></span>{t.name}<span className="dot">{id === theme && <Icon n="tick" s={14} />}</span>
          </button>))}</div>
        {s.admin && <><h2 className="sec">管理</h2><div className="glass group"><Line text="利用者の一覧" on={() => { setOpen("admin"); void load(); }} /></div></>}
        <h2 className="sec">このアプリについて</h2>
        <div className="glass group"><Line text="使い方" on={() => setOpen("guide")} />{inLine() && <Line text="ブラウザで開く" value="ホーム画面に追加できます" on={() => void openInBrowser()} />}<Line text="利用規約" on={() => setOpen("terms")} /><Line text="プライバシーポリシー" on={() => setOpen("privacy")} />
          {CONTACT_URL && <Ext className="line-btn" href={CONTACT_URL}><span>お問い合わせ</span><Icon n="fwd" s={17} /></Ext>}</div>
        <ErrorLine text={open ? "" : b.error} />
        <DangerButton label="アカウントを削除" yes="削除する" busy={b.busy} ask="名前、マップの記録、「自分だけ」の費用が消えます。チームの旅行と共有の費用は、ほかのメンバーのために残ります。元に戻せません。"
          onYes={() => void b.run(() => api().deleteAccount())} />
      </main>
      {open === "name" && <form onSubmit={(e) => { e.preventDefault(); const v = name.trim(); if (!v) return b.setError("名前を入れてください"); void b.run(async () => { await call((x) => x.setName(v)); set({ myName: v }); close(); }); }}>
        <Sheet title="表示名" onClose={close} foot={<button className="btn main wide" disabled={b.busy}>{b.slow ? "保存中…" : "保存"}</button>}>
          <Field label="ほかのメンバーに見える名前"><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field><ErrorLine text={b.error} /></Sheet></form>}
      {team && <TeamSheet team={team} close={() => setTeamId("")} />}
      {open === "team" && <TeamForm team={null} close={close} created={setTeamId} />}
      {open === "guide" && <Guide close={close} />}
      {open === "terms" && <Sheet title="利用規約" onClose={close}><Terms operator={OPERATOR} /></Sheet>}
      {open === "privacy" && <Sheet title="プライバシーポリシー" onClose={close}><Privacy operator={OPERATOR} /></Sheet>}
      {open === "admin" && <Sheet title="利用者の一覧" onClose={close}><ErrorLine text={b.error} /><ul className="people">{all.map((m) => <li key={m.user_id}>
        <span>{m.display_name || "名前なし"}<small className="sub">　{m.blocked ? "停止中" : m.approved ? s.data.teams.filter((t) => s.data.members.some((x) => x.team_id === t.id && x.user_id === m.user_id)).map((t) => t.name).join("、") : "招待前"}</small></span>
        {m.user_id !== s.me && (m.blocked
          ? <button className="btn quiet" disabled={b.busy} onClick={() => void b.run(async () => { await api().setBlocked(m.user_id, false); setAll(await api().listAllMembers()); toast("停止を解除しました"); })}>解除</button>
          : <DangerButton label="停止" ask="この人はアプリを使えなくなります。" yes="停止する" busy={b.busy} onYes={() => void b.run(async () => { await api().setBlocked(m.user_id, true); setAll(await api().listAllMembers()); })} />)}</li>)}</ul></Sheet>}
    </>
  );
}
