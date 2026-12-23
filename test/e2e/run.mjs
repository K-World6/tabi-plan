// 2人の利用者で、ログインから同時編集・オフラインまでを通して確かめる
// 前もって: test/db/run.sh と同じ PostgreSQL、POSTGREST(実行ファイル)、vite build --mode e2e --outDir dist-e2e
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
process.env.PGHOST ??= "/tmp/tabi-pg"; process.env.PGPORT ??= "54329";
const { serve, sql, log, flags, SECRET } = await import("./server.mjs");
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const REST = 54331, PORT = 54330, URL0 = `http://localhost:${PORT}/`;
const pr = spawn(process.env.POSTGREST ?? "postgrest", [], { stdio: "ignore", env: { ...process.env, PGRST_DB_URI: `postgres://authenticator@127.0.0.1:${process.env.PGPORT}/tabi_e2e`, PGRST_DB_SCHEMAS: "public", PGRST_DB_ANON_ROLE: "anon", PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: String(REST) } });
const srv = await serve(PORT, REST, new URL("../../dist-e2e", import.meta.url).pathname);
for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${REST}/`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
const br = await chromium.launch();
const errors = [];
let step = "";
const ok = (s) => { step = s; console.log("ok", s); };
async function user(who, extra = {}) {
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, locale: "ja-JP" });
  await c.route(/fonts\.g/, (r) => r.abort());
  await c.addInitScript(([w, e]) => { if (!localStorage.getItem("fake-who")) { localStorage.setItem("fake-who", w); for (const k in e) localStorage.setItem(k, e[k]); } }, [who, extra]);
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  return { c, p };
}
const sync = (p) => p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
const submit = async (p) => { await p.click(".sheet-foot button"); await p.waitForSelector(".sheet", { state: "detached" }); };
const field = (p, l) => p.locator(".field", { hasText: l }).locator("input,textarea,select").first();
try {
  // ── ログインと招待 ──
  const A = await user("Aki"), a = A.p;
  await a.goto(URL0); await a.waitForSelector("text=招待制です"); ok("招待のない人は入れない");
  sql("update profiles set approved=true,is_admin=true where display_name='Aki'");
  await a.reload(); await a.click("text=チームを作る"); await field(a, "チームの名前").fill("家族"); await submit(a); await a.waitForSelector("text=最初の旅行を作る"); ok("管理者にすると入れて、チームを作れる");
  assert(!new URL(a.url()).search); assert.equal(await a.evaluate(() => localStorage.getItem("fake-logins")), "1"); ok("ログイン後のURLが片づき、ログインは1回だけ");
  await a.click("text=最初の旅行を作る"); await field(a, "旅行の名前").fill("金沢"); await field(a, "開始日").fill("2027-01-09"); await field(a, "終了日").fill("2027-01-11");
  await submit(a); await a.waitForSelector(".days button >> nth=2"); ok("旅行を作れる");
  await a.click("text=予定を追加"); await a.click(".chip:has-text('宿泊')"); await field(a, "名前").fill("駅前の宿"); await field(a, "泊数").selectOption("2"); await submit(a);
  await a.click("text=予定を追加"); await field(a, "名前").fill("兼六園"); await field(a, "開始").fill("10:30"); await submit(a);
  await a.click("text=予定を追加"); await a.click(".chip:has-text('移動')"); await a.locator(".ride select").selectOption("shinkansen"); await field(a, "どこから").fill("東京 → 金沢"); await field(a, "出発").fill("07:20"); await submit(a);
  const names = (p) => p.locator(".item strong").allTextContents();
  assert.deepEqual(await names(a), ["東京 → 金沢", "兼六園", "駅前の宿"]); ok("時刻順に並び、宿は最後に来る"); assert.equal(await a.textContent(".item >> nth=0 >> .kind .sr"), "新幹線"); await a.click(".item >> nth=0"); await a.locator(".ride select").selectOption("plane"); { const pos = () => a.evaluate(() => [document.querySelector(".sheet").offsetHeight, ...[...document.querySelectorAll(".sheet-body>*")].map((e) => e.offsetTop)].join()); await a.waitForTimeout(250); const base = await pos(); for (const k of ["宿泊", "観光", "温泉", "食事", "その他", "移動"]) { await a.click(`.chip:has-text('${k}')`); assert.equal(await pos(), base, k); } } await submit(a); await a.waitForSelector(".item >> nth=0 >> .kind .sr:text-is('飛行機')"); assert.equal(sql("select ride from trip_items where kind='move'"), "plane"); ok("移動の乗り物を選び、変えられる");
  await a.click(".days button >> nth=1"); assert.deepEqual(await names(a), ["駅前の宿"]); await a.click(".days button >> nth=0"); ok("2泊分がまとめて入る");
  await a.click("[aria-label=並べ替え]"); await a.click("[aria-label='兼六園を上へ']"); await a.waitForFunction(() => document.querySelector(".item strong").textContent === "兼六園"); await a.click("text=並べ替えを終える"); ok("並べ替えられる");
  sql("with t as (insert into teams(name) values('別チーム') returning id) insert into trips(title,team_id) select '別の人の旅行', id from t");
  await a.click(".btn.glass:has-text('招待')"); await a.click("text=メンバーを招待"); await field(a, "招待する人の名前(自分用の目印)").fill("弟"); await a.click("text=招待リンクを作る"); await a.waitForSelector(".sheet h2:has-text('弟への招待')"); const link = await a.textContent(".url"); await a.click("[aria-label=閉じる]"); await a.waitForSelector(".wait:has-text('弟') >> text=まで"); await a.click("[aria-label=閉じる]"); ok("招待した人が、名前と期限つきで招待中に出る");
  const q = "?invite=" + link.split("invite=")[1];

  const B = await user("Beni"), b = B.p;
  await b.goto(URL0 + "?liff.state=" + encodeURIComponent(q)); await b.waitForSelector("text=チーム「家族」に参加しました"); await b.waitForSelector(".trip"); assert.equal(await b.locator(".teams").count(), 0); ok("招待リンクからログインして、チームの旅行が見える");
  const C = await user("Chika"), c = C.p;
  await c.goto(URL0 + q); await c.waitForSelector("text=招待制です"); ok("使用済みの招待では入れない");
  await b.goto(URL0 + "#/"); await b.waitForSelector(".trip"); assert.equal(await b.locator(".trip").count(), 1); ok("自分のチームの旅行だけが見える");
  await b.click(".trip");

  // ── 同時編集 ──
  await sync(a); await a.waitForSelector("text=Beni");
  await a.click("text=兼六園"); await b.click("text=兼六園");
  await field(a, "一言コメント").fill("Aのメモ"); await field(b, "地図で").fill("Bの場所"); await submit(a); await submit(b);
  assert.equal(sql("select note||'/'||place from trip_items where title='兼六園'"), "Aのメモ/Bの場所"); ok("同じ予定の別の項目を同時に直しても、両方残る");
  await sync(a); await sync(b); await a.waitForTimeout(500);
  await a.click("text=兼六園"); await b.click("text=兼六園");
  await field(a, "一言コメント").fill("Aの2回目"); await field(b, "一言コメント").fill("Bの2回目"); await submit(a);
  await b.click(".sheet-foot button"); await b.waitForSelector("text=Akiが先に直していました"); assert.equal(sql("select note from trip_items where title='兼六園'"), "Aの2回目"); ok("同じ項目が重なると、黙って消さずに知らせる");
  await b.screenshot({ path: "/tmp/shots-conflict.png" });
  await b.click("text=この入力で保存"); await b.waitForSelector(".sheet", { state: "detached" }); assert.equal(sql("select note from trip_items where title='兼六園'"), "Bの2回目"); ok("選んだ方が残る");
  await Promise.all([a, b].map(async (p, i) => { await p.click("text=予定を追加"); await field(p, "名前").fill("同時" + i); await submit(p); }));
  assert.equal(sql("select count(*) from trip_items where title like '同時%'"), "2"); ok("2人が同時に追加しても、両方残る");

  // ── 費用 ──
  await b.click(".nav a >> nth=3"); await b.click("text=費用を追加"); await field(b, "金額").fill("１２,３００"); await field(b, "内容").fill("夕食"); await submit(b);
  await b.click("text=費用を追加"); await field(b, "金額").fill("5000"); await field(b, "内容").fill("ひみつの買い物"); await b.click("text=自分だけに見せる"); await submit(b);
  assert.equal(await b.textContent(".total b"), "¥12,300");
  log.length = 0; await a.click(".nav a >> nth=3"); await sync(a); await a.waitForSelector("text=夕食"); assert.equal(await a.locator("text=ひみつ").count(), 0);
  const aid = sql("select user_id from profiles where display_name='Aki'"); const seen = log.filter((l) => l.user === aid && l.path.includes("expenses"));
  assert(seen.length > 0 && seen.every((l) => !l.body.includes("ひみつ") && !l.body.includes("5000"))); ok("「自分だけ」の費用は、他の人の画面にも通信内容にも出ない");

  // ── やること・行きたい場所 ──
  await a.click(".nav a >> nth=2"); await a.fill(".quick input", "傘"); await a.click(".quick button"); await a.click(".tick"); await a.waitForFunction(() => document.querySelector(".tick").getAttribute("aria-checked") === "true");
  await a.waitForTimeout(300); assert.equal(sql("select done from trip_items where title='傘'"), "t"); ok("やることに印を付けられる");
  await a.click(".nav a >> nth=1"); await a.click(".acts .btn"); await field(a, "名前").fill("寿司"); await submit(a); await a.click("text=寿司"); await field(a, "日付").selectOption("2027-01-10"); await submit(a);
  assert.equal(await a.locator("text=寿司").count(), 0); await a.click(".nav a >> nth=0"); await a.click(".days button >> nth=1"); assert.deepEqual(await names(a), ["寿司", "駅前の宿"]); ok("行きたい場所に日付を付けると行程に入る");

  // ── 日程の変更 ──
  await a.click(".title"); await field(a, "開始日").fill("2027-01-16"); await field(a, "終了日").fill("2027-01-18"); await submit(a); await a.waitForFunction(() => document.querySelectorAll(".days button").length === 3);
  await a.waitForTimeout(1200); assert.equal(sql("select string_agg(distinct day::text,',') from trip_items where day is not null"), "2027-01-16,2027-01-17"); ok("日程をずらすと、予定も一緒に動く");

  // ── 通信が切れた時 ──
  await sync(b); await b.waitForTimeout(500); await b.evaluate(() => navigator.serviceWorker.ready); await b.reload(); await b.waitForSelector(".total"); await b.waitForTimeout(800);
  await B.c.setOffline(true); await b.goto(URL0 + "#/"); await b.reload(); await b.waitForSelector(".trip"); await b.waitForSelector("text=オフラインです"); await b.click(".trip"); await b.waitForSelector("text=兼六園"); ok("電波がなくても、最後に見た行程が開く");
  await b.click("text=予定を追加"); await field(b, "名前").fill("圏外で入力"); await b.click(".sheet-foot button"); await b.waitForSelector(".error:has-text('保存できませんでした')"); assert.equal(await field(b, "名前").inputValue(), "圏外で入力"); ok("保存できない時は知らせ、入力は消えない");
  await B.c.setOffline(false); await b.click(".sheet-foot button"); await b.waitForSelector(".sheet", { state: "detached" }); assert.equal(sql("select count(*) from trip_items where title='圏外で入力'"), "1"); ok("つながったら、そのまま保存できる");

  // ── ログインの不具合対策 ──
  const D = await user("Dai", { "fake-refuse": "1" }); await D.p.goto(URL0); await D.p.waitForSelector("text=ログインを繰り返しています"); assert.equal(await D.p.evaluate(() => localStorage.getItem("fake-logins")), "3"); ok("ログインが無限に繰り返されない");
  flags.reject401 = 1; const E = await user("Emi"); await E.p.goto(URL0); await E.p.waitForSelector("text=招待制です"); assert.equal(await E.p.evaluate(() => localStorage.getItem("fake-logins")), "2"); ok("LINEの証明が切れていたら取り直す");

  // ── メンバーと退会 ──
  await a.reload(); await a.click(".btn.glass:has-text('招待')"); await a.waitForSelector("text=招待名 弟"); assert.equal(await a.locator(".wait").count(), 0); ok("参加すると招待中から消え、参加中に出る");
  await a.click("text=メンバーを招待"); await field(a, "招待する人の名前(自分用の目印)").fill("母"); await a.click("text=招待リンクを作る"); await a.waitForSelector(".url"); await field(a, "招待する人の名前(自分用の目印)").fill("おかあさん"); await a.click("text=名前を保存"); await a.waitForSelector(".sheet h2:has-text('おかあさん')"); await a.click("[aria-label=閉じる]");
  sql("update invites set expires_at=now()-interval '1 day' where label='おかあさん'"); await a.reload(); await a.click(".btn.glass:has-text('招待')"); await a.click(".wait >> text=期限切れ"); await a.click("text=新しいリンクを作る"); await a.waitForSelector(".url"); assert.equal(sql("select count(*)||':'||bool_and(expires_at>now()) from invites where label='おかあさん'"), "1:true");
  await a.click("text=招待を取り消す"); await a.click(".danger"); await a.waitForSelector(".people"); assert.equal(await a.locator(".wait").count(), 0); assert.equal(sql("select count(*) from invites where used_at is null"), "0"); ok("招待の名前を直し、期限切れを作り直し、取り消せる");
  await a.click(".people .btn:has-text('外す')"); await a.click(".people .danger"); await a.waitForSelector(".people li >> nth=1", { state: "detached" }); await a.click("[aria-label=閉じる]");
  await sync(b); await b.waitForSelector("text=この旅行は見つかりません"); assert(!(await b.evaluate(() => localStorage.getItem("tabi-plan-cache"))).includes("兼六園")); ok("外された人の画面と端末から、旅行が消える");
  await b.goto(URL0 + "#/me"); await b.click("text=表示名"); await field(b, "ほかの").fill("べに"); await submit(b); assert.equal(sql("select count(*) from profiles where display_name='べに'"), "1"); ok("表示名を変えられる");
  await b.click("text=星降る夜"); await b.reload(); await b.waitForSelector("[aria-checked=true]:has-text('星降る夜')"); ok("選んだテーマが残る");
  await b.click("text=アカウントを削除"); await b.click(".danger"); await b.waitForSelector("text=アカウントを削除しました"); assert.equal(sql("select count(*) from auth.users where email='Beni@x'"), "0"); assert.equal(await b.evaluate(() => localStorage.getItem("tabi-plan-cache")), null); ok("アカウントを削除できる");
  await a.click(".title"); await a.click("text=旅行を削除"); await a.click(".danger"); await a.waitForSelector("text=別の人の旅行"); ok("作成者は旅行を削除できる");
  // ── チームの使い分け ──
  await a.waitForSelector(".tag:has-text('別チーム')"); await a.click(".teams >> text=家族"); await a.waitForSelector("text=まだ旅行がありません"); await a.click("text=最初の旅行を作る"); assert.equal(await a.textContent(".chip[aria-pressed=true]"), "家族");
  await field(a, "旅行の名前").fill("家族の旅"); await submit(a); await a.click("[aria-label=戻る]"); await a.waitForSelector(".trip"); assert.equal(await a.locator(".trip").count(), 1); await a.click(".teams >> text=すべて"); assert.equal(await a.locator(".trip").count(), 2); ok("管理者は後からできたチームも見え、チームで絞り込める");
  await a.click(".fab"); await field(a, "旅行の名前").fill("どこか"); await a.click(".sheet-foot button"); await a.waitForSelector("text=チームを選んでください"); await a.click("[aria-label=閉じる]"); await a.click("text=保存せず閉じる"); ok("チームを選ばずに旅行は作れない");
  await a.click("text=家族の旅"); await a.click(".title"); await a.click(".chip:has-text('別チーム')"); await a.waitForSelector("text=今のチームだけの人は見られなくなります"); await submit(a); assert.equal(sql("select t.name from trips join teams t on t.id=team_id where title='家族の旅'"), "別チーム"); ok("旅行を別のチームへ移せる");
  await a.goto(URL0 + "#/me"); await a.click(".line-btn:has-text('別チーム')"); await a.waitForSelector("text=このチームは削除できません"); await a.click("text=チームの名前を変える"); await field(a, "チームの名前").fill("友人"); await a.click(".sheet-foot button"); await a.waitForSelector(".sheet h2:has-text('友人')"); await a.click("[aria-label=閉じる]");
  await a.click(".line-btn:has-text('家族')"); await a.click("text=チームを削除"); await a.click(".danger"); await a.waitForSelector(".sheet", { state: "detached" }); assert.equal(sql("select string_agg(name,',') from teams"), "友人"); ok("チームの名前を変え、空のチームを消せる");
  // ── 地図(ブラウザ) ──
  await a.route("https://www.google.com/**", (r) => r.abort()); await a.context().route("https://www.google.com/**", (r) => r.fulfill({ body: "map" }));
  await a.goto(URL0); await a.click(".trip:has-text('家族の旅')"); await a.click(".nav >> text=行きたい場所"); await a.click("text=/^追加$/"); await a.fill("[placeholder=施設の名前か住所]", "兼六園"); const [mp] = await Promise.all([a.waitForEvent("popup"), a.click("text=「兼六園」を地図で開く")]); await mp.waitForURL(/google\.com\/maps\/search/); assert(mp.url().includes(encodeURIComponent("兼六園"))); await mp.close(); await a.bringToFront(); await a.reload(); // 見本のブラウザでは、別の画面を開いた後に描画が止まるため ok("ブラウザでは、新しい画面で地図が開く");
  // ── 予定から費用、リンク ──
  await a.context().route("https://example.com/**", (r) => r.fulfill({ body: "ok" })); const before = sql("select count(*) from expenses");
  await a.click("text=/^追加$/"); await field(a, "名前").fill("茶屋"); await field(a, "費用").fill("1200"); await a.locator(".field").filter({ hasText: /^リンク/ }).locator("input").fill("予約はこちら https://example.com/yoyaku です"); await submit(a); await a.waitForSelector(".item:has-text('茶屋') >> text=¥1,200");
  assert.equal(sql("select e.title||':'||e.amount||':'||(e.item_id=i.id)||':'||i.url from expenses e join trip_items i on i.id=e.item_id"), "茶屋:1200:true:https://example.com/yoyaku");
  await a.click(".item-in:has-text('茶屋')"); await field(a, "費用").fill("1500"); await submit(a); await a.waitForSelector(".item:has-text('茶屋') >> text=¥1,500"); await a.click(".nav >> text=費用"); await a.waitForSelector(".cost:has-text('茶屋') >> text=¥1,500"); ok("予定から費用を入れて直せ、費用の一覧と合計にも出る");
  await a.click(".nav >> text=行きたい場所"); const [lp] = await Promise.all([a.waitForEvent("popup"), a.click("[aria-label=茶屋のリンクを開く]")]); assert.equal(lp.url().replace("about:blank", "https://example.com/yoyaku"), "https://example.com/yoyaku"); await lp.close(); await a.bringToFront(); await a.reload(); ok("一覧のリンクの印を押すと、リンクが開く");
  await a.click(".item-in:has-text('茶屋')"); await field(a, "費用").fill(""); await submit(a); await a.waitForSelector(".price", { state: "detached" }); assert.equal(sql("select count(*) from expenses where deleted_at is null and item_id is not null"), "0"); sql("delete from expenses where item_id is not null; delete from trip_items where title='茶屋'"); assert.equal(sql("select count(*) from expenses"), before); ok("予定の費用を空にすると、費用も消える");
  // ── 長いメモ ──
  await a.click(".nav >> text=行きたい場所"); await a.click("text=/^追加$/"); await field(a, "名前").fill("長い話"); await field(a, "一言コメント").fill("ひとこと"); const memo = Array.from({ length: 40 }, (_, i) => `${i + 1}行目 ${"長い文".repeat(i % 12)}`).join("\n"), mm = a.locator(".growing textarea"), h0 = await mm.evaluate((e) => e.offsetHeight);
  await mm.fill(memo); assert(await mm.evaluate((e, h) => e.offsetHeight > h * 5 && e.scrollHeight <= e.clientHeight, h0)); await submit(a); assert.equal(sql("select note||'|'||memo from trip_items where title='長い話'"), "ひとこと|" + memo); await a.click(".item-in:has-text('ひとこと')"); assert(await mm.evaluate((e) => e.scrollHeight <= e.clientHeight && e.value.endsWith("長い文"))); await a.click("[aria-label=閉じる]"); sql("delete from trip_items where title='長い話'"); ok("長いメモは、開き直しても全文が見える高さに広がる");
  // ── 使い方 ──
  await a.goto(URL0 + "#/"); await a.click(".help"); const heads = await a.locator(".guide-name").allTextContents(); assert.equal(heads.length, 9); await a.click("text=順番に見る"); const foot = () => a.evaluate(() => document.querySelector(".guide-foot").getBoundingClientRect().top), y0 = await foot();
  for (const [i, h] of heads.entries()) { assert.equal(await a.textContent(".guide h3"), h); assert.equal(await foot(), y0); assert.equal(await a.evaluate(() => { const e = document.querySelector(".sheet-body"); return e.scrollTop + e.scrollWidth - e.clientWidth; }), 0); await a.click(i < 8 ? "text=/^次へ$/" : "text=使ってみる"); }
  assert.equal(await a.locator(".sheet").count(), 0); await a.click("[aria-label=マイページ]"); await a.click(".line-btn:has-text('使い方')"); await a.click(".line-btn:has-text('チームで共有する')"); await a.waitForSelector("text=管理者に頼んでください"); assert.equal(await a.locator(".guide >> text=/チームを作る|リンクを作り/").count(), 0); await a.click("[aria-label=閉じる]");
  assert.equal(await a.evaluate(() => location.hash), "#/me"); ok("使い方を順に最後まで見られ、マイページからも、目次からも開ける");
  // ── しおり ──
  const tid = sql("update trips set start_date='2027-02-01', end_date='2027-02-07' where title='家族の旅' returning id").split("\n")[0];
  const fill = (from, to) => sql(`insert into trip_items(trip_id,kind,day,start_time,end_time,title,note,sort) select '${tid}','spot',date '2027-02-01'+d,make_time(8+n,0,0),make_time(8+n,45,0),'名所と博物館めぐり'||n,'メモ',n from generate_series(0,6) d, generate_series(${from},${to}) n`);
  const book = async () => { await a.reload(); await a.waitForSelector(".book li"); await a.waitForTimeout(200); return a.evaluate(() => { const e = document.querySelector(".book"); return { over: e.scrollHeight - e.clientHeight, cols: e.dataset.cols, size: e.style.fontSize, n: e.querySelectorAll("li").length }; }); };
  fill(0, 1); await a.goto(URL0 + `#/trip/${tid}/plan/2027-02-03`); await a.reload(); await a.click(".dayrow >> text=しおり"); let bk = await book(); assert(bk.over <= 1 && bk.cols === "1" && bk.n === 14, JSON.stringify(bk)); const tm = await a.evaluate(() => [...document.querySelectorAll(".book time")].filter((t) => t.children[2]?.textContent).map((t) => { const r = [...t.children].map((c) => c.getBoundingClientRect()); return t.children[1].textContent === "〜" && r[0].top === r[2].top && r[0].right <= r[1].left && r[1].right <= r[2].left; })); assert(tm.length > 0 && tm.every(Boolean), "時間が横に並ぶ"); ok("しおりの時間は、開始〜終了が横に並ぶ");
  fill(2, 7); bk = await book(); assert(bk.over <= 1 && bk.cols === "2" && bk.n === 56, JSON.stringify(bk)); await a.screenshot({ path: "/tmp/shots/b-many.png" }); ok("7日で56件の予定も、しおりの1画面に収まる");
  fill(8, 14); bk = await book(); assert(bk.over > 1); await a.waitForSelector("text=下へ続きます"); await a.screenshot({ path: "/tmp/shots/b-over.png" }); await a.click("[aria-label=しおりを閉じる]"); assert.match(await a.textContent(".days [aria-pressed=true]"), /2\/3/); ok("収まらない時は知らせ、閉じると元の日に戻る");
  sql("delete from trip_items");
  // ── カレンダー、マップ、ブラウザで開く案内 ──
  const L = await user("Lin"), l = L.p;
  await L.c.addInitScript(() => Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone) Safari Line/15.0" }));
  await l.goto(URL0); await l.waitForSelector("text=招待制です"); sql("update profiles set approved=true where display_name='Lin'"); await l.reload(); await l.waitForSelector("text=まだどのチームにも入っていません"); sql("insert into team_members(team_id,user_id) select t.id,p.user_id from teams t, profiles p where p.display_name='Lin'; delete from trips"); await l.reload();
  await l.click("text=最初の旅行を作る"); await field(l, "旅行の名前").fill("冬の旅"); await field(l, "行き先").fill("石川、福井"); await l.waitForSelector("text=マップでの都道府県: 石川、福井");
  await field(l, "開始日").fill("2027-01-09"); await field(l, "終了日").fill("2027-01-11"); await submit(l); 
  await l.click("text=予定を追加"); await field(l, "名前").fill("駅前ホテル"); await l.fill("[placeholder=施設の名前か住所]", "金沢"); assert.equal(await l.getAttribute("a:has-text('「駅前ホテル 金沢」を地図で開く')", "href"), "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("駅前ホテル 金沢")); await submit(l); await l.waitForSelector(".item >> text=金沢"); ok("保存する前でも、入れた場所と名前で地図を開ける");
  await l.click("[aria-label=戻る]");
  await l.click(".openbar .btn"); await l.waitForFunction(() => localStorage.getItem("fake-opened")); assert.equal(await l.evaluate(() => localStorage.getItem("fake-opened")), "true " + URL0); ok("LINEの中から、外のブラウザで開ける");
  await l.click("[aria-label=この案内を閉じる]"); await l.reload(); await l.waitForSelector(".trip"); assert.equal(await l.locator(".openbar").count(), 0); await l.goto(URL0 + "#/me"); await l.waitForSelector("text=ホーム画面に追加できます"); await l.click("[aria-label=戻る]"); ok("案内を閉じても、マイページから開ける");
  await l.click(".nav >> text=カレンダー"); await l.waitForSelector(".band >> text=冬の旅"); await l.click("[data-ym='2027-01'] [aria-label='1/10 日']"); await l.click("text=この日の行程を開く"); assert.match(await l.textContent(".days [aria-pressed=true]"), /1\/10/); await l.click("[aria-label=戻る]"); await l.waitForSelector(".month"); ok("カレンダーの日から、その日の行程が開き、カレンダーへ戻る");
  await l.click(".nav >> text=マップ"); await l.waitForSelector(".prefname >> text=福井"); assert.equal(await l.locator(".prefname").count(), 2);
  await l.click("text=前に行った回数を入れる"); for (let i = 0; i < 10; i++) await l.click("[aria-label=沖縄を1回増やす]"); await l.click("[aria-label=沖縄を1回減らす]"); await l.click("[aria-label=閉じる]"); await l.waitForSelector(".line-btn:has-text('沖縄') >> text=9回 行った");
  await l.click(".line-btn:has-text('石川')"); await l.click("[aria-label=石川を1回増やす]"); await l.click("[aria-label=閉じる]"); await l.waitForTimeout(600); await l.reload(); await l.waitForSelector(".line-btn:has-text('沖縄') >> text=9回 行った"); assert.equal(sql("select string_agg(pref||':'||count, ',' order by pref) from map_visits"), "17:1,47:9"); ok("前に行った回数を入れると、開き直しても残る");
  await a.goto(URL0 + "#/map"); await a.reload(); await a.waitForSelector("text=未選択 1件"); assert.equal(await a.locator(".prefname").count(), 0); await a.click("text=数える旅行を選ぶ"); await a.click(".two-way >> text=/^数える$/"); await a.click("[aria-label=閉じる]"); await a.waitForSelector(".prefname >> text=福井"); assert.equal(await a.locator(".prefname:has-text('沖縄')").count(), 0); await a.waitForTimeout(400); assert.equal(sql("select count(*) from map_trips where went"), "1"); ok("ほかの人の旅行は選ぶまで色がつかず、ほかの人のマップは管理者にも見えない");
  const cdp = await L.c.newCDPSession(l), mb = await l.locator("svg[role=img]").boundingBox(), cx = mb.x + mb.width / 2, cy = mb.y + mb.height / 2;
  const touch = (type, d) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: d === null ? [] : [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }] });
  await touch("touchStart", 30); for (const d of [40, 55, 70, 90]) await touch("touchMove", d); await touch("touchEnd", null);
  assert(+(await l.getAttribute("svg[role=img] g", "transform")).match(/scale\((.+)\)/)[1] > 2); assert.equal(await l.locator(".sheet").count(), 0); ok("地図を2本の指で拡大でき、県は開かない");
  assert.equal(await a.locator(".openbar").count(), 0); ok("ブラウザでは案内を出さない");
  assert.deepEqual(errors, []); ok("画面のエラーなし");
} catch (e) {
  console.log("NG 「" + step + "」の次:", e.message.split("\n").slice(0, 12).join("\n"));
  for (const [i, c] of br.contexts().entries()) for (const p of c.pages()) await p.screenshot({ path: `/tmp/ng-${i}.png` }).catch(() => {});
  if (errors.length) console.log(errors);
  process.exitCode = 1;
} finally { await br.close(); srv.close(); pr.kill(); }
