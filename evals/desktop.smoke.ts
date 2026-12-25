// Launches the real Electron shell and asks it one thing. Run with: npm run e2e:desktop
import assert from "node:assert/strict";
import { test } from "node:test";
import { _electron as electron } from "playwright-core";

test("the desktop shell opens to an empty page and answers a typed prompt", async () => {
  const app = await electron.launch({ args: ["--no-sandbox", "apps/desktop/main.cjs"], env: { ...process.env, PORT: "4798", NULLUI_FIXTURES: "1", NULLUI_STATE: "none" } });
  try {
    const win = await app.firstWindow();
    await win.waitForSelector(".voice");
    assert.equal(await win.locator(".view").count(), 0);
    await win.keyboard.type("cat video");
    await win.keyboard.press("Enter");
    await win.waitForSelector('.view[data-pattern="watch"]');
    assert.match((await win.locator("iframe").getAttribute("src"))!, /youtube-nocookie/);
  } finally {
    await app.close();
  }
});
