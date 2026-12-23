-- 費用を、行程の予定と結びつける(予定から入れた費用だけに入る)。同じ旅行の予定だけを指せる
alter table public.trip_items add constraint trip_items_trip_id_key unique (trip_id, id);
alter table public.expenses add column item_id uuid;
alter table public.expenses add constraint expenses_item_fkey
  foreign key (trip_id, item_id) references public.trip_items (trip_id, id) on delete set null (item_id);
create index expenses_item_idx on public.expenses (trip_id, item_id);
grant insert (item_id) on public.expenses to authenticated;   -- 結びつけるのは作る時だけ。後から付け替えはできない
