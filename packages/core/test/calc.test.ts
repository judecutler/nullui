import assert from "node:assert/strict";
import { test } from "node:test";
import { arithmetic, compute } from "../calc.ts";
import { parseIntent } from "../intent.ts";

test("arithmetic follows the usual rules", () => {
  const cases: Array<[string, number | null]> = [
    ["2+2", 4], ["2 + 3 * 4", 14], ["(2+3)*4", 20], ["2^3^2", 512], ["-3^2", 9], ["10/4", 2.5], ["12 x 7", 84], ["1,200 * 3", 3600],
    ["50%", 0.5], ["200 * 15%", 30], ["1/0", null], ["2+", null], ["(2", null], ["", null], ["alert(1)", null], ["2+2;3", null],
  ];
  for (const [src, want] of cases) assert.equal(arithmetic(src), want, src);
});

test("sums and conversions read as sentences", () => {
  assert.equal(compute("what's 18% of 240?"), "18% of 240 = 43.2");
  assert.equal(compute("12*7"), "12 × 7 = 84");
  assert.equal(compute("5 miles in km"), "5 miles is 8.04672 km");
  assert.equal(compute("convert 100 f to c"), "100 °F is 37.7778 °C");
  assert.equal(compute("0 c to f"), "0 °C is 32 °F");
  assert.equal(compute("2.5 kg to lb"), "2.5 kg is 5.51156 lb");
  assert.equal(compute("1,000,000 / 3"), "1,000,000 / 3 = 333,333");
  assert.equal(compute("5 km to kg"), null, "different kinds of unit do not convert");
  for (const not of ["42", "cat video", "dentist tuesday 3pm", "weather in osaka", "3pm"]) assert.equal(compute(not), null, not);
});

test("the parser sends sums to compute and leaves the rest alone", () => {
  const ctx = { contacts: [], viewing: null, now: new Date(2026, 11, 28, 9) };
  assert.equal(parseIntent("what is 15% of 80", ctx).verb, "compute");
  assert.equal(parseIntent("what is wabi-sabi", ctx).verb, "read");
  assert.equal(parseIntent("status", ctx).verb, "status");
});
