// Recipes for public sites. Each turns one site's response into typed data and names its source.
import type { Day, Source, Video } from "../../schema/index.ts";
import type { Fetcher } from "../fetch.ts";

export type Found<T> = { data: T; source: Source };

/** Video search. Reads the results page's own embedded JSON and plays through the site's official embed. */
export async function videos(fetcher: Fetcher, query: string): Promise<Found<Video[]>> {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  const html = await fetcher(url);
  const m = /var ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s.exec(html);
  if (!m) throw new Error("video recipe is stale: results data not found");
  const out: Video[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    const o = n as Record<string, any>;
    const v = o.videoRenderer;
    if (v?.videoId) {
      out.push({
        id: v.videoId,
        title: v.title?.runs?.[0]?.text ?? "",
        channel: v.ownerText?.runs?.[0]?.text ?? "",
        embedUrl: `https://www.youtube-nocookie.com/embed/${v.videoId}?autoplay=1`,
        poster: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${v.videoId}`,
      });
      return;
    }
    Object.values(o).forEach(walk);
  };
  walk(JSON.parse(m[1]!));
  if (!out.length) throw new Error("video recipe is stale: no results parsed");
  return { data: out, source: { label: "YouTube", url } };
}

export type Place = { name: string; lat: number; lon: number };

export async function geocode(fetcher: Fetcher, name: string): Promise<Place | null> {
  const j = JSON.parse(await fetcher(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(name)}`));
  const r = j.results?.[0];
  return r ? { name: r.name, lat: r.latitude, lon: r.longitude } : null;
}

const sky = (code: number): Day["sky"] =>
  code <= 1 ? "clear" : code <= 3 ? "cloud" : code <= 48 ? "fog" : code <= 67 ? "rain" : code <= 77 ? "snow" : code <= 82 ? "rain" : code <= 86 ? "snow" : "storm";

export async function forecast(fetcher: Fetcher, place: Place): Promise<Found<Day[]>> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto`;
  const d = JSON.parse(await fetcher(url)).daily;
  const days: Day[] = d.time.map((date: string, i: number) => ({
    date, hi: Math.round(d.temperature_2m_max[i]), lo: Math.round(d.temperature_2m_min[i]),
    precip: d.precipitation_probability_max[i] ?? 0, sky: sky(d.weather_code[i]),
  }));
  return { data: days, source: { label: "Open-Meteo", url: "https://open-meteo.com" } };
}

export async function summary(fetcher: Fetcher, topic: string): Promise<Found<{ title: string; extract: string; image?: string }> | null> {
  const slug = encodeURIComponent(topic.trim().replace(/\s+/g, "_"));
  let j: any;
  try { j = JSON.parse(await fetcher(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`)); } catch { return null; }
  if (!j.extract) return null;
  return { data: { title: j.title, extract: j.extract, image: j.thumbnail?.source }, source: { label: "Wikipedia", url: j.content_urls?.desktop?.page } };
}
