// Public web data, fetched through the declarative recipes in commons/recipes.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Day, Result, Source, Video } from "../../schema/index.ts";
import type { Fetcher } from "../fetch.ts";
import { Recipe, run, StaleRecipe } from "../recipe.ts";

export type Found<T> = { data: T; source: Source };
export type Place = { name: string; lat: number; lon: number };

const dir = fileURLToPath(new URL("../../../commons/recipes", import.meta.url));
/** Every recipe is validated as it loads. An invalid file stops the app, so a bad recipe never runs. */
export const RECIPES: Record<string, Recipe> = Object.fromEntries(
  readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => { const r = Recipe.parse(JSON.parse(readFileSync(`${dir}/${f}`, "utf8"))); return [r.id, r]; }),
);
const recipe = (id: string) => { const r = RECIPES[id]; if (!r) throw new Error(`no recipe ${id}`); return r; };

export async function videos(fetcher: Fetcher, query: string): Promise<Found<Video[]>> {
  const r = await run(recipe("youtube-search"), "video", { query }, fetcher);
  if (!r.data.length) throw new StaleRecipe("youtube-search: no results parsed");
  return r;
}

export const search = (fetcher: Fetcher, query: string): Promise<Found<Result[]>> => run(recipe("duckduckgo-search"), "result", { query }, fetcher);

export async function geocode(fetcher: Fetcher, name: string): Promise<Place | null> {
  return (await run(recipe("open-meteo-geocode"), "place", { name }, fetcher)).data[0] ?? null;
}

export const forecast = (fetcher: Fetcher, place: Place): Promise<Found<Day[]>> => run(recipe("open-meteo-forecast"), "day", { lat: place.lat, lon: place.lon }, fetcher);

export async function summary(fetcher: Fetcher, topic: string): Promise<Found<{ title: string; extract: string; image?: string }> | null> {
  try {
    const r = await run(recipe("wikipedia-summary"), "summary", { topic }, fetcher);
    const s = r.data[0];
    return s ? { data: { title: s.title, extract: s.extract, image: s.image }, source: r.source } : null;
  } catch { return null; }
}
