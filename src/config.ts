// ページに書いてよい値だけを置く。秘密の鍵はここにもリポジトリにも書かない
export const APP_NAME = "旅の予定"; // 仮。正式な名前が決まったら変える
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? "";
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? "";
export const LIFF_ID: string = import.meta.env.VITE_LIFF_ID ?? "";
export const OPERATOR: string = import.meta.env.VITE_OPERATOR ?? "";
export const CONTACT_URL: string = import.meta.env.VITE_CONTACT_URL ?? "";
export const inviteUrl = (token: string) => `https://miniapp.line.me/${LIFF_ID || "LIFF-ID"}?invite=${token}`;
