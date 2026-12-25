// One component per pattern. Each was laid out by hand. The server only chooses a pattern and fills it.
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import type { Action, Body, CalEvent, Draft, Slot, ViewSpec } from "../../schema/index.ts";

export type Host = {
  ask: (prompt: string) => void;
  act: (actions: Action[], done: string) => Promise<void>;
  /** The view's one primary action, so Enter on an empty line can press it. */
  primary: MutableRefObject<(() => void) | null>;
  acted: boolean;
};
type Of<P extends Body["pattern"]> = Extract<Body, { pattern: P }>;

const parse = (s: string) => { const [y, mo, d, h, mi] = s.split(/[-T:]/).map(Number); return new Date(y!, mo! - 1, d!, h ?? 0, mi ?? 0); };
const hours = (s: string) => { const d = parse(s); return d.getHours() + d.getMinutes() / 60; };
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function Seal({ children, onPress, disabled }: { children: ReactNode; onPress: () => void; disabled?: boolean }) {
  return <button className="seal" disabled={disabled} onClick={onPress}>{children}</button>;
}

function Answer({ b, host }: { b: Of<"answer">; host: Host }) {
  return (
    <div className="answer">
      {b.lines.map((l, i) => {
        const inner = <><span className="text">{l.text}</span>{l.detail && <span className="detail">{l.detail}</span>}</>;
        const st = { ["--i" as string]: i };
        return l.prompt ? <button key={i} style={st} className="line rise" onClick={() => host.ask(l.prompt!)}>{inner}</button> : <div key={i} style={st} className="line rise">{inner}</div>;
      })}
    </div>
  );
}

function Results({ b }: { b: Of<"results"> }) {
  // Citations in the summary are the only marked-up part. Everything else is shown as plain text.
  const parts = b.summary ? b.summary.text.split(/(\[\d+\])/) : [];
  return (
    <div className="results">
      {b.summary && (
        <p className="summary rise">
          {parts.map((p, i) => { const m = /^\[(\d+)\]$/.exec(p); return m ? <a key={i} className="cite" href={b.items[Number(m[1]) - 1]?.url} target="_blank" rel="noreferrer">{m[1]}</a> : p; })}
        </p>
      )}
      <ol>
        {b.items.map((r, i) => (
          <li key={r.url} className="rise" style={{ ["--i" as string]: i + (b.summary ? 3 : 0) }}>
            <a href={r.url} target="_blank" rel="noreferrer">
              <span className="n mono">{String(i + 1).padStart(2, "0")}</span>
              <span className="body"><span className="text">{r.title}</span>{r.snippet && <span className="detail">{r.snippet}</span>}</span>
              <span className="site mono">{r.site}</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Profile({ b, host }: { b: Of<"profile">; host: Host }) {
  const [gone, setGone] = useState<number[]>([]);
  const erase = () => { if (!host.acted) void host.act([b.erase], "Forgotten."); };
  useEffect(() => { host.primary.current = null; });
  useEffect(() => { if (!host.acted) setGone([]); }, [host.acted]);
  const all = host.acted && gone.length === 0;
  return (
    <div className="profile">
      <dl>
        {b.facts.map((f, i) => (
          <div key={i} className={`rise ${gone.includes(i) || all ? "gone" : ""}`} style={{ ["--i" as string]: i }}>
            <dt className="mono">{f.label}</dt>
            <dd>{f.value}</dd>
            {f.forget && !host.acted && <button className="forget mono" onClick={() => { setGone((g) => [...g, i]); void host.act([f.forget!], "Forgotten."); }}>Forget</button>}
          </div>
        ))}
      </dl>
      {!host.acted && b.facts.some((f) => f.forget) && <Seal onPress={erase}>{b.erase.label}</Seal>}
    </div>
  );
}

function Read({ b }: { b: Of<"read"> }) {
  return <article className="read"><h1 className="rise">{b.title}</h1><p className="rise" style={{ ["--i" as string]: 2 }}>{b.extract}</p></article>;
}

function Watch({ b, host }: { b: Of<"watch">; host: Host }) {
  const v = b.queue[b.index]!;
  const next = b.queue[(b.index + 1) % b.queue.length]!;
  return (
    <div className="watch">
      <iframe className="frame" key={v.id} src={v.embedUrl} title={v.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" />
      <div>
        <h1>{v.title}</h1>
        <div className="muted">{v.channel}</div>
      </div>
      {b.queue.length > 1 && <button className="next" onClick={() => host.ask("next")}>next · {next.title}</button>}
    </div>
  );
}

function Track({ b }: { b: Of<"track"> }) {
  const max = Math.max(...b.days.map((d) => d.hi)), min = Math.min(...b.days.map((d) => d.lo));
  const span = Math.max(1, max - min);
  // Bars live in the middle 60% of the column so the numerals above and below never clip.
  const y = (t: number) => 20 + ((max - t) / span) * 60;
  return (
    <div className="track">
      <h1>{b.place}</h1>
      <div className="days">
        {b.days.map((d, i) => (
          <div className="day rise" style={{ ["--i" as string]: i }} key={d.date}>
            <div className="col">
              <span className="hi" style={{ bottom: `${100 - y(d.hi) + 3}%` }}>{d.hi}°</span>
              <i className="bar" style={{ top: `${y(d.hi)}%`, bottom: `${100 - y(d.lo)}%` }} />
              <span className="lo" style={{ top: `${y(d.lo) + 3}%` }}>{d.lo}°</span>
            </div>
            <div className="rain" title={`${d.precip}% chance of rain`}><i style={{ width: `${d.precip}%` }} /></div>
            <div>{WEEKDAY[parse(d.date).getDay()]} <span className="muted">{d.sky}</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}

type WeekProps = { monday: Date; cols: number; from: number; to: number; height: string; events: CalEvent[]; slots?: Slot[]; chosen?: number; lit?: number | null; onLit?: (i: number | null) => void; onSlot?: (i: number) => void; onGhost?: () => void };

function Week({ monday, cols, from, to, height, events, slots = [], chosen, lit, onLit, onSlot, onGhost }: WeekProps) {
  const days = Array.from({ length: cols }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
  const box = (s: string, e: string) => ({ top: `${((Math.max(from, hours(s)) - from) / (to - from)) * 100}%`, height: `${((Math.min(to, hours(e)) - Math.max(from, hours(s))) / (to - from)) * 100}%` });
  const ticks = []; for (let h = from; h <= to; h += 3) ticks.push(h);
  const today = new Date();
  // A block shows its title only when it is tall enough to hold a line of text.
  const roomFor = (to - from) / parseFloat(height) * 1.2;
  return (
    <div className="week" style={{ ["--cols" as string]: cols, ["--h" as string]: height }}>
      <div />
      {days.map((d) => <div key={+d} className={`head ${sameDay(d, today) ? "today" : ""}`}><b>{d.getDate()}</b><span className="muted">{WEEKDAY[d.getDay()]}</span></div>)}
      <div className="hours">{ticks.map((h) => <span key={h} className="mono" style={{ top: `${((h - from) / (to - from)) * 100}%` }}>{h}</span>)}</div>
      {days.map((d, i) => (
        <div className="daycol rise" style={{ ["--i" as string]: i }} key={+d}>
          {events.filter((e) => sameDay(parse(e.start), d)).map((e) =>
            e.ghost
              ? <button key={e.id} className="ev ghost" style={box(e.start, e.end)} onClick={onGhost}>{e.title}</button>
              : hours(e.end) - hours(e.start) >= roomFor
                ? <div key={e.id} className="ev" style={box(e.start, e.end)}>{e.title}</div>
                : <div key={e.id} className="ev tight" style={box(e.start, e.end)}><span>{e.title}</span></div>)}
          {slots.map((s, i) => sameDay(parse(s.start), d) && (
            <button key={s.start} aria-label={s.spoken} className={`ev slot ${chosen === i ? "on" : ""} ${lit === i ? "lit" : ""}`} style={box(s.start, s.end)}
              onMouseEnter={() => onLit?.(i)} onMouseLeave={() => onLit?.(null)} onClick={() => onSlot?.(i)} />
          ))}
        </div>
      ))}
    </div>
  );
}

function Agenda({ b, host }: { b: Of<"agenda">; host: Host }) {
  const p = b.pending;
  const create = () => { if (p && !host.acted) void host.act([p], p.kind === "calendar.create" ? `${p.event.title} is on your calendar.` : "Done."); };
  useEffect(() => { host.primary.current = p ? create : null; });
  const events = host.acted ? b.events.map((e) => ({ ...e, ghost: false })) : b.events;
  return (
    <div className="agenda">
      <Week monday={parse(b.weekStart)} cols={7} from={8} to={20} height="24em" events={events} onGhost={create} />
      {p && !host.acted && <Seal onPress={create}>{p.label}</Seal>}
    </div>
  );
}

/** A draft the user can edit in place. Reads back the text on demand so typing never fights React. */
function Editable({ text, blank, reset, read }: { text: string; blank?: boolean; reset: string; read: MutableRefObject<() => string> }) {
  const el = useRef<HTMLDivElement>(null);
  read.current = () => el.current?.innerText.trim() ?? "";
  const parts = text.split("{slot}");
  return (
    <div key={reset} ref={el} className="draft" contentEditable={!blank} suppressContentEditableWarning spellCheck aria-label="Draft">
      {parts.map((part, i) => <span key={i}>{part}{blank && i < parts.length - 1 && <span className="blank" />}</span>)}
    </div>
  );
}

function Decide({ b, host }: { b: Of<"decide">; host: Host }) {
  const [chosen, setChosen] = useState<number | undefined>(b.chosen);
  const [lit, setLit] = useState<number | null>(null);
  const read = useRef(() => "");
  const slot = chosen === undefined ? undefined : b.options[chosen];
  const send = () => {
    if (!slot || host.acted) return;
    const draft: Draft = { ...b.draft, body: read.current() };
    void host.act(
      [{ kind: "mail.send", label: "Send", draft }, { kind: "calendar.create", label: "Hold", event: { id: `hold-${slot.start}`, title: `Call with ${b.from.split(" ")[0]}`, start: slot.start, end: slot.end } }],
      `Sent to ${b.from}. Call held ${slot.spoken}.`,
    );
  };
  useEffect(() => { host.primary.current = send; });
  const monday = b.options[0] ? parse(b.options[0].start) : new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7)); monday.setHours(0, 0, 0, 0);
  return (
    <div className="decide">
      <div className="quote"><div className="who">{b.from}</div><p>{b.quote}</p></div>
      <Week monday={monday} cols={5} from={9} to={18} height="13.5em" events={b.week} slots={b.options} chosen={chosen} lit={lit} onLit={setLit} onSlot={setChosen} />
      <div className="options">
        {b.options.map((o, i) => (
          <button key={o.start} style={{ ["--i" as string]: i + 3 }} className={`rise ${chosen === i ? "on" : ""} ${lit === i ? "lit" : ""}`} onMouseEnter={() => setLit(i)} onMouseLeave={() => setLit(null)} onClick={() => setChosen(i)}>{o.label}</button>
        ))}
      </div>
      <Editable text={slot ? b.draft.body.replace("{slot}", slot.spoken) : b.draft.body} blank={!slot} reset={String(chosen)} read={read} />
      {!host.acted && <Seal onPress={send} disabled={!slot}>Send</Seal>}
    </div>
  );
}

function Compose({ b, host }: { b: Of<"compose">; host: Host }) {
  const read = useRef(() => "");
  const [empty, setEmpty] = useState(!b.draft.body);
  const send = () => { const body = read.current(); if (body && !host.acted) void host.act([{ kind: "mail.send", label: "Send", draft: { ...b.draft, body } }], `Sent to ${b.draft.to}.`); };
  useEffect(() => { host.primary.current = send; });
  return (
    <div className="compose" onInput={() => setEmpty(!read.current())}>
      {b.thread.map((m) => <div className="quote" key={m.id}><div className="who">{m.from}</div><p>{m.body}</p></div>)}
      <Editable text={b.draft.body} reset={b.draft.body} read={read} />
      {!host.acted && <Seal onPress={send} disabled={empty}>Send</Seal>}
    </div>
  );
}

export function Pattern({ view, host }: { view: ViewSpec; host: Host }) {
  const b = view.body;
  switch (b.pattern) {
    case "answer": return <Answer b={b} host={host} />;
    case "read": return <Read b={b} />;
    case "profile": return <Profile b={b} host={host} />;
    case "results": return <Results b={b} />;
    case "watch": return <Watch b={b} host={host} />;
    case "track": return <Track b={b} />;
    case "agenda": return <Agenda b={b} host={host} />;
    case "decide": return <Decide b={b} host={host} />;
    case "compose": return <Compose b={b} host={host} />;
  }
}
