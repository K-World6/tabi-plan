import { useState } from "react";
import { APP_NAME, inviteUrl } from "../config";
import { teamMembers, nameOf } from "../lib/logic";
import { api, run as call, toast, useStore } from "../lib/store";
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

/** チームのメンバーと招待 */
export function TeamSheet({ team, close }: { team: Team; close: () => void }) {
  const s = useStore(), b = useBusy();
  const [url, setUrl] = useState(""), [naming, setNaming] = useState(false);
  const ms = teamMembers(s.data, team.id), trips = s.data.trips.filter((t) => t.team_id === team.id).length;
  const text = `${APP_NAME}のチーム「${team.name}」に招待します。旅行の計画を一緒に作りましょう。\n下のリンクから参加できます。1人だけが使えて、期限は14日です。\n${url}`;
  const kick = (u: string) => b.run(async () => { await call((x) => x.removeMember(team.id, u)); if (u === s.me) { close(); location.hash = "#/"; } });
  if (naming) return <TeamForm team={team} close={() => setNaming(false)} />;
  return (
    <Sheet title={team.name} onClose={close}>
      {s.admin && <div className="invite">
        {!url ? <><button className="btn main wide" disabled={b.busy} onClick={() => void b.run(async () => setUrl(inviteUrl(await api().createInvite(team.id))))}>{b.slow ? "作成中…" : "招待リンクを作る"}</button>
          <p className="hint">参加した人は、このチームの旅行を全部見て直せます。1本のリンクで1人が参加でき、期限は14日です。</p></>
          : <><p className="url">{url}</p><div className="row">
            <button className="btn main" onClick={() => void b.run(async () => { if ((await api().shareInvite(text)) === "sent") toast("送りました"); })}>LINEで送る</button>
            <button className="btn quiet" onClick={async () => toast(await copyText(text) ? "コピーしました" : "コピーできませんでした")}><Icon n="copy" s={17} />コピー</button></div>
            <button className="btn quiet center" onClick={() => setUrl("")}>もう1人招待する</button></>}
      </div>}
      <ErrorLine text={b.error} />
      <ul className="people">{ms.map((m) => {
        const boss = s.data.profiles.find((p) => p.user_id === m.user_id)?.is_admin;
        return <li key={m.user_id}><span>{nameOf(s.data.profiles, m.user_id, s.me)}{boss && <small className="sub">　管理者</small>}</span>
          {s.admin && !boss && m.user_id !== s.me && <DangerButton label="外す" ask="このチームの旅行を見られなくなります。" yes="外す" busy={b.busy} onYes={() => void kick(m.user_id)} />}</li>;
      })}</ul>
      {s.admin ? <>
        <button className="btn quiet center" onClick={() => setNaming(true)}><Icon n="edit" s={16} />チームの名前を変える</button>
        {trips ? <p className="hint">旅行が{trips}件あるため、このチームは削除できません。</p>
          : <DangerButton label="チームを削除" ask="メンバーは、このチームから外れます。" yes="削除する" busy={b.busy} onYes={() => void b.run(async () => { await call((x) => x.deleteTeam(team.id)); close(); })} />}
      </> : <DangerButton label="このチームから抜ける" ask="戻るには、もう一度招待が必要です。" yes="抜ける" busy={b.busy} onYes={() => void kick(s.me)} />}
    </Sheet>
  );
}
