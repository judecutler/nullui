// The browser side of the connection. It asks the local Nullui server for the next URL,
// fetches it with this browser's own cookies, and posts the text back. It only ever reads:
// GET requests, to http(s) pages, and only ones the paired local server asked for.
const MAX_BYTES = 5 * 1024 * 1024;
let running = false;

async function loop() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const { pair } = await chrome.storage.local.get("pair");
      if (!pair) return;
      const call = (path, body) => fetch(`${pair.base}/api/bridge/${path}`, { method: "POST", headers: { "content-type": "application/json", "x-nullui-bridge": pair.token }, body: JSON.stringify(body) });
      let job;
      try {
        const r = await call("next", {});
        if (r.status === 403) { await chrome.storage.local.remove("pair"); return; } // the server restarted: wait to be paired again
        job = (await r.json()).job;
      } catch { await new Promise((ok) => setTimeout(ok, 2000)); continue; }
      if (!job) continue;
      let result = { ok: false, status: 0, body: "" };
      try {
        if (!/^https?:\/\//.test(job.url)) throw new Error("refused");
        const res = await fetch(job.url, { credentials: "include", redirect: "follow", cache: "no-store" });
        const text = await res.text();
        result = { ok: res.ok, status: res.status, body: text.slice(0, MAX_BYTES) };
      } catch { /* report the failure below */ }
      await call("result", { id: job.id, ...result }).catch(() => {});
    }
  } finally {
    running = false;
  }
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  // Accept pairing only from our own content script on a loopback page.
  if (!msg?.pair || sender.id !== chrome.runtime.id || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(msg.pair.base) || new URL(sender.url ?? "http://x").origin !== msg.pair.base) return;
  chrome.storage.local.set({ pair: msg.pair }).then(loop);
});
// The worker is shut down when idle. An alarm wakes it so the loop resumes.
chrome.alarms.create("wake", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(loop);
chrome.runtime.onStartup.addListener(loop);
chrome.runtime.onInstalled.addListener(loop);
