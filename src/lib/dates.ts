// 日付は "2027-01-09" の文字のまま扱い、端末の時差に左右されないようにする
const DAY = 86400000;
const toMs = (d: string) => Date.parse(d + "T00:00:00Z");
export const addDays = (d: string, n: number) => new Date(toMs(d) + n * DAY).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);
export const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
/** 時刻つきの値を、日本時間の日付にする */
export const jstDay = (t: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date(t));
export const dow = (d: string) => new Date(toMs(d)).getUTCDay();
export const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

export function range(start: string | null, end: string | null): string[] {
  if (!start) return [];
  const n = Math.min(Math.max(diffDays(start, end ?? start), 0), 365);
  return Array.from({ length: n + 1 }, (_, i) => addDays(start, i));
}

const nthMonday = (y: number, m: number, n: number) => {
  const first = dow(`${y}-${String(m).padStart(2, "0")}-01`);
  return ((8 - first) % 7) + 1 + (n - 1) * 7;
};
const cache = new Map<number, Set<string>>();
/** 国民の祝日(2022年以降の決まり。春分・秋分は2099年までの計算式) */
function holidays(y: number): Set<string> {
  const hit = cache.get(y);
  if (hit) return hit;
  const f = (m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const eq = (base: number) => Math.floor(base + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
  const base = [f(1, 1), f(1, nthMonday(y, 1, 2)), f(2, 11), f(2, 23), f(3, eq(20.8431)), f(4, 29), f(5, 3), f(5, 4), f(5, 5),
    f(7, nthMonday(y, 7, 3)), f(8, 11), f(9, nthMonday(y, 9, 3)), f(9, eq(23.2488)), f(10, nthMonday(y, 10, 2)), f(11, 3), f(11, 23)];
  const set = new Set(base);
  for (const d of base) { // 日曜と重なったら、次の祝日でない日が休み
    if (dow(d) !== 0) continue;
    let n = addDays(d, 1);
    while (set.has(n)) n = addDays(n, 1);
    set.add(n);
  }
  for (const d of base) { // 祝日にはさまれた平日も休み
    const mid = addDays(d, 1);
    if (base.includes(addDays(d, 2)) && !set.has(mid) && dow(mid) !== 0) set.add(mid);
  }
  cache.set(y, set);
  return set;
}
export const isHoliday = (d: string) => holidays(+d.slice(0, 4)).has(d);
export const wd = (d: string) => "日月火水木金土"[dow(d)] + (isHoliday(d) ? "祝" : "");
export const dayTone = (d: string) => (dow(d) === 0 || isHoliday(d) ? "sun" : dow(d) === 6 ? "sat" : "");
/** 貼りつけた文の中からURLを取り出し、https:// が抜けていれば補う */
export function tidyUrl(s: string): string {
  const t = s.trim(), hit = t.match(/https?:\/\/[^\s<>"「」]+/i);
  return hit ? hit[0] : /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(t) ? "https://" + t : t;
}
export const isUrl = (s: string) => /^https?:\/\/[^\s]+$/i.test(s.trim());
