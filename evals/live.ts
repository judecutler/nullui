// Runs every recipe against the real sites and says which still work. Run with: npm run live
// It also records each raw response under fixtures/recorded/, so hand-written fixtures can be
// replaced with real ones. Needs network access to the sites. Uses no accounts.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { liveFetcher, type Fetcher } from "../packages/core/fetch.ts";
import { run, StaleRecipe, type Kind } from "../packages/core/recipe.ts";
import { RECIPES } from "../packages/core/resolvers/web.ts";

/** One realistic call per recipe. */
const SAMPLES: Record<string, Record<string, string | number>> = {
  "youtube-search": { query: "cat video" },
  "open-meteo-geocode": { name: "Tokyo" },
  "open-meteo-forecast": { lat: 35.6895, lon: 139.6917 },
  "wikipedia-summary": { topic: "Wabi-sabi" },
  "duckduckgo-search": { query: "best e-ink tablets" },
};

export type Row = { id: string; state: "works" | "stale" | "unreachable" | "no sample"; items: number; first: string; ms: number; note: string };

export async function check(fetcher: Fetcher, record?: (id: string, body: string) => void): Promise<Row[]> {
  const rows: Row[] = [];
  for (const r of Object.values(RECIPES)) {
    const vars = SAMPLES[r.id];
    if (!vars) { rows.push({ id: r.id, state: "no sample", items: 0, first: "", ms: 0, note: "add a sample call in evals/live.ts" }); continue; }
    const t = performance.now();
    let got = false;
    try {
      const out = await run(r, r.kind as Kind, vars, async (u) => { const body = await fetcher(u); got = true; record?.(r.id, body); return body; });
      const first = out.data[0] as Record<string, unknown> | undefined;
      const state = out.data.length ? "works" : "stale";
      rows.push({ id: r.id, state, items: out.data.length, first: String(first?.title ?? first?.name ?? first?.date ?? "").slice(0, 50), ms: Math.round(performance.now() - t), note: state === "stale" ? "the site answered but nothing matched" : "" });
    } catch (e) {
      // A reply the recipe could not read means the recipe is out of date. No reply means the site was not reached.
      const stale = e instanceof StaleRecipe || got;
      rows.push({ id: r.id, state: stale ? "stale" : "unreachable", items: 0, first: "", ms: Math.round(performance.now() - t), note: (e as Error).message.slice(0, 80) });
    }
  }
  return rows;
}

if (process.argv[1]?.endsWith("live.ts")) {
  const dir = fileURLToPath(new URL("../fixtures/recorded", import.meta.url));
  mkdirSync(dir, { recursive: true });
  const rows = await check(liveFetcher, (id, body) => writeFileSync(`${dir}/${id}.txt`, body));
  for (const r of rows) console.log(`${r.state.padEnd(11)} ${r.id.padEnd(22)} ${String(r.items).padStart(3)} items  ${String(r.ms).padStart(5)} ms  ${r.first || r.note}`);
  const bad = rows.filter((r) => r.state !== "works").length;
  console.log(bad ? `\n${bad} of ${rows.length} recipes need attention. Raw responses are in fixtures/recorded/.` : `\nAll ${rows.length} recipes work against the live sites. Raw responses are in fixtures/recorded/.`);
  process.exit(bad ? 1 : 0);
}
