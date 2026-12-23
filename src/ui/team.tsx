import { useState } from "react";
import { APP_NAME, inviteUrl } from "../config";
import { jstDay, md } from "../lib/dates";
import { nameOf, openInvites, teamMembers } from "../lib/logic";
import { api, reload, run as call, toast, useStore } from "../lib/store";
import type { Team } from "../lib/types";
import { copyText } from "./copy";
import { Icon } from "./icon";
import { DangerButton, ErrorLine, Field, Sheet, useBusy } from "./sheet";

/** チームの名前を決める。team がなければ新しく作る */
export function TeamForm({ team, close, created }: { team: Team | null; close: () => void; created?: (id: string) => void }) {
  const b = useBusy(), [name, setName] = useState(team?.name ?? ""), [id] = useState(() => team?.id ?? crypto.randomUUID());
  return (
    <form onSubmit={(e) => { e.preventDefault(); const v = name.trim(); if (!v) return b.setError("チームの名前を入れてください");
      void b.run(async () => { await call((x) => (team ? x.renameTeam(id, v) : x.createTeam(id, v))); close(); created?.(id); }); }}>
      <Sheet title={team ? "チームの名前" : "チームを作る"} onClose={close} dirty={name !== (team?.name ?? "")} foot={<button className="btn main wide" disabled={b.busy}>{b.slow ? "保存中…" : team ? "保存" : "作る"}</button>}>
        <Field label="チームの名前"><input value={name} maxLength={20} placeholder="家族" onChange={(e) => setName(e.target.value)} /></Field>
        {!team && <p className="hint">旅行はチームごとに分かれ、同じチームの人だけが見て直せます。</p>}
        <ErrorLine text={b.error} />
      </Sheet>
    </form>
  );
}

/** 1人分の招待。token がなければ、名前を決めてリンクを作る */
function InviteSheet({ team, token, close, made }: { team: Team; token: string | null; close: () => void; made: (token: string) => void }) {
  const s = useStore(), b = useBusy(), inv = openInvites(s.data, team.id).find((i) => i.token === token);
  const [name, setName] = useState(inv?.label ?? "");
  const v = name.trim(), url = token ? inviteUrl(token) : "";
  const text = `${APP_NAME}のチーム「${team.name}」に招待します。旅行の計画を一緒に作りましょう。\n下のリンクから参加できます。1人だけが使えて、期限は${inv ? md(jstDay(inv.expires_at)) : ""}です。\n${url}`;
  const make = () => {
    if (!v) return b.setError("招待する人の名前を入れてください");
    void b.run(async () => {
      const t = await api().createInvite(team.id, v);
      if (token) await api().deleteInvite(token); // 期限切れの分と入れ替える
      await reload(); made(t);
    });
  };
  const label = <Field label="招待する人の名前(自分用の目印)"><input value={name} maxLength={40} placeholder="おばあちゃん" onChange={(e) => setName(e.target.value)} /></Field>;
  if (!token || inv?.dead) return (
    <form onSubmit={(e) => { e.preventDefault(); make(); }}>
      <Sheet title={token ? "期限切れの招待" : "メンバーを招待"} onClose={close} foot={<button className="btn main wide" disabled={b.busy}>{b.slow ? "作成中…" : token ? "新しいリンクを作る" : "招待リンクを作る"}</button>}>
        {label}<p className="hint">参加した人は、このチームの旅行を全部見て直せます。1本のリンクで1人が参加でき、期限は14日です。</p>
        <ErrorLine text={b.error} />
        {token && <DangerButton label="この招待を消す" ask="一覧から消します。" yes="消す" busy={b.busy} onYes={() => void b.run(async () => { await call((x) => x.deleteInvite(token)); close(); })} />}
      </Sheet>
    </form>);
  if (!inv) return <Sheet title="招待" onClose={close}><p className="hint">この招待は、参加が済んだか、取り消されています。</p></Sheet>;
  return (
    <Sheet title={inv.label ? `${inv.label}への招待` : "名前のない招待"} onClose={close}>
      <p className="hint">{md(jstDay(inv.expires_at))}まで使えます。まだ参加していません。</p>
      <p className="url">{url}</p>
      <div className="row"><button className="btn main" onClick={() => void b.run(async () => { if ((await api().shareInvite(text)) === "sent") toast("送りました"); })}>LINEで送る</button>
        <button className="btn quiet" onClick={async () => toast(await copyText(text) ? "コピーしました" : "コピーできませんでした")}><Icon n="copy" s={17} />コピー</button></div>
      {label}
      {v !== inv.label && v && <button className="btn quiet center" disabled={b.busy} onClick={() => void b.run(async () => { await call((x) => x.renameInvite(inv.token, v)); toast("名前を保存しました"); })}>名前を保存</button>}
      <ErrorLine text={b.error} />
      <DangerButton label="招待を取り消す" ask="送ったリンクは使えなくなります。" yes="取り消す" busy={b.busy} onYes={() => void b.run(async () => { await call((x) => x.deleteInvite(inv.token)); close(); })} />
    </Sheet>);
}

/** チームのメンバーと招待 */
export function TeamSheet({ team, close }: { team: Team; close: () => void }) {
  const s = useStore(), b = useBusy();
  const [view, setView] = useState<{ k: "name" } | { k: "invite"; token: string | null } | null>(null);
  const ms = teamMembers(s.data, team.id), trips = s.data.trips.filter((t) => t.team_id === team.id).length, wait = openInvites(s.data, team.id);
  const kick = (u: string) => b.run(async () => { await call((x) => x.removeMember(team.id, u)); if (u === s.me) { close(); location.hash = "#/"; } });
  if (view?.k === "name") return <TeamForm team={team} close={() => setView(null)} />;
  if (view?.k === "invite") return <InviteSheet key={view.token} team={team} token={view.token} close={() => setView(null)} made={(token) => setView({ k: "invite", token })} />;
  return (
    <Sheet title={team.name} onClose={close}>
      {s.admin && <button className="btn main wide" onClick={() => setView({ k: "invite", token: null })}><Icon n="invite" s={19} />メンバーを招待</button>}
      <ErrorLine text={b.error} />
      {wait.length > 0 && <section><h3 className="people-h">招待中</h3><div className="waits">{wait.map((i) => (
        <button key={i.token} className="wait" onClick={() => setView({ k: "invite", token: i.token })}><span className={i.label ? "" : "sub"}>{i.label || "名前なし"}</span>
          <span className={"sub" + (i.dead ? " dead" : "")}>{i.dead ? "期限切れ" : `${md(jstDay(i.expires_at))}まで`}<Icon n="fwd" s={17} /></span></button>))}</div></section>}
      <section><h3 className="people-h">参加中 {ms.length}人</h3><ul className="people">{ms.map((m) => {
        const boss = s.data.profiles.find((p) => p.user_id === m.user_id)?.is_admin, name = nameOf(s.data.profiles, m.user_id, s.me);
        const as = s.data.invites.find((i) => i.team_id === team.id && i.used_by === m.user_id)?.label; // LINEの名前だけでは誰か分からない時のため
        return <li key={m.user_id}><span>{name}{boss ? <small className="sub">　管理者</small> : as && as !== name && <small className="sub">　招待名 {as}</small>}</span>
          {s.admin && !boss && m.user_id !== s.me && <DangerButton label="外す" ask="このチームの旅行を見られなくなります。" yes="外す" busy={b.busy} onYes={() => void kick(m.user_id)} />}</li>;
      })}</ul></section>
      {s.admin ? <>
        <button className="btn quiet center" onClick={() => setView({ k: "name" })}><Icon n="edit" s={16} />チームの名前を変える</button>
        {trips ? <p className="hint">旅行が{trips}件あるため、このチームは削除できません。</p>
          : <DangerButton label="チームを削除" ask="メンバーは、このチームから外れます。" yes="削除する" busy={b.busy} onYes={() => void b.run(async () => { await call((x) => x.deleteTeam(team.id)); close(); })} />}
      </> : <DangerButton label="このチームから抜ける" ask="戻るには、もう一度招待が必要です。" yes="抜ける" busy={b.busy} onYes={() => void kick(s.me)} />}
    </Sheet>
  );
}
