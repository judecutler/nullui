// The top rung of the cooperation ladder (docs/PROTOCOL.md): a site that publishes
// /.well-known/nullui.json hands over typed data directly, and no recipe is needed.
import { z } from "zod";
import { Video, type Source } from "../schema/index.ts";
import type { Fetcher } from "./fetch.ts";

const path = z.string().regex(/^\/[^\s]*$/, "manifest paths are relative to the site and start with /");

export const Manifest = z.object({
  protocol: z.literal("nullui/0.1"),
  site: z.object({ name: z.string().min(1).max(60), brand: z.object({ mark: path.optional(), accent: z.string().regex(/^#[0-9a-f]{3,8}$/i).optional() }).optional() }),
  resources: z.array(z.object({
    kind: z.enum(["video"]),
    intents: z.array(z.string()),
    search: path,
    embed: z.object({ type: z.literal("iframe"), src: path }).optional(),
  })),
  actions: z.array(z.object({ kind: z.string(), endpoint: path, auth: z.enum(["session", "none"]), confirm: z.literal("required") })).default([]),
  terms: z.object({
    attribution: z.enum(["required", "optional"]).default("required"),
    embedOnly: z.array(z.string()).default([]),
    sponsored: z.object({ allowed: z.boolean(), label: z.literal("required") }).optional(),
    settlement: z.object({ model: z.string(), endpoint: path }).optional(),
  }).default({}),
});
export type Manifest = z.infer<typeof Manifest>;
export type Site = { origin: string; manifest: Manifest };

/** Read a site's manifest. Null means the site has none or it is invalid, and the caller falls to the next rung. */
export async function readManifest(fetcher: Fetcher, origin: string): Promise<Site | null> {
  const o = new URL(origin).origin;
  try {
    const m = Manifest.safeParse(JSON.parse(await fetcher(`${o}/.well-known/nullui.json`)));
    return m.success ? { origin: o, manifest: m.data } : null;
  } catch { return null; }
}

/** What a manifest's video search returns. The site sends ids and titles. Every URL is built here, inside the site's own origin. */
const Item = z.object({ id: z.string().regex(/^[\w-]{1,64}$/), title: z.string(), channel: z.string().default(""), poster: path.optional() });

export async function searchVideos(fetcher: Fetcher, site: Site, query: string): Promise<{ data: Video[]; source: Source } | null> {
  const res = site.manifest.resources.find((r) => r.kind === "video" && r.intents.includes("watch"));
  if (!res?.embed) return null;
  const fill = (tpl: string, vars: Record<string, string>) => site.origin + tpl.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(vars[k] ?? ""));
  const url = fill(res.search, { query, cursor: "" });
  const body = z.object({ items: z.array(z.unknown()) }).safeParse(JSON.parse(await fetcher(url)));
  if (!body.success) return null;
  const data: Video[] = [];
  for (const raw of body.data.items) {
    const it = Item.safeParse(raw);
    if (!it.success) continue;
    data.push({ id: it.data.id, title: it.data.title, channel: it.data.channel, embedUrl: fill(res.embed.src, { id: it.data.id }), poster: it.data.poster ? site.origin + it.data.poster : undefined, url: fill(res.embed.src, { id: it.data.id }) });
  }
  return data.length ? { data, source: { label: site.manifest.site.name, url: site.origin } } : null;
}
