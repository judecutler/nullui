// The six shapes everything in Nullui is made of. See PLAN.md section 3.
import { z } from "zod";

export const Verb = z.enum(["watch", "read", "find", "compare", "message", "schedule", "track", "brief", "adjust", "navigate", "profile", "compute", "status", "unknown"]);
export type Verb = z.infer<typeof Verb>;

export const Intent = z.object({
  verb: Verb,
  object: z.string(),
  constraints: z.record(z.string()).default({}),
  refersToView: z.boolean().default(false),
  raw: z.string(),
});
export type Intent = z.infer<typeof Intent>;

/** Where a piece of data came from. `sample` marks built-in demo data so it is never passed off as real. */
export const Source = z.object({ label: z.string(), url: z.string().optional(), sample: z.boolean().optional() });
export type Source = z.infer<typeof Source>;

export const Video = z.object({ id: z.string(), title: z.string(), channel: z.string(), embedUrl: z.string(), poster: z.string().optional(), url: z.string() });
export type Video = z.infer<typeof Video>;

export const Day = z.object({ date: z.string(), hi: z.number(), lo: z.number(), precip: z.number(), sky: z.enum(["clear", "cloud", "rain", "snow", "storm", "fog"]) });
export type Day = z.infer<typeof Day>;

export const Message = z.object({ id: z.string(), from: z.string(), fromAddress: z.string(), subject: z.string(), body: z.string(), at: z.string(), unread: z.boolean() });
export type Message = z.infer<typeof Message>;

export const CalEvent = z.object({ id: z.string(), title: z.string(), start: z.string(), end: z.string(), ghost: z.boolean().optional() });
export type CalEvent = z.infer<typeof CalEvent>;

export const Slot = z.object({ start: z.string(), end: z.string(), label: z.string(), spoken: z.string() });
export type Slot = z.infer<typeof Slot>;

export const Draft = z.object({ to: z.string(), toAddress: z.string(), subject: z.string(), body: z.string(), inReplyTo: z.string().optional() });
export type Draft = z.infer<typeof Draft>;

/** A side effect. It runs only from a user gesture on the artifact, and reversible ones can be undone. */
export const Action = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("mail.send"), label: z.string(), draft: Draft }),
  z.object({ kind: z.literal("calendar.create"), label: z.string(), event: CalEvent }),
  /** Erase one learned thing, or with `key: "all"` everything Nullui has learned. */
  z.object({ kind: z.literal("profile.forget"), label: z.string(), key: z.string() }),
]);
export type Action = z.infer<typeof Action>;

export const Theme = z.object({ scale: z.number().min(0.8).max(1.6).default(1), tone: z.enum(["paper", "ink"]).default("paper") });
export type Theme = z.infer<typeof Theme>;

export const Result = z.object({ title: z.string(), snippet: z.string().default(""), url: z.string().regex(/^https?:\/\//), site: z.string().default("") });
export type Result = z.infer<typeof Result>;

const Line = z.object({ text: z.string(), detail: z.string().optional(), prompt: z.string().optional() });

/** A view is one hand-designed pattern plus the data that fills it. The model picks and fills. It does not lay out. */
export const Body = z.discriminatedUnion("pattern", [
  z.object({ pattern: z.literal("answer"), lines: z.array(Line) }),
  z.object({ pattern: z.literal("decide"), from: z.string(), quote: z.string(), week: z.array(CalEvent), options: z.array(Slot), chosen: z.number().optional(), draft: Draft }),
  z.object({ pattern: z.literal("watch"), index: z.number(), queue: z.array(Video) }),
  z.object({ pattern: z.literal("track"), place: z.string(), days: z.array(Day) }),
  z.object({ pattern: z.literal("agenda"), weekStart: z.string(), events: z.array(CalEvent), pending: Action.optional() }),
  z.object({ pattern: z.literal("compose"), thread: z.array(Message), draft: Draft }),
  /** Web results for a question. `summary` is present only when a model wrote one from these results, and it cites them by number. */
  z.object({ pattern: z.literal("results"), query: z.string(), summary: z.object({ text: z.string(), by: z.string() }).optional(), items: z.array(Result) }),
  /** Everything Nullui has learned about its user, each item with a way to erase it. */
  z.object({ pattern: z.literal("profile"), facts: z.array(z.object({ label: z.string(), value: z.string(), forget: Action.optional() })), erase: Action }),
  z.object({ pattern: z.literal("read"), title: z.string(), extract: z.string(), image: z.string().optional() }),
]);
export type Body = z.infer<typeof Body>;

export const ViewSpec = z.object({
  id: z.string(),
  intent: Intent,
  body: Body,
  sources: z.array(Source),
  theme: Theme,
  tier: z.number(),
});
export type ViewSpec = z.infer<typeof ViewSpec>;
export type Pattern = Body["pattern"];

/** What the server streams to the canvas for one prompt. */
export type StreamEvent =
  | { type: "skeleton"; pattern: Pattern }
  | { type: "view"; view: ViewSpec; ms: number }
  | { type: "theme"; theme: Theme };

export const LogEvent = z.object({
  at: z.string(),
  kind: z.enum(["prompt", "view", "act", "undo", "rephrase", "adjust"]),
  prompt: z.string().optional(),
  signature: z.string().optional(),
  pattern: z.string().optional(),
  tier: z.number().optional(),
  ms: z.number().optional(),
});
export type LogEvent = z.infer<typeof LogEvent>;
