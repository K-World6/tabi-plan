import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminProfile, Backend, Expense, Invite, Item, Member, Profile, Rows, Table, Team, Trip, Visit, Went } from "./types";

const COLS: Record<Table, string> = {
  trips: "id,team_id,title,destination,start_date,end_date,note,created_by,updated_at",
  trip_items: "id,trip_id,kind,ride,day,start_time,end_time,title,place,url,note,memo,done,sort,updated_by,updated_at,deleted_at",
  expenses: "id,trip_id,item_id,category,title,amount,paid_on,paid_by,private,created_by,updated_by,updated_at,deleted_at",
};
const hm = (t: string | null) => (t ? t.slice(0, 5) : null);
/** サーバーの行を画面で使う形にそろえる(時刻は 07:20:00 → 07:20) */
function shape<T extends Table>(table: T, r: Rows[T]): Rows[T] {
  if (table !== "trip_items") return r;
  const i = r as Item;
  return { ...i, start_time: hm(i.start_time), end_time: hm(i.end_time) } as Rows[T];
}
interface Res<T> { data: T | null; error: { message: string; code?: string } | null }
class DbError extends Error { constructor(m: string, public code?: string) { super(m); } }
function must<T>(r: Res<T>): T {
  if (r.error) throw new DbError(r.error.message, r.error.code);
  return r.data as T;
}

export function supabaseBackend(sb: SupabaseClient, share: Backend["shareInvite"], afterDelete: () => void): Backend {
  const uid = async () => (await sb.auth.getSession()).data.session?.user.id ?? "";
  /** 1回に返る件数には上限があるので、続きがなくなるまで読む */
  async function all<T>(table: string, cols: string, order: string[], live = false): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 1000) {
      let q = sb.from(table).select(cols);
      if (live) q = q.is("deleted_at", null);
      for (const o of order) q = q.order(o);
      const rows = must((await q.range(from, from + 999)) as unknown as Res<T[]>);
      out.push(...rows);
      if (rows.length < 1000) return out;
    }
  }
  const b: Backend = {
    async loadAll() {
      const [teams, trips, members, profiles, items, expenses, visits, went, invites] = await Promise.all([
        all<Team>("teams", "id,name,created_at", ["created_at", "id"]),
        all<Trip>("trips", COLS.trips, ["id"]),
        all<Member>("team_members", "team_id,user_id,joined_at", ["team_id", "user_id"]),
        all<Profile>("profiles", "user_id,display_name,is_admin", ["user_id"]),
        all<Item>("trip_items", COLS.trip_items, ["id"], true),
        all<Expense>("expenses", COLS.expenses, ["id"], true),
        all<Visit>("map_visits", "pref,count", ["pref"]),
        all<Went>("map_trips", "trip_id,went", ["trip_id"]),
        all<Invite>("invites", "token,team_id,label,expires_at,used_by,used_at", ["created_at", "token"]),
      ]);
      return { teams, trips, members, profiles, items: items.map((i) => shape("trip_items", i)), expenses, visits, went, invites };
    },
    async insert(table, row) {
      const r = (await sb.from(table).insert(row as never).select(COLS[table]).maybeSingle()) as unknown as Res<Rows[typeof table]>;
      if (r.error?.code === "23505") { // 前の送信が届いていた
        const cur = await b.fetchOne(table, row.id);
        if (cur) return cur;
      }
      return shape(table, must(r));
    },
    async update(table, id, patch, expected) {
      const q = sb.from(table).update(patch as never).eq("id", id).eq("updated_at", expected).select(COLS[table]).maybeSingle();
      const row = must((await q) as unknown as Res<Rows[typeof table]>);
      return row ? shape(table, row) : null;
    },
    async fetchOne(table, id) {
      const row = must((await sb.from(table).select(COLS[table]).eq("id", id).maybeSingle()) as unknown as Res<Rows[typeof table]>);
      return row ? shape(table, row) : null;
    },
    async createTrip(t) {
      must(await sb.rpc("create_trip", { p_id: t.id, p_team: t.team_id, p_title: t.title, p_destination: t.destination, p_start: t.start_date, p_end: t.end_date }));
    },
    async deleteTrip(id) { must(await sb.from("trips").delete().eq("id", id)); },
    async createTeam(id, name) { must(await sb.rpc("create_team", { p_id: id, p_name: name })); },
    async renameTeam(id, name) { must(await sb.from("teams").update({ name }).eq("id", id)); },
    async deleteTeam(id) { must(await sb.from("teams").delete().eq("id", id)); },
    async createInvite(team, label) { return must(await sb.rpc("create_invite", { p_team: team, p_label: label })) as string; },
    async renameInvite(token, label) { must(await sb.from("invites").update({ label }).eq("token", token)); },
    async deleteInvite(token) { must(await sb.from("invites").delete().eq("token", token)); },
    async removeMember(team, user) { must(await sb.rpc("remove_team_member", { p_team: team, p_user: user })); },
    async setVisit(pref, count) { must(await sb.from("map_visits").upsert({ user_id: await uid(), pref, count })); },
    async setWent(trip_id, went) { must(await sb.from("map_trips").upsert({ user_id: await uid(), trip_id, went })); },
    async setName(name) { must(await sb.from("profiles").update({ display_name: name }).eq("user_id", await uid())); },
    async listAllMembers() { return must(await sb.rpc("admin_list_members")) as AdminProfile[]; },
    async setBlocked(user, blocked) { must(await sb.rpc("set_member_blocked", { p_user: user, p_blocked: blocked })); },
    async deleteAccount() { must(await sb.rpc("delete_own_account")); afterDelete(); },
    shareInvite: share,
  };
  return b;
}
