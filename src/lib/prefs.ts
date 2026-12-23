import { today } from "./dates";
import { PREFS } from "./japan";
import { tripItems } from "./logic";
import type { Item, Snapshot, Trip } from "./types";

// よく行く地名から都道府県を引く。別の県にも同じ名前がある地名(府中、宮古など)は入れない
const PLACES: Record<string, string> = {
  北海道: "札幌 小樽 函館 旭川 富良野 美瑛 登別 洞爺 知床 釧路 帯広 十勝 網走 稚内 ニセコ 新千歳 積丹 トマム 利尻 礼文",
  青森: "弘前 八戸 奥入瀬 十和田 恐山", 岩手: "盛岡 花巻 平泉 遠野 安比", 宮城: "仙台 松島 石巻 気仙沼 秋保 鳴子 蔵王町", 秋田: "角館 男鹿 田沢湖 乳頭温泉",
  山形: "銀山温泉 米沢 酒田 鶴岡 天童 蔵王温泉", 福島: "会津 郡山 いわき 磐梯 猪苗代 裏磐梯 大内宿", 茨城: "水戸 つくば ひたち 大洗 日立", 栃木: "日光 宇都宮 那須 鬼怒川 足利",
  群馬: "草津 伊香保 高崎 前橋 水上温泉 四万温泉", 埼玉: "川越 秩父 大宮 浦和 長瀞", 千葉: "舞浜 ディズニー 成田 鴨川 館山 銚子 房総 幕張 勝浦",
  東京: "浅草 渋谷 新宿 八王子 高尾山 奥多摩 伊豆大島 八丈島 小笠原 お台場 羽田 銀座", 神奈川: "横浜 箱根 鎌倉 江の島 江ノ島 小田原 湘南 逗子 三浦 川崎 湯河原 横須賀",
  新潟: "佐渡 越後湯沢 長岡 苗場 妙高 上越", 富山: "黒部 立山 高岡 宇奈月 氷見", 石川: "金沢 加賀 能登 輪島 和倉 山代 山中温泉", 福井: "敦賀 永平寺 芦原 あわら 東尋坊 若狭",
  山梨: "甲府 河口湖 富士吉田 清里 石和 山中湖 富士急", 長野: "軽井沢 松本 上高地 白馬 善光寺 諏訪 安曇野 志賀高原 野沢温泉 飯田 木曽 蓼科",
  岐阜: "高山市 飛騨 白川郷 下呂 郡上", 静岡: "熱海 伊豆 浜松 沼津 修善寺 御殿場 三島市 伊東 下田", 愛知: "名古屋 犬山 豊橋 蒲郡 セントレア 豊田", 三重: "伊勢 鳥羽 志摩 松阪 四日市 鈴鹿 熊野市",
  滋賀: "琵琶湖 彦根 近江八幡 大津 長浜", 京都: "嵐山 天橋立 宇治 伊根 舞鶴 祇園", 大阪: "USJ ユニバーサル 梅田 難波 なんば 心斎橋 堺市 関空", 兵庫: "神戸 姫路 淡路 有馬 城崎 宝塚 西宮",
  奈良: "吉野 飛鳥 明日香 天理", 和歌山: "白浜 高野山 熊野古道 那智 串本", 鳥取: "境港 皆生 三朝 倉吉 米子", 島根: "出雲 松江 石見 隠岐 玉造", 岡山: "倉敷 蒜山 津山", 広島: "宮島 厳島 尾道 福山 しまなみ 呉市",
  山口: "下関 萩 角島 岩国 秋吉台 長門", 徳島: "鳴門 祖谷 阿南", 香川: "高松 小豆島 直島 琴平 金毘羅 金刀比羅 丸亀", 愛媛: "松山 道後 今治 宇和島 しまなみ", 高知: "四万十 桂浜 足摺 室戸",
  福岡: "博多 太宰府 門司 小倉 北九州 糸島 柳川 天神", 佐賀: "唐津 有田 嬉野 武雄 呼子", 長崎: "佐世保 ハウステンボス 五島 雲仙 対馬 壱岐 島原", 熊本: "阿蘇 黒川温泉 天草 人吉",
  大分: "別府 湯布院 由布院 臼杵 国東", 宮崎: "高千穂 日南 青島神社 都城", 鹿児島: "指宿 屋久島 奄美 霧島 種子島 桜島 与論", 沖縄: "那覇 石垣 宮古島 西表 竹富 恩納 美ら海 名護 久米島 波照間 与那国",
};
const add = (m: Map<string, number[]>, k: string, i: number) => m.set(k, [...new Set([...(m.get(k) ?? []), i])]);
const FULL = new Map<string, number[]>(), WORDS = new Map<string, number[]>();
PREFS.forEach((p, i) => {
  add(WORDS, p, i);
  const full = p === "北海道" ? p : p + (p === "東京" ? "都" : p === "京都" || p === "大阪" ? "府" : "県");
  add(WORDS, full, i); add(FULL, full, i);
  for (const w of PLACES[p]?.split(" ") ?? []) add(WORDS, w, i);
});
add(WORDS, "富士山", PREFS.indexOf("山梨")); add(WORDS, "富士山", PREFS.indexOf("静岡"));
// 長い言葉から先に読む(「東京都」の中の「京都」、「和歌山」の中の「山」などを拾わない)
const re = (m: Map<string, number[]>) => new RegExp([...m.keys()].sort((a, b) => b.length - a.length).join("|"), "g");
const RW = re(WORDS), RF = re(FULL);
const find = (s: string, r: RegExp, m: Map<string, number[]>) => (s.match(r) ?? []).flatMap((w) => m.get(w)!);

/** 文章に出てくる都道府県の番号(0=北海道 … 46=沖縄) */
export const prefsIn = (s: string) => [...new Set(find(s, RW, WORDS))].sort((a, b) => a - b);
/** 旅行で行く都道府県。行き先と名前から読み、予定の場所は「石川県」のような正式な名前だけを読む */
export function prefsOf(t: Pick<Trip, "title" | "destination">, items: Item[]): number[] {
  const out = new Set(prefsIn(`${t.destination}\n${t.title}`));
  for (const i of items) if (i.kind !== "move" && i.kind !== "todo") for (const p of find(i.place, RF, FULL)) out.add(p);
  return [...out].sort((a, b) => a - b);
}

export type PrefState = "done" | "plan" | "idea";
export const PREF_STATE: Record<PrefState, string> = { done: "行った", plan: "予定", idea: "検討中" };
/** 地図の色の段階。行った回数で4つに分ける */
export type Level = "l10" | "l4" | "l2" | "l1" | "plan" | "idea";
export const LEVEL: Record<Level, string> = { l1: "1回", l2: "2〜3回", l4: "4〜9回", l10: "10回以上", plan: "予定", idea: "検討中" };
export const levelOf = (n: number): Level => (n >= 10 ? "l10" : n >= 4 ? "l4" : n >= 2 ? "l2" : "l1");
/** 出発した旅行は「行った」、日程未定は「検討中」 */
export const tripState = (t: Trip, now = today()): PrefState => (!t.start_date ? "idea" : t.start_date <= now ? "done" : "plan");

/** 自分のマップに数える旅行か。選んでいなければ、自分が作った旅行だけを数える */
export const counted = (s: Snapshot, t: Trip, me: string) => s.went.find((w) => w.trip_id === t.id)?.went ?? t.created_by === me;
/** ほかの人が作った旅行で、数えるかをまだ選んでいないもの */
export const undecided = (s: Snapshot, me: string) => s.trips.filter((t) => t.created_by !== me && !s.went.some((w) => w.trip_id === t.id));
/** このアプリを使う前に行った回数(手で入れた分) */
export const before = (s: Snapshot, pref: number) => s.visits.find((v) => v.pref === pref + 1)?.count ?? 0;

export interface PrefRow { pref: number; state: PrefState; level: Level; count: number; trips: Trip[] }
export function prefRows(s: Snapshot, me: string, now = today()): PrefRow[] {
  const by = new Map<number, Trip[]>();
  for (const t of s.trips) if (counted(s, t, me)) for (const p of prefsOf(t, tripItems(s, t.id))) by.set(p, [...(by.get(p) ?? []), t]);
  for (const v of s.visits) if (v.count && !by.has(v.pref - 1)) by.set(v.pref - 1, []);
  const rank: PrefState[] = ["done", "plan", "idea"];
  return [...by].map(([pref, trips]) => {
    const count = before(s, pref) + trips.filter((t) => tripState(t, now) === "done").length;
    const state = count ? "done" : rank.find((r) => trips.some((t) => tripState(t, now) === r))!;
    return { pref, state, count, level: state === "done" ? levelOf(count) : state, trips: trips.sort((a, b) => (b.start_date ?? "9999").localeCompare(a.start_date ?? "9999")) };
  }).sort((a, b) => rank.indexOf(a.state) - rank.indexOf(b.state) || b.count - a.count || a.pref - b.pref);
}
