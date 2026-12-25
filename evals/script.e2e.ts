// The demo script from PLAN.md section 1, driven through the real UI in a real browser.
// Web data comes from fixtures and accounts from the sample provider, so this proves the
// product loop, not the live sites.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import type { Server } from "node:http";
import { after, before, test } from "node:test";
import { chromium, type Browser, type Page } from "playwright-core";
import { start } from "../apps/server/index.ts";

const PORT = 4799;
const UNDO_MS = 1500;
const shots = new URL("./shots/", import.meta.url).pathname;
let server: Server, browser: Browser, page: Page;
const timings: Record<string, string> = {};

before(async () => {
  mkdirSync(shots, { recursive: true });
  server = await start({ port: PORT, fixtures: true, now: new Date(2026, 11, 28, 9, 0), undoMs: UNDO_MS, statePath: null });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.clock.install({ time: new Date(2026, 11, 28, 9, 0) });
  await page.clock.resume();
  await page.goto(`http://127.0.0.1:${PORT}`);
  await page.evaluate(() => document.fonts.ready);
});
after(async () => { console.log("timings", JSON.stringify(timings)); await browser?.close(); server?.close(); });

/** Type on the bare page, with no click first, and wait for the next view. */
async function say(prompt: string, pattern: string) {
  await page.keyboard.type(prompt);
  await page.keyboard.press("Enter");
  await page.waitForFunction((p) => document.querySelector(".view")?.getAttribute("data-pattern") === p && !document.querySelector<HTMLTextAreaElement>(".voice")!.value, pattern);
  const v = page.locator(".view");
  timings[prompt] = `tier ${await v.getAttribute("data-tier")}, ${await v.getAttribute("data-ms")} ms server`;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}${Object.keys(timings).length.toString().padStart(2, "0")}-${pattern}.png` });
  return v;
}

test("the page starts empty and takes keys without a click", async () => {
  assert.equal(await page.locator(".view").count(), 0);
  assert.equal(await page.evaluate(() => document.body.innerText.trim()), "", "nothing on the page but the caret");
  await page.screenshot({ path: `${shots}00-empty.png` });
  await page.keyboard.type("cat");
  assert.equal(await page.locator(".voice").inputValue(), "cat");
  await page.screenshot({ path: `${shots}00-typing.png` });
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".voice").inputValue(), "");
});

test("1-2: cat video plays, next advances", async () => {
  const v = await say("cat video", "watch");
  assert.match((await v.locator("iframe").getAttribute("src"))!, /youtube-nocookie\.com\/embed\/J---aiyznGQ\?autoplay=1/);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => document.querySelector("iframe")?.getAttribute("src")?.includes("tntOCGkgt98"));
  assert.equal(await v.getAttribute("data-tier"), "0");
});

test("3: weather this weekend", async () => {
  const v = await say("weather this weekend", "track");
  assert.equal(await v.locator(".day").count(), 2);
  assert.match(await v.innerText(), /tokyo/i);
});

test("the brief, then the decision, then send with undo", async () => {
  const v = await say("anything important today?", "answer");
  assert.equal(await v.locator(".line").count(), 4);
  await v.getByText("Dana Okafor").click();
  await page.waitForSelector('.view[data-pattern="decide"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}decide-open.png` });
  const send = page.locator(".seal");
  assert.ok(await send.isDisabled(), "cannot send before choosing a time");
  await page.getByRole("button", { name: "Tue 5 · 14:00" }).click();
  assert.match(await page.locator(".draft").innerText(), /Tuesday at 14:00 works for me/);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${shots}decide-chosen.png` });
  await send.click();
  await page.waitForSelector(".receipt");
  assert.match(await page.locator(".receipt").innerText(), /Sent to Dana Okafor\. Call held Tuesday at 14:00\./);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}decide-sent.png` });
  await page.getByRole("button", { name: "Undo" }).click();
  await page.waitForSelector(".receipt", { state: "detached" });
  assert.ok(await page.locator(".seal").isEnabled(), "after undo the draft can be sent again");
});

test("4-5: mom, then a reply typed as a prompt, sent with Enter", async () => {
  await say("anything from mom?", "compose");
  const v = await say("reply that i'll be there sunday", "compose");
  assert.equal(await v.locator(".draft").innerText(), "I'll be there Sunday.");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".receipt");
  assert.match(await page.locator(".receipt").innerText(), /Sent to Mom\./);
  await page.waitForTimeout(UNDO_MS + 300);
  assert.equal(await page.getByRole("button", { name: "Undo" }).count(), 0, "the undo window closes");
});

test("6-7: the week, then a new event placed from a ghost", async () => {
  await say("what's on this week", "agenda");
  const v = await say("dentist tuesday 3pm", "agenda");
  assert.equal(await v.locator(".ev.ghost").count(), 1);
  await v.locator(".ev.ghost").click();
  await page.waitForSelector(".receipt");
  assert.equal(await v.locator(".ev.ghost").count(), 0);
  assert.match(await page.locator(".receipt").innerText(), /Dentist is on your calendar\./);
});

test("10: darker and bigger persist", async () => {
  await say("what is wabi-sabi", "read");
  await say("make it darker and bigger", "read");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.tone), "ink");
  assert.equal(await page.locator(".view").evaluate((e) => getComputedStyle(e).getPropertyValue("--scale").trim()), "1.15");
  await say("make it lighter", "read");
});

test("8: a comparison shows real web results, each linked to its source", async () => {
  const v = await say("compare the three best e-ink tablets", "results");
  assert.equal(await v.locator("li").count(), 4);
  assert.equal(await v.locator("li a").first().getAttribute("href"), "https://www.example-reviews.test/e-ink-tablets-2026");
  assert.equal(await v.locator(".summary").count(), 0, "no model is connected, so nothing is summarised or invented");
  assert.equal(await v.locator("button").count(), 0, "a results view offers no action a hostile page could trigger");
});

test("the profile lists what was learned and forgets a row on request", async () => {
  const v = await say("what do you know about me", "profile");
  assert.match(await v.innerText(), /prompts kept on this device/i);
  await v.locator("dl > div").first().hover();
  await v.getByRole("button", { name: "Forget", exact: true }).first().click();
  await page.waitForSelector(".receipt");
  assert.equal(await v.locator("dl > div.gone").count(), 1);
  await page.getByRole("button", { name: "Undo" }).click();
});

test("sums and conversions are answered on the device, and status tells the truth", async () => {
  assert.match(await (await say("5 miles in km", "answer")).innerText(), /5 miles is 8\.04672 km/);
  assert.match(await page.locator(".foot").innerText(), /computed on this device/i);
  const s = await (await say("status", "answer")).innerText();
  assert.match(s, /Your browser is not connected/);
  assert.match(s, /Web data is sample data/);
  assert.match(s, /Mail and calendar are sample data/);
});

test("12: an honest miss", async () => {
  const v = await say("teach my parrot to file taxes", "answer");
  assert.match(await v.innerText(), /Nothing I can reach answers/);
  assert.match((await page.locator(".foot a").getAttribute("href"))!, /duckduckgo/);
});

test("speculation: by the time Enter lands, the answer is cached", async () => {
  await page.keyboard.type("what is wabi-sabi");
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
  const v = await say("weather in tokyo", "track");
  assert.equal(await v.getAttribute("data-tier"), "1");
  await page.keyboard.type("weather this weekend");
  await page.waitForTimeout(600);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelectorAll(".day").length === 2);
  assert.equal(await page.locator(".view").getAttribute("data-tier"), "0");
});
