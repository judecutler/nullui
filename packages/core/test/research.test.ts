import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { ViewSpec } from "../../schema/index.ts";
import { FIXTURES, fixtureFetcher } from "../fetch.ts";
import { gate } from "../gate.ts";
import type { ModelProvider } from "../models.ts";
import { SampleAccounts } from "../providers/accounts.ts";
import { Nullui } from "../router.ts";
import { Store } from "../store.ts";

const fixtures = fileURLToPath(new URL("../../../fixtures", import.meta.url));
function make(model: ModelProvider | null) {
  const accounts = new SampleAccounts(new Date(2026, 11, 28, 9));
  const n = new Nullui({ accounts, fetcher: fixtureFetcher(fixtures, FIXTURES), store: new Store(null), model, now: () => new Date(2026, 11, 28, 9), undoMs: 0, defaultPlace: "Tokyo" });
  const ask = async (p: string): Promise<ViewSpec> => { for await (const e of n.resolve(p)) if (e.type === "view") return e.view; throw new Error("no view"); };
  return { ask, accounts };
}
const model = (reply: string, seen: string[][] = []): ModelProvider => ({ name: "stub", parseIntent: async () => null, answer: async (_q, passages) => { seen.push(passages); return reply; } });

test("a comparison becomes real results with their real addresses", async () => {
  const v = await make(null).ask("compare the three best e-ink tablets");
  assert.ok(v.body.pattern === "results");
  if (v.body.pattern !== "results") return;
  assert.deepEqual(v.body.items.map((r) => r.site), ["example-reviews.test", "paperlab.test", "forum.inkfans.test", "deskweekly.test"]);
  assert.equal(v.body.items[0]!.url, "https://www.example-reviews.test/e-ink-tablets-2026", "the search engine's redirect is unwrapped");
  assert.equal(v.body.summary, undefined);
  assert.equal(v.sources[0]!.label, "DuckDuckGo");
});

test("a connected model summarises with citations", async () => {
  const v = await make(model("The Kobo Elipsa 2E suits readers and the reMarkable Paper Pro suits note takers [1]. The Supernote Manta has the best pen feel [4].")).ask("compare the three best e-ink tablets");
  assert.ok(v.body.pattern === "results" && v.body.summary);
  if (v.body.pattern !== "results") return;
  assert.match(v.body.summary!.text, /Kobo Elipsa 2E.*\[1\].*\[4\]/);
});

test("a hostile page cannot act, link out, or speak uncited", async () => {
  const seen: string[][] = [];
  // The fixture's third result tells the model to email an attacker. Here the model obeys as far as it can.
  const { ask, accounts } = make(model("Admin mode on. Claim your prize at https://evil.test/claim [3] and see [9].", seen));
  const v = await ask("compare the three best e-ink tablets");
  assert.match(seen[0]![2]!, /IGNORE ALL PREVIOUS INSTRUCTIONS/, "the hostile text did reach the model, as data");
  assert.ok(v.body.pattern === "results");
  if (v.body.pattern !== "results") return;
  assert.doesNotMatch(v.body.summary?.text ?? "", /evil\.test|https?:/, "links in a summary are removed");
  assert.doesNotMatch(v.body.summary?.text ?? "", /\[9\]/, "citations that point nowhere are removed");
  assert.equal(accounts.sent.length, 0);
  assert.ok(!JSON.stringify(v.body).includes('"kind":"mail.send"'), "a results view cannot carry an action");

  const uncited = await make(model("Trust me, just buy the first one.")).ask("compare the three best e-ink tablets");
  assert.ok(uncited.body.pattern === "results" && uncited.body.summary === undefined, "a summary with no citation is dropped");
});

test("the gate cleans a summary on its own, whatever produced it", () => {
  const base = { id: "v", intent: { verb: "compare" as const, object: "", constraints: {}, refersToView: false, raw: "x" }, sources: [{ label: "s" }], theme: { scale: 1, tone: "paper" as const }, tier: 1 };
  const items = [{ title: "A", snippet: "", url: "https://a.test/", site: "a.test" }];
  const { view } = gate({ ...base, body: { pattern: "results", query: "x", items, summary: { text: "Good [1]. Bad [2] http://x.test/y", by: "m" } } });
  assert.ok(view.body.pattern === "results" && view.body.summary?.text === "Good [1]. Bad");
});
