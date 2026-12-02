// Phone pictures of the real app, run by scripts/browser/phone.sh (seeded local copy, no accounts). iPhone 15 size,
// touch, mobile Safari's user agent. Each page: phone-<name>.png (the screen) and phone-<name>-full.png (whole page).
import { spawn } from "node:child_process";
import fs from "node:fs";

const B = process.env.MAVYA_URL ?? "http://localhost:3213";
const CHROME = process.env.CHROME ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE = `${process.env.TEMP ?? "/tmp"}/mavya-phone-${Date.now()}`;
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAGES = [
  ["landing", "/"],
  ["landing-demo", "/", "App demo"],
  ["landing-shot-2", "/", "App demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Pick a viral hook'))`]],
  ["landing-shot-3", "/", "App demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Pick a character'))`]],
  ["landing-shot-4", "/", "App demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Your hook is ready'))`]],
  ["landing-film-open", "/", "App demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('How to film'))`]],
  ["landing-result", "/", "Result"],
  ["pricing", "/pricing"],
  ["videos", "/studio"],
  ["hook-ready", "/studio/aaaaaaaa-1111-4111-8111-111111111111"],
  ["new-video", "/studio/aaaaaaaa-2222-4222-8222-222222222222"],
  ["step4", "/studio/aaaaaaaa-1111-4111-8111-111111111111", "Generate your hook"],
  ["step2", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Steal a hook that already works"],
  ["step5", "/studio/aaaaaaaa-1111-4111-8111-111111111111", "Add your demo"],
  ["hook-preview", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Steal a hook that already works", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Browse hooks')`, `[...document.querySelectorAll('[role=dialog] button')].find(b=>b.querySelector('img'))`]],
  ["wiz-1", "/studio/aaaaaaaa-2222-4222-8222-222222222222"],
  ["wiz-2", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Skip for now"],
  ["wiz-3", "/studio/aaaaaaaa-3333-4333-8333-333333333333"],
  ["wiz-3-pick", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`[...document.querySelectorAll('[role=tablist] ~ div button img, div button img')].find(i=>i.alt==='Emma')?.closest('button')`]],
  ["wiz-5", "/studio/aaaaaaaa-1111-4111-8111-111111111111"],
  ["wiz-6", "/studio/aaaaaaaa-1111-4111-8111-111111111111", "Next: add your demo on your computer"],
  ["d-1", "/studio/aaaaaaaa-2222-4222-8222-222222222222"],
  ["d-2", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Steal a hook that already works", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Browse hooks')`]],
  ["d-3", "/studio/aaaaaaaa-3333-4333-8333-333333333333", "Choose your character", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Browse characters')`]],
  ["d-4", "/studio/aaaaaaaa-1111-4111-8111-111111111111", "Generate your hook"],
  ["files", "/files"],
  ["calendar", "/posts"],
  ["calendar-add", "/posts", "Add videos"],
].filter(([name]) => !process.env.PAGES || process.env.PAGES.split(",").includes(name));

const chrome = spawn(CHROME, ["--headless=new", "--no-sandbox", "--remote-debugging-port=9343", `--user-data-dir=${PROFILE}`, "--window-size=390,844", "about:blank"], { stdio: "ignore" });
const watchdog = setTimeout(() => { console.error("phone: did not finish within 6 min"); chrome.kill(); process.exit(1); }, 6 * 60_000);
let tabs;
for (let i = 0; i < 100; i++) { try { tabs = await (await fetch("http://127.0.0.1:9343/json")).json(); if (tabs.some((t) => t.type === "page")) break; } catch {} await sleep(200); }
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let n = 0;
const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++n; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;

await send("Page.enable"); await send("Runtime.enable");
// The calendar needs an account; the local copy has none. Its API answers here with sample data instead.
const thumbs = ["lib-DWp_8nwCPSF", "lib-DZQq5b8y5-X", "lib-Da9dDfqC3a2", "lib-DZAiMMTP2YQ", "lib-Da3jXHJvp0K", "lib-DZzQN_uKt5o", "lib-Da8y1bfqG4V"];
const FAKE = {
  "/api/posts/templates": { templates: { instagram: "{hook}", tiktok: "{hook}", youtube: "{hook}", facebook: "{hook}" }, app: { url: "", domain: "", hashtags: [] }, rev: "r1" },
  "/api/posts/exports": { exports: thumbs.map((t, i) => ({ mediaId: `${t}.mp4`, title: i % 3 ? "Untitled video" : "Budget app reel", hook: "", at: "2026-12-01T10:00:00Z", seconds: 11, src: `/landing/${t}.jpg` })) },
  "/api/posts": { posts: [] },
};
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.method !== "Fetch.requestPaused") return;
  const path = new URL(m.params.request.url).pathname;
  const body = FAKE[path];
  if (body) send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "application/json" }], body: Buffer.from(JSON.stringify(body)).toString("base64") });
  else send("Fetch.continueRequest", { requestId: m.params.requestId });
});
await send("Fetch.enable", { patterns: [{ urlPattern: "*/api/posts*" }] });
// DESKTOP=1: the same pages at laptop size (1440 x 900, mouse), e.g. for pictures of the computer version.
const DESKTOP = Boolean(process.env.DESKTOP);
// WIDTH: phone screen width (default 390, iPhone 15), e.g. 375 (iPhone SE) or 360 (small Android).
const W = Math.round(Number(process.env.WIDTH)) > 0 ? Math.round(Number(process.env.WIDTH)) : 390;
if (DESKTOP) await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
else {
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setUserAgentOverride", { userAgent: UA, platform: "iPhone" });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
}

try {
  for (const [name, path, open, then] of PAGES) {
    await send("Page.navigate", { url: B + path });
    // Settled: the document loaded and nothing is still showing a spinner or skeleton.
    for (let i = 0; i < 120; i++) { if (await ev(`document.readyState==="complete" && !document.querySelector('.shimmer,.animate-spin')`)) break; await sleep(250); }
    // A step to open first (its heading button).
    if (open) { await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(open)}))?.click()`); await sleep(1500); await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(open)}))?.scrollIntoView({block:"start"})`); }
    // Then one more tap, by selector (a card inside the opened dialog).
    for (const sel of [then ?? []].flat()) { for (let i = 0; i < 40 && !(await ev(`Boolean(${sel})`)); i++) await sleep(250); await ev(`(${sel})?.click()`); await sleep(2500); }
    await sleep(1500);
    const wide = await ev(`document.documentElement.scrollWidth - innerWidth`);
    if (wide > 0) console.log(`phone: ${name} scrolls sideways by ${wide}px`);
    // Anything poking past either side of the screen (a cause of "not lining up"), outside sideways scrollers.
    const out = await ev(`[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return false;let p=e.parentElement;while(p){const s=getComputedStyle(p);if(/(auto|scroll|hidden|clip)/.test(s.overflowX))return false;p=p.parentElement;}return r.right>innerWidth+1||r.left<-1}).slice(0,8).map(e=>e.tagName+'.'+String(e.className).slice(0,60)+' '+Math.round(e.getBoundingClientRect().left)+'..'+Math.round(e.getBoundingClientRect().right))`);
    if (out?.length) console.log(`phone: ${name} past the edge: ${out.join(' | ')}`);
    const screen = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(`phone-${name}.png`, Buffer.from(screen.result.data, "base64"));
    // SCREENS=1: the page one phone screen at a time, as someone scrolls it (phone-<name>-1.png, -2.png, ...).
    if (process.env.SCREENS) {
      const total = await ev(`document.documentElement.scrollHeight`);
      for (let k = 1, y = 0; y < total && k <= 12; k++, y += 760) {
        await ev(`window.scrollTo(0, ${y})`); await sleep(700);
        const m = await send("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(`phone-${name}-${k}.png`, Buffer.from(m.result.data, "base64"));
      }
      await ev(`window.scrollTo(0, 0)`);
    }
    // The whole page: the scrolling box (the app scrolls inside a card, not the window) laid out at full height.
    const h = await ev(`Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll('*')].filter(e=>{const s=getComputedStyle(e);return /(auto|scroll)/.test(s.overflowY)&&e.scrollHeight>e.clientHeight+4}).map(e=>e.scrollHeight+e.getBoundingClientRect().top))`);
    if (h > 900 && !DESKTOP) {
      await send("Emulation.setDeviceMetricsOverride", { width: W, height: Math.min(Math.ceil(h) + 40, 6000), deviceScaleFactor: 1, mobile: true });
      await sleep(800);
      const full = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(`phone-${name}-full.png`, Buffer.from(full.result.data, "base64"));
      await send("Emulation.setDeviceMetricsOverride", { width: W, height: 844, deviceScaleFactor: 2, mobile: true });
    }
    console.log(`phone: ${name} done`);
  }
} finally {
  clearTimeout(watchdog);
  chrome.kill();
}
process.exit(0);
