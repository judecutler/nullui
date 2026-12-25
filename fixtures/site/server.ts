// A small cooperative site for tests. It publishes a Nullui manifest, serves typed search
// results, and keeps one page behind a login cookie so the browser connection can be tested.
import { createServer, type Server } from "node:http";

const MANIFEST = {
  protocol: "nullui/0.1",
  site: { name: "Kumo Video", brand: { accent: "#2a6" } },
  resources: [{ kind: "video", intents: ["watch", "find"], search: "/nullui/search?q={query}", embed: { type: "iframe", src: "/embed/{id}" } }],
  terms: { attribution: "required", embedOnly: ["video"] },
};
const CATALOG = [{ id: "k1", title: "Cat on a shoji screen", channel: "Kumo" }, { id: "k2", title: "Cat in the rain", channel: "Kumo" }];

export function startSite(port: number, opts: { manifest?: unknown } = {}): Promise<Server> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const json = (o: unknown, code = 200) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(o));
    if (url.pathname === "/.well-known/nullui.json") return json(opts.manifest ?? MANIFEST);
    if (url.pathname === "/nullui/search") return json({ items: [...CATALOG.filter((v) => v.title.toLowerCase().includes((url.searchParams.get("q") ?? "").split(" ")[0]!.toLowerCase())), { id: "../evil", title: "bad id" }] });
    if (url.pathname.startsWith("/embed/")) return res.writeHead(200, { "content-type": "text/html" }).end(`<body style="margin:0;background:#223">playing ${url.pathname.slice(7)}</body>`);
    if (url.pathname === "/login") return res.writeHead(200, { "set-cookie": "session=bob; Path=/; HttpOnly; SameSite=Lax", "content-type": "text/html" }).end("signed in as bob");
    if (url.pathname === "/private") return /session=bob/.test(req.headers.cookie ?? "") ? json({ inbox: ["A message only Bob can read"] }) : json({ error: "sign in" }, 401);
    res.writeHead(404).end();
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok(server)));
}
