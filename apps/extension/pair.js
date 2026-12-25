// Runs on loopback pages. If the page is a Nullui canvas, fetch the pairing token from the
// server that served it and hand it to the background worker. Pairing needs no user step.
(async () => {
  if (document.querySelector('meta[name="nullui"]')?.content !== "canvas") return;
  try {
    const r = await fetch("/api/bridge/pair", { cache: "no-store" });
    if (!r.ok) return;
    const { token } = await r.json();
    chrome.runtime.sendMessage({ pair: { base: location.origin, token } });
  } catch { /* not a Nullui server */ }
})();
