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
  ["wiz-2", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Yes, keep going"],
  ["wiz-2-preview", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Yes, keep going", [`document.querySelector('button[aria-label^="Reel with"]')`]],
  ["wiz-2-details", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Yes, keep going", [`document.querySelector('button[aria-label^="Reel with"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='More about this reel')`]],
  ["wiz-2-sort", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Yes, keep going", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith('Most views'))`]],
  ["wiz-2-own", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Yes, keep going", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Use your own')`]],
  ["wiz-2-upload", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Yes, keep going", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Use your own')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Upload a video'))`], `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Back to viral hooks')`],
  ["wiz-2-describe", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Yes, keep going", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Use your own')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Describe your idea'))`], `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Back to viral hooks')`],
  ["wiz-3", "/studio/aaaaaaaa-3333-4333-8333-333333333333"],
  ["wiz-3-pick", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`document.querySelector('button[aria-label=Emma]')`]],
  ["wiz-3-men", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`[...document.querySelectorAll('[aria-label="Who is in the video"] button')].find(b=>b.textContent.trim()==='Men')`]],
  ["wiz-3-own", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Use your own')`]],
  // Phone Back with the sheet open: the sheet closes, still on the face step (Codex 2027-01-01). A tap target is run
  // twice (the wait, then the tap), so the back runs once.
  ["wiz-3-own-back", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Use your own')`, `(()=>{if(!window.__backed){window.__backed=1;history.back()}return document.body})()`], null, `!document.querySelector('[role=dialog]') && /3 of/.test(document.body.innerText) && /Pick your AI face/.test(document.body.innerText)`],
  // Step 1 with the app already read (back arrow twice: step 3, step 2, step 1).
  ["wiz-1-read", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`document.querySelector('button[aria-label=Back]')`, `document.querySelector('button[aria-label=Back]')`]],
  // A new app: the one field (website or name).
  ["wiz-1-new", "/studio/aaaaaaaa-2222-4222-8222-222222222222", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='No, a different app')`]],
  // No website: only words typed in Describe your app; then Continue and back to Your app.
  ["wiz-1-typed", "/studio/aaaaaaaa-2222-4222-8222-222222222222", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='No, a different app')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='No website? Describe your app')`, `(()=>{const t=document.querySelector('textarea');const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,'A budgeting app for college students. You snap a receipt and it sorts your spending. Show the receipt turning into a chart.');t.dispatchEvent(new Event('input',{bubbles:true}));return document.body})()`]],
  ["wiz-1-typed-back", "/studio/aaaaaaaa-2222-4222-8222-222222222222", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='No, a different app')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='No website? Describe your app')`, `(()=>{const t=document.querySelector('textarea');const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,'A budgeting app for college students. You snap a receipt and it sorts your spending. Show the receipt turning into a chart.');t.dispatchEvent(new Event('input',{bubbles:true}));return document.body})()`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith('Continue'))`, `document.querySelector('button[aria-label=Back]')`]],
  ["wiz-3-upload", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Use your own')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('A photo of you'))`], `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Back to faces')`],
  ["wiz-3-describe", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Use your own')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Describe a person'))`], `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Back to faces')`],
  ["wiz-5", "/studio/aaaaaaaa-1111-4111-8111-111111111111"],
  ["wiz-6", "/studio/aaaaaaaa-1111-4111-8111-111111111111", "Add your app demo"],
  // Step 4: Confirm (the face step's "Use <name>" only moves on; never tap Make my hook here), Ready's Redo sheet.
  ["wiz-4-confirm", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`[...document.querySelectorAll('button')].find(b=>/^Use (?!your own)/.test(b.textContent.trim())&&!b.disabled)`], null, `/Ready to make your hook/.test(document.body.innerText) && /4 of/.test(document.body.innerText)`],
  ["wiz-4-confirm-back", "/studio/aaaaaaaa-3333-4333-8333-333333333333", null, [`[...document.querySelectorAll('button')].find(b=>/^Use (?!your own)/.test(b.textContent.trim())&&!b.disabled)`, `document.querySelector('button[aria-label=Back]')`], null, `/Pick your AI face/.test(document.body.innerText)`],
  ["wiz-5-redo", "/studio/aaaaaaaa-1111-4111-8111-111111111111", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Redo')`], null, `/What was wrong/.test(document.body.innerText)`],
  ["making", "/studio/aaaaaaaa-3333-4333-8333-333333333333"],
  // Phase 7: the phone editor. Empty (from Ready's "Add your app demo": the script's shots go in as slots), filled
  // (2 of 4 shots), a shot picked, its empty-shot sheet, the speed sheet, and back.
  ["edit-empty", "/studio/aaaaaaaa-1111-4111-8111-111111111111", "Add your app demo", [], null, `/Your hook is in/.test(document.body.innerText) && /Shot 4/.test(document.body.innerText)`],
  ["edit-filled", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [], null, `/Edit your reel/.test(document.body.innerText) && !/Your hook is in/.test(document.body.innerText)`],
  // Batch A: drag to trim. A picked shot shows both handles (Trim tool gone); its end dragged 50 px (1 s) left makes
  // the bar 1 s shorter and Undo comes on. A picked text shows handles and + Text.
  ["edit-drag-trim", "/studio/aaaaaaaa-d001-4d00-8d00-d0000000001{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 2"]')`, `document.querySelector('[aria-label^="End of Shot 2"]')`, `window.__dragged || (window.__dragged = true, (()=>{const bar=document.querySelector('button[aria-label="Shot 2"]');window.__w0=bar.getBoundingClientRect().width;const h=document.querySelector('[aria-label^="End of Shot 2"]');const r=h.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const o={bubbles:true,pointerId:7,pointerType:'touch',isPrimary:true};h.dispatchEvent(new PointerEvent('pointerdown',{...o,clientX:x,clientY:y}));h.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:x-25,clientY:y}));h.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:x-50,clientY:y}));h.dispatchEvent(new PointerEvent('pointerup',{...o,clientX:x-50,clientY:y}));})(), false)`], null, `(window.__dbg = [Boolean(document.querySelector('[aria-label^="Start of Shot 2"]')), ![...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Trim'), Math.round(window.__w0 - document.querySelector('button[aria-label="Shot 2"]').getBoundingClientRect().width), !document.querySelector('button[aria-label="Undo"]').disabled]) && window.__dbg[0] && window.__dbg[1] && Math.abs(window.__dbg[2] - 50) < 4 && window.__dbg[3]`],
  // Undo puts the trimmed length back; a touch the phone cancels changes nothing (Codex).
  ["edit-drag-undo", "/studio/aaaaaaaa-d002-4d00-8d00-d0000000002{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 2"]')`, `document.querySelector('[aria-label^="End of Shot 2"]')`, `window.__dragged || (window.__dragged = true, (()=>{const bar=document.querySelector('button[aria-label="Shot 2"]');window.__w0=bar.getBoundingClientRect().width;const h=document.querySelector('[aria-label^="End of Shot 2"]');const r=h.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const o={bubbles:true,pointerId:7,pointerType:'touch',isPrimary:true};h.dispatchEvent(new PointerEvent('pointerdown',{...o,clientX:x,clientY:y}));h.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:x-50,clientY:y}));h.dispatchEvent(new PointerEvent('pointerup',{...o,clientX:x-50,clientY:y}));})(), false)`, `document.querySelector('button[aria-label="Undo"]:not([disabled])')`, `window.__cancelled || (window.__cancelled = true, (()=>{const h=document.querySelector('[aria-label^="End of Shot 2"]');const r=h.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const o={bubbles:true,pointerId:9,pointerType:'touch',isPrimary:true};h.dispatchEvent(new PointerEvent('pointerdown',{...o,clientX:x,clientY:y}));h.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:x-50,clientY:y}));h.dispatchEvent(new PointerEvent('pointercancel',{...o,clientX:x-50,clientY:y}));})(), false)`], null, `(window.__dbg = [Math.round(window.__w0 - document.querySelector('button[aria-label="Shot 2"]').getBoundingClientRect().width), Boolean(document.querySelector('button[aria-label="Undo"]').disabled)]) && Math.abs(window.__dbg[0]) < 3 && window.__dbg[1]`],
  // Hold and drag to move a clip (batch F): Shot 2 held, dragged in front of Shot 1; its text goes with Shot 1 (now
  // second, 2 s later); Undo puts it back.
  ["edit-reorder", "/studio/aaaaaaaa-d003-4d00-8d00-d0000000003{n}", "Add your app demo", [`window.__go || (window.__go = 1, (async()=>{const W=(ms)=>new Promise(f=>setTimeout(f,ms));const txt=()=>[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').startsWith('Text: doing'));const box=document.querySelector('[data-timeline]');box.scrollLeft=350;await W(400);const a=parseFloat(txt().style.left);const bar=document.querySelector('button[aria-label="Shot 2"]');const one=document.querySelector('button[aria-label="Shot 1"]').getBoundingClientRect();const r=bar.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const o={bubbles:true,pointerId:11,pointerType:'touch',isPrimary:true};bar.dispatchEvent(new PointerEvent('pointerdown',{...o,clientX:x,clientY:y}));await W(550);const lifted=/scale/.test(bar.style.transform||'')||Boolean(bar.style.zIndex==='30');for(let k=1;k<=6;k++){window.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:x+(one.left+5-x)*k/6,clientY:y}));await W(60);}const line=Boolean(document.querySelector('span.z-40.bg-white'));window.dispatchEvent(new PointerEvent('pointerup',{...o,clientX:one.left+5,clientY:y}));await W(900);const b=parseFloat(txt().style.left);const undo=!document.querySelector('button[aria-label="Undo"]').disabled;document.querySelector('button[aria-label="Undo"]').click();await W(900);const c=parseFloat(txt().style.left);window.__dbg=[a,lifted,line,b,undo,c];window.__done=1;})(), false)`, `window.__done`], null, `window.__dbg && window.__dbg[0] === 300 && window.__dbg[1] && window.__dbg[2] && window.__dbg[3] === 400 && window.__dbg[4] && window.__dbg[5] === 300`],
  // Mid-drag picture: the held clip lifted, the white line where it lands, no trim handles.
  ["edit-reorder-hold", "/studio/aaaaaaaa-d004-4d00-8d00-d0000000004{n}", "Add your app demo", [`window.__go || (window.__go = 1, (async()=>{const W=(ms)=>new Promise(f=>setTimeout(f,ms));const box=document.querySelector('[data-timeline]');box.scrollLeft=350;await W(400);const bar=document.querySelector('button[aria-label="Shot 2"]');const r=bar.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const o={bubbles:true,pointerId:12,pointerType:'touch',isPrimary:true};bar.dispatchEvent(new PointerEvent('pointerdown',{...o,clientX:x,clientY:y}));await W(550);const one=document.querySelector('button[aria-label="Shot 1"]').getBoundingClientRect();for(let k=1;k<=6;k++){window.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:x+(one.left+5-x)*k/6,clientY:y}));await W(60);}window.__dbg=[Boolean(document.querySelector('span.z-40.bg-white')),!document.querySelector('[aria-label^="End of Shot"]')];window.__done=1;})(), false)`, `window.__done`], null, `window.__dbg && window.__dbg[0] && window.__dbg[1]`],
  // Real touch (Codex): hold Shot 2, drag it in front of Shot 1, lift; its text goes 2 s later. Then a quick tap on a
  // clip still picks it (a tap after a hold is never eaten).
  ["edit-reorder-touch", "/studio/aaaaaaaa-d005-4d00-8d00-d0000000005{n}", "Add your app demo", [`(document.querySelector('[data-timeline]').scrollLeft = 350, { click() {} })`, `touch:(()=>{const b=document.querySelector('button[aria-label="Shot 2"]').getBoundingClientRect();const one=document.querySelector('button[aria-label="Shot 1"]').getBoundingClientRect();const x=b.left+b.width/2,y=b.top+b.height/2,to=one.left+5;return [{t:'start',x,y,wait:600},...Array.from({length:8},(_,k)=>({t:'move',x:x+(to-x)*(k+1)/8,y,wait:40})),{t:'end',x:to,y,wait:900}];})()`, `touch:(()=>{const b=document.querySelector('button[aria-label="Shot 1"]').getBoundingClientRect();const x=b.left+b.width/2,y=b.top+b.height/2;return [{t:'start',x,y,wait:80},{t:'end',x,y,wait:600}];})()`], null, `(window.__dbg = [parseFloat([...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').startsWith('Text: doing')).style.left), /Split/.test(document.body.innerText)]) && window.__dbg[0] === 400 && window.__dbg[1]`],
  // Real touch: a quick swipe on a clip scrolls the timeline and never moves a clip.
  ["edit-reorder-swipe", "/studio/aaaaaaaa-d006-4d00-8d00-d0000000006{n}", "Add your app demo", [`(document.querySelector('[data-timeline]').scrollLeft = 350, { click() {} })`, `touch:(()=>{window.__s0=document.querySelector('[data-timeline]').scrollLeft;const b=document.querySelector('button[aria-label="Shot 2"]').getBoundingClientRect();const x=b.left+b.width/2,y=b.top+b.height/2;return [{t:'start',x,y,wait:30},...Array.from({length:6},(_,k)=>({t:'move',x:x-15*(k+1),y,wait:20})),{t:'end',x:x-90,y,wait:700}];})()`], null, `(window.__dbg = [parseFloat([...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').startsWith('Text: doing')).style.left), window.__s0, document.querySelector('[data-timeline]').scrollLeft]) && window.__dbg[0] === 300 && window.__dbg[2] > window.__dbg[1] + 20`],
  // Edit (batch B): Rotate turns the clip clockwise and it still covers the whole frame.
  ["edit-rotate", "/studio/aaaaaaaa-8888-4888-8888-88888888888{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rotate')`], null, `(window.__dbg = (()=>{const v=[...document.querySelectorAll('video')].find(v=>v.style.transform.includes('rotate(90deg)'));const f=document.querySelector('[role=button][style*="aspect-ratio"]').getBoundingClientRect();const r=v?.getBoundingClientRect();return [Boolean(v), r&&Math.round(r.left-f.left), r&&Math.round(r.top-f.top), r&&Math.round(f.right-r.right), r&&Math.round(f.bottom-r.bottom), /Edit Shot 1/.test(document.body.innerText)];})()) && window.__dbg[0] && window.__dbg.slice(1,5).every(d=>d<=1) && window.__dbg[5]`],
  // Brightness + Rotate + Fit + Flip: the whole turned clip in a box (full width, 16:9), the look on it.
  ["edit-adjust", "/studio/aaaaaaaa-9999-4999-8999-99999999999{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `(()=>{const r=document.querySelector('input[aria-label="Brightness"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(r,'30');r.dispatchEvent(new Event('input',{bubbles:true}));return {click(){}};})()`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rotate')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Fit')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Flip')`], null, `(window.__dbg = (()=>{const v=[...document.querySelectorAll('video')].find(v=>v.style.transform.includes('rotate(90deg)'));const box=v?.parentElement?.parentElement?.parentElement;const br=box?.getBoundingClientRect(), r=v?.getBoundingClientRect(), f=document.querySelector('[role=button][style*="aspect-ratio"]').getBoundingClientRect();return [Boolean(v), br&&Math.round(br.width-f.width), br&&Math.round(br.height-f.width*9/16), r&&Math.round(Math.abs(r.width-br.width)+Math.abs(r.height-br.height)), (box?.firstElementChild?.getAttribute('style')||'').includes('mavya-exposure-30'), [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Fit')?.getAttribute('aria-pressed'), [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Flip')?.getAttribute('aria-pressed')];})()) && window.__dbg[0] && Math.abs(window.__dbg[1])<=1 && Math.abs(window.__dbg[2])<=2 && window.__dbg[3]<=3 && window.__dbg[4] && window.__dbg[5]==='true' && window.__dbg[6]==='true'`],
  // Done, then one Undo takes back the whole Edit visit.
  ["edit-adjust-undo", "/studio/aaaaaaaa-bbbb-4bbb-8bbb-bbbbbbbbbbb{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `(()=>{const r=document.querySelector('input[aria-label="Brightness"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(r,'30');r.dispatchEvent(new Event('input',{bubbles:true}));return {click(){}};})()`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rotate')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Flip')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Done')`, `document.querySelector('button[aria-label="Undo"]:not([disabled])')`], null, `(window.__dbg = [Boolean([...document.querySelectorAll('video')].find(v=>v.style.transform.includes('rotate(90deg)'))), Boolean(document.querySelector('button[aria-label="Undo"]').disabled), /Edit Shot/.test(document.body.innerText), /Split/.test(document.body.innerText)]) && !window.__dbg[0] && window.__dbg[1] && !window.__dbg[2] && window.__dbg[3]`],
  // Memory check (founder 2027-01-02): a long phone edit session. Each round: pick, Edit, brightness, Rotate, Flip,
  // Done, Undo, Redo, hold-free hook pick, Close. Memory and page parts must not keep growing.
  ["edit-heap", "/studio/aaaaaaaa-cccc-4ccc-8ccc-ccccccccccc{n}", "Add your app demo", [`heap:60:(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));const B=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t);const T=async(el,ms)=>{if(!el||el.disabled)throw new Error('missing');el.click();await w(ms);};const V=()=>[...document.querySelectorAll('video')].map(v=>[v,v.parentElement,v.parentElement?.parentElement].map(e=>(e?.style.transform||'')+(e?.style.filter||'')).join('|')).join();const C=async(el,ms,what)=>{const b=V();await T(el,ms);if(V()===b)throw new Error(what+' did nothing');};try{await T(document.querySelector('button[aria-label="Shot 1"]'),200);await T(B('Edit'),300);let r;for(let i=0;i<50&&!(r=document.querySelector('input[aria-label="Brightness"]'));i++)await w(100);if(!r)return 'no slider';const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;const v0=V();window.__b=(window.__b||0)+1;set.call(r,window.__b%2?'25':'-25');r.dispatchEvent(new Event('input',{bubbles:true}));await w(200);if(V()===v0)return 'Brightness did nothing';await C(B('Rotate'),150,'Rotate');await C(B('Flip'),150,'Flip');await T(B('Done'),300);await C(document.querySelector('button[aria-label="Undo"]:not([disabled])'),250,'Undo');await C(document.querySelector('button[aria-label="Redo"]:not([disabled])'),250,'Redo');await T(document.querySelector('button[aria-label="Hook"]'),200);await T(B('Close'),200);return 'all';}catch(e){return e.message;}})()`], null, `document.querySelector('button[aria-label="Shot 1"]') && !document.querySelector('button[aria-label="Undo"]').disabled && !/Something went wrong/.test(document.body.innerText)`],
  // The white line goes anywhere (founder 2027-01-02): a real finger taps "2s" on the ruler (no scrolling first, so the
  // dot is never under it) and the clock jumps to 2 s; a real finger drags the white dot 100 px right and the clock moves about 2 s later.
  ["edit-line-ruler", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`touch:(()=>{const e=[...document.querySelectorAll('[data-ruler] span')].find(x=>x.textContent==='2s');if(!e)return [];const r=e.getBoundingClientRect();return [{t:'start',x:r.left+3,y:r.top+6},{t:'end',x:r.left+3,y:r.top+6,wait:60}];})()`], null, `(window.__dbg = document.body.innerText.match(/0:0\\d\\.\\d \\/ /)?.[0] ?? document.body.innerText.slice(0,80)) && /0:02\\.[01] \\//.test(document.body.innerText)`],
  ["edit-line-drag", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`touch:(()=>{const d=document.querySelector('[aria-label="Drag to move the white line"]');if(!d)return [];const r=d.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return [{t:'start',x,y},...Array.from({length:10},(_,i)=>({t:'move',x:x+10*(i+1),y,wait:30})),{t:'end',x:x+100,y,wait:60}];})()`], null, `(window.__dbg = document.body.innerText.match(/\\d:\\d\\d\\.\\d \\/ /)?.[0]) && /0:0(1\\.[89]|2\\.[01]) \\//.test(document.body.innerText)`],
  // The hook: Replace holds Make it again; Edit is there.
  ["edit-hook-tools", "/studio/aaaaaaaa-5555-4555-8555-555555555553", "Add your app demo", [`document.querySelector('button[aria-label="Hook"]')`], null, `/Edit/.test(document.body.innerText) && !/Redo/.test(document.body.innerText) && /Replace/.test(document.body.innerText)`],
  // Three fast Rotate taps all count (Codex): 270 degrees.
  ["edit-rotate-fast", "/studio/aaaaaaaa-8888-4888-8888-88888888888{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 2"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `(window.__fast || (window.__fast = 1, (()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rotate');b.click();b.click();b.click();})()), {click(){}})`], null, `(window.__dbg = [...document.querySelectorAll('video')].map(v=>v.style.transform||'-')) && window.__dbg.some(t=>t.includes('rotate(270deg)'))`],
  // Edit open on Shot 1, Shot 2 tapped: Edit moves to Shot 2.
  ["edit-retarget", "/studio/aaaaaaaa-5555-4555-8555-555555555551", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `document.querySelector('button[aria-label="Shot 2"]')`], null, `/Edit Shot 2/.test(document.body.innerText) && !/Edit Shot 1/.test(document.body.innerText)`],
  ["edit-text-handles", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').startsWith('Text: doing'))`], null, `document.querySelector('[aria-label^="Start of the text"]') && document.querySelector('[aria-label^="End of the text"]') && [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Add text')`],
  // Volume (founder 2027-01-02: "where is the sound option?"): a row in a shot's Edit, live on the preview, Mute then
  // Unmute puts back 40%, Undo takes the whole visit back to 100% in one step; the silent hook has no Volume row.
  ["edit-volume", "/studio/aaaaaaaa-eeee-4eee-8eee-eeeeeeeeeee{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `(()=>{const r=document.querySelector('input[aria-label="Volume"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(r,'40');r.dispatchEvent(new Event('input',{bubbles:true}));return {click(){}};})()`, `document.querySelector('button[aria-label="Mute"]')`, `(window.__muted = [document.querySelector('input[aria-label="Volume"]')?.value, Boolean(document.querySelector('button[aria-label="Unmute"][aria-pressed="true"]')), [...document.querySelectorAll('video')].some(v=>v.volume===0&&v.muted)]) && document.querySelector('button[aria-label="Unmute"]')`, `(window.__unmuted = [document.querySelector('input[aria-label="Volume"]')?.value, /40%/.test(document.body.innerText), Boolean(document.querySelector('button[aria-label="Mute"][aria-pressed="false"]')), [...document.querySelectorAll('video')].some(v=>Math.abs(v.volume-0.4)<0.01), Math.round(document.querySelector('input[aria-label="Volume"]')?.getBoundingClientRect().width ?? 0)]) && [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Done')`, `document.querySelector('button[aria-label="Undo"]:not([disabled])')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`], null, `(window.__dbg = [window.__muted, window.__unmuted, document.querySelector('input[aria-label="Volume"]')?.value, Boolean(document.querySelector('button[aria-label="Undo"][disabled]')), [...document.querySelectorAll('video')].some(v=>v.volume===1)]) && window.__dbg[0][0]==='0' && window.__dbg[0][1] && window.__dbg[0][2] && window.__dbg[1][0]==='40' && window.__dbg[1][1] && window.__dbg[1][2] && window.__dbg[1][3] && window.__dbg[1][4]>=60 && window.__dbg[2]==='100' && window.__dbg[3] && window.__dbg[4]`],
  // D0 (Codex 2027-01-02): a clip cropped and moved on the computer. Fit shows the whole picture and says so, Undo brings
  // the crop back, and after a reload it is still there (saved). The reload page (run after it, fresh browser) still finds the cropped box, not full screen.
  ["edit-place-undo", "/studio/aaaaaaaa-7a7a-47a7-87a7-7a7a7a7a7a7{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`, `(window.__p0 = ([...document.querySelectorAll('video')].map(v=>[v.parentElement,v.parentElement?.parentElement].map(e=>e?.getAttribute('style')||'').join('|')).join(';'))) && [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Fit')`, `(window.__p1 = [([...document.querySelectorAll('video')].map(v=>[v.parentElement,v.parentElement?.parentElement].map(e=>e?.getAttribute('style')||'').join('|')).join(';')), /The whole clip shows now/.test(document.body.innerText), (window.__fitSig = [...document.querySelectorAll('video')].map(v=>[v.parentElement,v.parentElement?.parentElement,v.parentElement?.parentElement?.parentElement].map(e=>e?.getAttribute('style')||'').join('|')).join(';'), /height: (?!100%)[\\d.]+%/.test(window.__fitSig))]) && [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Done')`, `document.querySelector('button[aria-label="Undo"]:not([disabled])')`], null, `((window.__dbg = [window.__p0 !== window.__p1[0], window.__p1[1], window.__p1[2], ([...document.querySelectorAll('video')].map(v=>[v.parentElement,v.parentElement?.parentElement].map(e=>e?.getAttribute('style')||'').join('|')).join(';')) === window.__p0, window.__fitSig]), window.__dbg.slice(0, 4).every(Boolean))`],
  ["edit-place-reload", "/studio/aaaaaaaa-7a7a-47a7-87a7-7a7a7a7a7a7{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`], null, `(window.__dbg = ([...document.querySelectorAll('video')].map(v=>[v.parentElement,v.parentElement?.parentElement].map(e=>e?.getAttribute('style')||'').join('|')).join(';'))) && /width: (?!100%)[\\d.]+%/.test(window.__dbg)`],
  // Live messy test 2027-01-02: Shot 1 picked, phone turned sideways (asks to turn it back), then upright: still in the
  // editor with Shot 1 picked, never dropped on "Your hook is ready".
  ["edit-turn-phone", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`, `view:{H}:{W}`, `(window.__side = [/Turn your phone upright/.test(document.body.innerText) && getComputedStyle([...document.querySelectorAll('[role=alert]')].find(e=>/Turn your phone/.test(e.textContent))).display !== 'none', /Edit your reel/.test(document.body.innerText)], {click(){}})`, `view:{W}:{H}`], null, `(window.__dbg = [window.__side, /Edit your reel/.test(document.body.innerText), !/Your hook is ready/.test(document.body.innerText), Boolean(document.querySelector('button[aria-label="Shot 1"]')), [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Split')]) && window.__dbg[0][0] && window.__dbg[0][1] && window.__dbg.slice(1).every(Boolean)`],
  // Turned mid-edit (desktop plan D0: resize with unsaved edits and during a Fit): Edit open, Exposure moved, Fit
  // tapped while the phone is sideways (under the turn-back note), then turned back. The sheet, the value and the Fit
  // all stay.
  ["edit-turn-busy", "/studio/aaaaaaaa-9999-4999-8999-99999999999{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 2"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `(()=>{let r=null;for(let i=0;i<50&&!(r=document.querySelector('input[aria-label="Brightness"]'));i++);if(!r)return null;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(r,'30');r.dispatchEvent(new Event('input',{bubbles:true}));return {click(){}};})()`, `view:{H}:{W}`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Fit')`, `view:{W}:{H}`], null, `(window.__dbg = [/Edit Shot 2/.test(document.body.innerText), document.querySelector('input[aria-label="Brightness"]')?.value, Boolean([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Fit' && b.getAttribute('aria-pressed')==='true')), !/Your hook is ready/.test(document.body.innerText)]) && window.__dbg[0] && window.__dbg[1]==='30' && window.__dbg[2] && window.__dbg[3]`],
  // 40%, Mute, Undo, Redo, then Unmute gives 40% again, not 100% (Codex pass 2).
  ["edit-volume-redo", "/studio/aaaaaaaa-ffff-4fff-8fff-fffffffffff{n}", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `(()=>{const r=document.querySelector('input[aria-label="Volume"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(r,'40');r.dispatchEvent(new Event('input',{bubbles:true}));return {click(){}};})()`, `document.querySelector('button[aria-label="Mute"]')`, `document.querySelector('button[aria-label="Undo"]:not([disabled])')`, `document.querySelector('button[aria-label="Redo"]:not([disabled])')`, `document.querySelector('input[aria-label="Volume"]')?.value==='0' && document.querySelector('button[aria-label="Unmute"]')`], null, `(window.__dbg = [document.querySelector('input[aria-label="Volume"]')?.value, /40%/.test(document.body.innerText)]) && window.__dbg[0]==='40' && window.__dbg[1]`],
  ["edit-volume-hook", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label="Hook"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`], null, `(window.__dbg = [/Edit Hook/.test(document.body.innerText), Boolean(document.querySelector('input[aria-label="Brightness"]')), Boolean(document.querySelector('input[aria-label="Volume"]'))]) && window.__dbg[0] && window.__dbg[1] && !window.__dbg[2]`],
  ["edit-shot", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label="Shot 2"]')`], null, `/Split/.test(document.body.innerText) && /Speed/.test(document.body.innerText)`],
  ["edit-slot", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label^="Shot 3: add"]')`], null, `/Film it/.test(document.body.innerText) && /The magic moment/.test(document.body.innerText)`],
  ["edit-speed", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Speed')`], null, `/1.5x/.test(document.body.innerText)`],
  ["edit-text", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Text')`], null, `/Add text/.test(document.body.innerText) && document.querySelector('textarea')`],
  ["edit-text-pick", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label^="Text: creators"]')`], null, `/Bigger/.test(document.body.innerText) && /drag it on the video/.test(document.body.innerText)`],
  ["edit-text-look", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label^="Text: creators"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit')`, `document.querySelector('[role=dialog] button[aria-label="Dark box look"]')`, `document.querySelector('[role=dialog] button[aria-label="Yellow color"]')`, `[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.trim()==='Strong')`], null, `/Same look for all texts/.test(document.body.innerText) && document.querySelector('[role=dialog] button[aria-label="Yellow color"][aria-pressed=true]')`],
  // Batch E: screenshots into shots. What to film, Screenshots, one made-up screenshot: the tap page with both looks.
  ["edit-shots", "/studio/aaaaaaaa-7777-4777-8777-777777777772", "Add your app demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='What to film')`, `[...document.querySelectorAll('[aria-label="What to film"] button')].find(b=>b.textContent.trim()==='Screenshots')`, `window.__shot || (window.__shot = true, (async()=>{const c=document.createElement('canvas');c.width=1170;c.height=2532;const x=c.getContext('2d');x.fillStyle='#1e3cdc';x.fillRect(0,0,1170,2532);x.fillStyle='#fff';x.font='bold 120px sans-serif';x.fillText('My app',300,1200);const b=await new Promise(r=>c.toBlob(r,'image/png'));const dt=new DataTransfer();dt.items.add(new File([b],'shot.png',{type:'image/png'}));const i=document.querySelector('input[type=file][accept="image/*"]');i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));})(), false)`, `document.querySelector('[aria-label="Tap where a finger would tap"]')`], null, `/Tap where you tap/.test(document.body.innerText) && document.querySelector('button[aria-label="Plain look"]') && document.querySelector('button[aria-label="Device look"]') && /Make 1 clip/.test(document.body.innerText) && !document.querySelector('[aria-label="What to film"]')`],
  ["edit-kind", "/studio/aaaaaaaa-6601-4660-8660-66000000000{n}", "Add your app demo", [], null, `/What are you showing/.test(document.body.innerText) && /Skip for now/.test(document.body.innerText)`],
  ["edit-kind-web", "/studio/aaaaaaaa-6602-4660-8660-66000000000{n}", "Add your app demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Website'))`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='What to film')`], null, `/Type your website/.test(document.body.innerText) && !/Trigger quick/.test(document.body.innerText)`],
  ["edit-sound", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Sound')`], null, `/Upload a sound/.test(document.querySelector('[role=dialog]')?.innerText ?? '') && /From My files/.test(document.querySelector('[role=dialog]')?.innerText ?? '') && /trending sound/.test(document.querySelector('[role=dialog]')?.innerText ?? '')`],
  // From My files: only the Music tab (batch C).
  ["edit-sound-files", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Sound')`, `[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent.trim()==='From My files')`], null, `/Music/.test(document.body.innerText) && ![...document.querySelectorAll('button')].some(b=>/^Hooks/.test(b.textContent.trim()))`],
  // Batch A: a picked shot trims by its drag handles (no Trim button). Batch B: the hook has Replace, Edit, Speed.
  ["edit-trim", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label="Shot 1"]')`], null, `document.querySelector('[aria-label^="Start of Shot 1"]') && document.querySelector('[aria-label^="End of Shot 1"]') && ![...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Trim')`],
  ["edit-hook", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label="Hook"]')`], null, `(window.__dbg = ['Replace','Edit','Speed'].map(t=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===t))) && window.__dbg.every(Boolean) && ![...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Trim')`],
  ["edit-hook-replace", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label="Hook"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Replace')`], null, `/Change the hook/.test(document.body.innerText) && /Pick another viral hook/.test(document.body.innerText)`],
  ["edit-hook-new", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label="Hook"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Replace')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Pick another viral hook'))`], null, `/Pick a viral hook/.test(document.body.innerText) && /2 of 4/.test(document.body.innerText) && !document.querySelector('[role=dialog]')`],
  ["edit-film", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='What to film')`], null, `/2 of 4 done/.test(document.body.innerText) && /Film it/.test(document.body.innerText)`],
  ["edit-film-back", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='What to film')`, `(()=>{if(!window.__backed){window.__backed=1;history.back()}return document.body})()`], null, `/Edit your reel/.test(document.body.innerText) && !document.querySelector('[role=dialog]')`],
  ["edit-files", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label^="Shot 3: add"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='From My files')`], null, `/Uploaded/.test(document.body.innerText) && /My files/.test(document.body.innerText)`],
  // Save: any of its states (the harness has no export worker, so it may stay on "Getting your clips ready"). Free: local only.
  ["edit-save", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Save')`], null, `/Getting your clips ready|Saving your reel|ready to post|Couldn.t save/.test(document.querySelector('[aria-label="Save your reel"]')?.innerText ?? '')`],
  // The phone's Back closes My files and stays in the editor (Codex round 4).
  ["edit-files-back", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label^="Shot 3: add"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='From My files')`, `/Uploaded/.test(document.body.innerText) && (window.__backed || (window.__backed = true, history.back(), true)) && document.body`], null, `!/Uploaded/.test(document.body.innerText) && /What to film/.test(document.body.innerText)`],
  // Two clips picked at once into shots 3 and 4 (a real local upload of the seeded video), then "Check your shots".
  ["edit-check", "/studio/aaaaaaaa-5555-4555-8555-55555555555{n}", "Add your app demo", [`document.querySelector('button[aria-label^="Shot 3: add"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='From your phone')`, `window.__backed || (window.__backed = true, (async()=>{const v=[...document.querySelectorAll('video')].find(x=>(x.currentSrc||x.src).includes('/api/media/'));const b=await (await fetch((v.currentSrc||v.src).split('#')[0])).blob();const dt=new DataTransfer();dt.items.add(new File([b],'one.mp4',{type:'video/mp4'}));dt.items.add(new File([b],'two.mp4',{type:'video/mp4'}));const i=document.querySelector('input[type=file][multiple]');i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));})(), false)`, `document.querySelector('[aria-label="Check your shots"] p')`, `document.querySelector('[aria-label^="Shot 3: your clip"]')`], null, `/Tap two to swap/.test(document.body.innerText) && document.querySelector('[aria-pressed=true]')`],
  // From the editor to step 2, then the phone's Back: the editor again, not Done (Codex full review).
  ["edit-hook-new-back", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label="Hook"]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Replace')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Pick another viral hook'))`, `/Pick a viral hook/.test(document.body.innerText) && (window.__backed || (window.__backed = true, history.back(), true)) && document.querySelector('h1,h2,p')`], null, `/Edit your reel/.test(document.body.innerText) && !/Pick a viral hook/.test(document.body.innerText)`],
  ["edit-back", "/studio/aaaaaaaa-4444-4444-8444-444444444444", "Add your app demo", [`document.querySelector('button[aria-label=Back]')`], null, `/Your hook is ready/.test(document.body.innerText)`],
  // The computer after the trial (desktop plan D0): home, the editor on a filled reel, My files, the calendar.
  ["desk-home", "/studio?newdesk=0", null, [], null, `/Edit reel/.test(document.body.innerText) && location.pathname === '/studio' && !/Something went wrong|could not be found/i.test(document.body.innerText)`],
  // D1 (behind ?newdesk=1): the phone home, wide. The newest reel and its step on the left, the rest as a grid.
  ["desk-home-new", "/studio?newdesk=1", null, [], null, `(innerWidth < 768 ? document.querySelector('[data-phone-home=""]') : document.querySelector('[data-phone-home="wide"]')) && /Make a new reel/.test(document.body.innerText) && document.querySelectorAll('[data-phone-home] ul li').length >= 2 && !/Your videos/.test(document.body.innerText)`],
  // Under 768 px a window is a phone (phone flow, no old editor): the page only proves nothing broke there.
  ["desk-editor", "/studio/aaaaaaaa-4444-4444-8444-444444444444?newdesk=0", null, [`innerWidth < 768 ? document.body : [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Edit video'))`], null, `(innerWidth < 768 ? / of 4|Your hook is ready|Edit your reel/.test(document.body.innerText) : document.querySelectorAll('[aria-label="Edit video"] [role=button][aria-label^="Clip:"]').length >= 3) && !/Something went wrong|could not be found/i.test(document.body.innerText)`],
  ["d-1", "/studio/aaaaaaaa-2222-4222-8222-222222222222"],
  ["d-2", "/studio/aaaaaaaa-2222-4222-8222-222222222222", "Steal a hook that already works", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Browse hooks')`]],
  ["d-3", "/studio/aaaaaaaa-3333-4333-8333-333333333333", "Choose your character", [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Browse characters')`]],
  ["d-4", "/studio/aaaaaaaa-1111-4111-8111-111111111111", "Generate your hook"],
  // Straight from trial checkout (?welcome=1): the hook is being made (faked busy below), then already made.
  ["making-welcome", "/studio/aaaaaaaa-3333-4333-8333-333333333333?welcome=1"],
  ["ready-welcome", "/studio/aaaaaaaa-1111-4111-8111-111111111111?welcome=1"],
  ["start", "/start"],
  ["start-2", "/start", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Skip for now')`]],
  ["start-3", "/start", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Skip for now')`, `document.querySelector('button[aria-pressed]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Use this hook'))`]],
  ["start-4", "/start", null, [`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Skip for now')`, `document.querySelector('button[aria-pressed]')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Use this hook'))`, `document.querySelector('section button img.rounded-full, section button img')?.closest('button')`, `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Continue')&&!b.disabled)`]],
  ["files", "/files"],
  // The tab row scrolls sideways: tap the last tab, it scrolls into view and the fade goes.
  ["files-scrolled", "/files", null, [`[...document.querySelectorAll('button[data-open]')][0]?.parentElement.lastElementChild`]],
  ["calendar", "/posts"],
  ["calendar-add", "/posts", "Add videos"],
];
// Desktop plan D2: the same step pages on the new computer flow (?newdesk=1): the phone's steps, never the 6 tabs.
for (const w of ["wiz-1", "wiz-2", "wiz-2-preview", "wiz-2-sort", "wiz-3", "wiz-4-confirm", "wiz-5", "making", "edit-empty"]) {
  const pg = PAGES.find(([name]) => name === w);
  const e = pg[5] ? `(${pg[5]}) && ` : "";
  // Each page proves its own step (Codex: "of 4" alone passed on the wrong step).
  const own = { "wiz-1": `/1 of 4/`, "wiz-2": `/2 of 4/`, "wiz-2-preview": `/Use this hook/`, "wiz-2-sort": `/Fewest views/`, "wiz-3": `/3 of 4/`, "wiz-4-confirm": `/4 of 4/`, "wiz-5": `/Your hook is ready/`, "making": `/4 of 4/`, "edit-empty": `/Edit your reel/` }[w];
  PAGES.push([`desk-${w}`, `${pg[1]}${pg[1].includes("?") ? "&" : "?"}newdesk=1`, pg[2] ?? null, pg[3] ?? [], pg[4] ?? null, `${e}${own}.test(document.body.innerText) && !document.querySelector('[role="tablist"]')`]);
}
// Codex (D2): the computer preview is a real dialog. Tab from its last button comes back to its first (Close).
PAGES.push(["desk-wiz-2-preview-tab", "/studio/aaaaaaaa-2222-4222-8222-222222222222?newdesk=1", "Yes, keep going", [`document.querySelector('button[aria-label^="Reel with"]')`], null,
  `innerWidth < 768 || (() => { const d = document.querySelector('[aria-label="Reel preview"]'); if (!d) return false; const b = [...d.querySelectorAll('button:not([disabled])')]; b[b.length - 1].focus(); window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })); return document.activeElement === b[0]; })()`]);
// Closing the computer preview gives focus back to the reel that opened it (Codex: Close took focus first).
PAGES.push(["desk-wiz-2-preview-focus", "/studio/aaaaaaaa-2222-4222-8222-222222222222?newdesk=1", "Yes, keep going", [`(() => { const t = document.querySelector('button[aria-label^="Reel with"]'); t?.focus(); return t; })()`], null,
  `innerWidth < 768 || (async () => { const d = document.querySelector('[aria-label="Reel preview"]'); if (!d) return false; d.querySelector('button[aria-label="Close"]').click(); await new Promise((r) => setTimeout(r, 800)); return !document.querySelector('[aria-label="Reel preview"]') && /^Reel with/.test(document.activeElement?.getAttribute("aria-label") ?? ""); })()`]);
// The old computer pages say ?newdesk=0: the flag is remembered per browser and a flagged page just before must never
// turn them into the new flow.
const PICKED = PAGES.filter(([name]) => !process.env.PAGES || process.env.PAGES.split(",").includes(name));

const chrome = spawn(CHROME, ["--headless=new", "--no-sandbox", "--remote-debugging-port=9343", `--user-data-dir=${PROFILE}`, "--window-size=390,844", "about:blank"], { stdio: "ignore" });
const watchdog = setTimeout(() => { console.error("phone: did not finish in time"); chrome.kill(); process.exit(1); }, (Number(process.env.WATCHDOG_MIN) || (process.env.MATRIX ? (process.env.DESKTOP ? 240 : 100) : 6)) * 60_000);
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
  const url = new URL(m.params.request.url);
  const path = url.pathname;
  // making-* pages: the first hook is still being made (the local copy cannot run a real generation).
  const body = path.endsWith("/generate") ? (fakeBusy ? (url.searchParams.get("job") ? { state: "running" } : { job: "demo" }) : undefined) : FAKE[path];
  if (body) send("Fetch.fulfillRequest", { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "application/json" }], body: Buffer.from(JSON.stringify(body)).toString("base64") });
  else send("Fetch.continueRequest", { requestId: m.params.requestId });
});
let fakeBusy = false;
await send("Fetch.enable", { patterns: [{ urlPattern: "*/api/posts*" }, { urlPattern: "*/generate*" }] });
// DESKTOP=1: the same pages at laptop size (1440 x 900 or WIDTH x HEIGHT, mouse), e.g. for pictures of the computer version.
const DESKTOP = Boolean(process.env.DESKTOP);
// WIDTH: phone screen width (default 390, iPhone 15), e.g. 375 (iPhone SE) or 360 (small Android).
// MATRIX=1 (phone-matrix plan 2027-01-01): every page at every phone size below; pictures are phone-<device>-<name>.png.
// DESKTOP=1 MATRIX=1 (desktop plan D0, 2027-01-02): 7 computer sizes, the 767/768 and 1023/1024 edges, and browser
// zoom 125% (a 1440 x 900 screen at 1.25 = a 1152 x 720 page). Pictures are phone-<size>-<name>.png.
const DESK_SIZES = [["d1024", 1024, 768], ["d1280", 1280, 720], ["d1366", 1366, 768], ["d1440", 1440, 900], ["d1536", 1536, 864], ["d1920", 1920, 1080], ["d2560", 2560, 1440], ["e767", 767, 900], ["e768", 768, 900], ["e1023", 1023, 768], ["e1024", 1024, 900], ["z125", 1152, 720, 1.25]];
const DEVICES = DESKTOP && process.env.MATRIX
  ? DESK_SIZES
  : DESKTOP
  ? [["", Math.round(Number(process.env.WIDTH)) > 0 ? Math.round(Number(process.env.WIDTH)) : 1440, Math.round(Number(process.env.HEIGHT)) > 0 ? Math.round(Number(process.env.HEIGHT)) : 900]]
  : process.env.MATRIX
  ? [["se", 375, 667], ["13", 390, 844], ["promax", 430, 932], ["s8", 360, 740], ["tiny", 320, 658], ["pixel7", 412, 915]]
  : [["", Math.round(Number(process.env.WIDTH)) > 0 ? Math.round(Number(process.env.WIDTH)) : 390, Math.round(Number(process.env.HEIGHT)) > 0 ? Math.round(Number(process.env.HEIGHT)) : 844]];
let W = DEVICES[0][1];
let H = DEVICES[0][2];
let DEV = DEVICES[0][0];
let DZ = DEVICES[0][3] ?? 1;
if (!DESKTOP) {
  await send("Emulation.setUserAgentOverride", { userAgent: UA, platform: "iPhone" });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
}
let problems = 0;
const say = (line) => { problems++; console.log(line); };

try {
  for (const [k, [dev, dw, dh, dz]] of DEVICES.entries()) {
  W = dw; H = dh; DEV = dev; DZ = dz ?? 1;
  if (!DESKTOP) await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: true });
  else await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: dz ?? 1, mobile: false, screenWidth: Math.round(W * (dz ?? 1)), screenHeight: Math.round(H * (dz ?? 1)) });
  for (const [name0, path0, open, then, after, expect] of PICKED) {
    const name = DEV ? `${DEV}-${name0}` : name0;
    // "{n}": this phone's own copy of a video (pages that really change it; phone.sh seeds one per phone).
    // The computer matrix has 12 sizes but 6 seeded copies: sizes 7-12 reuse copies 1-6 (no computer page edits one yet).
    const path = path0.replace("{n}", String((k % 6) + 1));
    fakeBusy = name0.replace(/^desk-/, "").startsWith("making");
    // Each page starts fresh: a step passed on an earlier page (same test video) is remembered in local storage and
    // would skip step 1 (Codex).
    await send("Storage.clearDataForOrigin", { origin: new URL(B).origin, storageTypes: "local_storage" });
    await send("Page.navigate", { url: B + path });
    // Settled: the document loaded and nothing is still showing a spinner or skeleton.
    for (let i = 0; i < 120; i++) { if (await ev(`document.readyState==="complete" && !document.querySelector('.shimmer,.animate-spin')`)) break; await sleep(250); }
    // A step to open first (its heading button).
    if (open && !(await ev(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes(${JSON.stringify(open)}))`))) console.log(`phone: ${name} MISSING button: ${open}`);
    if (open) { await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(open)}))?.click()`); await sleep(1500); await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(open)}))?.scrollIntoView({block:"start"})`); }
    // Then one more tap, by selector (a card inside the opened dialog).
    for (const sel of [then ?? []].flat()) {
      // "touch:<expr>": real finger input through Chrome (the phone's own scroll and cancel rules run, unlike
      // synthetic events; Codex 2027-01-02). <expr> gives [{ t: "start" | "move" | "end", x, y, wait }].
      // "view:<w>:<h>": the phone turned (the window changes, the device screen stays the phone's; live test 2027-01-02).
      if (sel.startsWith("view:")) {
        const [vw, vh] = sel.slice(5).replace("{W}", String(W)).replace("{H}", String(H)).split(":").map(Number);
        // A computer window resized: the same zoom, no phone emulation (Codex).
        if (DESKTOP) await send("Emulation.setDeviceMetricsOverride", { width: vw, height: vh, deviceScaleFactor: DZ, mobile: false });
        else await send("Emulation.setDeviceMetricsOverride", { width: vw, height: vh, deviceScaleFactor: 2, mobile: true, screenWidth: W, screenHeight: H, screenOrientation: vw > vh ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });
        await sleep(1200);
        continue;
      }
      if (sel.startsWith("touch:")) {
        const steps = (await ev(sel.slice(6))) ?? [];
        if (!steps.length) console.log(`phone: ${name} MISSING touch target: ${sel.slice(6, 86)}`);
        for (const st of steps) {
          const type = { start: "touchStart", move: "touchMove", end: "touchEnd" }[st.t];
          await send("Input.dispatchTouchEvent", { type, touchPoints: st.t === "end" ? [] : [{ x: st.x, y: st.y, id: 1 }] });
          await sleep(st.wait ?? 16);
        }
        await sleep(1500);
        continue;
      }
      // "heap:<rounds>:<expr>": a long edit session (founder 2027-01-02: memory check). <expr> is one async round of
      // edits. 10 warm-up rounds, then <rounds> more; memory or page parts that keep growing once garbage is cleared
      // is a leak.
      if (sel.startsWith("heap:")) {
        const [, n, ...rest] = sel.split(":"); const round = rest.join(":");
        await send("HeapProfiler.enable");
        const used = async () => {
          // A clear that failed would measure garbage as a leak or hide one (Codex 2027-01-02).
          for (let i = 0; i < 3; i++) { const g = await send("HeapProfiler.collectGarbage"); if (g.error) say(`phone: ${name} could not clear garbage: ${g.error.message}`); await sleep(300); }
          const h = (await send("Runtime.getHeapUsage")).result, d = (await send("Memory.getDOMCounters")).result;
          return { mb: +(h.usedSize / 1048576).toFixed(1), nodes: d.nodes, listeners: d.jsEventListeners };
        };
        // Each round returns how many of its edits really ran; a round that edits nothing measures nothing (Codex).
        let short = 0; const why = new Set();
        const go = async () => { const r = await ev(`(${round})`); if (r !== "all") { short++; why.add(String(r)); } };
        for (let i = 0; i < 10; i++) await go();
        const a = await used();
        for (let i = 0; i < Number(n); i++) await go();
        if (short) say(`phone: ${name} ${short} round(s) did not make every edit: ${[...why].join(", ")}`);
        const b = await used();
        console.log(`phone: ${name} heap after warm-up ${JSON.stringify(a)}, after ${n} more rounds ${JSON.stringify(b)}`);
        if (b.mb - a.mb > 10) say(`phone: ${name} memory grew ${(b.mb - a.mb).toFixed(1)} MB over ${n} rounds`);
        if (b.nodes - a.nodes > 1500) say(`phone: ${name} page parts grew by ${b.nodes - a.nodes} over ${n} rounds`);
        if (b.listeners - a.listeners > 300) say(`phone: ${name} listeners grew by ${b.listeners - a.listeners} over ${n} rounds`);
        continue;
      }
      let found = false;
      for (let i = 0; i < 40 && !(found = await ev(`Boolean(${sel})`)); i++) await sleep(250);
      // Never a silent wrong picture: say when the thing to tap is not there (Codex 2026-12-21).
      if (!found) console.log(`phone: ${name} MISSING tap target: ${sel.slice(0, 80)}`);
      await ev(`(${sel})?.click()`); await sleep(2500);
    }
    await sleep(1500);
    // What must be true on this page after the taps (a wrong screen is a problem, not just a picture).
    // A page can keep its check's parts in window.__dbg: printed on a miss, so the failing part shows.
    if (expect && !(await ev(`Boolean(${expect})`))) say(`phone: ${name} EXPECTED: ${expect.slice(0, 100)} ${await ev(`JSON.stringify(window.__dbg ?? null)`)}`);
    const wide = await ev(`document.documentElement.scrollWidth - innerWidth`);
    if (wide > 0) say(`phone: ${name} scrolls sideways by ${wide}px`);
    // Anything poking past either side of the screen (a cause of "not lining up"), outside sideways scrollers.
    const out = await ev(`[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return false;let p=e.parentElement;while(p){const s=getComputedStyle(p);if(/(auto|scroll|hidden|clip)/.test(s.overflowX))return false;p=p.parentElement;}return r.right>innerWidth+1||r.left<-1}).slice(0,8).map(e=>e.tagName+'.'+String(e.className).slice(0,60)+' '+Math.round(e.getBoundingClientRect().left)+'..'+Math.round(e.getBoundingClientRect().right))`);
    if (out?.length) say(`phone: ${name} past the edge: ${out.join(' | ')}`);
    // Words cut inside their own box (a button too narrow), not counting boxes meant to cut with "..." or scroll.
    const cut = await ev(`[...document.querySelectorAll('button,a,label,h1,h2,p,span')].filter(e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height||e.closest('.sr-only'))return false;const s=getComputedStyle(e);if(s.textOverflow==='ellipsis'||/(auto|scroll)/.test(s.overflowX))return false;return e.scrollWidth>e.clientWidth+1}).slice(0,8).map(e=>e.tagName+' "'+e.textContent.trim().slice(0,24)+'" '+e.scrollWidth+'>'+e.clientWidth)`);
    // The computer's old editor is full of small buttons until D4 replaces it: on DESKTOP these two are notes, not
    // problems (DESK_STRICT=1 counts them), so the D0 baseline shows what the new editor must fix.
    const soft = DESKTOP && !process.env.DESK_STRICT ? (l) => console.log(l.replace("phone:", "note:")) : say;
    // The page really is the size asked for (the harness used to force 1440 x 900 on every computer run).
    if (DESKTOP) { const [iw, ih, pr] = (await ev(`[innerWidth, innerHeight, devicePixelRatio]`)) ?? []; if (iw !== W || ih !== H || pr !== DZ) say(`phone: ${name} page is ${iw} x ${ih} at ${pr}x, asked ${W} x ${H} at ${DZ}x`); }
    if (cut?.length) soft(`phone: ${name} words cut: ${cut.join(' | ')}`);
    // Too small to tap (Apple: 44 pt): visible buttons and links under 32 px tall or wide (icons in a row included).
    const tiny = await ev(`[...document.querySelectorAll('button,a,[role=button]')].filter(e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height||r.bottom<0||r.top>innerHeight)return false;if(getComputedStyle(e).visibility==='hidden')return false;return r.height<32||r.width<32}).slice(0,8).map(e=>e.tagName+' "'+(e.textContent.trim()||e.getAttribute('aria-label')||'').slice(0,20)+'" '+Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height))`);
    if (tiny?.length) soft(`phone: ${name} small tap targets: ${tiny.join(' | ')}`);
    const screen = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(`phone-${name}.png`, Buffer.from(screen.result.data, "base64"));
    // SCREENS=1: the page one phone screen at a time, as someone scrolls it (phone-<name>-1.png, -2.png, ...).
    if (process.env.SCREENS) {
      const total = await ev(`document.documentElement.scrollHeight`);
      for (let k = 1, y = 0; y < total && k <= 12; k++, y += H - 80) {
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
      await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: true });
    }
    // Undo what the page saved to the test video (a switch to Upload is saved), so later pages start clean.
    for (const sel of [after ?? []].flat()) { await ev(`(${sel})?.click()`); await sleep(1500); }
    console.log(`phone: ${name} done`);
  }
  }
  console.log(`phone: ${problems} problem line(s)`);
} finally {
  clearTimeout(watchdog);
  chrome.kill();
}
process.exit(0);
