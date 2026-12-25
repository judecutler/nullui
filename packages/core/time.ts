// Naive local times as "YYYY-MM-DDTHH:mm" strings. No zones: a personal calendar lives in one.
import type { CalEvent, Slot } from "../schema/index.ts";

const p2 = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const day = (s: string) => s.slice(0, 10);
export function parse(s: string): Date {
  const [y, mo, d, h, mi] = s.split(/[-T:]/).map(Number);
  return new Date(y ?? 1970, (mo ?? 1) - 1, d ?? 1, h ?? 0, mi ?? 0);
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
export const at = (d: Date, h: number, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
/** Monday of the week containing d. */
export const weekStart = (d: Date) => at(addDays(d, -((d.getDay() + 6) % 7)), 0);

export const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const clock = (d: Date) => `${d.getHours()}:${p2(d.getMinutes())}`;
export const dayLabel = (d: Date) => `${SHORT[d.getDay()]} ${d.getDate()}`;

/** "tuesday 3pm", "tomorrow at 10:30", "fri 9" → a start time on or after now. Null when no day or time is present. */
export function parseWhen(text: string, now: Date): { start: Date; rest: string } | null {
  const t = text.toLowerCase();
  const dayRe = /\b(today|tomorrow|sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/;
  const timeRe = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/;
  const dm = dayRe.exec(t);
  if (!dm) return null;
  const without = t.replace(dm[0], " ").replace(/\bnoon\b/, "12pm").replace(/\bmidnight\b/, "12am");
  const tm = timeRe.exec(without);
  if (!tm) return null;
  let h = Number(tm[1]);
  const mi = Number(tm[2] ?? 0);
  if (tm[3] === "pm" && h < 12) h += 12;
  if (tm[3] === "am" && h === 12) h = 0;
  if (!tm[3] && h >= 1 && h <= 7) h += 12; // a bare "3" means the afternoon
  if (h > 23 || mi > 59) return null;
  let base: Date;
  if (dm[1] === "today") base = now;
  else if (dm[1] === "tomorrow") base = addDays(now, 1);
  else {
    const target = DAYS.findIndex((d) => d.startsWith(dm[1]!.slice(0, 3)));
    let delta = (target - now.getDay() + 7) % 7;
    if (delta === 0 && at(now, h, mi) <= now) delta = 7;
    base = addDays(now, delta);
  }
  const rest = without.replace(tm[0], " ").replace(/\b(on|at|next|this)\b/g, " ").replace(/\s+/g, " ").trim();
  return { start: at(base, h, mi), rest };
}

export type Window = { from: number; to: number; skip: number[] };

/** What a scheduling request allows, read from its wording. */
export function readWindow(text: string): Window & { minutes: number } {
  const t = text.toLowerCase();
  const minutes = /(\d+)\s*min/.test(t) ? Number(/(\d+)\s*min/.exec(t)![1]) : /half an hour/.test(t) ? 30 : /\ban hour\b|\b1 hour\b/.test(t) ? 60 : 30;
  const w: Window = /\bafternoon/.test(t) ? { from: 13, to: 18, skip: [] } : /\bmorning/.test(t) ? { from: 9, to: 12, skip: [] } : { from: 9, to: 18, skip: [] };
  const ex = /except\s+(\w+)/.exec(t);
  if (ex) { const i = DAYS.findIndex((d) => d.startsWith(ex[1]!.slice(0, 3))); if (i >= 0) w.skip.push(i); }
  return { ...w, minutes };
}

/** First free slot of the given length on each weekday of the week starting at `monday`. */
export function freeSlots(events: CalEvent[], monday: Date, w: Window, minutes: number, max = 3): Slot[] {
  const out: Slot[] = [];
  for (let i = 0; i < 5 && out.length < max; i++) {
    const d = addDays(monday, i);
    if (w.skip.includes(d.getDay())) continue;
    const busy = events.filter((e) => day(e.start) === day(iso(d))).map((e) => [parse(e.start).getTime(), parse(e.end).getTime()] as const).sort((a, b) => a[0] - b[0]);
    let cursor = at(d, w.from).getTime();
    const end = at(d, w.to).getTime();
    for (const [s, e] of [...busy, [end, end] as const]) {
      if (s - cursor >= minutes * 60000) break;
      cursor = Math.max(cursor, e);
    }
    if (cursor + minutes * 60000 <= end) {
      const s = new Date(cursor), e = new Date(cursor + minutes * 60000);
      out.push({ start: iso(s), end: iso(e), label: `${dayLabel(s)} · ${clock(s)}`, spoken: `${NAMES[s.getDay()]} at ${clock(s)}` });
    }
  }
  return out;
}
