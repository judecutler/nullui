// Models are the slow path and they are pluggable. Core asks a model only when the rules give up.
import { spawn } from "node:child_process";
import { Intent, Verb } from "../schema/index.ts";

export interface ModelProvider {
  readonly name: string;
  parseIntent(raw: string): Promise<Intent | null>;
}

const INSTRUCTIONS = `You turn one user prompt into a JSON object and reply with JSON only.
Shape: {"verb": one of ${JSON.stringify(Verb.options)}, "object": string, "constraints": {string: string}}.
"object" is the thing asked about, in a few lowercase words. Use "unknown" when nothing fits. Never answer the prompt itself.`;

function toIntent(raw: string, text: string): Intent | null {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return null;
  try {
    const r = Intent.safeParse({ ...JSON.parse(m[0]), raw, refersToView: false });
    return r.success && r.data.verb !== "unknown" ? r.data : null;
  } catch { return null; }
}

/** Any server that speaks the OpenAI chat API: Ollama, llama.cpp, LM Studio, vLLM. This is the slot for open-weight models. */
export function openAICompatible(opts: { baseUrl: string; model: string; apiKey?: string; fetchImpl?: typeof fetch }): ModelProvider {
  const f = opts.fetchImpl ?? fetch;
  return {
    name: `openai-compatible:${opts.model}`,
    async parseIntent(raw) {
      const r = await f(`${opts.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(opts.apiKey ? { authorization: `Bearer ${opts.apiKey}` } : {}) },
        body: JSON.stringify({ model: opts.model, temperature: 0, response_format: { type: "json_object" }, messages: [{ role: "system", content: INSTRUCTIONS }, { role: "user", content: raw }] }),
      });
      if (!r.ok) return null;
      const j: any = await r.json();
      return toIntent(raw, j.choices?.[0]?.message?.content ?? "");
    },
  };
}

/** The user's own Claude Code, run headless on their machine under their plan. */
export function claudeCode(bin = "claude"): ModelProvider {
  return {
    name: "claude-code",
    parseIntent: (raw) =>
      new Promise((resolve) => {
        const child = spawn(bin, ["-p", `${INSTRUCTIONS}\n\nPrompt: ${JSON.stringify(raw)}`], { stdio: ["ignore", "pipe", "ignore"] });
        let out = "";
        const timer = setTimeout(() => child.kill(), 20000);
        child.stdout.on("data", (d) => (out += d));
        child.on("error", () => { clearTimeout(timer); resolve(null); });
        child.on("close", () => { clearTimeout(timer); resolve(toIntent(raw, out)); });
      }),
  };
}

export function modelFromEnv(env = process.env): ModelProvider | null {
  if (env.NULLUI_MODEL === "claude-code") return claudeCode();
  if (env.NULLUI_MODEL_URL) return openAICompatible({ baseUrl: env.NULLUI_MODEL_URL, model: env.NULLUI_MODEL ?? "default", apiKey: env.NULLUI_MODEL_KEY });
  return null;
}
