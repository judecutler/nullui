// Scores an intent parser on the prompt set. Run with: npm run eval
// Scores the rule parser by default. With NULLUI_MODEL or NULLUI_MODEL_URL set, prompts the
// rules cannot place go to that model, as they do in the app.
import { readFileSync } from "node:fs";
import { parseIntent } from "../packages/core/intent.ts";
import { modelFromEnv } from "../packages/core/models.ts";
import type { Pattern } from "../packages/schema/index.ts";

type Case = { prompt: string; verb: string; viewing?: Pattern; object?: string };
const set = JSON.parse(readFileSync(new URL("./prompts.json", import.meta.url), "utf8")) as { contacts: string[]; dev: Case[]; holdout: Case[] };
const now = new Date(2026, 11, 28, 9, 0);
const model = modelFromEnv();

export async function score(cases: Case[]) {
  const misses: string[] = [];
  let ms = 0;
  for (const c of cases) {
    const t = performance.now();
    let got = parseIntent(c.prompt, { contacts: set.contacts, viewing: c.viewing ?? null, now });
    if (got.verb === "unknown" && model) got = (await model.parseIntent(c.prompt).catch(() => null)) ?? got;
    ms += performance.now() - t;
    const ok = got.verb === c.verb && (!c.object || got.object === c.object);
    if (!ok) misses.push(`  ${c.prompt}  →  ${got.verb}${got.object ? ` (${got.object})` : ""}, wanted ${c.verb}${c.object ? ` (${c.object})` : ""}`);
  }
  return { right: cases.length - misses.length, total: cases.length, misses, msEach: ms / cases.length };
}

if (process.argv[1]?.endsWith("run.ts")) {
  console.log(`parser: rules${model ? ` + ${model.name}` : " only"}`);
  for (const name of ["dev", "holdout"] as const) {
    const r = await score(set[name]);
    console.log(`${name}: ${r.right}/${r.total} (${Math.round((r.right / r.total) * 100)}%), ${r.msEach.toFixed(2)} ms per prompt`);
    if (name === "dev" || process.argv.includes("--show-holdout")) r.misses.forEach((m) => console.log(m));
  }
}
