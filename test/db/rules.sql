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
\set fam '\'30000000-0000-0000-0000-000000000001\''
\set fri '\'30000000-0000-0000-0000-000000000002\''
\set t1 '\'10000000-0000-0000-0000-000000000001\''
\set t2 '\'10000000-0000-0000-0000-000000000002\''
set role authenticated;
select pg_temp.act(:b);
select pg_temp.ok('招待前は旅行を作れない', pg_temp.denied($$select public.create_trip(gen_random_uuid(),'30000000-0000-0000-0000-000000000001','x')$$));
select pg_temp.ok('承認を自分で書き換えられない', pg_temp.denied($$update public.profiles set approved=true$$));
select pg_temp.act(:a);
select public.create_team(:fam,' 家族 '); select public.create_team(:fam,'家族'); select public.create_team(:fri,'友人');
select pg_temp.ok('チームを作ると管理者が入る', (select count(*) from public.team_members where user_id=:a)=2 and (select count(*) from public.teams)=2);
select public.create_trip(:t1,:fam,'金沢','石川','2027-01-09','2027-01-11'); select public.create_trip(:t1,:fam,'金沢');
select public.create_trip(:t2,:fri,'友人の旅行');
select pg_temp.ok('作り直しで2つにならない', (select count(*) from public.trips)=2);
select public.create_invite(:fam) as inv \gset
select public.create_invite(:fri,' 友だち ') as inv2 \gset
select pg_temp.ok('招待に名前をつけ、直せる', (select label from public.invites where token=:'inv2')='友だち' and pg_temp.hits($$update public.invites set label='けん' where label='友だち'$$)=1);
select pg_temp.ok('招待の期限は書き換えられない', pg_temp.denied($$update public.invites set expires_at=now()+interval '1 year'$$));
select pg_temp.act(:b);
select pg_temp.ok('招待されていない人には見えない', (select count(*) from public.trips)=0 and (select count(*) from public.invites)=0 and pg_temp.hits($$update public.invites set label='x'$$)=0 and (select count(*) from public.teams)=0 and (select count(*) from public.team_members)=0);
select pg_temp.ok('招待で入れる', public.redeem_invite(:'inv')=:fam::uuid);
select pg_temp.ok('入った後は同じリンクで開ける', public.redeem_invite(:'inv')=:fam::uuid);
select pg_temp.act(:c);
select pg_temp.ok('使用済みの招待は使えない', public.redeem_invite(:'inv') is null);
select pg_temp.ok('友人のチームに入れる', public.redeem_invite(:'inv2')=:fri::uuid);
select pg_temp.act(:b);
select pg_temp.ok('自分のチームの旅行だけ見える', (select array_agg(title) from public.trips)=array['金沢'] and (select array_agg(name) from public.teams)=array['家族']);
select pg_temp.ok('同じチームの人だけ名前が見える', (select array_agg(display_name order by display_name) from public.profiles)=array['A','B']);
insert into public.trip_items(id,trip_id,kind,title) values('20000000-0000-0000-0000-000000000001',:t1,'spot','B予定');
select pg_temp.ok('乗り物を選べて、決めた種類だけが入る', pg_temp.hits($$update public.trip_items set ride='ship'$$)=1 and pg_temp.denied($$update public.trip_items set ride='rocket'$$) and pg_temp.hits($$update public.trip_items set ride=null$$)=1);
select pg_temp.ok('長いメモを書けて、1万文字までに限る', pg_temp.hits($$update public.trip_items set memo=repeat('あ',10000)$$)=1 and pg_temp.denied($$update public.trip_items set memo=repeat('あ',10001)$$) and pg_temp.hits($$update public.trip_items set memo=''$$)=1);
select pg_temp.ok('種類に温泉を選べて、知らない種類は入らない', pg_temp.hits($$update public.trip_items set kind='onsen'$$)=1 and pg_temp.denied($$update public.trip_items set kind='zoo'$$) and pg_temp.hits($$update public.trip_items set kind='spot'$$)=1);
select pg_temp.ok('ほかのチームの旅行には書けない', pg_temp.denied($$insert into public.trip_items(trip_id,kind) values('10000000-0000-0000-0000-000000000002','spot')$$));
select pg_temp.ok('ほかのチームには旅行を作れない', pg_temp.denied($$select public.create_trip(gen_random_uuid(),'30000000-0000-0000-0000-000000000002','x')$$));
select pg_temp.ok('メンバーは旅行を直せる', pg_temp.hits($$update public.trips set note='メモ'$$)=1);
select pg_temp.ok('ほかの人が作った旅行は消せない', pg_temp.hits($$delete from public.trips$$)=0);
select pg_temp.ok('メンバーは招待できない', pg_temp.denied($$select public.create_invite('30000000-0000-0000-0000-000000000001')$$));
select pg_temp.ok('メンバーはチームを作れない', pg_temp.denied($$select public.create_team(gen_random_uuid(),'x')$$));
select pg_temp.ok('メンバーはチームを変えられない', pg_temp.hits($$update public.teams set name='x'$$)=0 and pg_temp.hits($$delete from public.teams$$)=0);
select pg_temp.ok('自分でチームに入れない', pg_temp.denied($$insert into public.team_members(team_id,user_id) values('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000b')$$));
select pg_temp.ok('メンバーはほかの人を外せない', pg_temp.denied($$select public.remove_team_member('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a')$$));
insert into public.expenses(trip_id,title,amount,paid_by) values(:t1,'共有',100,:a);
insert into public.expenses(trip_id,title,amount,paid_by,private) values(:t1,'Bだけ',200,:b,true);
insert into public.expenses(id,trip_id,item_id,title,amount,paid_by) values('40000000-0000-0000-0000-000000000001',:t1,'20000000-0000-0000-0000-000000000001','予定から',300,:b);
select pg_temp.ok('予定と結びついた費用は、付け替えられない', pg_temp.denied($$update public.expenses set item_id=null$$));
select pg_temp.ok('ない予定には結びつけられない', pg_temp.denied($$insert into public.expenses(trip_id,item_id,amount) values('10000000-0000-0000-0000-000000000001',gen_random_uuid(),1)$$));
reset role;
insert into public.trip_items(id,trip_id,kind) values('20000000-0000-0000-0000-000000000009',:t2,'spot');
select pg_temp.ok('ほかの旅行の予定には結びつけられない', pg_temp.denied($$insert into public.expenses(trip_id,item_id,amount) values('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000009',1)$$));
delete from public.trip_items where id='20000000-0000-0000-0000-000000000009'; 
set role authenticated;
select pg_temp.ok('支払った人はチームの人に限る', pg_temp.denied($$insert into public.expenses(trip_id,amount,paid_by) values('10000000-0000-0000-0000-000000000001',1,'00000000-0000-0000-0000-00000000000c')$$));
reset role; delete from public.expenses where item_id is not null; set role authenticated;
select public.create_trip('10000000-0000-0000-0000-000000000003',:fam,'Bが作った旅行');
select pg_temp.ok('入っていないチームへは移せない', pg_temp.denied($$update public.trips set team_id='30000000-0000-0000-0000-000000000002' where title='Bが作った旅行'$$));
select pg_temp.ok('自分が作った旅行は消せる', pg_temp.hits($$delete from public.trips where title='Bが作った旅行'$$)=1);
select pg_temp.act(:a);
select pg_temp.ok('自分だけの費用は管理者にも返らない', (select array_agg(title) from public.expenses)=array['共有']);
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
-- 両方のチームに入っていても、ほかの人の旅行は移せない
reset role; insert into public.team_members(team_id,user_id) values(:fri,:b); set role authenticated;
select pg_temp.ok('ほかの人が作った旅行は移せない', pg_temp.denied($$update public.trips set team_id='30000000-0000-0000-0000-000000000002' where title='金沢'$$));
select pg_temp.act(:a);
update public.trips set team_id=:fri where id=:t1; select pg_temp.act(:c);
select pg_temp.ok('管理者は旅行を移せて、移した先の人に見える', (select count(*) from public.trips)=2);
select pg_temp.act(:a); update public.trips set team_id=:fam where id=:t1; select pg_temp.act(:c);
select pg_temp.ok('戻すと見えなくなる', (select count(*) from public.trips)=1);
-- 自分のマップ
select pg_temp.act(:b);
insert into public.map_visits(pref,count) values(17,3) on conflict (user_id,pref) do update set count=excluded.count;
insert into public.map_visits(pref,count) values(17,4) on conflict (user_id,pref) do update set user_id=excluded.user_id, pref=excluded.pref, count=excluded.count;
insert into public.map_trips(trip_id,went) values(:t1,true);
select pg_temp.ok('前に行った回数を入れ直せる', (select count from public.map_visits)=4);
select pg_temp.ok('都道府県の番号と回数の範囲を守る', pg_temp.denied($$insert into public.map_visits(pref,count) values(48,1)$$) and pg_temp.denied($$insert into public.map_visits(pref,count) values(1,-1)$$));
select pg_temp.ok('ほかの人のマップには書けない', pg_temp.denied($$insert into public.map_visits(user_id,pref,count) values('00000000-0000-0000-0000-00000000000a',1,1)$$) and pg_temp.denied($$update public.map_visits set user_id='00000000-0000-0000-0000-00000000000a'$$));
select pg_temp.act(:c);
select pg_temp.ok('入っていないチームの旅行は数えられない', pg_temp.denied($$insert into public.map_trips(trip_id,went) values('10000000-0000-0000-0000-000000000001',true)$$));
select pg_temp.act(:a);
select pg_temp.ok('マップは管理者にも見えず、直せない', (select count(*) from public.map_visits)=0 and (select count(*) from public.map_trips)=0 and pg_temp.hits($$update public.map_visits set count=0$$)=0);
select pg_temp.act(:a);
select pg_temp.ok('旅行が残るチームは消せない', pg_temp.denied($$delete from public.teams$$));
select pg_temp.ok('管理者は外せない', pg_temp.denied($$select public.remove_team_member('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a')$$));
select pg_temp.ok('ほかに利用者がいる間は、最後の管理者は退会できない', pg_temp.denied($$select public.delete_own_account()$$));
select public.remove_team_member(:fam,:b); select public.remove_team_member(:fri,:b);
select pg_temp.ok('支払った人が抜けても費用は残り直せる', pg_temp.hits($$update public.expenses set amount=150$$)=1);
select pg_temp.act(:b);
select pg_temp.ok('外された人には見えない', (select count(*) from public.trips)=0 and (select count(*) from public.trip_items)=0 and (select count(*) from public.expenses)=0);
select pg_temp.act(:c); select public.remove_team_member(:fri,:c);
select pg_temp.ok('自分でチームから抜けられる', (select count(*) from public.trips)=0);
select pg_temp.act(:a); select public.create_invite(:fri) as inv3 \gset
select public.set_member_blocked(:c,true); select pg_temp.act(:c);
select pg_temp.ok('停止された人は招待でも戻れない', public.redeem_invite(:'inv3') is null);
reset role; update public.invites set expires_at=now()-interval '1 day' where token=:'inv3'; set role authenticated;
select pg_temp.act('00000000-0000-0000-0000-00000000000d');
select pg_temp.ok('期限切れの招待は使えない', public.redeem_invite(:'inv3') is null);
reset role; update public.profiles set approved=true, is_admin=true where user_id='00000000-0000-0000-0000-00000000000d'; set role authenticated;
select pg_temp.ok('新しい管理者は、前からあるチーム全部に入る', (select count(*) from public.team_members where user_id='00000000-0000-0000-0000-00000000000d')=2);
select pg_temp.act(:a); select public.delete_own_account(); select pg_temp.act('00000000-0000-0000-0000-00000000000d');
select pg_temp.ok('退会しても旅行と予定は残る', (select count(*) from public.trips)=2 and (select count(*) from public.trip_items)=1);
reset role; delete from auth.users where id in (:b,:c); set role authenticated;
select public.delete_own_account();
reset role;
select pg_temp.ok('最後の1人が退会すると全部消える', (select count(*) from public.trips)=0 and (select count(*) from public.teams)=0);
set role anon;
select pg_temp.ok('未ログインでは空', (select count(*) from public.trips)=0);
select pg_temp.ok('未ログインでは予定とチームを読めない', pg_temp.denied($$select * from public.trip_items$$) and pg_temp.denied($$select * from public.teams$$) and pg_temp.denied($$select * from public.map_visits$$));
select pg_temp.ok('未ログインでは関数を呼べない', pg_temp.denied($$select public.redeem_invite('x')$$));
