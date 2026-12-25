// How core reaches the web. Live mode fetches. Fixture mode replays recorded files, so tests run offline.
import { readFile } from "node:fs/promises";

export type Fetcher = (url: string) => Promise<string>;

export const liveFetcher: Fetcher = async (url) => {
  const r = await fetch(url, { headers: { "accept-language": "en" } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
};

export function fixtureFetcher(dir: string, table: Array<[RegExp, string]>): Fetcher {
  return async (url) => {
    const hit = table.find(([re]) => re.test(url));
    if (!hit) throw new Error(`no fixture for ${url}`);
    return readFile(`${dir}/${hit[1]}`, "utf8");
  };
}

export const FIXTURES: Array<[RegExp, string]> = [
  [/youtube\.com\/results/, "youtube-results.html"],
  [/geocoding-api\.open-meteo\.com/, "geocode.json"],
  [/api\.open-meteo\.com/, "forecast.json"],
  [/wikipedia\.org\/api\/rest_v1\/page\/summary/, "wiki-summary.json"],
  // Only these searches have a fixture. Any other query fails, which is how tests reach the honest miss.
  [/duckduckgo\.com\/html\/\?q=.*(e-ink|standing%20desk)/, "search-results.html"],
];
