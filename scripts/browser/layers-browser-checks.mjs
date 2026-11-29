// Photos and videos on top, in real Chrome (CDP, real mouse and keys). Run by scripts/browser/layers.sh, which seeds a
// credential-free local copy of the app; this file then saves the browser export as out.mp4 for the pixel checks.
import { spawn } from "node:child_process";
import fs from "node:fs";

const B = process.env.MAVYA_URL ?? "http://localhost:3211";
const CHROME = process.env.CHROME ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE = `${process.env.TEMP ?? "/tmp"}/mavya-layers-${Date.now()}`;
const RID = "eeeeeeee-5555-4555-8555-555555555555";
const G = "11111111-aaaa-4aaa-8aaa-000000000001.mp4", BL = "11111111-aaaa-4aaa-8aaa-000000000002.mp4", O = "11111111-aaaa-4aaa-8aaa-000000000003.png";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
let passed = 0;
const check = (cond, msg) => { if (cond) passed++; else { failures.push(msg); console.log("FAIL", msg); } };

const chrome = spawn(CHROME, ["--headless=new", "--no-sandbox", "--remote-debugging-port=9341", `--user-data-dir=${PROFILE}`, "--window-size=1440,1100", "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore" });
const watchdog = setTimeout(() => { console.error("layers: did not finish within 10 min"); chrome.kill(); process.exit(1); }, 10 * 60_000);
let tabs;
for (let i = 0; i < 100; i++) { try { tabs = await (await fetch("http://127.0.0.1:9341/json")).json(); if (tabs.some((t) => t.type === "page")) break; } catch {} await sleep(200); }
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let n = 0;
const pend = new Map();
const errors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 200) ?? "error");
};
const send = (method, params = {}) => new Promise((res) => { const i = ++n; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const m = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (m.error || m.result?.exceptionDetails) throw Error(`page script failed: ${JSON.stringify(m.error ?? m.result.exceptionDetails).slice(0, 300)}`);
  return m.result?.result?.value;
};
const waitFor = async (expr, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(100); } return false; };
const api = async () => (await (await fetch(`${B}/api/runs/${RID}?view=editor`, { cache: "no-store" })).json()).run;
const until = async (pred, what) => { let r; for (let i = 0; i < 60; i++) { r = await api().catch(() => null); if (r && pred(r)) return r; await sleep(250); } check(false, `${what} never saved: ${JSON.stringify(r?.demo?.clips?.[0]?.layers)?.slice(0, 300)}`); return r; };
const layersOf = (r) => r?.demo?.clips?.[0]?.layers ?? [];
// On screen first: mouse events only land inside the window.
const rect = async (sel) => { await ev(`(${sel})?.scrollIntoView({block:"center"})`); await sleep(300); return ev(`(()=>{const e=${sel};if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`); };
const mouse = async (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
const tap = async (x, y) => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y); await sleep(500); };
const drag = async (x, y, dx, dy) => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y); for (let k = 1; k <= 8; k++) await mouse("mouseMoved", x + (dx * k) / 8, y + (dy * k) / 8); await mouse("mouseReleased", x + dx, y + dy); await sleep(600); };
const key = async (k, code, vk) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk }); await sleep(400); };
const button = (text) => `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)})`;
const clickText = (text) => ev(`(${button(text)})?.click() ?? "missing"`);

await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");

try {
  // Open the green clip's own editor.
  await send("Page.navigate", { url: `${B}/studio/${RID}` });
  const tile = `[...document.querySelectorAll('li')].find(li=>li.querySelector('p')?.textContent.trim()==='green')?.querySelector('button')`;
  // The step opens when its heading is clicked.
  await waitFor(`[...document.querySelectorAll('button,[role=button]')].some(b=>b.textContent.includes('Add your demo'))`, 120000);
  await ev(`[...document.querySelectorAll('button,[role=button]')].filter(b=>b.textContent.includes('Add your demo')).pop().click()`);
  const seen = await waitFor(`!!(${tile})`, 30000);
  check(seen, "the demo clip's tile shows");
  if (!seen) console.log("page:", (await ev("location.href + ' | ' + document.body.innerText.slice(0, 1500)")).replace(/\n+/g, " / "));
  // Its editor may already be open (a tile click toggles it).
  if (!(await waitFor(`!!document.querySelector('[aria-label="More settings"]')`, 3000))) await ev(`(${tile}).click()`);
  const has = await waitFor(`!!(${button("Add photos/videos")})`, 30000);
  check(has, "the clip editor has an Add photos/videos button");
  if (!has) console.log("page:", (await ev("document.body.innerText.slice(0, 2500) + ' || ' + [...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).join(',')")).replace(/\n+/g, " / "));
  check(await ev(`(${button("Add photos/videos")}).parentElement.parentElement === document.querySelector('[aria-label="More settings"]').parentElement`), "it sits right beside the settings button");

  // 1. From My files.
  await clickText("Add photos/videos");
  await clickText("From My files");
  check(await waitFor(`!!document.querySelector('[role=dialog] button[title="orange.png"]')`), "My files lists the photo");
  check(await ev(`!!document.querySelector('[role=dialog] button[title="blue.mp4"]')`), "and the video");
  await ev(`document.querySelector('[role=dialog] button[title="orange.png"]').click()`);
  let r = await until((x) => layersOf(x).length === 1, "the picked photo");
  let l = layersOf(r)[0] ?? {};
  check(l.kind === "image" && l.mediaId === O && l.at === 0 && l.end === 600 && l.w === 60 && Math.abs(l.x - 20) < 0.01, `it covers the whole clip (stored as whole, shown to the clip's end), centred, 60% wide (${JSON.stringify(l).slice(0, 200)})`);
  check(await waitFor(`[...document.querySelectorAll('span')].some(s=>s.textContent.trim()==='Photo on top')`), "it is selected, with its tools");
  check(await ev(`!document.querySelector('input[aria-label="Speed"]') && !document.querySelector('input[aria-label="Volume"]') && !!document.querySelector('input[aria-label="Exposure"]')`), "its own settings are open: no Speed, no Volume for a photo");

  // 2. Top half (split screen).
  await clickText("Top half");
  r = await until((x) => layersOf(x)[0]?.w === 100, "Top half");
  l = layersOf(r)[0];
  check(l.x === 0 && l.y === 0 && l.crop?.[0] > 0.1 && l.crop[0] === l.crop[2], `Top half: full width at the top, cut evenly from the sides (${JSON.stringify(l.crop)})`);

  // 3. Drag it down on the preview.
  const box = await rect(`document.querySelector('[aria-label^="Photo on top"]')`);
  await drag(box.x + box.w / 2, box.y + box.h / 2, 0, 40);
  r = await until((x) => (layersOf(x)[0]?.y ?? 0) > 3, "the drag");
  check(layersOf(r)[0].x === 0, "a straight drag down keeps it across the full width");

  // 4. Settings change its look (its own, not the clip's).
  await ev(`(()=>{const i=document.querySelector('input[aria-label="Exposure value"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,'20');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  r = await until((x) => layersOf(x)[0]?.adjust?.brightness === 20, "its exposure");
  check(!r.demo.clips[0].adjust?.brightness, "the clip's own look is untouched");

  // 5. Cut it at the playhead (middle of the clip): two pieces on the timeline.
  const ruler = await rect(`document.querySelector('.relative.h-4.cursor-pointer')`);
  await tap(ruler.x + ruler.w / 2, ruler.y + ruler.h / 2);
  await ev(`(${`[...document.querySelectorAll('button')].find(b=>b.title==='Cut the photo or video in two here')`}).click()`);
  r = await until((x) => layersOf(x).length === 2, "Cut");
  const [a, b] = layersOf(r);
  check(Math.abs(a.end - 1.5) < 0.15 && a.end === b.at && b.end === 3, `Cut: two pieces meeting at the playhead (${a.end} / ${b.at})`);
  check(await ev(`document.querySelectorAll('[title^="Click to select. Drag to move. Drag the ends"]').length`) === 2, "each piece has its own row on the timeline");

  // 6. Delete the selected one with the Delete key.
  const bar = await rect(`document.querySelectorAll('[title^="Click to select. Drag to move. Drag the ends"]')[1]`);
  await tap(bar.x + bar.w / 2, bar.y + bar.h / 2);
  await key("Delete", "Delete", 46);
  r = await until((x) => layersOf(x).length === 1, "Delete");

  // 7. Upload a video: it plays from its start for its own length, with its sound.
  await clickText("Done");
  await clickText("Add photos/videos");
  const doc = await send("DOM.getDocument", { depth: -1, pierce: true });
  const input = await send("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector: 'input[type=file][accept="video/*,image/png,image/jpeg"]' });
  await send("DOM.setFileInputFiles", { nodeId: input.result.nodeId, files: [`${process.cwd()}\\upload.mp4`] });
  r = await until((x) => layersOf(x).length === 2, "the uploaded video");
  const up = layersOf(r)[1] ?? {};
  check(up.kind === "video" && Math.abs((up.seconds ?? 0) - 3) < 0.1 && up.end === 3 && Math.abs(up.ratio - 16 / 9) < 0.01, `the uploaded video: its own length and shape (${JSON.stringify(up).slice(0, 200)})`);
  check(await ev(`!!document.querySelector('input[aria-label="Volume"]') && !document.querySelector('input[aria-label="Speed"]')`), "a video's settings have Volume, never Speed");
  check(await ev(`[...document.querySelectorAll('video')].some(v=>v.src.includes(${JSON.stringify(up.mediaId)}))`), "it plays on the preview");
  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);

  // 8. The browser export draws them (measured by layers.sh with ffmpeg).
  await send("Page.navigate", { url: `${B}/layer-lab` });
  check(await waitFor("typeof window.__lab === 'function'", 120000), "the export lab loads");
  const spec = {
    width: 1080, height: 1920, fps: 30, total: 3, sounds: [], overlays: [],
    segments: [{ url: `${B}/api/media/${G}`, gap: 0, speed: 1, volume: 0, look: null, pieces: [{ start: 0, end: 3 }] }],
    pips: [
      { seg: 0, kind: "image", url: `${B}/api/media/${O}`, at: 1, end: 2, from: 0, x: 0, y: 0, w: 1080, h: 960, crop: [0.183594, 0, 0.183594, 0], volume: 0, look: null },
      { seg: 0, kind: "video", url: `${B}/api/media/${BL}`, at: 0, end: 3, from: 0, x: 700, y: 1600, w: 300, h: 168, crop: [0, 0, 0, 0], volume: 1, look: null },
    ],
  };
  const out = await ev(`window.__lab(${JSON.stringify(spec)}).catch(e => ({ error: String(e) }))`);
  check(!out?.error, `the export finishes (${out?.error ?? out?.encoder})`);
  if (out?.b64) fs.writeFileSync("out.mp4", Buffer.from(out.b64, "base64"));
} catch (error) {
  check(false, `stopped: ${error}`);
} finally {
  clearTimeout(watchdog);
  chrome.kill();
  await sleep(500);
  fs.rmSync(PROFILE, { recursive: true, force: true });
}
console.log(`layers browser checks: ${passed} pass, ${failures.length} fail`);
process.exitCode = failures.length ? 1 : 0;
