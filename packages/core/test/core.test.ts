import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { StreamEvent, ViewSpec } from "../../schema/index.ts";
import { ViewSpec as ViewSchema } from "../../schema/index.ts";
import { FIXTURES, fixtureFetcher } from "../fetch.ts";
import { gate } from "../gate.ts";
import { parseIntent } from "../intent.ts";
import { openAICompatible } from "../models.ts";
import { SampleAccounts } from "../providers/accounts.ts";
import { Nullui } from "../router.ts";
import { Store } from "../store.ts";
import { freeSlots, parseWhen, readWindow, weekStart } from "../time.ts";

const NOW = new Date(2026, 11, 28, 9, 0); // Monday 28 Dec 2026, 09:00
const fixtures = fileURLToPath(new URL("../../../fixtures", import.meta.url));

function make(over: Partial<ConstructorParameters<typeof Nullui>[0]> = {}) {
  let now = NOW;
  const accounts = new SampleAccounts(NOW);
  const store = new Store(null);
  const n = new Nullui({ accounts, fetcher: fixtureFetcher(fixtures, FIXTURES), store, model: null, now: () => now, undoMs: 0, defaultPlace: "Tokyo", ...over });
  const ask = async (p: string): Promise<{ view: ViewSpec; events: StreamEvent[] }> => {
    const events: StreamEvent[] = [];
    for await (const e of n.resolve(p)) events.push(e);
    const v = events.find((e) => e.type === "view");
    assert.ok(v && v.type === "view", `no view for ${p}`);
    ViewSchema.parse(v.view);
    return { view: v.view, events };
  };
  return { n, ask, accounts, store, tick: (ms: number) => (now = new Date(now.getTime() + ms)) };
}

test("cat video plays the first real result through the official embed", async () => {
  const { ask } = make();
  const { view, events } = await ask("cat video");
  assert.equal(events[0]?.type, "skeleton");
  assert.equal(view.body.pattern, "watch");
  if (view.body.pattern !== "watch") return;
  assert.match(view.body.queue[0]!.embedUrl, /youtube-nocookie\.com\/embed\/J---aiyznGQ/);
  assert.equal(view.sources[0]!.label, "YouTube");
});

test("next advances the current view at tier 0", async () => {
  const { ask } = make();
  await ask("cat video");
  const { view, events } = await ask("next");
  assert.equal(view.tier, 0);
  assert.equal(events.length, 1, "no skeleton for a follow-up");
  assert.ok(view.body.pattern === "watch" && view.body.index === 1);
});

test("a repeated prompt is served from the cache at tier 0", async () => {
  const { ask } = make();
  assert.equal((await ask("weather this weekend")).view.tier, 1);
  const again = await ask("weather this weekend");
  assert.equal(again.view.tier, 0);
  assert.ok(again.view.body.pattern === "track" && again.view.body.days.length === 2);
});

test("speculation warms the cache without changing the screen", async () => {
  const { n, ask } = make();
  for await (const _ of n.resolve("cat video", true)) assert.fail("speculation must not emit");
  assert.equal(n.current, null);
  assert.equal((await ask("cat video")).view.tier, 0);
});

test("the brief answers in lines and draws no inbox", async () => {
  const { ask } = make();
  const { view } = await ask("anything important today?");
  assert.equal(view.body.pattern, "answer");
  if (view.body.pattern !== "answer") return;
  const text = view.body.lines.map((l) => l.text).join("\n");
  assert.match(text, /Dana Okafor/);
  assert.match(text, /parcel arrives today/);
  assert.match(text, /1:1 with Priya at 15:00/);
  assert.doesNotMatch(text, /Weekly Fold/, "newsletters are not important");
  assert.ok(view.sources[0]!.sample, "sample data is labelled as sample");
});

test("a scheduling email becomes a decision with real free slots", async () => {
  const { ask } = make();
  const { view } = await ask("dana");
  assert.equal(view.body.pattern, "decide");
  if (view.body.pattern !== "decide") return;
  // Next week: Mon 13-15 busy, Tue 13-14 busy, Wed free from 13:30, Thu 14-16 busy. Afternoons only, no Friday.
  assert.deepEqual(view.body.options.map((o) => o.label), ["Mon 4 · 15:00", "Tue 5 · 14:00", "Wed 6 · 13:30"]);
  assert.match(view.body.draft.body, /\{slot\} works for me/);
});

test("reply drafts on the open thread, and nothing is sent until the user acts", async () => {
  const { ask, accounts, n } = make();
  assert.equal((await ask("anything from mom?")).view.body.pattern, "compose");
  const { view } = await ask("reply that i'll be there sunday");
  assert.ok(view.body.pattern === "compose");
  if (view.body.pattern !== "compose") return;
  assert.equal(view.body.draft.body, "I'll be there Sunday.");
  assert.equal(view.body.draft.toAddress, "mom@family.example");
  assert.equal(accounts.sent.length, 0);
  await n.act([{ kind: "mail.send", label: "Send", draft: view.body.draft }]);
  assert.equal(accounts.sent.length, 1);
});

test("mail waits out the undo window, and undo stops it", async () => {
  const { ask, accounts, n } = make({ undoMs: 40 });
  const { view } = await ask("mom");
  assert.ok(view.body.pattern === "compose");
  if (view.body.pattern !== "compose") return;
  const a = await n.act([{ kind: "mail.send", label: "Send", draft: view.body.draft }]);
  assert.equal(accounts.sent.length, 0);
  assert.equal(await n.undo(a.token), true);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(accounts.sent.length, 0, "undone mail never leaves");
  const b = await n.act([{ kind: "mail.send", label: "Send", draft: view.body.draft }]);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(accounts.sent.length, 1);
  assert.equal(await n.undo(b.token), false, "too late to undo");
});

test("dentist tuesday 3pm previews a ghost event and creates it only on act", async () => {
  const { ask, accounts, n } = make();
  const { view } = await ask("dentist tuesday 3pm");
  assert.ok(view.body.pattern === "agenda" && view.body.pending?.kind === "calendar.create");
  if (view.body.pattern !== "agenda" || view.body.pending?.kind !== "calendar.create") return;
  assert.equal(view.body.pending.event.start, "2026-12-29T15:00");
  const week = () => accounts.events(new Date(2026, 11, 28), new Date(2027, 0, 4));
  assert.ok(!(await week()).some((e) => e.title === "Dentist"));
  const { token } = await n.act([view.body.pending]);
  assert.ok((await week()).some((e) => e.title === "Dentist"));
  await n.undo(token);
  assert.ok(!(await week()).some((e) => e.title === "Dentist"));
});

test("darker and bigger restyle the view and persist for the next one", async () => {
  const { ask } = make();
  await ask("what is wabi-sabi");
  const { view } = await ask("make it darker and bigger");
  assert.deepEqual(view.theme, { tone: "ink", scale: 1.15 });
  assert.equal(view.tier, 0);
  await ask("cat video");
  const again = await ask("what is wabi-sabi");
  assert.deepEqual(again.view.theme, { tone: "ink", scale: 1.15 });
});

test("an unsupported prompt gets an honest miss, never invented data", async () => {
  const { ask } = make();
  const { view } = await ask("teach my parrot to file taxes");
  assert.ok(view.body.pattern === "answer");
  if (view.body.pattern !== "answer") return;
  assert.match(view.body.lines[0]!.text, /Nothing I can reach/);
  assert.match(view.sources[0]!.url!, /duckduckgo/);
});

test("a rephrase after a miss is learned once it has worked twice", async () => {
  const { ask, tick } = make();
  for (let i = 0; i < 2; i++) {
    assert.equal((await ask("kitties")).view.body.pattern, "answer");
    tick(4000);
    assert.equal((await ask("cat video")).view.body.pattern, "watch");
    tick(60000);
  }
  assert.equal((await ask("kitties")).view.body.pattern, "watch");
});

test("a connected model places prompts the rules cannot", async () => {
  const fetchImpl = (async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"verb":"watch","object":"lofi beats","constraints":{}}' } }] }))) as typeof fetch;
  const { ask } = make({ model: openAICompatible({ baseUrl: "http://local/v1", model: "stub", fetchImpl }) });
  const { view } = await ask("something to focus to");
  assert.equal(view.body.pattern, "watch");
  assert.equal(view.tier, 2);
});

test("the gate repairs views that break the craft rules", () => {
  const lines = Array.from({ length: 9 }, (_, i) => ({ text: `line ${i} ` + "x".repeat(200) }));
  const { view, repairs } = gate({ id: "v", intent: parseIntent("x", { contacts: [], viewing: null, now: NOW }), body: { pattern: "answer", lines }, sources: [], theme: { scale: 1, tone: "paper" }, tier: 1 });
  assert.ok(view.body.pattern === "answer" && view.body.lines.length === 5 && view.body.lines[0]!.text.length <= 96);
  assert.equal(view.sources.length, 1);
  assert.ok(repairs.length >= 3);
});

test("the profile shows what was learned, and forgetting is real and undoable", async () => {
  const { ask, n, store, tick } = make({ undoMs: 40 });
  for (let i = 0; i < 2; i++) { await ask("kitties"); tick(4000); await ask("cat video"); tick(60000); }
  await ask("make it darker");
  const { view } = await ask("what do you know about me");
  assert.ok(view.body.pattern === "profile");
  if (view.body.pattern !== "profile") return;
  const text = view.body.facts.map((f) => `${f.label}: ${f.value}`).join("\n");
  assert.match(text, /History: 6 prompts/);
  assert.match(text, /Tone: You prefer the dark tone/);
  assert.match(text, /When you type “kitties” you mean “cat video”/);
  assert.equal(view.sources[0]!.label, "kept only on this device");

  const alias = view.body.facts.find((f) => f.label === "Meaning")!.forget!;
  const a = await n.act([alias]);
  assert.equal(store.alias("kitties"), null);
  await n.undo(a.token);
  assert.equal(store.alias("kitties"), "cat video", "undo brings it back");

  await n.act([view.body.erase]);
  assert.deepEqual([store.state.log.filter((e) => e.kind === "prompt").length, store.state.tone, Object.keys(store.state.aliases).length], [0, "paper", 0]);
  const after = await ask("what do you know about me");
  assert.ok(after.view.body.pattern === "profile" && after.view.body.facts.length === 1);
});

test("the rule parser holds its eval scores", async () => {
  const { score } = await import("../../../evals/run.ts");
  const set = JSON.parse((await import("node:fs")).readFileSync(new URL("../../../evals/prompts.json", import.meta.url), "utf8"));
  assert.equal((await score(set.dev)).misses.length, 0, "dev prompts are the ones the rules were tuned on");
  assert.ok((await score(set.holdout)).right >= 15, "holdout prompts were never tuned on. 15 of 20 is the measured floor");
});

test("time reading", () => {
  assert.equal(parseWhen("lunch fri 12:30", NOW)!.start.getDate(), 1);
  assert.equal(parseWhen("call monday 8am", NOW)!.start.getDate(), 4, "monday 8am has passed, so next monday");
  assert.equal(parseWhen("cat video", NOW), null);
  assert.deepEqual(readWindow("30 minutes, any afternoon except Friday"), { from: 13, to: 18, skip: [5], minutes: 30 });
  assert.equal(freeSlots([], weekStart(NOW), { from: 9, to: 18, skip: [] }, 60).length, 3);
});
