// A recipe is data, never code: where to ask, where the answer sits in the response, and how
// its fields map to a typed Resource. Recipes run against logged-in sessions and are meant to
// be shared between users, so they get no scripting at all. Anything a recipe cannot express
// belongs in a named transform here, reviewed like any other code.
import { parse as parseHtml, type HTMLElement } from "node-html-parser";
import { z } from "zod";
import { Day, Result, Video, type Source } from "../schema/index.ts";
import type { Fetcher } from "./fetch.ts";

const Transform = z.enum(["round", "wmoSky", "underscore", "unwrapRedirect", "host"]);
const Field = z.union([
  z.string(), // a path, or a template when it contains {name}
  z.object({ path: z.string(), transform: Transform.optional(), default: z.union([z.string(), z.number()]).optional() }),
]);

export const KINDS = { result: Result, video: Video, day: Day, place: z.object({ name: z.string(), lat: z.number(), lon: z.number() }), summary: z.object({ title: z.string(), extract: z.string(), image: z.string().optional(), url: z.string().optional() }) } as const;
export type Kind = keyof typeof KINDS;

const https = z.string().regex(/^https:\/\/[a-z0-9.-]+\//, "a recipe may only call https URLs");

export const Recipe = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(["video", "day", "place", "summary", "result"]),
  /** Variables the caller must supply. They are URL-encoded into the request and nowhere else. */
  vars: z.array(z.string()).default([]),
  /** Named transforms applied to a variable before it goes into the URL. */
  prepare: z.record(Transform).default({}),
  request: z.object({ url: https }),
  response: z.discriminatedUnion("type", [
    z.object({ type: z.literal("json") }),
    /** JSON assigned to a variable inside a page's script tag. */
    z.object({ type: z.literal("embedded-json"), variable: z.string().regex(/^[A-Za-z_$][\w$]*$/) }),
    /** A page. Items are picked with a CSS selector, and a field path is `selector`, `selector@attribute`, or `@attribute`. */
    z.object({ type: z.literal("html") }),
  ]),
  /** How to find the items: one object, a list at a path, every object holding a key, or parallel arrays. */
  items: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("one"), path: z.string().default("") }),
    z.object({ mode: z.literal("list"), path: z.string() }),
    z.object({ mode: z.literal("find"), key: z.string() }),
    z.object({ mode: z.literal("zip"), path: z.string().default("") }),
    z.object({ mode: z.literal("select"), selector: z.string() }),
  ]),
  fields: z.record(Field),
  source: z.object({ label: z.string(), url: z.string().optional() }),
}).strict();
export type Recipe = z.infer<typeof Recipe>;

const TRANSFORMS: Record<z.infer<typeof Transform>, (v: unknown) => unknown> = {
  round: (v) => Math.round(Number(v)),
  underscore: (v) => String(v).trim().replace(/\s+/g, "_"),
  // Search pages often wrap a result link in their own redirect. Take the real address out of it.
  unwrapRedirect: (v) => { try { const u = new URL(String(v), "https://x.invalid"); return u.searchParams.get("uddg") ?? u.searchParams.get("url") ?? (u.host === "x.invalid" ? "" : u.href); } catch { return ""; } },
  host: (v) => { try { return new URL(String(TRANSFORMS.unwrapRedirect(v))).host.replace(/^www\./, ""); } catch { return ""; } },
  wmoSky: (v) => { const c = Number(v); return c <= 1 ? "clear" : c <= 3 ? "cloud" : c <= 48 ? "fog" : c <= 67 ? "rain" : c <= 77 ? "snow" : c <= 82 ? "rain" : c <= 86 ? "snow" : "storm"; },
};

const FORBIDDEN = new Set(["__proto__", "constructor", "prototype"]);
function at(root: unknown, path: string): unknown {
  let cur = root;
  for (const key of path.split(".").filter(Boolean)) {
    if (cur == null || typeof cur !== "object" || FORBIDDEN.has(key)) return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}
function findAll(root: unknown, key: string, out: unknown[] = []): unknown[] {
  if (!root || typeof root !== "object") return out;
  if (Array.isArray(root)) { for (const x of root) findAll(x, key, out); return out; }
  const o = root as Record<string, unknown>;
  if (o[key] && typeof o[key] === "object") { out.push(o[key]); return out; }
  for (const v of Object.values(o)) findAll(v, key, out);
  return out;
}
const fill = (tpl: string, vars: Record<string, unknown>, encode: boolean) =>
  tpl.replace(/\{(\w+)\}/g, (_, k) => { const v = vars[k]; if (v === undefined || v === null) throw new Error(`recipe needs {${k}}`); return encode ? encodeURIComponent(String(v)) : String(v); });

function pick(el: HTMLElement, path: string): string | undefined {
  const [sel, attr] = path.split("@");
  const node = sel ? el.querySelector(sel) : el;
  if (!node) return undefined;
  const v = attr ? node.getAttribute(attr) : node.text.replace(/\s+/g, " ").trim();
  return v || undefined;
}

export class StaleRecipe extends Error {}

export async function run<K extends Kind>(recipe: Recipe, kind: K, vars: Record<string, string | number>, fetcher: Fetcher): Promise<{ data: Array<z.infer<(typeof KINDS)[K]>>; source: Source }> {
  if (recipe.kind !== kind) throw new Error(`recipe ${recipe.id} yields ${recipe.kind}, not ${kind}`);
  for (const v of recipe.vars) if (vars[v] === undefined) throw new Error(`recipe ${recipe.id} needs {${v}}`);
  const prepared: Record<string, unknown> = { ...vars };
  for (const [k, t] of Object.entries(recipe.prepare)) prepared[k] = TRANSFORMS[t](prepared[k]);
  const url = fill(recipe.request.url, prepared, true);
  const text = await fetcher(url);

  let doc: unknown;
  try {
    if (recipe.response.type === "json") doc = JSON.parse(text);
    else if (recipe.response.type === "html") doc = parseHtml(text);
    else {
      const m = new RegExp(`\\b${recipe.response.variable.replace(/\$/g, "\\$")}\\s*=\\s*(\\{[\\s\\S]*?\\});\\s*</script>`).exec(text);
      if (!m) throw new Error("embedded data not found");
      doc = JSON.parse(m[1]!);
    }
  } catch (e) { throw new StaleRecipe(`${recipe.id}: ${(e as Error).message}`); }

  let raw: unknown[];
  const it = recipe.items;
  if (it.mode === "select") raw = recipe.response.type === "html" ? (doc as HTMLElement).querySelectorAll(it.selector) : [];
  else if (it.mode === "one") raw = [at(doc, it.path)];
  else if (it.mode === "list") raw = (at(doc, it.path) as unknown[] | undefined) ?? [];
  else if (it.mode === "find") raw = findAll(doc, it.key);
  else {
    // Parallel arrays: row i takes element i of every field's array.
    const base = at(doc, it.path);
    const cols = Object.fromEntries(Object.entries(recipe.fields).map(([name, f]) => [name, at(base, typeof f === "string" ? f : f.path)]));
    const n = Math.max(0, ...Object.values(cols).map((c) => (Array.isArray(c) ? c.length : 0)));
    raw = Array.from({ length: n }, (_, i) => Object.fromEntries(Object.entries(cols).map(([k, c]) => [k, Array.isArray(c) ? c[i] : undefined])));
  }

  const schema = KINDS[kind];
  const data: Array<z.infer<(typeof KINDS)[K]>> = [];
  for (const item of raw) {
    const row: Record<string, unknown> = {};
    const templates: Array<[string, string]> = [];
    for (const [name, f] of Object.entries(recipe.fields)) {
      const spec = typeof f === "string" ? { path: f } : f;
      if (typeof f === "string" && f.includes("{")) { templates.push([name, f]); continue; }
      let v = it.mode === "zip" ? (item as Record<string, unknown>)[name] : it.mode === "select" ? pick(item as HTMLElement, spec.path) : at(item, spec.path);
      if (v === undefined || v === null) v = "default" in spec ? spec.default : undefined;
      if (v !== undefined && "transform" in spec && spec.transform) v = TRANSFORMS[spec.transform](v);
      if (v !== undefined) row[name] = v;
    }
    try { for (const [name, tpl] of templates) row[name] = fill(tpl, { ...prepared, ...row }, false); } catch { continue; }
    const parsed = schema.safeParse(row);
    if (parsed.success) data.push(parsed.data as z.infer<(typeof KINDS)[K]>);
  }
  if (raw.length && !data.length) throw new StaleRecipe(`${recipe.id}: the response no longer matches the recipe`);
  return { data, source: { label: recipe.source.label, url: recipe.source.url ? fill(recipe.source.url, { ...prepared, ...(data[0] as object) }, false) : url } };
}
