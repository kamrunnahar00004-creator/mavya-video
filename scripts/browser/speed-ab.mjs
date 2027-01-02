// Speed A/B in real Chrome (run by scripts/browser/speed-ab.sh): the same video on BEFORE and AFTER production builds,
// runs interleaved so neither side gets a warmer machine. Median of each measure; fails when AFTER is meaningfully
// slower (thresholds below allow for timer noise on a shared laptop).
import { spawn } from "node:child_process";
import fs from "node:fs";

const SIDES = { before: process.env.BEFORE_URL, after: process.env.AFTER_URL };
const RID = "ffffffff-6666-4666-8666-666666666666";
const RUNS = Number(process.env.RUNS ?? 9);
const CHROME = process.env.CHROME ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE = `${process.env.TEMP}/mavya-speed-ab-${Date.now()}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9345", `--user-data-dir=${PROFILE}`, "--window-size=1440,1000", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const watchdog = setTimeout(() => { console.error("speed-ab: did not finish within 20 min"); chrome.kill(); process.exit(1); }, 20 * 60_000);
let tabs;
for (let i = 0; i < 100; i++) { try { tabs = await (await fetch("http://127.0.0.1:9345/json")).json(); if (tabs.some((t) => t.type === "page")) break; } catch {} await sleep(200); }
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let n = 0;
const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++n; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (x) => { const m = await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true }); if (m.result?.exceptionDetails) throw Error(JSON.stringify(m.result.exceptionDetails).slice(0, 300)); return m.result?.result?.value; };
const until = async (x, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(x).catch(() => false)) return Date.now() - t; await sleep(15); } return null; };
await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
// Every load downloads everything again, like a first visit.
await send("Network.setCacheDisabled", { cacheDisabled: true });

const results = { before: [], after: [] };
// Any failed run (a timeout, a failed export, playback that never started) fails the measure: never dropped.
const median = (a) => { if (!a.length || a.some((x) => typeof x !== "number" || !Number.isFinite(x))) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

async function pageRun(base) {
  await send("Page.navigate", { url: "about:blank" });
  await sleep(300);
  const t0 = Date.now();
  await send("Page.navigate", { url: `${base}/studio/${RID}` });
  const editBtn = `[...document.querySelectorAll('button')].some(b=>b.textContent.includes('Edit video'))`;
  const ready = await until(editBtn);
  const loadMs = ready === null ? null : Date.now() - t0;
  await sleep(800);
  const jsKB = await ev(`Math.round(performance.getEntriesByType('resource').filter(r=>r.initiatorType==='script'||/\\.js(\\?|$)/.test(r.name)).reduce((n,r)=>n+(r.transferSize||r.encodedBodySize||0),0)/1024)`);
  // Which scripts, for when jsKB grows: js-<port>.json next to this file (name, KB), largest first.
  const files = await ev(`JSON.stringify(performance.getEntriesByType('resource').filter(r=>r.initiatorType==='script'||/\\.js(\\?|$)/.test(r.name)).map(r=>[r.name.replace(/^.*\\//,''),Math.round((r.transferSize||r.encodedBodySize||0)/102.4)/10]).sort((a,b)=>b[1]-a[1]))`);
  try { fs.writeFileSync(`js-${new URL(base).port}.json`, files ?? "[]"); } catch { /* only a debugging aid */ }
  const t1 = Date.now();
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Edit video')).click()`);
  const opened = await until(`document.querySelectorAll('[aria-label="Edit video"] [role=button][aria-label^="Clip:"]').length>=4`);
  const editorMs = opened === null ? null : Date.now() - t1;
  // Playing the whole video in the editor: total long-task time (main-thread freezes over 50 ms).
  await ev(`window.__lt=0;new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt+=e.duration}).observe({type:'longtask',buffered:false});true`);
  const played = await ev(`(()=>{const b=document.querySelector('[aria-label="Edit video"] button[aria-label="Play"]');if(!b)return false;b.click();return true})()`);
  // It must really be playing (its button turned to Pause, within 5 s), else the measure is a failed run; the sample
  // starts once it plays.
  const playing = played && (await until(`!!document.querySelector('[aria-label="Edit video"] button[aria-label="Pause"]')`, 5000)) !== null;
  if (playing) await ev(`window.__lt=0;true`);
  await sleep(8000);
  const longMs = playing ? Math.round(await ev(`window.__lt`)) : null;
  return { loadMs, jsKB, editorMs, longMs };
}

// The phone editor (desktop plan D0: the new editor both widths will share): a phone-size page, "Add your app demo",
// until the editor shows its shots. The old "Edit video" full editor is measured above while it still exists.
async function phoneRun(base) {
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  try {
    await send("Page.navigate", { url: "about:blank" });
    await sleep(300);
    await send("Page.navigate", { url: `${base}/studio/${RID}` });
    const add = `[...document.querySelectorAll('button,a')].find(b=>/Add your app demo/.test(b.textContent))`;
    // It must start on the Done screen (an editor already open would time nothing; Codex): else a failed run.
    if ((await until(`!!${add}`, 60000)) === null || (await ev(`/Edit your reel/.test(document.body.innerText)`))) return { ms: null, kb: null };
    await sleep(500);
    const t = Date.now();
    await ev(`(${add}).click(); true`);
    const ok = await until(`/Edit your reel/.test(document.body.innerText) && document.querySelectorAll('button[aria-label^="Shot "]').length>=3`, 30000);
    const ms = ok === null ? null : Date.now() - t;
    await sleep(800);
    // Every script the phone editor needed (the page and its lazy editor chunks).
    const kb = await ev(`Math.round(performance.getEntriesByType('resource').filter(r=>r.initiatorType==='script'||/\\.js(\\?|$)/.test(r.name)).reduce((n,r)=>n+(r.transferSize||r.encodedBodySize||0),0)/1024)`);
    return { ms, kb };
  } finally {
    await send("Emulation.clearDeviceMetricsOverride");
    await send("Emulation.setTouchEmulationEnabled", { enabled: false });
  }
}

async function exportRun(base, withLayers = false) {
  await send("Page.navigate", { url: `${base}/speed-lab` });
  await until("typeof window.__lab === 'function'", 60000);
  const seg = (k) => ({ url: `${base}/api/media/22222222-aaaa-4aaa-8aaa-00000000000${k}.mp4`, gap: 0, speed: 1, volume: 1, look: null, pieces: [{ start: 0, end: 3 }] });
  // With layers (AFTER only, they did not exist before): a video on top of every clip, its sound mixed, one at 2x.
  const pips = withLayers ? [0, 1, 2, 3].map((i) => ({ seg: i, kind: "video", url: `${base}/api/media/22222222-aaaa-4aaa-8aaa-00000000000${(i % 4) + 1}.mp4`, at: 0, end: 3, from: 0, x: 540, y: 1200, w: 480, h: 852, crop: [0, 0, 0, 0], volume: 0.5, speed: i === 3 ? 2 : 1, look: null })) : [];
  const spec = { width: 1080, height: 1920, fps: 30, total: 12, segments: [seg(1), seg(2), seg(3), seg(4)], sounds: [], overlays: [], pips };
  const r = await ev(`window.__lab(${JSON.stringify(spec)}).catch(e=>({error:String(e)}))`);
  return r?.error ? null : Math.round(r.ms);
}

try {
  for (let i = 0; i < RUNS; i++) {
    for (const side of i % 2 ? ["after", "before"] : ["before", "after"]) results[side].push(await pageRun(SIDES[side]));
  }
  const phone = { before: [], after: [] };
  for (let i = 0; i < 5; i++) for (const side of i % 2 ? ["after", "before"] : ["before", "after"]) phone[side].push(await phoneRun(SIDES[side]));
  const exportMs = { before: [], after: [], layers: [] };
  for (let i = 0; i < 3; i++) for (const side of i % 2 ? ["after", "before"] : ["before", "after"]) exportMs[side].push(await exportRun(SIDES[side]));
  for (let i = 0; i < 3; i++) exportMs.layers.push(await exportRun(SIDES.after, true));
  const pick = (side, k) => median(results[side].map((r) => r[k]));
  const table = ["loadMs", "jsKB", "editorMs", "longMs"].map((k) => ({ k, before: pick("before", k), after: pick("after", k) }));
  table.push({ k: "exportMs", before: median(exportMs.before), after: median(exportMs.after) });
  table.push({ k: "phoneEdMs", before: median(phone.before.map((x) => x.ms)), after: median(phone.after.map((x) => x.ms)) });
  table.push({ k: "phoneJsKB", before: median(phone.before.map((x) => x.kb)), after: median(phone.after.map((x) => x.kb)) });
  // Allowed: AFTER up to this much worse (ratio, plus a fixed allowance for timer noise).
  const limit = { loadMs: [1.2, 200], jsKB: [1.15, 40], editorMs: [1.25, 200], longMs: [1.5, 150], exportMs: [1.15, 400], phoneEdMs: [1.25, 200], phoneJsKB: [1.15, 40] };
  // Hard ceilings, whatever BEFORE was (desktop plan D0: the relative rule alone allowed ~510 KB).
  const CEIL = { jsKB: Number(process.env.JS_CEIL_KB ?? 411) };
  // The new path itself (AFTER only): a video on top of every clip costs at most 60% more than none.
  const lay = median(exportMs.layers), plain = median(exportMs.after);
  const layBad = lay === null || plain === null || lay > plain * 1.6 + 500;
  console.log(`${layBad ? "SLOWER" : "ok    "} exportLayersMs  without ${String(plain).padStart(6)}  with 4 videos on top ${String(lay).padStart(6)}`);
  let failed = layBad ? 1 : 0;
  for (const row of table) {
    const [ratio, extra] = limit[row.k];
    const over = CEIL[row.k] !== undefined && row.after !== null && row.after > CEIL[row.k];
    const bad = row.before === null || row.after === null || row.after > row.before * ratio + extra || over;
    if (bad) failed++;
    console.log(`${bad ? "SLOWER" : "ok    "} ${row.k.padEnd(9)} before ${String(row.before).padStart(6)}  after ${String(row.after).padStart(6)}${over ? `  over the ${CEIL[row.k]} ceiling` : ""}`);
  }
  fs.writeFileSync("speed-ab.json", JSON.stringify({ runs: results, exportMs, phone, table }, null, 1));
  console.log(failed ? `speed-ab: ${failed} measure(s) slower` : "speed-ab: no slowdown");
  process.exitCode = failed ? 1 : 0;
} catch (error) {
  console.error("speed-ab: stopped:", error);
  process.exitCode = 1;
} finally {
  clearTimeout(watchdog);
  chrome.kill();
  await sleep(500);
  fs.rmSync(PROFILE, { recursive: true, force: true });
}
