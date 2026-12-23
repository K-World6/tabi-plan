// Supabase Edge Function: line-auth（「Verify JWT」はオフで設置する。本人確認はこの中でLINEに問い合わせて行う）
// LINE(LIFF)のIDトークンを検証し、Supabaseのログイン用トークンを返す。
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// LINEのチャネルID。LIFF IDの「-」より前と同じ番号で、秘密の値ではない。LIFF IDを変える時は一緒に変える
const LINE_CHANNEL_ID = "2013389933";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

// 新しい Secret key があればそれを、なければ従来の service_role キーを使う（どちらも Supabase が自動で渡す）
function serverKey(): string {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}")["default"];
    if (k) return k;
  } catch (_e) { /* 従来のキーを使う */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const channelId = Deno.env.get("LINE_CHANNEL_ID") || LINE_CHANNEL_ID;
    const { idToken } = await req.json();
    if (!idToken) return json({ error: "IDトークンがありません" }, 400);

    // 1) LINEにIDトークンの正しさを確認する
    const vr = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ id_token: idToken, client_id: channelId }),
    });
    const prof = await vr.json();
    if (!vr.ok || !prof.sub) return json({ error: "LINEの認証に失敗しました" }, 401);
    const sub: string = prof.sub;

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, serverKey());

    // 2) 初めての人は、内部用の架空メールでユーザーを作る（同時アクセスで先に作られていてもそのまま進む）
    const { data: link } = await admin.from("line_links").select("user_id").eq("line_sub", sub).maybeSingle();
    let email = `line_${sub.toLowerCase()}@line.invalid`;
    if (link?.user_id) {
      const { data: ud } = await admin.auth.admin.getUserById(link.user_id);
      if (!ud?.user?.email) return json({ error: "アカウントを確認できませんでした" }, 500);
      email = ud.user.email;
    } else {
      await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { line_name: prof.name ?? "" } });
    }

    // 3) メールを送らずに使えるログイン用トークンを発行（ページ側は verifyOtp({token_hash, type:"magiclink"}) に渡す）
    const { data: g, error: ge } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (ge || !g?.properties?.hashed_token || !g?.user?.id) return json({ error: "ログインを開始できませんでした" }, 500);
    const { error: le } = await admin.from("line_links").upsert({ line_sub: sub, user_id: g.user.id });
    if (le) return json({ error: "ログイン情報を保存できませんでした" }, 500);
    return json({ token_hash: g.properties.hashed_token });
  } catch (_e) {
    return json({ error: "サーバーでエラーが発生しました" }, 500);
  }
});
