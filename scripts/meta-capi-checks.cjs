/**
 * Meta Conversions API (founder 2026-12-06: Meta showed 2 of 6 ad signups). The server sends CompleteRegistration,
 * StartTrial and Subscribe with the Pixel's event ids, hashed email and account id, the ad click id, only where the
 * Pixel may run (mv_px=1) and only when META_CAPI_TOKEN is set.
 */
const fs=require('fs'),crypto=require('crypto'),{load}=require('./check-module.cjs');
let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL:',m);process.exit(1);}n++;};
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const g={Date,JSON,encodeURIComponent,decodeURIComponent,URLSearchParams,Number,Math};
const pixel=load('src/lib/meta-pixel.ts',{},{},g);
const mod=(env)=>load('src/lib/server/meta-capi.ts',{'@/lib/meta-pixel':pixel,'@/lib/first-touch':{},'@/lib/supabase/server':{createSupabaseAdminClient:()=>{throw Error('no db');}}},env,g);
(async()=>{
  const m=mod({});
  const fbclid='IwZXh0bgNhZW0BMABwZG9m_aem_6sfZ7ZN';
  ok(m.fbcFrom('fb.1.1733400000000.abcDEF_123-xyz',null)==='fb.1.1733400000000.abcDEF_123-xyz','Meta\'s own _fbc cookie is used first');
  ok(m.fbcFrom(null,{at:'2026-12-05T18:03:38.000Z',fbclid})===`fb.1.${Date.parse('2026-12-05T18:03:38.000Z')}.${fbclid}`,'else built from the first tagged visit');
  ok(m.fbcFrom(null,{at:'2026-12-05T18:03:38.000Z',fbclid:'a'.repeat(200)})===null,'a capped (maybe cut) fbclid is not used');
  ok(m.fbcFrom('junk',null)===null&&m.fbcFrom(null,null)===null,'no click: none');
  ok(m.clientIp('203.0.113.9, 10.0.0.1')==='203.0.113.9'&&m.clientIp('<script>')===null&&m.clientIp(null)===null,'visitor ip is the first forwarded address');
  const body=await m.capiBody({name:'CompleteRegistration',eventId:'signup-abc',userId:'u-1',email:' Ojo@Gmail.com ',fbc:'fb.1.1.x',fbp:'fb.1.2.y',ip:'1.2.3.4',userAgent:'UA',url:'https://mavya.app/'},1733500000000);
  const ev=body.data[0];
  ok(ev.event_name==='CompleteRegistration'&&ev.event_id==='signup-abc'&&ev.event_time===1733500000&&ev.action_source==='website'&&ev.event_source_url==='https://mavya.app/','event name, Pixel event id, time, source');
  ok(ev.user_data.em[0]===sha('ojo@gmail.com')&&ev.user_data.external_id[0]===sha('u-1')&&!JSON.stringify(body).includes('Ojo')&&!JSON.stringify(body).includes('u-1'),'email and account id only hashed (email trimmed, lower case)');
  ok(ev.user_data.fbc==='fb.1.1.x'&&ev.user_data.fbp==='fb.1.2.y'&&ev.user_data.client_ip_address==='1.2.3.4'&&ev.user_data.client_user_agent==='UA'&&!ev.custom_data,'click id, browser id, ip and agent; no value on a signup');
  const trial=(await m.capiBody({name:'StartTrial',eventId:'checkout-1',userId:'u',url:'u',value:29,currency:'usd'})).data[0];
  ok(trial.custom_data.value===29&&trial.custom_data.currency==='USD','a trial carries its value');
  let calls=[];const fetcher=async(url,opts)=>{calls.push([url,opts]);return new Response('{}',{status:200});};
  const e={name:'CompleteRegistration',eventId:'signup-abc',userId:'u-1',url:'https://mavya.app/',userAgent:'UA'};
  const claimed=new Set();const claim=async(id)=>{if(claimed.has(id))return false;claimed.add(id);return true;};
  ok(await m.sendCapi(e,true,fetcher)===false&&calls.length===0,'no token: nothing sent');
  const on=mod({META_CAPI_TOKEN:'tok en',NEXT_PUBLIC_META_PIXEL_ID:'1149123221381731'});
  ok(await on.sendCapi(e,false,fetcher,claim)===false&&calls.length===0,'Pixel not allowed here (Europe): nothing sent');
  ok(await on.sendCapi(e,true,fetcher,claim)===true&&calls.length===1&&calls[0][0]==='https://graph.facebook.com/v21.0/1149123221381731/events'&&calls[0][1].headers.authorization==='Bearer tok en'&&JSON.parse(calls[0][1].body).data[0].event_id==='signup-abc','allowed: one POST, token in a header, never the URL');
  ok(await on.sendCapi(e,true,fetcher,claim)===false&&calls.length===1,'the same event id is never sent twice (return page opened again)');
  ok(await on.sendCapi({...e,eventId:'signup-x'},true,fetcher)===false&&calls.length===1,'database down: the claim fails and nothing is sent');
  ok(await on.sendCapi({...e,eventId:'signup-y',userAgent:null},true,fetcher,claim)===false&&calls.length===1,'no user agent: not sent (Meta needs it)');
  ok(await on.sendCapi({...e,eventId:'s1'},true,async()=>{throw Error('down');},claim)===false&&await on.sendCapi({...e,eventId:'s2'},true,async()=>new Response('{}',{status:400}),claim)===false,'Meta down or refusing: false, never throws');
  const cont=fs.readFileSync('src/lib/server/after-sign-in.ts','utf8');
  ok(/after\(\(\) => sendCapi\(\{\s*name: "CompleteRegistration", eventId, userId: user\.id/.test(cont)&&/c\.get\(PIXEL_OK_COOKIE\)\?\.value === "1"\)\)/.test(cont)&&/response\.cookies\.set\(SIGNUP_COOKIE, eventId/.test(cont),'signup: sent after the redirect with the Pixel\'s id, only when allowed');
  const ret=fs.readFileSync('src/app/checkout/return/route.ts','utf8');
  ok(/name: kind === "trial" \? "StartTrial" : "Subscribe", eventId/.test(ret)&&/conversionCookie\(\{ kind, eventId, value, currency \}\)/.test(ret)&&/c\.get\(PIXEL_OK_COOKIE\)\?\.value === "1"\)\)/.test(ret),'trial or purchase: same id as the Pixel, only when allowed');
  const px=fs.readFileSync('src/components/meta-pixel.tsx','utf8');
  ok(/document\.cookie = `\$\{PIXEL_OK_COOKIE\}=\$\{allowed \? 1 : 0\}/.test(px)&&/Max-Age=\$\{86400\}/.test(px)&&px.indexOf('PIXEL_OK_COOKIE}=')<px.indexOf('if (!allowed) return;'),'the browser marks Pixel-allowed or not on every page, kept one day');
  ok(!pixel.pixelAllowed('Asia/Nicosia')&&!pixel.pixelAllowed('Asia/Famagusta')&&!pixel.pixelAllowed('Europe/London')&&pixel.pixelAllowed('America/New_York'),'Cyprus counts as Europe');
  if(n!==20){console.error(`meta-capi-checks: ${n} of 20`);process.exit(1);}
  console.log(`meta-capi-checks: ${n} checks pass`);
})().catch(e=>{console.error(e);process.exit(1);});
