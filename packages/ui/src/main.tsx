import "@fontsource/shippori-mincho/400.css";
import "@fontsource/shippori-mincho/600.css";
import "@fontsource/zen-kaku-gothic-new/400.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Action, StreamEvent, ViewSpec } from "../../schema/index.ts";
import { Pattern, type Host } from "./patterns.tsx";

const post = (path: string, body: unknown) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

type Receipt = { text: string; token: string; undoMs: number; live: boolean };

function Canvas() {
  const [view, setView] = useState<ViewSpec | null>(null);
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [ms, setMs] = useState(0);
  const voice = useRef<HTMLTextAreaElement>(null);
  const primary = useRef<(() => void) | null>(null);
  const run = useRef(0);

  const ask = useCallback(async (prompt: string) => {
    const mine = ++run.current;
    setWaiting(true);
    setDraft(prompt);
    const res = await post("/api/resolve", { prompt });
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop()!;
      for (const line of lines) {
        if (!line || mine !== run.current) continue;
        const e = JSON.parse(line) as StreamEvent;
        if (e.type === "view") {
          primary.current = null;
          setReceipt(null);
          setView(e.view);
          setMs(e.ms);
          document.documentElement.dataset.tone = e.view.theme.tone;
        }
      }
    }
    if (mine === run.current) { setWaiting(false); setDraft(""); }
  }, []);

  // Start resolving the likely prompt while the user is still typing, so Enter lands on a warm cache.
  useEffect(() => {
    if (waiting || draft.trim().length < 3) return;
    const t = setTimeout(() => void post("/api/speculate", { prompt: draft }), 160);
    return () => clearTimeout(t);
  }, [draft, waiting]);

  // The page itself takes the keys. Focus returns to the voice unless the user is editing a draft.
  useEffect(() => {
    const back = () => setTimeout(() => {
      const a = document.activeElement as HTMLElement | null;
      if (!a?.isContentEditable) voice.current?.focus({ preventScroll: true });
    }, 0);
    back();
    document.addEventListener("focusout", back);
    document.addEventListener("pointerup", back);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && (document.activeElement as HTMLElement | null)?.isContentEditable) voice.current?.focus(); };
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("focusout", back); document.removeEventListener("pointerup", back); document.removeEventListener("keydown", esc); };
  }, []);

  useEffect(() => { const v = voice.current; if (v) { v.style.height = "auto"; v.style.height = `${v.scrollHeight}px`; } }, [draft]);

  const act = useCallback(async (actions: Action[], text: string) => {
    const r = await (await post("/api/act", { actions })).json() as { token: string; undoMs: number };
    setReceipt({ text, live: r.undoMs > 0, ...r });
    if (r.undoMs > 0) setTimeout(() => setReceipt((c) => (c?.token === r.token ? { ...c, live: false } : c)), r.undoMs);
  }, []);
  const undo = async () => { if (receipt) { await post("/api/undo", { token: receipt.token }); setReceipt(null); } };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const idle = !draft.trim();
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!idle) void ask(draft); else primary.current?.(); }
    else if (e.key === "Escape") setDraft("");
    else if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); void ask("back"); }
    else if (idle && view?.body.pattern === "watch" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); void ask(e.key === "ArrowRight" ? "next" : "previous"); }
    else if (idle && receipt?.live && (e.metaKey || e.ctrlKey) && e.key === "z") { e.preventDefault(); void undo(); }
  };

  const host: Host = { ask: (p) => void ask(p), act, primary, acted: !!receipt };
  const typing = !!draft && !waiting;
  return (
    <div className="canvas">
      <main className={`stage ${typing && view ? "hushed" : ""}`}>
        {view && (
          <div className="view" key={view.id} data-pattern={view.body.pattern} data-tier={view.tier} data-ms={ms} style={{ ["--scale" as string]: view.theme.scale }}>
            <Pattern view={view} host={host} />
            {receipt && (
              <div className="after">
                <div className="receipt" role="status"><span>{receipt.text}</span>{receipt.live && <button onClick={undo}>Undo</button>}</div>
                {receipt.live && <div className="fuse" style={{ animationDuration: `${receipt.undoMs}ms` }} />}
              </div>
            )}
          </div>
        )}
      </main>
      <textarea ref={voice} className={`voice ${view ? "" : "alone"} ${waiting ? "waiting" : ""}`} rows={1} value={draft} aria-label="Ask for anything" autoFocus spellCheck={false}
        onChange={(e) => setDraft(e.target.value.replace(/\n/g, ""))} onKeyDown={onKey} />
      <footer className="foot mono">
        <span>{view?.sources.map((s, i) => s.url ? <a key={i} href={s.url} target="_blank" rel="noreferrer">{s.label}</a> : <span key={i}>{s.label}</span>)}</span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Canvas />);
