-- 予定に、長い文を書く「メモ」を足す。これまでの note は「一言コメント」として使う
alter table public.trip_items add column memo text not null default '' check (char_length(memo) <= 10000);
grant insert (memo), update (memo) on public.trip_items to authenticated;
-- 何行もあるか、100文字を超える文は、全文を新しいメモへ写し、一言コメントには1行目を残す
update public.trip_items set memo = note, note = left(split_part(note, E'\n', 1), 100)
  where note like E'%\n%' or char_length(note) > 100;
