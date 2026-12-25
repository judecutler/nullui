// Everything Nullui learns about its user lives here, on the device, in one readable file.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { LogEvent, Pattern, Theme } from "../schema/index.ts";
import type { Place } from "./resolvers/web.ts";

type State = {
  log: LogEvent[];
  /** A prompt the user had to rephrase, mapped to the rephrasing that worked, with a count. */
  aliases: Record<string, { to: string; n: number }>;
  tone: Theme["tone"];
  scale: Partial<Record<Pattern, number>>;
  home?: Place;
};

const empty = (): State => ({ log: [], aliases: {}, tone: "paper", scale: {} });

export class Store {
  state: State;
  constructor(private path: string | null) {
    this.state = empty();
    if (path) try { this.state = { ...empty(), ...JSON.parse(readFileSync(path, "utf8")) }; } catch { /* first run */ }
  }
  save() {
    if (!this.path) return;
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.state, null, 1));
  }
  record(e: Omit<LogEvent, "at">, now: Date) {
    this.state.log.push({ ...e, at: now.toISOString() });
    if (this.state.log.length > 5000) this.state.log.splice(0, 1000);
    this.save();
  }
  theme(p: Pattern): Theme { return { tone: this.state.tone, scale: this.state.scale[p] ?? 1 }; }
  /** An alias counts once the same rephrasing has worked twice. */
  alias(prompt: string): string | null { const a = this.state.aliases[prompt]; return a && a.n >= 2 ? a.to : null; }
  learnAlias(from: string, to: string) {
    const a = this.state.aliases[from];
    this.state.aliases[from] = a && a.to === to ? { to, n: a.n + 1 } : { to, n: 1 };
    this.save();
  }
  erase() { this.state = empty(); this.save(); }
  snapshot(): State { return structuredClone(this.state); }
  restore(s: State) { this.state = s; this.save(); }
  /** Forget one learned thing by key: `all`, `tone`, `log`, `home`, `scale:<pattern>` or `alias:<prompt>`. */
  forget(key: string) {
    const s = this.state;
    if (key === "all") this.state = empty();
    else if (key === "tone") s.tone = "paper";
    else if (key === "log") s.log = [];
    else if (key === "home") delete s.home;
    else if (key.startsWith("scale:")) delete s.scale[key.slice(6) as Pattern];
    else if (key.startsWith("alias:")) delete s.aliases[key.slice(6)];
    this.save();
  }
}
