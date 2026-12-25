// The local server: it holds the session, streams views to the canvas and serves the built UI.
// It listens on loopback only and refuses requests from other origins.
import { createReadStream, existsSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { Bridge } from "../../packages/core/bridge.ts";
import { FIXTURES, fixtureFetcher, liveFetcher } from "../../packages/core/fetch.ts";
import { modelFromEnv } from "../../packages/core/models.ts";
import { SampleAccounts } from "../../packages/core/providers/accounts.ts";
import { Nullui } from "../../packages/core/router.ts";
import { Store } from "../../packages/core/store.ts";
import { Action } from "../../packages/schema/index.ts";

const root = fileURLToPath(new URL("../..", import.meta.url));
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml" };

export type Options = { port: number; fixtures: boolean; now?: Date; undoMs: number; statePath: string | null; sites?: string[]; bridgeWaitMs?: number };

export function optionsFromEnv(env = process.env): Options {
  return {
    port: Number(env.PORT ?? 4747),
    fixtures: env.NULLUI_FIXTURES === "1",
    now: env.NULLUI_NOW ? new Date(env.NULLUI_NOW) : undefined,
    undoMs: Number(env.NULLUI_UNDO_MS ?? 8000),
    sites: env.NULLUI_SITES?.split(",").map((s) => s.trim()).filter(Boolean),
    statePath: env.NULLUI_STATE === "none" ? null : (env.NULLUI_STATE ?? join(homedir(), ".nullui", "state.json")),
  };
}

const read = async (req: IncomingMessage) => { let s = ""; for await (const c of req) s += c; return s ? JSON.parse(s) : {}; };

export function start(o: Options): Promise<Server & { bridge: Bridge }> {
  const bridge = new Bridge();
  const base = o.fixtures ? fixtureFetcher(join(root, "fixtures"), FIXTURES) : liveFetcher;
  // A fixed clock is for tests: it starts at the given time and then runs normally.
  const boot = Date.now();
  const now = () => (o.now ? new Date(o.now.getTime() + Date.now() - boot) : new Date());
  const nullui = new Nullui({
    accounts: new SampleAccounts(now()),
    // When the user's browser is connected, pages are fetched there, inside their own sessions.
    fetcher: (url) => (bridge.connected && !o.fixtures ? bridge.fetch(url) : base(url)),
    sites: o.sites,
    status: () => ({ browser: bridge.connected, liveWeb: !o.fixtures }),
    store: new Store(o.statePath),
    model: modelFromEnv(),
    now,
    undoMs: o.undoMs,
    defaultPlace: Intl.DateTimeFormat().resolvedOptions().timeZone.split("/").pop()?.replace(/_/g, " ") ?? "Tokyo",
  });
  const dist = join(root, "packages/ui/dist");

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://x");
      // Only answer to our own loopback name, so a page elsewhere cannot reach us by rebinding DNS.
      if (!/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host ?? "")) { res.writeHead(403).end(); return; }
      const origin = req.headers.origin;
      const foreign = !!origin && new URL(origin).host !== req.headers.host;
      if (url.pathname.startsWith("/api/bridge/")) {
        const json = (o: unknown) => res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(o));
        // Pairing: only a page we served can read the token. The extension's content script runs in that page.
        if (url.pathname === "/api/bridge/pair" && req.method === "GET" && !foreign && req.headers["sec-fetch-site"] === "same-origin") return void json({ token: bridge.token });
        if (req.method !== "POST" || req.headers["x-nullui-bridge"] !== bridge.token) { res.writeHead(403).end(); return; }
        const body = await read(req);
        if (url.pathname === "/api/bridge/next") return void json({ job: await bridge.next(o.bridgeWaitMs) });
        if (url.pathname === "/api/bridge/result") return void json({ taken: bridge.result(String(body.id), { ok: !!body.ok, status: Number(body.status) || 0, body: String(body.body ?? "") }) });
        res.writeHead(404).end(); return;
      }
      if (req.method === "POST") {
        if (foreign) { res.writeHead(403).end(); return; }
        const body = await read(req);
        if (url.pathname === "/api/resolve") {
          res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
          for await (const e of nullui.resolve(String(body.prompt ?? ""))) res.write(JSON.stringify(e) + "\n");
          res.end(); return;
        }
        if (url.pathname === "/api/speculate") { for await (const _ of nullui.resolve(String(body.prompt ?? ""), true)); res.writeHead(204).end(); return; }
        if (url.pathname === "/api/act") { res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(await nullui.act(z.array(Action).min(1).parse(body.actions)))); return; }
        if (url.pathname === "/api/show") { res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ view: nullui.show(String(body.id)) })); return; }
        if (url.pathname === "/api/undo") { res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ undone: await nullui.undo(String(body.token)) })); return; }
        res.writeHead(404).end(); return;
      }
      const rel = normalize(url.pathname === "/" ? "/index.html" : url.pathname);
      const file = join(dist, rel);
      if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404).end("not built: run npm run build"); return; }
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
      createReadStream(file).pipe(res);
    } catch (e) {
      console.error("[nullui]", e);
      if (!res.headersSent) res.writeHead(400);
      res.end();
    }
  });
  return new Promise((ok) => server.listen(o.port, "127.0.0.1", () => ok(Object.assign(server, { bridge }))));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const o = optionsFromEnv();
  await start(o);
  console.log(`nullui on http://127.0.0.1:${o.port}${o.fixtures ? " (fixtures)" : ""}`);
}
