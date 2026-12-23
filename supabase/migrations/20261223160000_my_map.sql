-- マップを個人用にする。どちらの表も、本人だけが読み書きできる(同じチームの人にも管理者にも返さない)

create table public.map_visits (            -- このアプリを使う前に行った回数
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pref smallint not null check (pref between 1 and 47),   -- 都道府県の番号(1=北海道 … 47=沖縄)
  count smallint not null check (count between 0 and 999),
  primary key (user_id, pref)
);
create table public.map_trips (             -- チームの旅行を、自分のマップに数えるか
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  trip_id uuid not null references public.trips(id) on delete cascade,
  went boolean not null,
  primary key (user_id, trip_id)
);
create index map_trips_trip_idx on public.map_trips (trip_id);

alter table public.map_visits enable row level security;
alter table public.map_trips  enable row level security;
create policy map_visits_own on public.map_visits for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved()))
  with check (user_id = (select auth.uid()) and (select public.is_approved()));
create policy map_trips_own on public.map_trips for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_approved()))
  with check (user_id = (select auth.uid()) and public.is_trip_member(trip_id));

revoke all on public.map_visits, public.map_trips from anon, authenticated;
grant all on public.map_visits, public.map_trips to service_role;
grant select, insert, update on public.map_visits, public.map_trips to authenticated;
