// Desktop shell: starts the local server and shows the canvas in a bare window.
// Not yet run on a real desktop. The browser connection (PLAN.md section 4) is not built.
const { app, BrowserWindow } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");

const root = path.join(__dirname, "../..");
const port = process.env.PORT || "4747";
let server;

app.whenReady().then(() => {
  server = spawn(process.execPath, ["--import", "tsx", "apps/server/index.ts"], { cwd: root, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", PORT: port }, stdio: ["ignore", "pipe", "inherit"] });
  server.stdout.once("data", () => {
    const win = new BrowserWindow({ width: 1280, height: 820, backgroundColor: "#F3EFE6", titleBarStyle: "hiddenInset", autoHideMenuBar: true });
    win.loadURL(`http://127.0.0.1:${port}`);
  });
});
app.on("window-all-closed", () => app.quit());
app.on("quit", () => server && server.kill());
