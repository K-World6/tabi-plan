import { addDays, dow, range } from "./dates";
import { dayItems, tripItems } from "./logic";
import type { Item, Snapshot, Trip } from "./types";

export const LANES = 2; // 1日に帯で見せる旅行の数。超えた分は「+1」と出す
export interface Band { trip: Trip; lane: number; from: number; to: number; head: boolean; tail: boolean }
export interface Day { date: string; more: number; move: boolean; stay: boolean; any: boolean }
export interface Week { days: (Day | null)[]; bands: Band[] }
export interface Month { ym: string; weeks: Week[] }

const last = (t: Trip) => t.end_date ?? t.start_date!;
/** その日に関わる旅行と、その日の予定 */
export function onDay(s: Snapshot, date: string): { trip: Trip; items: Item[] }[] {
  return s.trips.map((trip) => ({ trip, items: dayItems(tripItems(s, trip.id), date) }))
    .filter(({ trip: t, items }) => items.length || (t.start_date && t.start_date <= date && date <= last(t)))
    .sort((a, b) => (a.trip.start_date ?? "9999").localeCompare(b.trip.start_date ?? "9999"));
}

/** 今月と、旅行のある月の表。帯の段は、月や週をまたいでも変わらない */
export function months(s: Snapshot, now: string): Month[] {
  const dated = s.trips.filter((t) => t.start_date).sort((a, b) => a.start_date!.localeCompare(b.start_date!) || last(b).localeCompare(last(a)));
  const ends: string[] = [], lane = new Map<string, number>();
  for (const t of dated) {
    let n = ends.findIndex((e) => e < t.start_date!);
    if (n < 0) n = ends.length;
    ends[n] = last(t); lane.set(t.id, n);
  }
  const live = s.items.filter((i) => !i.deleted_at && i.day && i.kind !== "todo");
  const by = new Map<string, Item[]>();
  for (const i of live) by.set(i.day!, [...(by.get(i.day!) ?? []), i]);
  const yms = new Set([now.slice(0, 7), ...by.keys()].map((d) => d.slice(0, 7)));
  for (const t of dated) for (const d of range(t.start_date, last(t))) yms.add(d.slice(0, 7));

  return [...yms].sort().map((ym) => {
    const first = `${ym}-01`, weeks: Week[] = [];
    for (let sun = addDays(first, -dow(first)); sun.slice(0, 7) <= ym; sun = addDays(sun, 7)) {
      const dates = Array.from({ length: 7 }, (_, i) => addDays(sun, i));
      const inMonth = dates.filter((d) => d.slice(0, 7) === ym), a = inMonth[0], z = inMonth[inMonth.length - 1];
      const here = dated.filter((t) => t.start_date! <= z && last(t) >= a);
      const bands = here.filter((t) => lane.get(t.id)! < LANES).map((trip) => {
        const from = trip.start_date! > a ? trip.start_date! : a, to = last(trip) < z ? last(trip) : z;
        return { trip, lane: lane.get(trip.id)!, from: dates.indexOf(from), to: dates.indexOf(to), head: from === trip.start_date, tail: to === last(trip) };
      });
      const days = dates.map((date) => {
        if (date.slice(0, 7) !== ym) return null;
        const items = by.get(date) ?? [], ts = here.filter((t) => t.start_date! <= date && date <= last(t));
        return { date, more: ts.filter((t) => lane.get(t.id)! >= LANES).length, move: items.some((i) => i.kind === "move"), stay: items.some((i) => i.kind === "stay"), any: ts.length > 0 || items.length > 0 };
      });
      weeks.push({ days, bands });
    }
    return { ym, weeks };
  });
}
