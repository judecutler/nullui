import "@fontsource/archivo/600.css";
import "@fontsource/archivo/800.css";
import "@fontsource/archivo/900.css";
import "@fontsource/zen-kaku-gothic-new/400.css";
import "@fontsource/zen-kaku-gothic-new/700.css";
import "@fontsource/zen-kaku-gothic-new/900.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Action, StreamEvent, ViewSpec } from "../../schema/index.ts";
import { Pattern, type Host } from "./patterns.tsx";

const post = (path: string, body: unknown) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

type Receipt = { text: string; token: string; undoMs: number; live: boolean };
/** One mark per answer this session. Together they are the page's memory, and each is a way back. */
type Mark = { id: string; prompt: string; tier: number };

function Canvas() {
  const [view, setView] = useState<ViewSpec | null>(null);
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [ms, setMs] = useState(0);
  const [marks, setMarks] = useState<Mark[]>([]);
  const voice = useRef<HTMLTextAreaElement>(null);
  const primary = useRef<(() => void) | null>(null);
  const slab = useRef<HTMLDivElement>(null);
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
          setMarks((m) => (m.some((x) => x.id === e.view.id) ? m : [...m, { id: e.view.id, prompt: e.view.intent.raw.trim(), tier: e.view.tier }].slice(-48)));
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
    // Focus can vanish without an event, for instance when a focused button is removed. So any
    // key pressed while nothing editable has focus is first given a home, and then lands in the voice.
    const esc = (e: KeyboardEvent) => {
      const a = document.activeElement as HTMLElement | null;
      if (a?.isContentEditable) { if (e.key === "Escape") voice.current?.focus(); return; }
      if (a !== voice.current) voice.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("focusout", back); document.removeEventListener("pointerup", back); document.removeEventListener("keydown", esc, true); };
  }, []);

  useEffect(() => { const v = voice.current; if (v) { v.style.height = "auto"; v.style.height = `${v.scrollHeight}px`; } }, [draft]);

  const act = useCallback(async (actions: Action[], text: string) => {
    const r = await (await post("/api/act", { actions })).json() as { token: string; undoMs: number };
    setReceipt({ text, live: r.undoMs > 0, ...r });
    if (r.undoMs > 0) setTimeout(() => setReceipt((c) => (c?.token === r.token ? { ...c, live: false } : c)), r.undoMs);
  }, []);
  const show = async (id: string) => {
    const r = await (await post("/api/show", { id })).json() as { view: ViewSpec | null };
    if (!r.view) return;
    run.current++; primary.current = null; setReceipt(null); setWaiting(false); setDraft(""); setView(r.view);
    document.documentElement.dataset.tone = r.view.theme.tone;
  };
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

  // The slab leans a few degrees toward the pointer, so the page reads as an object with thickness.
  const lean = (e: React.PointerEvent<HTMLElement>) => {
    const el = slab.current;
    if (!el || e.pointerType === "touch") return;
    const r = e.currentTarget.getBoundingClientRect();
    el.style.setProperty("--ry", `${(((e.clientX - r.left) / r.width) * 2 - 1) * 2.2}deg`);
    el.style.setProperty("--rx", `${-(((e.clientY - r.top) / r.height) * 2 - 1) * 1.6}deg`);
  };
  const level = () => { slab.current?.style.setProperty("--rx", "0deg"); slab.current?.style.setProperty("--ry", "0deg"); };
  // Earlier answers stay behind the current one as stacked sheets, up to four deep.
  const depth = view ? Math.min(4, Math.max(0, marks.findIndex((m) => m.id === view.id))) : 0;
  const sheets = Array.from({ length: depth }, (_, k) => `${(k + 1) * 9 + 8}px ${(k + 1) * 9 + 8}px 0 -2px var(--bg), ${(k + 1) * 9 + 8}px ${(k + 1) * 9 + 8}px 0 0 var(--ink)`);

  const host: Host = { ask: (p) => void ask(p), act, primary, acted: !!receipt };
  const typing = !!draft && !waiting;
  return (
    <div className="canvas">
      {marks.length > 0 && (
        <nav className="marks" aria-label="Earlier answers">
          {marks.map((m) => <button key={m.id} className={m.id === view?.id ? "on" : ""} data-tier={m.tier} title={m.prompt} aria-label={m.prompt} onClick={() => void show(m.id)} />)}
        </nav>
      )}
      <main className={`stage ${typing && view ? "hushed" : ""}`} onPointerMove={lean} onPointerLeave={level}>
        {view && (
          <div ref={slab} className="view slab" key={view.id} data-pattern={view.body.pattern} data-tier={view.tier} data-ms={ms}
            style={{ ["--scale" as string]: view.theme.scale, boxShadow: ["8px 8px 0 0 var(--ink)", ...sheets].join(", ") }}>
            <Pattern view={view} host={host} />
            {receipt && (
              <div className="after">
                <div className="receipt" role="status"><span>{receipt.text}</span>{receipt.live && <button onClick={undo}>Undo</button>}{receipt.live && <i className="fuse" style={{ animationDuration: `${receipt.undoMs}ms` }} />}</div>
              </div>
            )}
          </div>
        )}
      </main>
      {waiting && <i className="sweep" />}
      <textarea ref={voice} className={`voice ${view ? "" : "alone"} ${waiting ? "waiting" : ""}`} rows={1} value={draft} aria-label="Ask for anything" autoFocus spellCheck={false}
        onChange={(e) => setDraft(e.target.value.replace(/\n/g, ""))} onKeyDown={onKey} />
      <footer className="foot mono">
        <span>{view?.sources.map((s, i) => s.url ? <a key={i} href={s.url} target="_blank" rel="noreferrer">{s.label}</a> : <span key={i}>{s.label}</span>)}</span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Canvas />);
