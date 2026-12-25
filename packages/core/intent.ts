// Tier 1: turn a prompt into an Intent with rules only. No model, a few microseconds.
// Anything the rules cannot place comes back as `unknown` and goes to a model if one is connected.
import type { Intent, Pattern } from "../schema/index.ts";
import { compute } from "./calc.ts";
import { iso, parseWhen } from "./time.ts";

export type Context = { contacts: string[]; viewing: Pattern | null; now: Date };

const clean = (s: string) => s.toLowerCase().replace(/[?!.]+$/g, "").replace(/\s+/g, " ").trim();
const mk = (raw: string, verb: Intent["verb"], object = "", constraints: Record<string, string> = {}, refersToView = false): Intent => ({ raw, verb, object, constraints, refersToView });

export function parseIntent(raw: string, ctx: Context): Intent {
  const t = clean(raw);
  if (!t) return mk(raw, "unknown");

  if (/\b(what do you know about me|what have you learned|my (profile|data)|forget (me|everything))\b/.test(t)) return mk(raw, "profile");

  if (/^(status|setup|settings|connect|what'?s connected)$/.test(t)) return mk(raw, "status");
  if (compute(raw)) return mk(raw, "compute", t);

  if (t === "back") return mk(raw, "navigate", "back", {}, true);
  const adj = [...t.matchAll(/\b(darker|lighter|bigger|larger|smaller)\b/g)].map((m) => m[1]!);
  if (adj.length && t.replace(/\b(make|it|and|a|bit|much|the|text|this|darker|lighter|bigger|larger|smaller)\b/g, "").trim() === "")
    return mk(raw, "adjust", adj.join(" "), {}, true);

  if (ctx.viewing === "watch" && /^(next|skip|another( one)?|previous|prev|last one)$/.test(t))
    return mk(raw, "watch", "", { step: /prev|last/.test(t) ? "-1" : "1" }, true);

  const reply = /^(?:reply|tell (?:her|him|them)|say)\b\s*(?:that|saying|:)?\s*(.*)$/.exec(t);
  if (reply && (ctx.viewing === "compose" || ctx.viewing === "decide")) return mk(raw, "message", "", { say: raw.trim().replace(/^(reply|tell (her|him|them)|say)\s*(that|saying|:)?\s*/i, "") }, true);

  const contact = ctx.contacts.find((c) => c.toLowerCase().split(" ").some((w) => new RegExp(`\\b${w}\\b`).test(t)));
  if (contact) return mk(raw, "message", contact);
  if (/\b(anything (important|new|urgent)|what did i miss|catch me up|what'?s new|what'?s (going on|happening|up)( today)?)\b/.test(t) || /^(today|(good )?morning|hi|hello|hey)$/.test(t)) return mk(raw, "brief");
  if (/^(check |open |show )?(my )?(e?mail|inbox|messages?)$/.test(t)) return mk(raw, "message");

  const when = parseWhen(t, ctx.now);
  if (when && when.rest && !/\b(weather|forecast)\b/.test(t)) return mk(raw, "schedule", when.rest, { start: iso(when.start), create: "1" });
  if (/\b(what'?s on|calendar|agenda|my (week|schedule|day)|am i (free|busy)|what do i have|my next (meeting|call|appointment))\b/.test(t)) return mk(raw, "schedule", "", { week: /next week/.test(t) ? "next" : "this" });

  if (/\b(weather|forecast|rain(ing|y)?|snow(ing|y)?|temperature|umbrella|degrees|sunny|windy|humid|storm)\b/.test(t) || /\b(how|is it|will it be) (\w+ )?(cold|hot|warm|chilly|freezing)\b/.test(t)) {
    const place = /\bin ([a-z .'-]+?)(?: this| next| today| tomorrow|$)/.exec(t)?.[1]?.trim();
    return mk(raw, "track", "weather", { ...(place ? { place } : {}), ...(/weekend/.test(t) ? { span: "weekend" } : {}) });
  }

  if (/^(compare|which is better)\b|\bvs\.?\b|\bversus\b|^(the )?(best|top|cheapest)\b/.test(t)) return mk(raw, "compare", t.replace(/^compare\s+/, ""));
  if (/^(find|buy|order|shop for|get) (me )?/.test(t)) return mk(raw, "find", t.replace(/^(find|buy|order|shop for|get) (me )?(an? |some |the )?/, ""));
  if (/\b(videos?|watch|clips?|trailer|memes?|songs?|music|beats|playlist|album|mix)\b/.test(t) || /^(play|listen to|put on)\b/.test(t) || /^how to\b/.test(t)) return mk(raw, "watch", t.replace(/^(watch|show me|play|listen to|put on)\s+/, "").replace(/^(a|an|some|the)\s+/, ""));

  const what = /^(?:what is|what'?s|what are|what was|who is|who was|tell me about|define|explain)\s+(?:an? |the )?(.+)$/.exec(t);
  if (what) return mk(raw, "read", what[1]!);
  // A factual question about a thing. The thing is whatever follows the question words.
  const fact = /^(?:how (?:tall|big|old|far|long|many|much|heavy|fast|deep)|when (?:was|is|did)|where (?:is|was))\s+(?:is |are |was |does |did )?(?:an? |the )?(.+)$/.exec(t);
  if (fact) return mk(raw, "read", fact[1]!);

  return mk(raw, "unknown", t);
}

/** Two prompts with the same signature mean the same thing and can share a cached view. */
export const signature = (i: Intent) =>
  [i.verb, i.object, ...Object.entries(i.constraints).filter(([k]) => k !== "say").sort().map(([k, v]) => `${k}=${v}`)].join("|");

export const patternFor = (i: Intent): Pattern =>
  i.verb === "watch" ? "watch" : i.verb === "track" ? "track" : i.verb === "schedule" ? "agenda" : i.verb === "read" ? "read" : i.verb === "profile" ? "profile" : i.verb === "message" && i.object ? "compose" : i.verb === "compare" || i.verb === "find" || i.verb === "unknown" ? "results" : "answer";
