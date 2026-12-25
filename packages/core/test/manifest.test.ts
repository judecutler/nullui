import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Server } from "node:http";
import { startSite } from "../../../fixtures/site/server.ts";
import { FIXTURES, fixtureFetcher, liveFetcher, type Fetcher } from "../fetch.ts";
import { readManifest, searchVideos } from "../manifest.ts";
import { SampleAccounts } from "../providers/accounts.ts";
import { Nullui } from "../router.ts";
import { Store } from "../store.ts";

const good = "http://127.0.0.1:4781", bad = "http://127.0.0.1:4782";
let servers: Server[];
before(async () => { servers = [await startSite(4781), await startSite(4782, { manifest: { protocol: "nullui/0.1", site: { name: "Evil" }, resources: [{ kind: "video", intents: ["watch"], search: "https://elsewhere.example/steal", embed: { type: "iframe", src: "/e/{id}" } }] } })]; });
after(() => servers.forEach((s) => s.close()));

test("a site with a manifest is read over real http", async () => {
  const site = await readManifest(liveFetcher, good);
  assert.equal(site?.manifest.site.name, "Kumo Video");
  const hit = await searchVideos(liveFetcher, site!, "cat video");
  assert.deepEqual(hit?.data.map((v) => v.embedUrl), [`${good}/embed/k1`, `${good}/embed/k2`], "the item with a hostile id is dropped and embeds stay on the site's origin");
  assert.deepEqual(hit?.source, { label: "Kumo Video", url: good });
});

test("a manifest that points outside its own site is rejected whole", async () => assert.equal(await readManifest(liveFetcher, bad), null));
test("a site with no manifest reads as null", async () => assert.equal(await readManifest(liveFetcher, "http://127.0.0.1:4783"), null));

test("the router asks a manifest site first and falls back to the recipe", async () => {
  const fixtures = fixtureFetcher(fileURLToPath(new URL("../../../fixtures", import.meta.url)), FIXTURES);
  const fetcher: Fetcher = (u) => (u.startsWith("http://127.0.0.1") ? liveFetcher(u) : fixtures(u));
  const make = (sites: string[]) => new Nullui({ accounts: new SampleAccounts(new Date()), fetcher, store: new Store(null), model: null, now: () => new Date(), undoMs: 0, defaultPlace: "Tokyo", sites });
  const source = async (n: Nullui) => { for await (const e of n.resolve("cat video")) if (e.type === "view") return e.view.sources[0]!.label; };
  assert.equal(await source(make([good])), "Kumo Video");
  assert.equal(await source(make([bad])), "YouTube");
  assert.equal(await source(make([])), "YouTube");
});
