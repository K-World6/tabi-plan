-- 移動の予定に、乗り物を選べるようにする(選ばなければ空)。権限は予定のほかの項目と同じ
alter table public.trip_items add column ride text
  check (ride in ('shinkansen', 'train', 'bus', 'plane', 'car', 'bike', 'ship'));
grant insert (ride), update (ride) on public.trip_items to authenticated;
