/**
 * Marketing header when signed in (founder 2026-12-06): a new account sent to /pricing after Google still saw Log in
 * and Sign up, pressed Sign up 3 times and left. Signed in, the header shows Open app instead.
 */
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{load}=require('./check-module.cjs'),fs=require('fs');
let n=0;const ok=(c,m)=>{if(!c){console.error('FAIL:',m);process.exit(1);}n++;};
const m=load('src/components/header-auth.tsx',{react:React,'react/jsx-runtime':require('react/jsx-runtime'),'@/components/pending-link':{__esModule:true,default:(p)=>React.createElement('a',{href:p.href},p.children)},'next/navigation':{useRouter:()=>({prefetch(){}})}});
ok(m.hasSession('sb-ijkr-auth-token=abc'),'a single auth cookie counts as signed in');
ok(m.hasSession('_ga=1; sb-ijkr-auth-token.0=abc; sb-ijkr-auth-token.1=def'),'a split auth cookie counts as signed in');
ok(!m.hasSession('_ga=1; mavya_ad=1'),'no auth cookie: signed out');
ok(!m.hasSession('sb-ijkr-auth-token='),'an emptied auth cookie (signed out) does not count');
ok(!m.hasSession('xsb-ijkr-auth-token=abc'),'only a real sb- cookie name counts');
const html=renderToStaticMarkup(React.createElement(m.HeaderAuth));
ok(/Log in/.test(html)&&/Sign up/.test(html)&&!/Open app/.test(html),'first paint (server and signed-out): Log in and Sign up');
const src=fs.readFileSync('src/components/header-auth.tsx','utf8');
ok(/if \(!hasSession\(document\.cookie\)\) return;\n\s*queueMicrotask\(\(\) => setSignedIn\(true\)\)/.test(src)&&/href="\/studio"[\s\S]{0,120}Open app/.test(src),'signed in: Open app, read after load');
const chrome=fs.readFileSync('src/components/marketing-chrome.tsx','utf8');
ok(/\{!MAINTENANCE && <HeaderAuth pricing=\{active === "pricing"\} \/>\}/.test(chrome)&&!/href="\?auth=signup"/.test(chrome),'the marketing header uses it (no fixed Sign up left)');
ok(/if \(signedIn && pricing\) return <div className="ml-auto" \/>;/.test(src)&&/Log in/.test(renderToStaticMarkup(React.createElement(m.HeaderAuth,{pricing:true}))),'pricing, signed in: no Open app (the app would send a no-plan account back to pricing; Codex 2026-12-06)');
ok(/if \(!pricing\) router\.prefetch\("\/studio"\);/.test(src)&&src.indexOf('router.prefetch')>src.indexOf('if (!hasSession(document.cookie)) return;'),'signed in only: the app is preloaded so Open app opens at once (founder 2026-12-07)');
if(n!==10){console.error(`header-auth-checks: ${n} of 10`);process.exit(1);}
console.log(`header-auth-checks: ${n} checks pass`);
