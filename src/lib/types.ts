export type Kind = "move" | "stay" | "spot" | "onsen" | "meal" | "todo" | "other";
export type Ride = "shinkansen" | "train" | "bus" | "plane" | "car" | "bike" | "ship";
export type Category = "move" | "stay" | "meal" | "spot" | "other";

export interface Trip {
  id: string; team_id: string; title: string; destination: string;
  start_date: string | null; end_date: string | null; note: string; created_by: string | null; updated_at: string;
}
export interface Team { id: string; name: string; created_at: string }
export interface Member { team_id: string; user_id: string; joined_at: string }
export interface Profile { user_id: string; display_name: string; is_admin: boolean }
export interface AdminProfile extends Profile { approved: boolean; blocked: boolean }
export interface Item {
  id: string; trip_id: string; kind: Kind; ride: Ride | null; // ride は移動の時だけ
  day: string | null; start_time: string | null; end_time: string | null;
  title: string; place: string; url: string; note: string; memo: string; done: boolean; sort: number;
  updated_by: string | null; updated_at: string; deleted_at: string | null;
}
export interface Expense {
  id: string; trip_id: string; item_id: string | null; // 行程の予定から入れた時の、その予定
  category: Category; title: string; amount: number; paid_on: string | null;
  paid_by: string | null; private: boolean; created_by: string | null;
  updated_by: string | null; updated_at: string; deleted_at: string | null;
}
/** 招待。管理者にだけ返る */
export interface Invite { token: string; team_id: string; label: string; expires_at: string; used_by: string | null; used_at: string | null }
/** 自分のマップ。本人にだけ返る */
export interface Visit { pref: number; count: number } // pref は 1=北海道 … 47=沖縄
export interface Went { trip_id: string; went: boolean }

export interface Rows { trips: Trip; trip_items: Item; expenses: Expense }
export type Table = keyof Rows;

export interface Snapshot { teams: Team[]; trips: Trip[]; members: Member[]; profiles: Profile[]; items: Item[]; expenses: Expense[]; visits: Visit[]; went: Went[]; invites: Invite[] }
export const EMPTY: Snapshot = { teams: [], trips: [], members: [], profiles: [], items: [], expenses: [], visits: [], went: [], invites: [] };

export interface NewTrip { id: string; team_id: string; title: string; destination: string; start_date: string | null; end_date: string | null }

/** 保存先。本番は Supabase、見本は端末のメモリ */
export interface Backend {
  loadAll(): Promise<Snapshot>;
  insert<T extends "trip_items" | "expenses">(table: T, row: Partial<Rows[T]> & { id: string }): Promise<Rows[T]>;
  /** expected の時刻から変わっていなければ更新する。変わっていれば null */
  update<T extends Table>(table: T, id: string, patch: Partial<Rows[T]>, expected: string): Promise<Rows[T] | null>;
  fetchOne<T extends Table>(table: T, id: string): Promise<Rows[T] | null>;
  createTrip(t: NewTrip): Promise<void>;
  deleteTrip(id: string): Promise<void>;
  createTeam(id: string, name: string): Promise<void>;
  renameTeam(id: string, name: string): Promise<void>;
  deleteTeam(id: string): Promise<void>;
  createInvite(teamId: string, label: string): Promise<string>;
  renameInvite(token: string, label: string): Promise<void>;
  deleteInvite(token: string): Promise<void>;
  removeMember(teamId: string, userId: string): Promise<void>;
  setVisit(pref: number, count: number): Promise<void>;
  setWent(tripId: string, went: boolean): Promise<void>;
  setName(name: string): Promise<void>;
  listAllMembers(): Promise<AdminProfile[]>;
  setBlocked(userId: string, blocked: boolean): Promise<void>;
  deleteAccount(): Promise<void>;
  shareInvite(text: string): Promise<"sent" | "opened" | "cancelled">;
}
