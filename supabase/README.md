# データベースとログイン用の関数

- `migrations/`: データベースの変更。`日時_名前.sql` で1つずつ足し、反映済みのファイルは書き換えない
- `functions/line-auth/`: LINEのIDトークンを確かめて、Supabaseのログイン用トークンを返す。Secret `LINE_CHANNEL_ID` が要る

SupabaseのGitHub連携で、`main` への push がそのまま本番に反映される。SQLは内容の了承を得てから push する。
