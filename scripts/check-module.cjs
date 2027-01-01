const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
exports.load=(file,stubs={},env={},globals={})=>{
 const module={exports:{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,{
  module,exports:module.exports,require(id){if(id==='server-only')return {};if(Object.hasOwn(stubs,id))return stubs[id];if(id==='@/lib/server/read-timing')return {readPhase:(_phase,work)=>work(),readResponse:work=>work()};if(id.endsWith('/render/constraints.json'))return require('../render/constraints.json');if(id==='@/lib/render-limits')return exports.load('src/lib/render-limits.ts');if(id==='@/lib/short-hook')return exports.load('src/lib/short-hook.ts');if(id==='@/lib/face-crop')return exports.load('src/lib/face-crop.ts');if(id==='@/lib/edit-version')return exports.load('src/lib/edit-version.ts');if(id==='@/lib/my-files')return exports.load('src/lib/my-files.ts');if(id==='@/lib/layers')return exports.load('src/lib/layers.ts');if(id==='@/lib/server/paid-guard')return exports.load('src/lib/server/paid-guard.ts',{},env);if(id==='@/lib/server/onboarding')return {hookUsable:async()=>true,HOOK_GONE:'That hook is gone. Pick another one.',readPicks:async()=>null,encodePicks:p=>JSON.stringify(p),decodePicks:()=>null,startOnboardingHook:async()=>null,continueOnboarding:async()=>{}};if(id==='@/lib/checkout-client')return exports.load('src/lib/checkout-client.ts',{},env,globals);if(id==='@/lib/site-name')return exports.load('src/lib/site-name.ts');if(id==='@/lib/library-hooks')return exports.load('src/lib/library-hooks.ts');if(id==='@/lib/apps')return exports.load('src/lib/apps.ts');throw Error(`Unstubbed import: ${id}`);},
  Buffer,Response,Request,URL,AbortSignal,TextEncoder,crypto:globalThis.crypto,process:{env,cwd:()=>process.cwd()},setTimeout,clearTimeout,queueMicrotask,console:{error(){}},...globals
 },{filename:file});return module.exports;
};
/**
 * Ends an async check file safely (Codex 2026-11-07: a never-settling promise let Node exit 0 with no checks run).
 * Fails unless `work` settles within `ms` and exactly `expected` checks ran; `count()` reads the file's counter.
 */
exports.finish=(name,expected,count,work,ms=60000)=>{
 let done=false;
 process.exitCode=1;
 const watchdog=setTimeout(()=>{console.error(`${name}: did not finish within ${ms} ms (${count()} of ${expected} checks ran)`);process.exit(1);},ms);
 process.on('exit',()=>{if(!done){console.error(`${name}: exited before finishing (${count()} of ${expected} checks ran)`);process.exitCode=1;}});
 Promise.resolve().then(work).then(()=>{
  clearTimeout(watchdog);
  if(count()!==expected){console.error(`${name}: ${count()} checks ran, expected ${expected}`);process.exit(1);}
  done=true;process.exitCode=0;console.log(`${name}: ${count()} checks pass`);
 },(e)=>{clearTimeout(watchdog);console.error(e);process.exit(1);});
};
/** /auth/continue with its shared afterSignIn (src/lib/server/after-sign-in.ts) loaded from the same stubs. */
exports.loadContinue=(stubs={},env={},globals={})=>{
 const lib=exports.load('src/lib/server/after-sign-in.ts',stubs,env,globals);
 return exports.load('src/app/auth/continue/route.ts',{...stubs,'@/lib/server/after-sign-in':lib},env,globals);
};
