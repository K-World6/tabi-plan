-- 移動の予定に、乗り物を選べるようにする(選ばなければ空)。権限は予定のほかの項目と同じ
alter table public.trip_items add column ride text
  check (ride in ('shinkansen', 'train', 'bus', 'plane', 'car', 'bike', 'ship'));
grant insert (ride), update (ride) on public.trip_items to authenticated;

-- 予定の種類に「温泉」を足す
alter table public.trip_items drop constraint trip_items_kind_check;
alter table public.trip_items add constraint trip_items_kind_check
  check (kind in ('move', 'stay', 'spot', 'onsen', 'meal', 'todo', 'other'));
