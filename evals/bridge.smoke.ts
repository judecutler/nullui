// Loads the real extension into Chrome and proves the claim the product rests on:
// Nullui can read a page the user is signed in to, without ever holding their login.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { start } from "../apps/server/index.ts";
import { startSite } from "../fixtures/site/server.ts";
import { liveFetcher } from "../packages/core/fetch.ts";

const ext = fileURLToPath(new URL("../apps/extension", import.meta.url));
const SITE = "http://127.0.0.1:4785", APP = "http://127.0.0.1:4796";

test("the extension fetches a signed-in page for a paired Nullui, and for nobody else", async () => {
  const site = await startSite(4785);
  const app = await start({ port: 4796, fixtures: false, undoMs: 0, statePath: null, sites: [SITE], bridgeWaitMs: 3000 });
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "nullui-")), {
    executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: false,
    args: ["--no-sandbox", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  try {
    await assert.rejects(liveFetcher(`${SITE}/private`), /401/, "without the user's session the page is closed");
    assert.equal(app.bridge.connected, false);

    const tab = await ctx.newPage();
    await tab.goto(`${SITE}/login`); // the user signs in, in their own browser, as they always have
    const canvas = await ctx.newPage();
    await canvas.goto(APP); // opening the canvas pairs the extension
    const t0 = Date.now();
    while (!app.bridge.connected && Date.now() - t0 < 15000) await new Promise((ok) => setTimeout(ok, 100));
    assert.equal(app.bridge.connected, true, "the extension paired and started polling");

    assert.match(await app.bridge.fetch(`${SITE}/private`), /A message only Bob can read/);

    // The whole product path: a prompt typed on the canvas, answered by the manifest site through the user's browser.
    await canvas.keyboard.type("cat video");
    await canvas.keyboard.press("Enter");
    await canvas.waitForSelector('.view[data-pattern="watch"]');
    assert.equal(await canvas.locator("iframe").getAttribute("src"), `${SITE}/embed/k1`);
    assert.match(await canvas.locator(".foot").innerText(), /kumo video/i);

    // Nothing without the token gets a job or the token itself.
    const wrong = await fetch(`${APP}/api/bridge/next`, { method: "POST", headers: { "x-nullui-bridge": "guess" } });
    assert.equal(wrong.status, 403);
    assert.equal((await fetch(`${APP}/api/bridge/pair`, { headers: { origin: "http://evil.example" } })).status, 403);
    assert.equal((await fetch(`${APP}/api/bridge/pair`)).status, 403, "a plain local request cannot read the token");
  } finally {
    await ctx.close(); app.close(); site.close();
  }
});
