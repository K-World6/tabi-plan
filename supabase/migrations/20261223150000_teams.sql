-- チーム(家族、友人など)を追加する。旅行はどれかのチームに属し、そのチームのメンバーが見て直せる
-- チームを作る、招待する、メンバーを外すのは管理者。管理者は、後から作るチームも含めて全部のチームに入る

-- ========== 1. 表 ==========
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 20),
  created_at timestamptz not null default now()
);
create table public.team_members (           -- 1人が複数のチームに入れる
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index team_members_user_idx on public.team_members (user_id);
alter table public.teams        enable row level security;
alter table public.team_members enable row level security;
alter table public.trips   add column team_id uuid references public.teams(id);   -- 旅行が残るチームは消せない
alter table public.invites add column team_id uuid references public.teams(id) on delete cascade;
create index trips_team_idx on public.trips (team_id);

-- ========== 2. 今ある旅行を移す(同じ顔ぶれの旅行を1つのチームにまとめる) ==========
do $$ declare r record; t uuid; n int := 0; begin
  for r in select people, array_agg(trip_id) as trips from (
      select tr.id as trip_id, array(select m.user_id from public.trip_members m where m.trip_id = tr.id order by m.user_id) as people from public.trips tr) x
    group by people order by min((select created_at from public.trips where id = x.trip_id)) loop
    n := n + 1;
    insert into public.teams (name) values ('最初のチーム' || case when n > 1 then n::text else '' end) returning id into t;
    insert into public.team_members (team_id, user_id) select t, unnest(r.people);
    update public.trips set team_id = t where id = any (r.trips);
  end loop;
end $$;
insert into public.team_members (team_id, user_id)
  select t.id, p.user_id from public.teams t cross join public.profiles p where p.is_admin on conflict do nothing;
update public.invites i set team_id = (select team_id from public.trips where id = i.trip_id);
alter table public.trips   alter column team_id set not null;
alter table public.invites alter column team_id set not null;

-- ========== 3. 判定用の関数 ==========
create function public.is_team_member(t uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_approved() and exists (select 1 from public.team_members where team_id = t and user_id = (select auth.uid())) $$;
create function public.shares_team(uid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_approved() and exists (
    select 1 from public.team_members a join public.team_members b using (team_id)
    where a.user_id = (select auth.uid()) and b.user_id = uid) $$;
-- 予定と費用の権限は、この関数を通してチームで決まる。「自分だけ」の費用が本人にしか返らない決まりは変えない
create or replace function public.is_trip_member(t uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.is_approved() and exists (
    select 1 from public.trips tr join public.team_members m on m.team_id = tr.team_id
    where tr.id = t and m.user_id = (select auth.uid())) $$;

-- ========== 4. 行ごとの権限(RLS)と、表への権限 ==========
drop policy profiles_read on public.profiles;
drop policy trips_read on public.trips;
drop policy trips_upd on public.trips;
drop policy trips_del on public.trips;
drop policy invites_read on public.invites;
drop policy invites_del on public.invites;
create policy profiles_read on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or public.shares_team(user_id));
create policy trips_read on public.trips for select to authenticated using (public.is_team_member(team_id));
create policy trips_upd on public.trips for update to authenticated
  using (public.is_team_member(team_id)) with check (public.is_team_member(team_id));
create policy trips_del on public.trips for delete to authenticated       -- 旅行を消せるのは、作った人と管理者
  using (public.is_team_member(team_id) and (created_by = (select auth.uid()) or public.is_admin()));
create policy teams_read on public.teams for select to authenticated using (public.is_team_member(id));
create policy teams_upd on public.teams for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy teams_del on public.teams for delete to authenticated using (public.is_admin());
create policy team_members_read on public.team_members for select to authenticated using (public.is_team_member(team_id));
create policy invites_read on public.invites for select to authenticated using (public.is_admin());
create policy invites_del  on public.invites for delete to authenticated using (public.is_admin());

revoke all on public.teams, public.team_members from anon, authenticated;
grant all on public.teams, public.team_members to service_role;
grant select, delete on public.teams to authenticated;
grant update (name) on public.teams to authenticated;
grant select on public.team_members to authenticated;
grant update (team_id) on public.trips to authenticated;

-- ========== 5. 自動で行うこと ==========
-- 管理者を全部のチームに入れる(チームを作った時と、管理者になった時)
create function public.add_admins() returns trigger
language plpgsql security definer set search_path to 'public' as $$ begin
  if tg_table_name = 'teams' then
    insert into public.team_members (team_id, user_id) select new.id, user_id from public.profiles where is_admin on conflict do nothing;
  elsif new.is_admin then
    insert into public.team_members (team_id, user_id) select id, new.user_id from public.teams on conflict do nothing;
  end if;
  return new;
end $$;
create trigger teams_admins    after insert on public.teams for each row execute function public.add_admins();
create trigger profiles_admins after insert or update of is_admin on public.profiles for each row execute function public.add_admins();

-- 旅行を別のチームへ移せるのは、作った人と管理者
create function public.check_move() returns trigger
language plpgsql security definer set search_path to 'public' as $$ begin
  if (select auth.uid()) is not null and new.team_id is distinct from old.team_id
     and not (old.created_by is not distinct from (select auth.uid()) or public.is_admin()) then raise exception 'forbidden'; end if;
  return new;
end $$;
create trigger trips_move before update on public.trips for each row execute function public.check_move();

create or replace function public.check_payer() returns trigger
language plpgsql security definer set search_path to 'public' as $$ begin
  if pg_trigger_depth() > 1 or (select auth.uid()) is null or new.paid_by is null then return new; end if;
  if tg_op = 'UPDATE' then if new.paid_by is not distinct from old.paid_by then return new; end if; end if;
  if not exists (select 1 from public.trips tr join public.team_members m on m.team_id = tr.team_id where tr.id = new.trip_id and m.user_id = new.paid_by) then
    raise exception 'payer is not a member';
  end if;
  return new;
end $$;

-- ========== 6. チーム、旅行、招待の関数 ==========
drop function public.create_trip(uuid, text, text, date, date);
drop function public.create_invite(uuid, text);
drop function public.redeem_invite(text);
drop function public.remove_trip_member(uuid, uuid);

create function public.create_team(p_id uuid, p_name text) returns uuid
language plpgsql security definer set search_path to 'public' as $$ begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.teams (id, name) values (p_id, btrim(p_name)) on conflict (id) do nothing;
  return p_id;
end $$;

create function public.create_trip(p_id uuid, p_team uuid, p_title text, p_destination text default '', p_start date default null, p_end date default null) returns uuid
language plpgsql security definer set search_path to 'public' as $$ begin
  if not public.is_team_member(p_team) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.trips where id = p_id) then
    if public.is_trip_member(p_id) then return p_id; end if;
    raise exception 'forbidden';
  end if;
  insert into public.trips (id, team_id, title, destination, start_date, end_date, created_by)
    values (p_id, p_team, p_title, coalesce(p_destination, ''), p_start, p_end, (select auth.uid()));
  return p_id;
end $$;

create function public.create_invite(p_team uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare t text; begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  insert into public.invites (team_id, created_by) values (p_team, (select auth.uid())) returning token into t;
  return t;
end $$;

-- 招待リンクを開いた人を承認してチームに入れる。戻り値はチームのID(無効・使用済み・期限切れ・停止中は null)
create function public.redeem_invite(p_token text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := (select auth.uid()); t uuid; begin
  if u is null or (select blocked from public.profiles where user_id = u) then return null; end if;
  -- すでにメンバーの人が開いても、招待を消費しない
  select i.team_id into t from public.invites i join public.team_members m on m.team_id = i.team_id and m.user_id = u where i.token = p_token;
  if t is not null then return t; end if;
  update public.invites set used_by = u, used_at = now()
    where token = p_token and used_at is null and expires_at > now() returning team_id into t;
  if t is null then return null; end if;
  insert into public.profiles (user_id, approved) values (u, true) on conflict (user_id) do update set approved = true;
  insert into public.team_members (team_id, user_id) values (t, u) on conflict do nothing;
  return t;
end $$;

-- 管理者がメンバーを外すか、自分で抜ける。管理者は外せない
create function public.remove_team_member(p_team uuid, p_user uuid) returns void
language plpgsql security definer set search_path to 'public' as $$ begin
  if not (public.is_admin() or (p_user = (select auth.uid()) and public.is_team_member(p_team))) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.profiles where user_id = p_user and is_admin) then raise exception 'admin cannot be removed'; end if;
  delete from public.team_members where team_id = p_team and user_id = p_user;
end $$;

-- 自分のアカウントを消す。共有した旅行はチームに残る。ほかに利用者がいる間は、最後の管理者は消せない
create or replace function public.delete_own_account() returns void
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := (select auth.uid()); begin
  if u is null then return; end if;
  if public.is_admin() and not exists (select 1 from public.profiles where is_admin and approved and not blocked and user_id <> u) then
    if exists (select 1 from public.profiles where approved and user_id <> u) then raise exception 'last admin'; end if;
    delete from public.trips; delete from public.teams;   -- 利用者が自分だけなら、全部消す
  end if;
  delete from public.expenses where private and created_by = u;
  delete from auth.users where id = u;
end $$;

-- ========== 7. 使わなくなったものを消す ==========
drop function public.is_trip_owner(uuid);
drop function public.shares_trip(uuid);
drop table public.trip_members;              -- 中身は 2. でチームへ移し済み
alter table public.invites drop column trip_id;

-- ========== 8. 関数を呼べる人を絞る ==========
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.is_approved(), public.is_admin(), public.is_team_member(uuid), public.is_trip_member(uuid), public.shares_team(uuid),
  public.create_team(uuid, text), public.create_trip(uuid, uuid, text, text, date, date), public.create_invite(uuid), public.redeem_invite(text),
  public.remove_team_member(uuid, uuid), public.admin_list_members(), public.set_member_blocked(uuid, boolean), public.delete_own_account()
to authenticated;
