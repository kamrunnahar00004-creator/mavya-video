/**
 * Pricing copy (founder 2026-12-02): short plan lines and features, the compare table saying the same thing as the
 * cards, and each team perk only in the plans that include it. Renders the real /pricing page.
 */
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{load}=require('./check-module.cjs');
let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL:',m);process.exit(1);}n++;};
const icon=(p)=>React.createElement('svg',{'data-icon':'1',className:p.className});
const plans=load('src/lib/plans.ts');
const byId=(id)=>plans.planById(id);
ok(byId('starter').line==='Viral reels, remade for your app','Starter line');
ok(byId('pro').line==='3x hooks + weekly expert review','Pro line');
ok(byId('studio').line==='Your own short-form expert','Studio line');
ok(JSON.stringify(byId('starter').features)===JSON.stringify(['20 AI hooks a month','Library of hooks that already went viral','Unlimited scripts from any viral reel','AI characters or your own face','Add your app demo, text and music','Content calendar with captions','Unlimited edits and exports']),'Starter features');
ok(JSON.stringify(byId('pro').features)===JSON.stringify(['60 AI hooks a month','Weekly review of your videos','Hook picks for your app every week','Your hooks made first']),'Pro features');
ok(JSON.stringify(byId('studio').features)===JSON.stringify(['150 AI hooks a month','Your own social media consultant','Strategy for your app, built with you','1:1 guidance when you need it','Priority support']),'Studio features');
for(const p of plans.PLANS) ok(p.features[0]===`${p.hooks} AI hooks a month`,`${p.id}: first feature matches the hook limit`);
for(const p of plans.PLANS) ok(p.features.every((f)=>!/[–—]/.test(f))&&!/[–—]/.test(p.line),`${p.id}: no em or en dashes`);
ok(plans.PLANS.map((p)=>[p.price,p.yearly].join('/')).join(' ')==='29/290 59/590 99/990','prices unchanged');

const m=load('src/components/pricing-page.tsx',{react:React,'react/jsx-runtime':require('react/jsx-runtime'),'@/components/pending-link':{__esModule:true,default:(p)=>React.createElement('a',{href:p.href},p.children)},'lucide-react':new Proxy({},{get:()=>icon}),'@/components/contact-dialog':{ContactDialog:()=>null},'@/lib/plans':plans,'@/components/marketing-chrome':{MarketingFooter:()=>null,MarketingHeader:()=>null,MavyaMark:()=>null}},{},{fetch:async()=>new Response('{}')});
const page=renderToStaticMarkup(React.createElement(m.PricingPage));
const rows=Object.fromEntries([...page.matchAll(/<tr class="border-t border-line">(.*?)<\/tr>/g)].map((r)=>{const label=(r[1].match(/<th[^>]*>(.*?)<\/th>/)||[])[1]||'';const cells=[...r[1].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c)=>c[1]);return [label,cells];}));
const has=(label)=>{ok(label in rows,`compare row: ${label}`);return rows[label];};
for(const old of ['Shot-by-shot scripts for your app','Priority generation','Weekly review and feedback']) ok(!(old in rows),`old row gone: ${old}`);
ok(has('Scripts from any viral reel').every((c)=>c==='Unlimited'),'scripts: unlimited on every plan');
for(const l of ['Viral hook library','Add your app demo','Content calendar with captions','Trending songs']) has(l);
has('Your hooks made first');has('Weekly review of your videos');has('Weekly hook picks for your app');has('Your own social media consultant');has('1:1 guidance');has('Priority support');
const src=require('node:fs').readFileSync('src/components/pricing-page.tsx','utf8');
const cells=(label)=>{const r=new RegExp(`label: "${label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}", cells: \\[([^\\]]*)\\]`).exec(src);ok(r,`source row: ${label}`);return r[1].split(',').slice(0,3).map((x)=>x.trim());};
for(const l of ['Viral hook library','Add your app demo','Content calendar with captions','Trending songs']) ok(cells(l).join()==='true,true,true',`${l}: all three plans`);
for(const l of ['Your hooks made first','Weekly review of your videos','Weekly hook picks for your app']) ok(cells(l).join()==='false,true,true',`${l}: Pro and Studio`);
for(const l of ['Your own social media consultant','1:1 guidance','Priority support']) ok(cells(l).join()==='false,false,true',`${l}: Studio only`);
ok(page.includes('3x hooks + weekly expert review')&&page.includes('Library of hooks that already went viral'),'cards render the new copy');
console.log(`pricing-copy-checks: ${n} checks pass`);
