import assert from "node:assert/strict";
import { test } from "node:test";
import { Recipe, run, StaleRecipe } from "../recipe.ts";
import { RECIPES } from "../resolvers/web.ts";

const base = { id: "t", kind: "video", vars: ["query"], request: { url: "https://v.example/s?q={query}" }, response: { type: "json" }, items: { mode: "list", path: "items" },
  fields: { id: "id", title: "t", channel: { path: "c", default: "" }, embedUrl: "https://v.example/e/{id}", url: "https://v.example/w/{id}" }, source: { label: "V" } };

test("the shipped recipes are valid", () => assert.deepEqual(Object.keys(RECIPES).sort(), ["duckduckgo-search", "open-meteo-forecast", "open-meteo-geocode", "wikipedia-summary", "youtube-search"]));

test("a recipe cannot carry code, call plain http, or add unknown keys", () => {
  assert.ok(!Recipe.safeParse({ ...base, request: { url: "http://v.example/s" } }).success);
  assert.ok(!Recipe.safeParse({ ...base, request: { url: "javascript:alert(1)" } }).success);
  assert.ok(!Recipe.safeParse({ ...base, script: "fetch('/steal')" }).success);
  assert.ok(!Recipe.safeParse({ ...base, fields: { id: { path: "id", transform: "eval" } } }).success);
  assert.ok(Recipe.safeParse(base).success);
});

test("variables are encoded into the URL and rows that do not fit the type are dropped", async () => {
  let asked = "";
  const fetcher = async (u: string) => { asked = u; return JSON.stringify({ items: [{ id: "a1", t: "One" }, { t: "no id" }, { id: "b2", t: "Two", c: "Chan" }] }); };
  const r = await run(Recipe.parse(base), "video", { query: "cats & dogs/../x" }, fetcher);
  assert.equal(asked, "https://v.example/s?q=cats%20%26%20dogs%2F..%2Fx");
  assert.deepEqual(r.data.map((v) => [v.id, v.channel, v.embedUrl]), [["a1", "", "https://v.example/e/a1"], ["b2", "Chan", "https://v.example/e/b2"]]);
});

test("a response that no longer matches marks the recipe stale", async () => {
  await assert.rejects(run(Recipe.parse(base), "video", { query: "x" }, async () => JSON.stringify({ items: [{ nope: 1 }] })), StaleRecipe);
  await assert.rejects(run(Recipe.parse(base), "video", { query: "x" }, async () => "<html>blocked</html>"), StaleRecipe);
});

test("paths cannot reach into prototypes", async () => {
  const r = Recipe.parse({ ...base, fields: { ...base.fields, title: "__proto__.constructor.name" } });
  await assert.rejects(run(r, "video", { query: "x" }, async () => JSON.stringify({ items: [{ id: "a" }] })), StaleRecipe);
});
