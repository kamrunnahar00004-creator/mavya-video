/**
 * Step 1 without a link (founder 2026-12-07): the optional box (own words, screenshots, screen recordings) shows from
 * the start, under the link field, so a seller can describe the app instead of pasting a link. A description alone
 * completes step 1, and the hook text and script work from it.
 */
const React = require("react"), { renderToStaticMarkup } = require("react-dom/server"), { load } = require("./check-module.cjs");
const fs = require("node:fs");
let n = 0;
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } n++; };

// A description alone completes step 1; nothing typed (or only spaces) does not.
const path = require("node:path"), Module = require("node:module"), ts = require("typescript");
const root = path.resolve(__dirname, "..");
require.extensions[".ts"] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
const plain = Module._load;
Module._load = function (id, parent, main) {
  if (id === "server-only") return {};
  if (id.startsWith("@/")) id = path.join(root, "src", id.slice(2)) + ".ts";
  return plain.call(this, id, parent, main);
};
const { runSteps } = require(path.join(root, "src/lib/edit.ts"));
Module._load = plain;
const base = { hook: {}, demo: { clips: [] }, texts: [] };
ok(runSteps({ ...base, productNotes: "Budget tracker for students" })[0] === true, "description alone: step 1 done");
ok(runSteps({ ...base, productNotes: "   " })[0] === false, "blank description: step 1 not done");
ok(runSteps({ ...base, product: { brief: { name: "x" } } })[0] === true, "website read: step 1 done (as before)");
ok(runSteps({ ...base })[0] === false, "nothing: step 1 not done");

// The box renders from the start, under the link field.
const icon = () => React.createElement("svg");
const m = load("src/components/product-step.tsx", { react: React, "react/jsx-runtime": require("react/jsx-runtime"), "lucide-react": new Proxy({}, { get: () => icon }) });
const props = { product: null, reading: false, error: null, onAnalyze() {}, onAddFiles: async () => {}, onRemoveFile() {}, onSend() {}, onSave() {} };
const start = renderToStaticMarkup(React.createElement(m.ProductStep, props));
ok(start.includes('id="product-url"'), "start: link field");
ok(start.includes("Describe your app"), "start: the box is labelled Describe your app (founder 2026-12-07)");
ok(start.includes('aria-label="About your product (optional)"'), "start: description box");
ok(start.includes('aria-label="Add a screenshot or a screen recording"'), "start: screenshot / recording button");
ok(start.indexOf('id="product-url"') < start.indexOf("About your product"), "start: box under the link field");
const read = renderToStaticMarkup(React.createElement(m.ProductStep, { ...props, product: { url: "x.com", at: "", brief: { name: "Budgetly", oneLiner: "Track spending" } } }));
ok(read.includes("Budgetly") && read.includes('aria-label="About your product (optional)"') && !read.includes('id="product-url"'), "after Analyze: website card and the same box (as before)");
ok((read.match(/About your product \(optional\)/g) || []).length === 1, "after Analyze: one box only");

// The rest of the app accepts a description in place of the website.
const hookText = fs.readFileSync("src/app/api/runs/[id]/hook-text/route.ts", "utf8");
ok(/const brief = run\.product\?\.brief \?\? \(typed \?/.test(hookText), "hook text: works from a description");
const rv = fs.readFileSync("src/components/run-view.tsx", "utf8");
ok(/if \(!cur\.product\?\.brief && !cur\.productNotes\?\.trim\(\)\) return setToast/.test(rv), "new hook text: a description is enough");
ok(/onRegenerateText=\{run\.product\?\.brief \|\| run\.productNotes\?\.trim\(\) \? regenerateHookText : undefined\}/.test(rv), "new hook text button: shown with a description");
ok(/\|\| \(!run\.product\?\.brief && !productReading && Boolean\(run\.productNotes\?\.trim\(\)\) && productOk !== run\.id && !appStepPassed\(run\.id\)\)/.test(rv), "typing a description keeps step 1 open until Send or another tab");
const lp = fs.readFileSync("src/lib/server/list-pages.ts", "utf8");
ok(/productNotes: run\.productNotes\?\.trim\(\) \? "yes" : undefined/.test(lp), "videos list: a described app counts as step 1 done");

// Codex 2026-12-07 follow-ups.
const ps = fs.readFileSync("src/components/product-step.tsx", "utf8");
ok(/const canSend = dirty && !writing && !reading && Boolean\(product\?\.brief \|\| text\.trim\(\)\);/.test(ps), "Send needs words when there is no website (a screenshot alone cannot write a script)");
ok(/e\.ctrlKey\) && canSend\)/.test(ps) && /disabled=\{!canSend\} aria-label="Send"/.test(ps), "Ctrl/Cmd+Enter and the Send button follow the same rule");
ok(/if \(job\?\.error && !run\.productNotes\?\.trim\(\)\) stepDone\[0\] = false;/.test(rv), "a failed link read keeps step 1 done when the app is described");
ok(/requestScript\(notes\);/.test(rv) && /\(notes \?\? run\.productNotes\)\?\.trim\(\)/.test(rv), "Send rewrites the script with the description just sent");
const pw = fs.readFileSync("src/components/phone-wizard.tsx", "utf8");
ok(/sent=\{productSent\}/.test(rv) && /if \(moved === 1\) setMoved\(null\);/.test(pw), "phones: Send moves on, also after Back");
console.log(`product-notes-start-checks: ${n} checks pass`);
