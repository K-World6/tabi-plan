-- 旅行計画アプリのデータベース。新しい Supabase プロジェクトで1回だけ実行する
-- ========== 1. 表 ==========
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),  -- LINEの表示名
  approved boolean not null default false,   -- 招待リンクを開くと true
  blocked  boolean not null default false,   -- 管理者が停止した人。招待を開き直しても戻れない
  is_admin boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.line_links (             -- Edge Function だけが使う
  line_sub text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  destination text not null default '' check (char_length(destination) <= 80),
  start_date date,                           -- 日程未定の旅行も作れるよう空を許す
  end_date date,
  note text not null default '' check (char_length(note) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create table public.trip_members (           -- 1人が複数の旅行に入れる
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index trip_members_user_idx on public.trip_members (user_id);
create table public.invites (                -- 1本1人・期限つき
  token text primary key default replace(gen_random_uuid()::text, '-', ''),
  trip_id uuid not null references public.trips(id) on delete cascade,
  label text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz
);
create table public.trip_items (             -- 予定1件＝1行（別々の予定を同時に直しても消し合わない）
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  kind text not null check (kind in ('move','stay','spot','meal','todo','other')),
  day date,                                  -- 空＝「行きたい場所」など日付未定の候補
  start_time time,
  end_time time,
  title text not null default '' check (char_length(title) <= 120),
  place text not null default '',
  url text not null default '',
  note text not null default '',
  done boolean not null default false,
  sort double precision not null default 0,       -- 間の値を入れれば1件の更新で並べ替えられる
  check (char_length(place) <= 200 and char_length(url) <= 1000 and char_length(note) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz                     -- 削除印。行は消さず、古い端末からの復活を防ぐ
);
create index trip_items_trip_idx on public.trip_items (trip_id, day, sort);
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  category text not null default 'other' check (category in ('move','stay','meal','spot','other')),
  title text not null default '' check (char_length(title) <= 120),
  amount int not null check (amount between 0 and 99999999),   -- 円
  paid_on date,
  paid_by uuid references auth.users(id) on delete set null,
  private boolean not null default false,    -- true＝自分だけに見える費用
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index expenses_trip_idx on public.expenses (trip_id);

alter table public.profiles     enable row level security;
alter table public.line_links   enable row level security;
alter table public.trips        enable row level security;
alter table public.trip_members enable row level security;
alter table public.invites      enable row level security;
alter table public.trip_items   enable row level security;
alter table public.expenses     enable row level security;

-- ========== 2. 判定用の関数 ==========
create function public.is_approved() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select approved and not blocked from public.profiles where user_id = (select auth.uid())), false) $$;
create function public.is_admin() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select is_admin and approved and not blocked from public.profiles where user_id = (select auth.uid())), false) $$;
create function public.is_trip_member(t uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_approved() and exists (select 1 from public.trip_members where trip_id = t and user_id = (select auth.uid())) $$;
create function public.is_trip_owner(t uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_approved() and exists (select 1 from public.trip_members where trip_id = t and user_id = (select auth.uid()) and role = 'owner') $$;
-- 同じ旅行に入っている人か（名前の表示に使う）
create function public.shares_trip(uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_approved() and exists (
    select 1 from public.trip_members a join public.trip_members b using (trip_id)
    where a.user_id = (select auth.uid()) and b.user_id = uid) $$;

-- ========== 3. 行ごとの権限（RLS） ==========
create policy profiles_read on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or public.shares_trip(user_id));
create policy profiles_upd on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy trips_read on public.trips for select to authenticated using (public.is_trip_member(id));
create policy trips_upd on public.trips for update to authenticated
  using (public.is_trip_member(id)) with check (public.is_trip_member(id));
create policy trips_del on public.trips for delete to authenticated using (public.is_trip_owner(id));
create policy members_read on public.trip_members for select to authenticated using (public.is_trip_member(trip_id));
create policy invites_read on public.invites for select to authenticated using (public.is_trip_owner(trip_id));
create policy invites_del  on public.invites for delete to authenticated using (public.is_trip_owner(trip_id));
create policy items_read on public.trip_items for select to authenticated using (public.is_trip_member(trip_id));
create policy items_ins on public.trip_items for insert to authenticated with check (public.is_trip_member(trip_id));
create policy items_upd on public.trip_items for update to authenticated
  using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy exp_read on public.expenses for select to authenticated
  using (public.is_trip_member(trip_id) and (not private or created_by = (select auth.uid())));
create policy exp_ins on public.expenses for insert to authenticated
  with check (public.is_trip_member(trip_id));
create policy exp_upd on public.expenses for update to authenticated
  using (public.is_trip_member(trip_id) and (not private or created_by = (select auth.uid())))
  with check (public.is_trip_member(trip_id) and (not private or created_by = (select auth.uid())));
-- line_links はポリシーなし＝ページからは読めない・書けない

-- ========== 4. 表への権限（必要な分だけ明示する） ==========
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant select on public.trips to anon;        -- 毎日の問い合わせ（keep-alive）用。RLSで常に空が返る
grant select (user_id, display_name, approved, blocked, is_admin) on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant select, delete on public.trips, public.invites to authenticated;
grant update (title, destination, start_date, end_date, note) on public.trips to authenticated;
grant select on public.trip_members, public.trip_items, public.expenses to authenticated;
grant insert (id, trip_id, kind, day, start_time, end_time, title, place, url, note, done, sort) on public.trip_items to authenticated;
grant update (kind, day, start_time, end_time, title, place, url, note, done, sort, deleted_at) on public.trip_items to authenticated;
grant insert (id, trip_id, category, title, amount, paid_on, paid_by, private) on public.expenses to authenticated;
grant update (category, title, amount, paid_on, paid_by, private, deleted_at) on public.expenses to authenticated;

-- ========== 5. 作成者・更新者・時刻はサーバーが付ける ==========
create function public.stamp_row() returns trigger
language plpgsql security definer set search_path to 'public' as $$ begin
  -- アカウント削除の連鎖で作成者が空になる時は、そのまま通す
  if pg_trigger_depth() > 1 or (select auth.uid()) is null then return new; end if;
  if tg_op = 'INSERT' then new.created_by := (select auth.uid()); new.created_at := now(); end if;
  new.updated_by := (select auth.uid()); new.updated_at := clock_timestamp();
  return new;
end $$;
create function public.stamp_trip() returns trigger
language plpgsql security definer set search_path to 'public' as $$ begin
  if pg_trigger_depth() > 1 or (select auth.uid()) is null then return new; end if;
  new.updated_at := clock_timestamp(); return new;
end $$;
-- 支払った人は、その旅行のメンバーに限る。変えた時だけ調べる(支払った人が後で抜けても、費用の修正はできる)
create function public.check_payer() returns trigger
language plpgsql security definer set search_path to 'public' as $$ begin
  if pg_trigger_depth() > 1 or (select auth.uid()) is null or new.paid_by is null then return new; end if;
  if tg_op = 'UPDATE' then if new.paid_by is not distinct from old.paid_by then return new; end if; end if;
  if not exists (select 1 from public.trip_members where trip_id = new.trip_id and user_id = new.paid_by) then
    raise exception 'payer is not a member';
  end if;
  return new;
end $$;
create trigger trips_stamp      before update on public.trips for each row execute function public.stamp_trip();
create trigger expenses_payer   before insert or update on public.expenses for each row execute function public.check_payer();
create trigger trip_items_stamp before insert or update on public.trip_items for each row execute function public.stamp_row();
create trigger expenses_stamp   before insert or update on public.expenses   for each row execute function public.stamp_row();

-- ========== 6. 登録・旅行・招待・管理の関数 ==========
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path to 'public' as $$ begin
  insert into public.profiles (user_id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'line_name',''), 40)) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- IDはページ側で作って送る。通信が切れて送り直しても、同じ旅行が2つにならない
create function public.create_trip(p_id uuid, p_title text, p_destination text default '', p_start date default null, p_end date default null) returns uuid
language plpgsql security definer set search_path to 'public' as $$ begin
  if not public.is_approved() then raise exception 'forbidden'; end if;
  if exists (select 1 from public.trips where id = p_id) then
    if public.is_trip_member(p_id) then return p_id; end if;
    raise exception 'forbidden';
  end if;
  insert into public.trips (id, title, destination, start_date, end_date, created_by)
    values (p_id, p_title, coalesce(p_destination, ''), p_start, p_end, (select auth.uid()));
  insert into public.trip_members (trip_id, user_id, role) values (p_id, (select auth.uid()), 'owner');
  return p_id;
end $$;

create function public.create_invite(p_trip uuid, p_label text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare t text; begin
  if not public.is_trip_owner(p_trip) then raise exception 'forbidden'; end if;
  insert into public.invites (trip_id, label, created_by) values (p_trip, left(coalesce(p_label,''),40), (select auth.uid())) returning token into t;
  return t;
end $$;

-- 招待リンクを開いた人を承認して旅行に入れる。戻り値は旅行のID（無効・使用済み・期限切れ・停止中は null）
create function public.redeem_invite(p_token text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := (select auth.uid()); t uuid; begin
  if u is null or (select blocked from public.profiles where user_id = u) then return null; end if;
  -- すでにメンバーの人が開いても、招待を消費しない
  select i.trip_id into t from public.invites i join public.trip_members m on m.trip_id = i.trip_id and m.user_id = u where i.token = p_token;
  if t is not null then return t; end if;
  update public.invites set used_by = u, used_at = now()
    where token = p_token and used_at is null and expires_at > now() returning trip_id into t;
  if t is null then return null; end if;
  insert into public.profiles (user_id, approved) values (u, true) on conflict (user_id) do update set approved = true;
  insert into public.trip_members (trip_id, user_id) values (t, u) on conflict do nothing;
  return t;
end $$;

create function public.remove_trip_member(p_trip uuid, p_user uuid) returns void
language plpgsql security definer set search_path to 'public' as $$ begin
  if not (public.is_trip_owner(p_trip) or (p_user = (select auth.uid()) and public.is_trip_member(p_trip))) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.trip_members where trip_id = p_trip and user_id = p_user and role = 'owner') then raise exception 'owner cannot be removed'; end if;
  delete from public.trip_members where trip_id = p_trip and user_id = p_user;
end $$;

create function public.admin_list_members()
returns table(user_id uuid, display_name text, approved boolean, blocked boolean, is_admin boolean)
language plpgsql stable security definer set search_path to 'public' as $$ begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query select p.user_id, p.display_name, p.approved, p.blocked, p.is_admin from public.profiles p limit 1000;
end $$;
create function public.set_member_blocked(p_user uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path to 'public' as $$ begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_user = (select auth.uid()) then raise exception 'cannot change yourself'; end if;
  update public.profiles set blocked = p_blocked, updated_at = now() where user_id = p_user;
end $$;

-- 自分のアカウントを消す。自分が作った旅行は残りのメンバーに引き継ぎ、誰もいなければ旅行ごと消す
create function public.delete_own_account() returns void
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := (select auth.uid()); r record; begin
  if u is null then return; end if;
  for r in select trip_id from public.trip_members where user_id = u and role = 'owner' loop
    update public.trip_members set role = 'owner' where trip_id = r.trip_id and user_id =
      (select user_id from public.trip_members where trip_id = r.trip_id and user_id <> u order by joined_at, user_id limit 1);
    if not found then delete from public.trips where id = r.trip_id; end if;
  end loop;
  delete from public.expenses where private and created_by = u;
  delete from auth.users where id = u;
end $$;

-- ========== 7. 関数を呼べる人を絞る（既定では未ログインでも呼べてしまう） ==========
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.is_approved(), public.is_admin(), public.is_trip_member(uuid), public.is_trip_owner(uuid),
  public.shares_trip(uuid),
  public.create_trip(uuid, text, text, date, date), public.create_invite(uuid, text), public.redeem_invite(text),
  public.remove_trip_member(uuid, uuid), public.admin_list_members(), public.set_member_blocked(uuid, boolean),
  public.delete_own_account()
to authenticated;
