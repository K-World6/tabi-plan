\set QUIET 1
create function pg_temp.act(u text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', u)::text, false) $$;
create function pg_temp.ok(label text, v boolean) returns void language plpgsql as $$ begin
  if v is not true then raise exception 'NG: %', label; end if; raise notice 'ok %', label; end $$;
-- 失敗するべき文を実行し、失敗したら true
create function pg_temp.denied(q text) returns boolean language plpgsql as $$ begin
  execute q; return false; exception when others then return true; end $$;
create function pg_temp.hits(q text) returns int language plpgsql as $$ declare n int; begin
  execute q; get diagnostics n = row_count; return n; end $$;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','a@x','{"line_name":"A"}'),('00000000-0000-0000-0000-00000000000b','b@x','{"line_name":"B"}'),
 ('00000000-0000-0000-0000-00000000000c','c@x','{"line_name":"C"}'),('00000000-0000-0000-0000-00000000000d','d@x','{}');
update public.profiles set approved=true, is_admin=true where display_name='A';
\set a '\'00000000-0000-0000-0000-00000000000a\''
\set b '\'00000000-0000-0000-0000-00000000000b\''
\set c '\'00000000-0000-0000-0000-00000000000c\''
\set t1 '\'10000000-0000-0000-0000-000000000001\''
\set t2 '\'10000000-0000-0000-0000-000000000002\''
set role authenticated;
select pg_temp.act(:b);
select pg_temp.ok('招待前は旅行を作れない', pg_temp.denied($$select public.create_trip(gen_random_uuid(),'x')$$));
select pg_temp.ok('承認を自分で書き換えられない', pg_temp.denied($$update public.profiles set approved=true$$));
select pg_temp.act(:a);
select public.create_trip(:t1,'金沢','石川','2027-01-09','2027-01-11'); select public.create_trip(:t1,'金沢');
select public.create_trip(:t2,'秘密の旅行');
select pg_temp.ok('作り直しで2つにならない', (select count(*) from public.trips)=2);
select public.create_invite(:t1,'Bさん') as inv \gset
select public.create_invite(:t1,'Cさん') as inv2 \gset
select pg_temp.act(:b);
select pg_temp.ok('招待されていない人には見えない', (select count(*) from public.trips)=0 and (select count(*) from public.invites)=0);
select pg_temp.ok('招待で入れる', public.redeem_invite(:'inv')=:t1::uuid);
select pg_temp.ok('入った後は同じリンクで開ける', public.redeem_invite(:'inv')=:t1::uuid);
select pg_temp.act(:c);
select pg_temp.ok('使用済みの招待は使えない', public.redeem_invite(:'inv') is null);
select pg_temp.act(:b);
select pg_temp.ok('招待された旅行だけ見える', (select array_agg(title) from public.trips)=array['金沢']);
select pg_temp.ok('相手の名前が見える', (select count(*) from public.profiles)=2);
insert into public.trip_items(id,trip_id,kind,title) values('20000000-0000-0000-0000-000000000001',:t1,'spot','B予定');
select pg_temp.ok('他の旅行には書けない', pg_temp.denied($$insert into public.trip_items(trip_id,kind) values('10000000-0000-0000-0000-000000000002','spot')$$));
select pg_temp.ok('メンバーは旅行を直せる', pg_temp.hits($$update public.trips set note='メモ'$$)=1);
select pg_temp.ok('メンバーは旅行を消せない', pg_temp.hits($$delete from public.trips$$)=0);
select pg_temp.ok('メンバーは招待できない', pg_temp.denied($$select public.create_invite('10000000-0000-0000-0000-000000000001','x')$$));
insert into public.expenses(trip_id,title,amount,paid_by) values(:t1,'共有',100,:a);
insert into public.expenses(trip_id,title,amount,paid_by,private) values(:t1,'Bだけ',200,:b,true);
select pg_temp.ok('支払った人はメンバーに限る', pg_temp.denied($$insert into public.expenses(trip_id,amount,paid_by) values('10000000-0000-0000-0000-000000000001',1,'00000000-0000-0000-0000-00000000000c')$$));
select pg_temp.act(:a);
select pg_temp.ok('自分だけの費用は他の人に返らない', (select array_agg(title) from public.expenses)=array['共有']);
select pg_temp.ok('他の人の費用を自分だけにできない', pg_temp.denied($$update public.expenses set private=true$$));
select updated_at as u1 from public.trip_items \gset
select pg_temp.ok('作成者と更新者はサーバーが付ける', (select created_by from public.trip_items)=:b::uuid);
update public.trip_items set title='A修正';
select pg_temp.ok('他の人の予定を直せる', (select title='A修正' and updated_by=:a::uuid and created_by=:b::uuid from public.trip_items));
select pg_temp.act(:b);
select pg_temp.ok('古い内容からの上書きは0件', pg_temp.hits(format($$update public.trip_items set title='B上書き' where updated_at=%L$$, :'u1'))=0);
select pg_temp.ok('旅行IDは変えられない', pg_temp.denied($$update public.trip_items set trip_id='10000000-0000-0000-0000-000000000002'$$));
select pg_temp.ok('行の完全削除はできない', pg_temp.denied($$delete from public.trip_items$$));
select pg_temp.ok('LINEとの対応は読めない', pg_temp.denied($$select * from public.line_links$$));
select pg_temp.ok('管理者以外は一覧を見られない', pg_temp.denied($$select * from public.admin_list_members()$$));
select pg_temp.act(:a);
select pg_temp.ok('作成者は外せない', pg_temp.denied($$select public.remove_trip_member('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a')$$));
select public.remove_trip_member(:t1,:b);
select pg_temp.ok('支払った人が抜けても費用は残り直せる', pg_temp.hits($$update public.expenses set amount=150$$)=1);
select pg_temp.act(:b);
select pg_temp.ok('外された人には見えない', (select count(*) from public.trips)=0 and (select count(*) from public.trip_items)=0);
select pg_temp.act(:a); select public.set_member_blocked(:c,true); select pg_temp.act(:c);
select pg_temp.ok('停止された人は招待でも戻れない', public.redeem_invite(:'inv2') is null);
select pg_temp.act(:a); select public.set_member_blocked(:c,false); select pg_temp.act(:c); select public.redeem_invite(:'inv2');
reset role; update public.invites set expires_at=now()-interval '1 day', used_at=null, used_by=null; set role authenticated;
select pg_temp.act('00000000-0000-0000-0000-00000000000d');
select pg_temp.ok('期限切れの招待は使えない', public.redeem_invite(:'inv2') is null);
select pg_temp.act(:a); select public.delete_own_account(); select pg_temp.act(:c);
select pg_temp.ok('作成者の退会で引き継がれる', (select role from public.trip_members)='owner');
select pg_temp.ok('退会しても予定は残る', (select count(*) from public.trip_items)=1);
reset role;
select pg_temp.ok('1人だけの旅行は退会で消える', (select count(*) from public.trips)=1);
set role anon;
select pg_temp.ok('未ログインでは空', (select count(*) from public.trips)=0);
select pg_temp.ok('未ログインでは予定を読めない', pg_temp.denied($$select * from public.trip_items$$));
select pg_temp.ok('未ログインでは関数を呼べない', pg_temp.denied($$select public.redeem_invite('x')$$));
