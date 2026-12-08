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
const CAM = `document.querySelector('[aria-label="Add photos/videos"]')`;
// The Place dropdown (in the editor `scope`): its value, and choosing one.
const PLACE = (scope = "") => `document.querySelector('${scope} select[aria-label="Place"]')`;
const place = (value, scope = "") => ev(`(()=>{const s=${PLACE(scope)};const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,${JSON.stringify(value)});s.dispatchEvent(new Event('change',{bubbles:true}));})()`);

// SHOTS=1: pictures of the clip editor's timeline at key steps (shot-<name>.png), to look at the real UI.
const shot = async (name, sel = `document.querySelector('.relative.h-12')?.closest('.rounded-2xl')`) => {
  if (!process.env.SHOTS) return;
  const r = await rect(sel);
  // The crop is in page coordinates (the rect is in the window's): add the scroll.
  const sc = await ev(`({x:scrollX,y:scrollY})`);
  const m = r && (await send("Page.captureScreenshot", { format: "png", clip: { x: r.x + sc.x - 8, y: r.y + sc.y - 8, width: r.w + 16, height: r.h + 16, scale: Number(process.env.SHOT_SCALE ?? 1.5) } }));
  if (m?.result?.data) fs.writeFileSync(`shot-${name}.png`, Buffer.from(m.result.data, "base64"));
  else console.log(`shot ${name}: not taken (${r ? "capture failed" : "timeline not found"})`);
};
await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");

try {
  // Open the green clip's own editor.
  await send("Page.navigate", { url: `${B}/studio/${RID}` });
  // By its name (the slim list, with a clip open, shows thumbnails only; founder 2026-12-08).
  const tile = `document.querySelector('ol[aria-label="Demo clips"] button[aria-label="green"]')`;
  // On a computer the steps are tabs (2026-12-07): open the Demo tab.
  await waitFor(`[...document.querySelectorAll('[role=tab]')].some(b=>b.textContent.includes('Demo'))`, 120000);
  await ev(`[...document.querySelectorAll('[role=tab]')].find(b=>b.textContent.includes('Demo')).click()`);
  const seen = await waitFor(`!!(${tile})`, 30000);
  check(seen, "the demo clip's tile shows");
  if (!seen) console.log("page:", (await ev("location.href + ' | ' + document.body.innerText.slice(0, 1500)")).replace(/\n+/g, " / "));
  // Its editor may already be open (a tile click toggles it).
  if (!(await waitFor(`!!document.querySelector('[aria-label="More settings"]')`, 3000))) await ev(`(${tile}).click()`);
  const has = await waitFor(`!!(${CAM})`, 30000);
  check(has, "the clip editor has the camera button");
  check(await ev(`(${CAM}).title === "Add photos/videos" && (${CAM}).textContent.trim() === "" && !!(${CAM}).querySelector('svg')`), "icon only, its name on hover");
  if (!has) console.log("page:", (await ev("document.body.innerText.slice(0, 2500) + ' || ' + [...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).join(',')")).replace(/\n+/g, " / "));
  check(await ev(`(${CAM}).parentElement.parentElement === document.querySelector('[aria-label="More settings"]').parentElement`), "it sits right beside the settings button");
  // Founder 2026-12-07: in the Demo step (beside the clip list) the settings and camera buttons sit beside the clip, not under it.
  check(await ev(`(()=>{const f=document.querySelector('#step-panel-5 [data-layer-frame]')?.getBoundingClientRect();const b=document.querySelector('#step-panel-5 [aria-label="More settings"]')?.getBoundingClientRect();return !!f&&!!b&&b.left>=f.right&&b.top<f.bottom})()`), "the settings sit beside the clip in the Demo step");
  // Founder 2026-12-08: the clip there was squeezed to 170px; it keeps its full 300px (at 1440px the step column is not zoomed).
  await ev(`(()=>{const b=document.querySelector('#step-panel-5 [aria-label="More settings"]');if(b&&b.getAttribute('aria-expanded')==='true')b.click();})()`);
  await sleep(500);
  check(await ev(`(()=>{const f=document.querySelector('#step-panel-5 [data-layer-frame]')?.getBoundingClientRect();return !!f&&f.width>=290})()`), "the Demo step's clip keeps its full size beside the list (settings closed)");
  check(await ev(`(()=>{const f=document.querySelector('#step-panel-5 [data-layer-frame]')?.getBoundingClientRect();const b=document.querySelector('#step-panel-5 [aria-label="More settings"]')?.getBoundingClientRect();return !!f&&!!b&&b.left>=f.right})()`), "the closed settings icons still sit beside it");
  check(await ev(`document.querySelector('#step-panel-5 [data-demo-layout]')?.dataset.demoLayout === "full"`), "settings closed: the full clip list with names (founder 2026-12-08)");
  await ev(`(()=>{const b=document.querySelector('#step-panel-5 [aria-label="More settings"]');if(b&&b.getAttribute('aria-expanded')!=='true')b.click();})()`);
  await sleep(500);
  check(await ev(`(()=>{const r=[...document.querySelectorAll('#step-panel-5 input[type=range]')].filter(x=>x.getBoundingClientRect().width>0);return r.length>0&&r.every(x=>x.getBoundingClientRect().width>=100)})()`), "its settings sliders stay usable beside it (no slider shrinks to a dot)");
  check(await ev(`(()=>{const f=document.querySelector('#step-panel-5 [data-layer-frame]')?.getBoundingClientRect();return !!f&&f.width>=290})()`), "the clip keeps the same size with the settings open (nothing jumps)");
  check(await ev(`document.querySelector('#step-panel-5 [data-demo-layout]')?.dataset.demoLayout === "slim"`), "settings open: the clip list slims to thumbnails");

  // 1. Three ways in; My files opens the real My files panel, on its Uploaded tab.
  // Any press outside the menu closes it.
  await ev(`(${CAM}).click()`);
  check(await waitFor(`[...(${CAM}).parentElement.querySelectorAll('button')].some(b=>b.textContent.trim()==='My files')`, 5000), "the camera menu opens");
  const ms = await rect(`document.querySelector('[aria-label="More settings"]')`);
  await tap(ms.x + ms.w / 2, ms.y + ms.h / 2);
  check(await waitFor(`![...(${CAM}).parentElement.querySelectorAll('button')].some(b=>b.textContent.trim()==='My files')`, 3000), "a press on the settings button closes the camera menu");
  check(await ev(`(()=>{const v=document.querySelector('[data-layer-frame] video');return !!v&&v.paused&&v.currentTime>0&&v.currentTime<0.01})()`), "the clip at 0.0 shows its first frame (moved to its first millisecond)");
  await ev(`(${CAM}).click()`);
  check(await waitFor(`!!(${button("Computer")}) || [...document.querySelectorAll('label')].some(l=>l.textContent.trim()==='Computer')`, 5000) && await ev(`(()=>{const t=[...(${CAM}).parentElement.querySelectorAll('button,label')].map(b=>b.textContent.trim());return t.includes('Computer')&&t.includes('Phone')&&t.includes('My files')})()`), "the menu: Computer, Phone, My files");
  // The camera menu's own My files (the page header has one too).
  await ev(`[...(${CAM}).parentElement.querySelectorAll('button')].find(b=>b.textContent.trim()==='My files').click()`);
  const card = `[...document.querySelectorAll('[role=dialog] *')].find(e=>e.childElementCount===0&&e.textContent.trim()==='orange.png')?.closest('div:has(button[aria-label="More"])')`;
  const listed = await waitFor(`!!(${card})`, 30000);
  check(listed, "My files opens on the right, listing the photo");
  if (!listed) console.log("dialog:", (await ev(`[...document.querySelectorAll('[role=dialog]')].map(d=>d.innerText.slice(0,800)).join(' || ')`)).replace(/\n+/g, " / "));
  await ev(`(${card}).querySelector('button[aria-label="More"]').click()`);
  await sleep(300);
  await ev(`[...document.querySelectorAll('[role=menuitem]')].find(b=>b.textContent.trim()==='Use').click()`);
  let r = await until((x) => layersOf(x).length === 1, "the picked photo");
  let l = layersOf(r)[0] ?? {};
  check(l.kind === "image" && l.mediaId === O && l.at === 0 && l.end === 600 && l.w === 60 && Math.abs(l.x - 20) < 0.01, `it covers the whole clip (stored as whole, shown to the clip's end), centred, 60% wide (${JSON.stringify(l).slice(0, 200)})`);
  // A pick only selects it (founder 2026-11-29): its settings stay closed until the settings button is pressed.
  // (An earlier step pressed the settings button, so they are open: they stay open and show the new pick.)
  check(await waitFor(`!!document.querySelector('[aria-label^="Photo on top"][aria-pressed=true]')`), "it is selected");
  // Closing them and selecting something else keeps them closed.
  if (await ev(`!!${PLACE()}`)) await ev(`document.querySelector('[aria-label="More settings"]').click()`);
  await ev(`document.querySelector('[data-layer-frame] [aria-label$="(the clip)"]').click()`);
  await sleep(300);
  const prow = await rect(`document.querySelector('[aria-label^="Photo on top"][class*="bg-[#243142]"]')`);
  await tap(prow.x + prow.w / 2, prow.y + prow.h / 2);
  check(!(await ev(`!!${PLACE()}`)), "selecting never opens the settings");
  await ev(`document.querySelector('[aria-label="More settings"]').click()`);
  check(await waitFor(`${PLACE()}?.value==='free'`), "the settings button opens its settings, with On top chosen");
  check(await ev(`(()=>{const g=${PLACE()};const flip=[...document.querySelectorAll('span')].find(s=>s.textContent.trim()==='Flip');return !!g&&!!flip&&(g.compareDocumentPosition(flip)&Node.DOCUMENT_POSITION_FOLLOWING)&&[...g.options].map(o=>o.textContent.trim()).join('|')==='On top|Full|Top half|Bottom half'&&[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Crop')})()`), "Place is one dropdown (On top, Full, Top half, Bottom half) with Crop beside it, above Flip");
  check(await ev(`!document.querySelector('input[aria-label="Speed"]') && !document.querySelector('input[aria-label="Volume"]') && !!document.querySelector('input[aria-label="Exposure"]') && !!document.querySelector('[aria-label="Delete it"]')`), "its own settings: no Speed, no Volume for a photo, a trash button");
  check(await ev(`!!document.querySelector('[aria-label^="Photo on top"][class*="bg-[#243142]"]')`), "its timeline row looks like a clip (no purple)");
  check(await waitFor(`!!document.querySelector('[aria-label^="Photo on top"][class*="bg-[#243142]"] span[style*="api/media"]')`, 5000), "its row shows its picture");

  // 2. Top half (split screen).
  await place("top");
  r = await until((x) => layersOf(x)[0]?.w === 100, "Top half");
  l = layersOf(r)[0];
  check(l.x === 0 && l.y === 0 && l.crop?.[0] > 0.1 && l.crop[0] === l.crop[2], `Top half: full width at the top, cut evenly from the sides (${JSON.stringify(l.crop)})`);

  // 3. Drag it down on the preview.
  const box = await rect(`document.querySelector('[aria-label^="Photo on top"]')`);
  await drag(box.x + box.w / 2, box.y + box.h / 2, 0, 40);
  r = await until((x) => (layersOf(x)[0]?.y ?? 0) > 3, "the drag");
  check(layersOf(r)[0].x === 0, "a straight drag down keeps it across the full width");

  // 3b. Smooth (founder 2026-11-29): a 60-step drag, screen frames timed in the page; saved once, at the end.
  {
    const bx = await rect(`document.querySelector('[aria-label^="Photo on top"]')`);
    const savesBefore = await ev(`window.__saves ?? 0`);
    await ev(`window.__frames=[];(function f(t){window.__frames.push(t);if(window.__frames.length<400)requestAnimationFrame(f)})(performance.now());true`);
    await mouse("mouseMoved", bx.x + bx.w / 2, bx.y + bx.h / 2);
    await mouse("mousePressed", bx.x + bx.w / 2, bx.y + bx.h / 2);
    for (let k = 1; k <= 60; k++) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: bx.x + bx.w / 2 + k, y: bx.y + bx.h / 2 + k * 0.5, button: "left", buttons: 1 }); }
    await mouse("mouseReleased", bx.x + bx.w / 2 + 60, bx.y + bx.h / 2 + 30);
    await sleep(400);
    const gaps = await ev(`(()=>{const f=window.__frames;const g=[];for(let i=1;i<f.length;i++)g.push(f[i]-f[i-1]);g.sort((a,b)=>a-b);return {p95:g[Math.floor(g.length*0.95)]||0,n:g.length}})()`);
    check(gaps.p95 < 50, `dragging stays smooth (95% of screen frames within ${Math.round(gaps.p95)} ms, budget 50)`);
    void savesBefore;
  }
  // 4. Settings change its look (its own, not the clip's).
  await ev(`(()=>{const i=document.querySelector('input[aria-label="Exposure value"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,'20');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  r = await until((x) => layersOf(x)[0]?.adjust?.brightness === 20, "its exposure");
  check(!r.demo.clips[0].adjust?.brightness, "the clip's own look is untouched");

  // 4b. The grab: zoomed and selected, a drag inside moves the picture (its pan), not the box; the handle moves the box.
  {
    await ev(`(()=>{const i=document.querySelector('input[aria-label="Zoom value"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,'50');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    let z = await until((x) => (layersOf(x)[0]?.adjust?.zoom ?? 0) === 50, "its zoom");
    const box0 = { x: layersOf(z)[0].x, y: layersOf(z)[0].y };
    const zb = await rect(`document.querySelector('[aria-label^="Photo on top"]')`);
    await drag(zb.x + zb.w / 2, zb.y + zb.h / 2, -30, 0);
    z = await until((x) => (layersOf(x)[0]?.adjust?.panX ?? 0) !== 0, "the grab");
    check(layersOf(z)[0].x === box0.x && layersOf(z)[0].y === box0.y, "zoomed: a drag inside moves the picture, the box stays");
    const h = await rect(`document.querySelector('[aria-label="Move the box"]')`);
    check(!!h, "zoomed and selected: a handle on top moves the box");
    if (h) { await drag(h.x + h.w / 2, h.y + h.h / 2, 0, 20); z = await until((x) => layersOf(x)[0]?.y !== box0.y, "the move handle"); }
    await ev(`(()=>{const i=document.querySelector('input[aria-label="Zoom value"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,'0');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await until((x) => (layersOf(x)[0]?.adjust?.zoom ?? 0) === 0, "zoom back to 0");
  }
  // 5. Cut it at the playhead (middle of the clip): two pieces on the timeline.
  await shot("before-cut");
  const ruler = await rect(`document.querySelector('.relative.h-4.cursor-pointer')`);
  await tap(ruler.x + ruler.w / 2, ruler.y + ruler.h / 2);
  await ev(`(${`[...document.querySelectorAll('button')].find(b=>b.title==='Cut the photo or video in two here')`}).click()`);
  r = await until((x) => layersOf(x).length === 2, "Cut");
  await shot("after-cut");
  const [a, b] = layersOf(r);
  check(Math.abs(a.end - 1.5) < 0.15 && a.end === b.at && b.end >= 3, `Cut: two pieces meeting at the playhead (${a.end} / ${b.at})`);
  // Founder 2026-11-30: a Cut's two pieces stay on the same row, like CapCut (it went to a new row).
  const rowsN = await ev(`(()=>{const bars=[...document.querySelectorAll('[aria-label^="Photo on top"][class*="bg-[#243142]"]')];return bars.length+':'+new Set(bars.map(b=>b.parentElement)).size})()`);
  check(rowsN === "2:1", `the two pieces of a Cut share one row on the timeline (bars:rows ${rowsN})`);

  // 6. Delete the selected one with the Delete key, whatever has the focus.
  const bar = await rect(`document.querySelectorAll('[aria-label^="Photo on top"][class*="bg-[#243142]"]')[1]`);
  await tap(bar.x + bar.w / 2, bar.y + bar.h / 2);
  await ev(`document.activeElement?.blur()`);
  await key("Delete", "Delete", 46);
  r = await until((x) => layersOf(x).length === 1, "Delete");

  // 7. Upload a video: it plays from its start for its own length, with its sound.
  await ev(`(${CAM}).click()`);
  const doc = await send("DOM.getDocument", { depth: -1, pierce: true });
  const input = await send("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector: 'input[type=file][accept="video/*,image/png,image/jpeg"]' });
  await send("DOM.setFileInputFiles", { nodeId: input.result.nodeId, files: [`${process.cwd()}\\upload.mp4`] });
  r = await until((x) => layersOf(x).length === 2, "the uploaded video");
  await shot("after-upload");
  const up = layersOf(r)[1] ?? {};
  check(up.kind === "video" && Math.abs((up.seconds ?? 0) - 3) < 0.1 && up.end === 3 && Math.abs(up.ratio - 16 / 9) < 0.01, `the uploaded video: its own length and shape (${JSON.stringify(up).slice(0, 200)})`);
  check(await ev(`!!document.querySelector('input[aria-label="Volume"]') && !!document.querySelector('input[aria-label="Speed"]')`), "a video's settings have Volume and Speed, like a clip");
  // 2x: the same frames in half the time.
  await ev(`(()=>{const i=document.querySelector('input[aria-label="Speed value"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,'2');i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  r = await until((x) => layersOf(x)[1]?.adjust?.speed === 2, "its speed");
  check(Math.abs(layersOf(r)[1].end - 1.5) < 0.01, `at 2x it covers half as long (${layersOf(r)[1]?.end})`);
  check(await ev(`[...document.querySelectorAll('video')].some(v=>v.src.includes(${JSON.stringify(up.mediaId)}))`), "it plays on the preview");
  // 8. The clip itself: the same places, Full by default; Top half leaves black below.
  // A click on the clip selects it (a clear border), never full screen; the settings stay open and now show the clip's.
  await ev(`document.querySelector('[data-layer-frame] [aria-label$="(the clip)"]').click()`);
  check(await waitFor(`!!document.querySelector('[data-layer-frame] [class*="ring-[3px]"]')`, 3000) && !(await ev(`!!document.querySelector('[role=dialog][aria-modal=true] video')`)), "a click on the clip selects it with a thick border, and does not open full screen");
  check(await ev(`[...document.querySelectorAll('[role=button]')].some(b=>!b.closest('[data-layer-frame]')&&b.querySelector('[class*="ring-[3px] ring-inset ring-accent"]')&&!/on top/.test(b.getAttribute('aria-label')||''))`), "the selected clip's timeline bar shows a thick border too");
  // Founder 2026-11-30: a click on the main clip's own timeline bar selects it too (it only picked a piece): white
  // frame and white trim tabs, like CapCut.
  const vbar = await rect(`document.querySelector('[aria-label^="Video on top"][class*="bg-[#243142]"]')`);
  await tap(vbar.x + vbar.w / 2, vbar.y + vbar.h / 2);
  const mbar = await rect(`document.querySelector('.relative.h-12 [role=button]')`);
  await tap(mbar.x + mbar.w * 0.3, mbar.y + mbar.h / 2);
  await shot("main-selected");
  // Founder 2026-11-30: the main clip trims like a bar on top, and its end tab drags back out. Founder 2026-12-01:
  // after a cut the clip fills its bar again (no empty space); while a tab is dragged the cut-off part shows faded.
  const endOf = (x) => { const c = x.demo.clips[0]; return (c.parts?.length ? c.parts[c.parts.length - 1].end : c.end) ?? 3; };
  const te = await rect(`document.querySelector('[aria-label="Trim end"]')`);
  await drag(te.x + te.w / 2, te.y + te.h / 2, -mbar.w * 0.3, 0);
  r = await until((x) => endOf(x) < 2.5, "the shorter main clip");
  const short = endOf(r);
  const fill = await ev(`(()=>{const row=document.querySelector('.relative.h-12');const p=row.querySelector('[role=button]');return p.getBoundingClientRect().width/row.getBoundingClientRect().width})()`);
  // Founder 2026-12-01: no empty space and no faded leftovers: the bar shows only what plays.
  check(fill > 0.97 && !(await ev(`!!document.querySelector('.relative.h-12 [class*="opacity-35"]')`)), `trimmed: the clip fills its bar, nothing faded left over (${fill.toFixed(2)} of it)`);
  await shot("main-trimmed");
  // No line beside the trimmed bar (its focus outline drew 2px outside it, in the new empty space).
  check(await ev(`(()=>{const e=document.querySelector('.relative.h-12 [role=button]');e.focus({focusVisible:true});const c=getComputedStyle(e);return c.outlineStyle==='none'||parseFloat(c.outlineOffset)<0})()`), "a focused clip bar draws its outline inside itself, not as a line in the empty space");
  const te2 = await rect(`document.querySelector('[aria-label="Trim end"]')`);
  // Mid-drag: the cut-off part shows faded, with the new length; letting go fills the bar again.
  await mouse("mouseMoved", te2.x + te2.w / 2, te2.y + te2.h / 2); await mouse("mousePressed", te2.x + te2.w / 2, te2.y + te2.h / 2);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: te2.x + te2.w / 2 - 4, y: te2.y + te2.h / 2, button: "left", buttons: 1 });
  check(await waitFor(`!!document.querySelector('.relative.h-12 [class*="opacity-35"]') && /\\d\\.\\d s/.test(document.querySelector('.relative.h-12')?.textContent||'')`, 2000), "while dragging a tab, the cut-off footage shows faded with the new length");
  await shot("main-trimming");
  await mouse("mouseReleased", te2.x + te2.w / 2 - 4, te2.y + te2.h / 2); await sleep(600);
  check(await waitFor(`!document.querySelector('.relative.h-12 [class*="opacity-35"]')`, 2000), "letting go hides the faded part");
  const te3 = await rect(`document.querySelector('[aria-label="Trim end"]')`);
  // Dragged out past the bar to the window's edge, all the cut-off footage comes back.
  const winW = await ev(`innerWidth`);
  await drag(te3.x + te3.w / 2, te3.y + te3.h / 2, winW - 2 - (te3.x + te3.w / 2), 0);
  r = await until((x) => endOf(x) > short + 0.3, "the main clip dragged back out");
  check(Math.abs(endOf(r) - 3) < 0.05, `its end tab drags back out to the file's end (${endOf(r)})`);
  check(await waitFor(`!!document.querySelector('.relative.h-12 [role=button] [class*="ring-[3px] ring-inset ring-accent"]') && /bg-accent/.test(document.querySelector('[aria-label="Trim start"]')?.className||'') && !document.querySelector('[aria-label^="Video on top"] [class*="ring-[3px] ring-inset ring-accent"]')`, 3000), "a click on the main clip's timeline bar selects it: blue frame, blue trim tabs, the overlay no longer selected");
  await sleep(500);
  check(await waitFor(`${PLACE()}?.value==='full'`, 5000), "the open settings now show the clip's, with Full chosen");
  await place("top");
  r = await until((x) => x.demo.clips[0].place?.w === 100, "the clip's Top half");
  check(r.demo.clips[0].place.y === 0 && !!(await ev(`!!document.querySelector('[data-layer-frame] .bg-black')`)), "the clip fills the top half, black below");
  await place("full");
  r = await until((x) => !x.demo.clips[0].place, "back to Full");
  // Full screen only from its button (bottom left).
  await ev(`document.querySelector('[data-layer-frame] [aria-label="Play full screen"]').click()`);
  check(await waitFor(`!!document.querySelector('[role=dialog][aria-modal=true] video')`, 5000), "the full-screen button (bottom left) plays it full screen");
  await key("Escape", "Escape", 27);
  // 9. The full editor: overlays have rows, settings, Delete; a clip has its place row.
  const before = layersOf(await api()).length;
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Edit video')).click()`);
  const row = `[...document.querySelectorAll('[aria-label="Edit video"] [role=button][aria-label*="on top:"]')].find(e=>e.className.includes('bg-[#243142]'))`;
  check(await waitFor(`!!(${row})`, 30000), "the full editor shows a row for each photo or video on top");
  const rb = await rect(row);
  await tap(rb.x + rb.w / 2, rb.y + rb.h / 2);
  check(await waitFor(`[...document.querySelectorAll('[aria-label="Edit video"] div')].some(d=>/on top$/.test(d.textContent.trim())&&d.childElementCount<=2) && !!document.querySelector('[aria-label="Edit video"] select[aria-label="Place"]')`, 5000), "selecting it shows its settings with the place row");
  await ev(`document.activeElement?.blur()`);
  await key("Delete", "Delete", 46);
  r = await until((x) => layersOf(x).length === before - 1, "Delete in the full editor");
  const clipBar = `[...document.querySelectorAll('[aria-label="Edit video"] [role=button][aria-label^="Clip:"]')].pop()`;
  if (await ev(`!!(${clipBar})`)) {
    const cb = await rect(clipBar);
    await tap(cb.x + cb.w / 2, cb.y + cb.h / 2);
    check(await waitFor(`!!document.querySelector('[aria-label="Edit video"] select[aria-label="Place"]') && !!document.querySelector('[aria-label="Edit video"] [aria-label="Add photos/videos"]')`, 5000), "a selected clip shows its place row and the camera button");
  } else check(false, "the full editor shows the clips");
  await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Done')?.click()`);
  await sleep(500);
  // Founder 2026-12-01: "Upload several" is a quiet tile next to "+ Add clip"; its Phone / Computer row opens on a click.
  const several = `document.querySelector('button[aria-label="Upload several"]')`;
  check(await waitFor(`!!${several} && !document.body.textContent.includes('Upload several videos from')`, 3000), "the demo step shows a quiet Upload several tile, its choices closed");
  await ev(`${several}.scrollIntoView({block:'center'})`); await sleep(300);
  const sv = await rect(several);
  await tap(sv.x + sv.w / 2, sv.y + sv.h / 2);
  check(await waitFor(`document.body.textContent.includes('Upload several videos from') && [...document.querySelectorAll('button,label')].some(b=>b.textContent.trim()==='Phone') && [...document.querySelectorAll('label')].some(b=>b.textContent.trim()==='Computer')`, 3000), "clicking it opens Phone and Computer");
  await shot("upload-several", `${several}.closest('ol')`);
  await shot("upload-several-row", `[...document.querySelectorAll('span')].find(x=>x.textContent==='Upload several videos from')?.closest('.space-y-3')`);
  // One panel at a time: with Upload several open, no clip panel; a click on a clip tile closes the row.
  check(!(await ev(`!!document.querySelector('[aria-label^="Delete clip"]')`)), "with Upload several open, no clip panel shows");
  await ev(`document.querySelector('ol[aria-label="Demo clips"] button[aria-label^="green"]')?.click()`); await sleep(400);
  check(await waitFor(`!document.body.textContent.includes('Upload several videos from')`, 2000), "opening a clip closes the Upload several row");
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
  // A placed clip: the top half, black below.
  const spec2 = { ...spec, pips: [], segments: [{ ...spec.segments[0], place: { x: 0, y: 0, w: 1080, h: 960, crop: [0, 0.2187, 0, 0.2187] } }] };
  const out2 = await ev(`window.__lab(${JSON.stringify(spec2)}).catch(e => ({ error: String(e) }))`);
  check(!out2?.error, `the placed export finishes (${out2?.error ?? out2?.encoder})`);
  if (out2?.b64) fs.writeFileSync("out2.mp4", Buffer.from(out2.b64, "base64"));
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
