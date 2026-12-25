// Sums and unit conversions are answered on the device, exactly, with no model and no network.
// The arithmetic is parsed by hand. Nothing here evaluates text as code.

const UNITS: Record<string, { dim: string; k: number; names: string[]; label: string }> = {
  mm: { dim: "length", k: 0.001, names: ["mm", "millimeter", "millimeters", "millimetre", "millimetres"], label: "mm" },
  cm: { dim: "length", k: 0.01, names: ["cm", "centimeter", "centimeters", "centimetre", "centimetres"], label: "cm" },
  m: { dim: "length", k: 1, names: ["m", "meter", "meters", "metre", "metres"], label: "m" },
  km: { dim: "length", k: 1000, names: ["km", "kilometer", "kilometers", "kilometre", "kilometres", "k"], label: "km" },
  in: { dim: "length", k: 0.0254, names: ["in", "inch", "inches", '"'], label: "in" },
  ft: { dim: "length", k: 0.3048, names: ["ft", "foot", "feet", "'"], label: "ft" },
  yd: { dim: "length", k: 0.9144, names: ["yd", "yard", "yards"], label: "yd" },
  mi: { dim: "length", k: 1609.344, names: ["mi", "mile", "miles"], label: "miles" },
  g: { dim: "mass", k: 1, names: ["g", "gram", "grams"], label: "g" },
  kg: { dim: "mass", k: 1000, names: ["kg", "kilo", "kilos", "kilogram", "kilograms"], label: "kg" },
  oz: { dim: "mass", k: 28.349523125, names: ["oz", "ounce", "ounces"], label: "oz" },
  lb: { dim: "mass", k: 453.59237, names: ["lb", "lbs", "pound", "pounds"], label: "lb" },
  ml: { dim: "volume", k: 1, names: ["ml", "milliliter", "milliliters", "millilitre", "millilitres"], label: "ml" },
  l: { dim: "volume", k: 1000, names: ["l", "liter", "liters", "litre", "litres"], label: "l" },
  cup: { dim: "volume", k: 236.5882365, names: ["cup", "cups"], label: "US cups" },
  gal: { dim: "volume", k: 3785.411784, names: ["gal", "gallon", "gallons"], label: "US gallons" },
  kmh: { dim: "speed", k: 1 / 3.6, names: ["kmh", "km/h", "kph"], label: "km/h" },
  mph: { dim: "speed", k: 0.44704, names: ["mph"], label: "mph" },
  c: { dim: "temp", k: 1, names: ["c", "°c", "celsius", "centigrade"], label: "°C" },
  f: { dim: "temp", k: 1, names: ["f", "°f", "fahrenheit"], label: "°F" },
  kelvin: { dim: "temp", k: 1, names: ["kelvin"], label: "K" },
};
const BY_NAME = new Map(Object.entries(UNITS).flatMap(([id, u]) => u.names.map((n) => [n, id] as const)));

const toKelvin = (v: number, u: string) => (u === "c" ? v + 273.15 : u === "f" ? ((v - 32) * 5) / 9 + 273.15 : v);
const fromKelvin = (k: number, u: string) => (u === "c" ? k - 273.15 : u === "f" ? ((k - 273.15) * 9) / 5 + 32 : k);

/** Up to six significant figures, no trailing zeros, grouped thousands. */
export function show(n: number): string {
  if (!Number.isFinite(n)) return "undefined";
  const r = Number(n.toPrecision(6));
  const [whole, frac] = Math.abs(r).toString().includes("e") ? [r.toExponential(3), undefined] : Math.abs(r).toString().split(".");
  if (frac === undefined && whole!.includes("e")) return whole!;
  return (r < 0 ? "−" : "") + whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (frac ? "." + frac : "");
}

/** Recursive descent over + − × ÷ ^, brackets, unary minus, and a trailing % meaning "per hundred". */
export function arithmetic(src: string): number | null {
  const s = src.replace(/[x×]/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,(?=\d{3})/g, "").replace(/\s+/g, "");
  if (!s || !/^[\d.+\-*/^()%]+$/.test(s) || !/\d/.test(s)) return null;
  let i = 0;
  const peek = () => s[i];
  function atom(): number {
    if (peek() === "-") { i++; return -atom(); }
    if (peek() === "(") { i++; const v = sum(); if (peek() !== ")") throw 0; i++; return pct(v); }
    const m = /^\d*\.?\d+|^\d+\.?/.exec(s.slice(i));
    if (!m) throw 0;
    i += m[0].length;
    return pct(Number(m[0]));
  }
  function pct(v: number): number { while (peek() === "%") { i++; v /= 100; } return v; }
  function power(): number { const b = atom(); if (peek() === "^") { i++; return b ** power(); } return b; }
  function product(): number { let v = power(); for (;;) { if (peek() === "*") { i++; v *= power(); } else if (peek() === "/") { i++; v /= power(); } else return v; } }
  function sum(): number { let v = product(); for (;;) { if (peek() === "+") { i++; v += product(); } else if (peek() === "-") { i++; v -= product(); } else return v; } }
  try { const v = sum(); return i === s.length && Number.isFinite(v) ? v : null; } catch { return null; }
}

/** Returns the answer as a sentence, or null when the text is not a sum or a conversion. */
export function compute(raw: string): string | null {
  const t = raw.toLowerCase().trim().replace(/[?=]+$/g, "").replace(/^(what'?s|what is|how much is|calculate|convert|how many \w+ (is|are|in))\s+/, "").trim();

  const conv = /^(-?[\d.,]+)\s*([a-z°'"/]+)\s+(?:in|to|as|into|=)\s+([a-z°'"/]+)$/.exec(t);
  if (conv) {
    const v = Number(conv[1]!.replace(/,/g, "")), a = BY_NAME.get(conv[2]!), b = BY_NAME.get(conv[3]!);
    if (Number.isFinite(v) && a && b && UNITS[a]!.dim === UNITS[b]!.dim && a !== b) {
      const out = UNITS[a]!.dim === "temp" ? fromKelvin(toKelvin(v, a), b) : (v * UNITS[a]!.k) / UNITS[b]!.k;
      return `${show(v)} ${UNITS[a]!.label} is ${show(out)} ${UNITS[b]!.label}`;
    }
  }
  const of = /^([\d.,]+)\s*(?:%|percent) of\s+(.+)$/.exec(t);
  const expr = of ? `${of[1]}%*(${of[2]})` : t;
  const v = arithmetic(expr);
  // A bare number is not a question.
  if (v === null || /^-?[\d.,]+$/.test(t.replace(/\s/g, ""))) return null;
  return `${t.replace(/\*/g, "×").replace(/\s*([+×÷/^])\s*/g, " $1 ").replace(/\s+/g, " ")} = ${show(v)}`;
}
