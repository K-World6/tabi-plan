# tabi-plan

家族や友人と旅行の計画を一緒に作る、招待制のWebアプリ。LINEから開いて使う。

- 画面: React + TypeScript + Vite(`src/`)
- データとログイン: Supabase(`supabase/`)。ログインは LINEミニアプリ → Edge Function `line-auth` → Supabase
- 公開: `main` に入ると GitHub Actions が GitHub Pages に公開する

## 手元で動かす

```
npm ci
npm run dev     # 見本のデータだけで動く版。LINEもSupabaseも要らない
npm run check   # 型の確認
npm test        # 日付、並び順、同時編集の合わせ方
```

データベースの権限のテストは、手元の PostgreSQL 16 以上に対して `npm run test:db`(`PGHOST` `PGPORT` で接続先を指定)。
2人で使う流れの通しテストは `test/e2e/run.mjs`(PostgREST と Playwright が必要。使い方はファイルの先頭)。

## 設定

ページに出してよい値だけを `.env.production` に書く。Supabase の Secret key や LINE のチャネルシークレットは、リポジトリに書かない。
LIFF ID を変える時は、`supabase/functions/line-auth/index.ts` の `LINE_CHANNEL_ID`(LIFF ID の「-」より前と同じ番号)も一緒に変える。

最初の管理者は、一度ログインした後に SQL Editor で決める。

```sql
select user_id, display_name from public.profiles;
update public.profiles set approved = true, is_admin = true where user_id = '自分のuser_id';
```

## データの決まり

- 旅行はどれかのチームに属し、チームのメンバーが見て直せる。チームを作る、招待する、外すのは管理者。管理者は全部のチームに自動で入る
- マップは個人用。前に行った回数(`map_visits`)と、どの旅行を数えるか(`map_trips`)は本人だけが読み書きできる。選んでいない旅行は、自分が作ったものだけを数える
- 予定も費用も1件1行。変更は「読んだ時の `updated_at` と同じなら更新」とし、重なったら別の項目は両方残し、同じ項目は本人が選ぶ(`src/lib/store.ts`)
- 削除は `deleted_at` に時刻を入れる
- 作成者、更新者、更新時刻はサーバーが付ける
- 端末の保存名は `tabi-plan-` で始める。同じドメインの別アプリと混ざらないようにするため
