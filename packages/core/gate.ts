// The design gate. Every view passes through here before it renders. A view that breaks a
// rule is repaired, so the user never sees one that failed. Rules come from docs/EXPERIENCE.md.
import type { ViewSpec } from "../schema/index.ts";

export const LIMITS = { results: 6, snippetChars: 220, titleChars: 110, summaryChars: 700, answerLines: 5, options: 4, lineChars: 96, quoteChars: 280, queue: 12, days: 7, extractChars: 900 };

export type Verdict = { view: ViewSpec; repairs: string[] };

const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");

export function gate(input: ViewSpec): Verdict {
  const view: ViewSpec = structuredClone(input);
  const repairs: string[] = [];
  const b = view.body;
  const note = (r: string) => repairs.push(r);

  if (view.sources.length === 0) {
    note("no source: every view must say where its data came from");
    view.sources = [{ label: "source unknown" }];
  }
  switch (b.pattern) {
    case "answer":
      if (b.lines.length > LIMITS.answerLines) { note("answer trimmed to five lines"); b.lines = b.lines.slice(0, LIMITS.answerLines); }
      for (const l of b.lines) if (l.text.length > LIMITS.lineChars) { note("line clipped"); l.text = clip(l.text, LIMITS.lineChars); }
      break;
    case "decide":
      if (b.options.length > LIMITS.options) { note("options trimmed to four"); b.options = b.options.slice(0, LIMITS.options); }
      if (b.quote.length > LIMITS.quoteChars) { note("quote clipped"); b.quote = clip(b.quote, LIMITS.quoteChars); }
      if (b.chosen !== undefined && !b.options[b.chosen]) { note("chosen option out of range"); b.chosen = undefined; }
      break;
    case "watch":
      if (b.queue.length > LIMITS.queue) { note("queue trimmed"); b.queue = b.queue.slice(0, LIMITS.queue); }
      if (!b.queue[b.index]) { note("index out of range"); b.index = 0; }
      break;
    case "track":
      if (b.days.length > LIMITS.days) { note("forecast trimmed to a week"); b.days = b.days.slice(0, LIMITS.days); }
      break;
    case "results":
      if (b.items.length > LIMITS.results) { note("results trimmed to six"); b.items = b.items.slice(0, LIMITS.results); }
      for (const r of b.items) {
        if (r.title.length > LIMITS.titleChars) { note("title clipped"); r.title = clip(r.title, LIMITS.titleChars); }
        if (r.snippet.length > LIMITS.snippetChars) { note("snippet clipped"); r.snippet = clip(r.snippet, LIMITS.snippetChars); }
      }
      if (b.summary) {
        // A summary may only point at the results on screen. Links and out-of-range citations are removed.
        const before = b.summary.text;
        let t = before.replace(/https?:\/\/\S+/g, "").replace(/\[(\d+)\]/g, (m, n) => (Number(n) >= 1 && Number(n) <= b.items.length ? m : "")).replace(/\s{2,}/g, " ").trim();
        if (t.length > LIMITS.summaryChars) t = clip(t, LIMITS.summaryChars);
        if (t !== before) note("summary cleaned");
        if (!/\[\d+\]/.test(t)) { note("summary without a citation dropped"); b.summary = undefined; } else b.summary.text = t;
      }
      break;
    case "profile":
      if (b.facts.length > 12) { note("profile trimmed"); b.facts = b.facts.slice(0, 12); }
      break;
    case "read":
      if (b.extract.length > LIMITS.extractChars) { note("extract clipped"); b.extract = clip(b.extract, LIMITS.extractChars); }
      break;
  }
  view.theme.scale = Math.min(1.6, Math.max(0.8, view.theme.scale));
  return { view, repairs };
}
