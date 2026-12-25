// The browser connection, seen from core. The companion extension in the user's own browser
// polls for URLs to fetch, fetches them inside the user's logged-in session, and posts the
// text back. Core never sees a cookie or a password. To core, the bridge is just a Fetcher.
import { randomBytes } from "node:crypto";
import type { Fetcher } from "./fetch.ts";

export type Job = { id: string; url: string };
type Result = { ok: boolean; status: number; body: string };

export class Bridge {
  readonly token = randomBytes(24).toString("hex");
  private queue: Job[] = [];
  private idle: Array<(j: Job | null) => void> = [];
  private pending = new Map<string, { done: (r: Result) => void; timer: ReturnType<typeof setTimeout> }>();
  private lastSeen = 0;
  private seq = 0;
  constructor(private timeoutMs = 20_000) {}

  /** True while an extension has polled recently. */
  get connected() { return Date.now() - this.lastSeen < 40_000; }

  fetch: Fetcher = (url) =>
    new Promise((resolve, reject) => {
      if (!/^https?:\/\//.test(url)) return reject(new Error("the bridge only fetches web pages"));
      const job = { id: `j${++this.seq}`, url };
      const timer = setTimeout(() => { this.pending.delete(job.id); reject(new Error(`bridge timed out on ${url}`)); }, this.timeoutMs);
      this.pending.set(job.id, { timer, done: (r) => (r.ok ? resolve(r.body) : reject(new Error(`${r.status} ${url}`))) });
      const waiter = this.idle.shift();
      if (waiter) waiter(job); else this.queue.push(job);
    });

  /** Called by the extension: the next URL to fetch, or null after waitMs with nothing to do. */
  next(waitMs = 25_000): Promise<Job | null> {
    this.lastSeen = Date.now();
    const job = this.queue.shift();
    if (job) return Promise.resolve(job);
    return new Promise((resolve) => {
      const waiter = (j: Job | null) => { clearTimeout(timer); this.lastSeen = Date.now(); resolve(j); };
      const timer = setTimeout(() => { this.idle = this.idle.filter((w) => w !== waiter); resolve(null); }, waitMs);
      this.idle.push(waiter);
    });
  }

  result(id: string, r: Result) {
    this.lastSeen = Date.now();
    const p = this.pending.get(id);
    if (!p) return false;
    clearTimeout(p.timer);
    this.pending.delete(id);
    p.done(r);
    return true;
  }
}
