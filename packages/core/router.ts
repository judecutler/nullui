// One prompt in, a stream of view events out. Each prompt stops at the cheapest tier that answers it.
//   tier 0  the current view or the cache answers it         no network, no model
//   tier 1  rules parse it and a recipe or account fills it  no model
//   tier 2  a model parses it, then tier 1 fills it
import type { Action, Body, Intent, Message, Pattern, Source, StreamEvent, ViewSpec } from "../schema/index.ts";
import { compute } from "./calc.ts";
import type { Fetcher } from "./fetch.ts";
import { gate } from "./gate.ts";
import { parseIntent, patternFor, signature } from "./intent.ts";
import { readManifest, searchVideos, type Site } from "./manifest.ts";
import type { ModelProvider } from "./models.ts";
import type { Accounts } from "./providers/accounts.ts";
import { forecast, geocode, search, summary, videos, type Place } from "./resolvers/web.ts";
import type { Store } from "./store.ts";
import { addDays, at, clock, day, freeSlots, iso, parse, readWindow, weekStart } from "./time.ts";

/** `sites` are origins the user prefers. Those that publish a manifest are asked first, before any recipe. */
export type Deps = { accounts: Accounts; fetcher: Fetcher; store: Store; model: ModelProvider | null; now: () => Date; undoMs: number; defaultPlace: string; sites?: string[]; status?: () => { browser: boolean; liveWeb: boolean } };

const CACHE_MS = 60_000;
const REPHRASE_MS = 15_000;
const PROPER = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|\b(january|february|march|april|june|july|august|september|october|november|december)\b/g;
const sentence = (s: string) => { const t = s.trim().replace(/\bi\b/g, "I").replace(/\bi'/g, "I'").replace(PROPER, (w) => w[0]!.toUpperCase() + w.slice(1)); return t ? t[0]!.toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : ".") : ""; };
const first = (s: string) => s.split(/(?<=[.?!])\s/)[0] ?? s;
const automated = (m: Message) => /noreply|no-reply|newsletter|notifications?@/.test(m.fromAddress);

export class Nullui {
  current: ViewSpec | null = null;
  private history: ViewSpec[] = [];
  private cache = new Map<string, { view: ViewSpec; at: number }>();
  private held = new Map<string, { timer: ReturnType<typeof setTimeout> | null; undo: () => Promise<void>; commit: () => Promise<void> }>();
  private last: { prompt: string; at: number; acted: boolean; missed: boolean } | null = null;
  private seq = 0;
  private missed = false;
  /** Recent views by id, so the canvas can jump straight back to any of them. */
  private seen = new Map<string, ViewSpec>();

  constructor(private d: Deps) {}

  private async contacts() { return [...new Set((await this.d.accounts.mail()).filter((m) => !automated(m)).map((m) => m.from))]; }

  /** Resolve a prompt. `speculative` runs fill the cache without touching the session or the log. */
  async *resolve(raw: string, speculative = false): AsyncGenerator<StreamEvent> {
    const t0 = performance.now();
    const now = this.d.now();
    const key = raw.trim().toLowerCase();
    const prompt = this.d.store.alias(key) ?? raw;
    const ctx = { contacts: await this.contacts(), viewing: this.current?.body.pattern ?? null, now };
    let intent = parseIntent(prompt, ctx);
    let tier = 1;
    if (intent.verb === "unknown" && this.d.model && !speculative) {
      const m = await this.d.model.parseIntent(prompt).catch(() => null);
      if (m) { intent = m; tier = 2; }
    }
    if (speculative && (intent.refersToView || intent.verb === "unknown")) return;

    if (!speculative) {
      // A quick second prompt after a miss is a correction. Remember what the first one meant.
      if (this.last && this.last.missed && !this.last.acted && now.getTime() - this.last.at < REPHRASE_MS && intent.verb !== "unknown" && !intent.refersToView)
        this.d.store.learnAlias(this.last.prompt, raw.trim());
      this.d.store.record({ kind: "prompt", prompt: raw, signature: signature(intent) }, now);
    }

    let view: ViewSpec | null = null;
    if (intent.refersToView && this.current) { view = await this.onCurrent(intent); tier = 0; }
    const sig = signature(intent);
    if (!view) {
      const hit = this.cache.get(sig);
      if (hit && now.getTime() - hit.at < CACHE_MS) { view = { ...hit.view, id: this.id(), theme: this.d.store.theme(hit.view.body.pattern) }; tier = 0; }
    }
    if (!view) {
      if (!speculative) yield { type: "skeleton", pattern: patternFor(intent) };
      const { body, sources } = await this.build(intent);
      view = gate({ id: this.id(), intent, body, sources, theme: this.d.store.theme(body.pattern), tier }).view;
      const missed = body.pattern === "answer" && sources[0]?.label === "Search the web";
      if (!missed && !intent.refersToView && intent.verb !== "profile" && intent.verb !== "status") this.cache.set(sig, { view, at: now.getTime() });
      this.missed = missed;
    }
    if (speculative) return;
    view = { ...view, tier };
    if (this.current && this.current.id !== view.id && intent.verb !== "navigate") this.history.push(this.current);
    this.current = view;
    this.seen.set(view.id, view);
    if (this.seen.size > 60) this.seen.delete(this.seen.keys().next().value!);
    const ms = Math.round(performance.now() - t0);
    this.last = { prompt: key, at: now.getTime(), acted: false, missed: tier !== 0 && this.missed };
    this.d.store.record({ kind: "view", signature: sig, pattern: view.body.pattern, tier, ms }, now);
    yield { type: "view", view, ms };
  }

  private manifests: Promise<Site[]> | null = null;
  private sites() {
    return (this.manifests ??= Promise.all((this.d.sites ?? []).map((o) => readManifest(this.d.fetcher, o))).then((all) => all.filter((s): s is Site => s !== null)));
  }

  /** Return to an earlier view of this session. */
  show(id: string): ViewSpec | null {
    const v = this.seen.get(id);
    if (!v) return null;
    if (this.current && this.current.id !== id) this.history.push(this.current);
    this.current = { ...v, theme: this.d.store.theme(v.body.pattern) };
    return this.current;
  }

  private id() { return `v${++this.seq}`; }

  /** Prompts that act on what is already on screen. */
  private async onCurrent(intent: Intent): Promise<ViewSpec | null> {
    const cur = this.current!;
    const b = cur.body;
    if (intent.verb === "navigate") return this.history.pop() ?? cur;
    if (intent.verb === "adjust") {
      const s = this.d.store.state;
      for (const w of intent.object.split(" ")) {
        if (w === "darker") s.tone = "ink";
        if (w === "lighter") s.tone = "paper";
        const step = w === "bigger" || w === "larger" ? 0.15 : w === "smaller" ? -0.15 : 0;
        if (step) s.scale[b.pattern] = Math.min(1.6, Math.max(0.8, Math.round(((s.scale[b.pattern] ?? 1) + step) * 100) / 100));
      }
      this.d.store.save();
      this.d.store.record({ kind: "adjust", prompt: intent.object, pattern: b.pattern }, this.d.now());
      return { ...cur, theme: this.d.store.theme(b.pattern) };
    }
    if (intent.verb === "watch" && b.pattern === "watch") {
      const n = b.queue.length;
      return { ...cur, id: this.id(), body: { ...b, index: (b.index + Number(intent.constraints.step) + n) % n } };
    }
    if (intent.verb === "message" && (b.pattern === "compose" || b.pattern === "decide")) {
      const thread = b.pattern === "compose" ? b.thread : (await this.d.accounts.mail()).filter((m) => m.id === b.draft.inReplyTo);
      const body: Body = { pattern: "compose", thread, draft: { ...b.draft, body: sentence(intent.constraints.say ?? "") } };
      return gate({ ...cur, id: this.id(), intent, body }).view;
    }
    return null;
  }

  private async build(intent: Intent): Promise<{ body: Body; sources: Source[] }> {
    const { accounts, fetcher } = this.d;
    const now = this.d.now();
    const miss = (): { body: Body; sources: Source[] } => ({
      body: { pattern: "answer", lines: [{ text: `Nothing I can reach answers “${intent.raw.trim()}” yet.` }] },
      sources: [{ label: "Search the web", url: `https://duckduckgo.com/?q=${encodeURIComponent(intent.raw.trim())}` }],
    });
    try {
      switch (intent.verb) {
        case "watch": {
          for (const site of await this.sites()) {
            const hit = await searchVideos(fetcher, site, intent.object).catch(() => null);
            if (hit) return { body: { pattern: "watch", index: 0, queue: hit.data }, sources: [hit.source] };
          }
          const v = await videos(fetcher, intent.object);
          return { body: { pattern: "watch", index: 0, queue: v.data }, sources: [v.source] };
        }
        case "track": {
          const place: Place | null = intent.constraints.place ? await geocode(fetcher, intent.constraints.place) : (this.d.store.state.home ?? (await geocode(fetcher, this.d.defaultPlace)));
          if (!place) return miss();
          const f = await forecast(fetcher, place);
          const days = intent.constraints.span === "weekend" ? f.data.filter((d) => [0, 6].includes(parse(d.date + "T12:00").getDay())).slice(0, 2) : f.data;
          return { body: { pattern: "track", place: place.name, days: days.length ? days : f.data }, sources: [f.source] };
        }
        case "read": {
          const s = await summary(fetcher, intent.object);
          return s ? { body: { pattern: "read", ...s.data }, sources: [s.source] } : miss();
        }
        case "brief": {
          const mail = (await accounts.mail()).filter((m) => m.unread);
          const today = await accounts.events(now, at(addDays(now, 1), 0));
          const lines = [
            ...mail.filter((m) => !automated(m)).map((m) => ({ text: `${m.from} · ${m.subject}`, detail: first(m.body), prompt: m.from })),
            ...mail.filter((m) => automated(m) && /\btoday\b/i.test(`${m.subject} ${m.body}`)).map((m) => ({ text: m.subject, detail: first(m.body) })),
            ...today.map((e) => ({ text: `${e.title} at ${clock(parse(e.start))}`, prompt: "what's on this week" })),
          ];
          return { body: { pattern: "answer", lines: lines.length ? lines : [{ text: "Nothing needs you today." }] }, sources: [accounts.source] };
        }
        case "message": {
          const mail = await accounts.mail();
          if (!intent.object) return { body: { pattern: "answer", lines: mail.filter((m) => !automated(m)).map((m) => ({ text: `${m.from} · ${m.subject}`, detail: first(m.body), prompt: m.from })) }, sources: [accounts.source] };
          const thread = mail.filter((m) => m.from === intent.object).sort((a, b) => b.at.localeCompare(a.at));
          const m = thread[0];
          if (!m) return miss();
          const short = m.from.split(" ")[0]!;
          const draft = { to: m.from, toAddress: m.fromAddress, subject: `Re: ${m.subject}`, body: "", inReplyTo: m.id };
          if (/\b(call|meet|chat|minutes|catch up)\b/i.test(m.body) && /\b(week|tomorrow|time|when)\b/i.test(m.body)) {
            const w = readWindow(m.body);
            const monday = weekStart(addDays(now, /next week/i.test(m.body) ? 7 : 0));
            const week = await accounts.events(monday, addDays(monday, 5));
            const options = freeSlots(week, monday, w, w.minutes);
            return { body: { pattern: "decide", from: m.from, quote: m.body, week, options, draft: { ...draft, body: `Hi ${short},\n\n{slot} works for me. I'll send an invite.\n\n${accounts.me}` } }, sources: [accounts.source] };
          }
          return { body: { pattern: "compose", thread: [m], draft }, sources: [accounts.source] };
        }
        case "schedule": {
          if (intent.constraints.create) {
            const start = parse(intent.constraints.start!);
            const ev = { id: `n${now.getTime()}`, title: sentence(intent.object).replace(/\.$/, ""), start: iso(start), end: iso(new Date(start.getTime() + 3600000)), ghost: true };
            const monday = weekStart(start);
            const events = await accounts.events(monday, addDays(monday, 7));
            const pending: Action = { kind: "calendar.create", label: `Add ${ev.title}`, event: ev };
            return { body: { pattern: "agenda", weekStart: iso(monday), events: [...events, ev], pending }, sources: [accounts.source] };
          }
          const monday = weekStart(addDays(now, intent.constraints.week === "next" ? 7 : 0));
          return { body: { pattern: "agenda", weekStart: iso(monday), events: await accounts.events(monday, addDays(monday, 7)) }, sources: [accounts.source] };
        }
        case "compute":
          return { body: { pattern: "answer", lines: [{ text: compute(intent.raw) ?? "" }] }, sources: [{ label: "computed on this device" }] };
        case "status": {
          const st = this.d.status?.() ?? { browser: false, liveWeb: false };
          const sites = (await this.sites()).map((s) => s.manifest.site.name);
          return { body: { pattern: "answer", lines: [
            { text: st.browser ? "Your browser is connected" : "Your browser is not connected", detail: st.browser ? "Pages are read inside the accounts you are signed in to there." : "Load the extension from apps/extension in Chrome, then open this page in Chrome." },
            { text: this.d.model ? `Model: ${this.d.model.name}` : "No model connected", detail: this.d.model ? "Used only for prompts the built-in rules cannot place, and for summaries." : "Built-in rules place prompts. Anything else gets web results with no summary." },
            { text: st.liveWeb ? "Web data is live" : "Web data is sample data", detail: st.liveWeb ? "Recipes fetch from the real sites." : "Started with NULLUI_FIXTURES=1. Nothing shown is current." },
            { text: "Mail and calendar are sample data", detail: "Real accounts are not wired in yet." },
            ...(sites.length ? [{ text: `Preferred sites: ${sites.join(", ")}` }] : []),
          ] }, sources: [{ label: "this device" }] };
        }
        case "profile": {
          const s = this.d.store.state;
          const forget = (key: string): Action => ({ kind: "profile.forget", label: "Forget", key });
          const prompts = s.log.filter((e) => e.kind === "prompt");
          const byVerb = new Map<string, number>();
          for (const e of prompts) { const v = e.signature?.split("|")[0] ?? "unknown"; byVerb.set(v, (byVerb.get(v) ?? 0) + 1); }
          const top = [...byVerb].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([v, n]) => `${v} ${n}`).join(", ");
          const facts = [
            ...(prompts.length ? [{ label: "History", value: `${prompts.length} prompts kept on this device. Most asked: ${top}.`, forget: forget("log") }] : []),
            ...(s.tone !== "paper" ? [{ label: "Tone", value: "You prefer the dark tone.", forget: forget("tone") }] : []),
            ...Object.entries(s.scale).map(([p, n]) => ({ label: "Size", value: `You read ${p} views at ${Math.round((n ?? 1) * 100)}%.`, forget: forget(`scale:${p}`) })),
            ...Object.entries(s.aliases).filter(([, a]) => a.n >= 2).map(([from, a]) => ({ label: "Meaning", value: `When you type “${from}” you mean “${a.to}”.`, forget: forget(`alias:${from}`) })),
            ...(s.home ? [{ label: "Home", value: s.home.name, forget: forget("home") }] : []),
          ];
          return { body: { pattern: "profile", facts: facts.length ? facts : [{ label: "Nothing yet", value: "Nullui has learned nothing about you." }], erase: { kind: "profile.forget", label: "Forget everything", key: "all" } }, sources: [{ label: "kept only on this device" }] };
        }
        case "compare": case "find": case "unknown": {
          // No recipe knows this. Search the web and show what is there, with a cited summary if a model is connected.
          const found = await search(fetcher, intent.raw.trim());
          if (!found.data.length) return miss();
          const items = found.data.slice(0, 6);
          const text = this.d.model ? await this.d.model.answer(intent.raw.trim(), items.map((r) => `${r.title}. ${r.snippet}`)).catch(() => null) : null;
          return { body: { pattern: "results", query: intent.raw.trim(), items, ...(text ? { summary: { text, by: this.d.model!.name } } : {}) }, sources: [found.source] };
        }
      }
    } catch (e) {
      if (!/no fixture/.test((e as Error).message)) console.error(`[nullui] ${intent.verb} failed:`, (e as Error).message);
    }
    return miss();
  }

  /** Run side effects from a user gesture. Mail waits out the undo window before it leaves. Returns a token for undo. */
  async act(actions: Action[]): Promise<{ token: string; undoMs: number }> {
    const token = `a${++this.seq}`;
    const { accounts } = this.d;
    const undos: Array<() => Promise<void>> = [];
    const commits: Array<() => Promise<void>> = [];
    for (const a of actions) {
      if (a.kind === "calendar.create") { await accounts.createEvent(a.event); undos.push(() => accounts.removeEvent(a.event.id)); }
      else if (a.kind === "profile.forget") { const before = this.d.store.snapshot(); this.d.store.forget(a.key); undos.push(async () => this.d.store.restore(before)); }
      else commits.push(() => accounts.send(a.draft));
    }
    // Once mail has left, the whole gesture is past undoing. A gesture with only reversible effects stays undoable.
    const commit = async () => { if (commits.length) this.held.delete(token); for (const c of commits) await c(); };
    const timer = this.d.undoMs > 0 ? setTimeout(commit, this.d.undoMs) : null;
    this.held.set(token, { timer, commit, undo: async () => { for (const u of undos) await u(); } });
    if (!timer) await commit();
    this.cache.clear();
    if (this.last) this.last.acted = true;
    this.d.store.record({ kind: "act", prompt: actions.map((a) => a.kind).join("+") }, this.d.now());
    return { token, undoMs: this.d.undoMs };
  }

  async undo(token: string): Promise<boolean> {
    const h = this.held.get(token);
    if (!h) return false;
    if (h.timer) clearTimeout(h.timer);
    this.held.delete(token);
    await h.undo();
    this.cache.clear();
    this.d.store.record({ kind: "undo" }, this.d.now());
    return true;
  }
}

export { day };
export type { Pattern };
