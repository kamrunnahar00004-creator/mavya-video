// Signup popup (founder 2026-12-01): email + password first, Google below in every browser (no jump to Safari before
// Google), "Did you mean" for email typos, and a short note when Google refused an in-app browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load } = require('./check-module.cjs');
let checks = 0;
const ok = (v, m) => { assert.ok(v, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };

const { suggestEmail } = load('src/lib/email-typo.ts');
// Typos on the big mail domains are caught.
eq(suggestEmail('sam@gmial.com'), 'sam@gmail.com', 'gmial.com: gmail.com');
eq(suggestEmail('sam@gmail.con'), 'sam@gmail.com', 'gmail.con: gmail.com');
eq(suggestEmail('sam@gmail.co'), 'sam@gmail.com', 'gmail.co: gmail.com');
eq(suggestEmail('sam@gmail'), 'sam@gmail.com', 'gmail with no ending: gmail.com');
eq(suggestEmail('Sam.Lee@GMAIL.CMO'), 'Sam.Lee@gmail.com', 'cmo: gmail.com, the name part kept exactly as typed');
eq(suggestEmail('sam@hotmial.com'), 'sam@hotmail.com', 'hotmial.com: hotmail.com');
eq(suggestEmail('sam@yaho.com'), 'sam@yahoo.com', 'yaho.com: yahoo.com');
eq(suggestEmail('sam@outlok.com'), 'sam@outlook.com', 'outlok.com: outlook.com');
eq(suggestEmail('sam@icloud.co'), 'sam@icloud.com', 'icloud.co: icloud.com');
eq(suggestEmail(' sam@gnail.com '), 'sam@gmail.com', 'spaces trimmed, gnail.com: gmail.com');
// Correct, real or unfinished addresses are left alone.
eq(suggestEmail('sam@gmail.com'), null, 'correct gmail: nothing');
eq(suggestEmail('sam@yahoo.co.uk'), null, 'real country domain yahoo.co.uk: nothing');
eq(suggestEmail('sam@hotmail.fr'), null, 'real country domain hotmail.fr: nothing');
eq(suggestEmail('sam@acme.com'), null, 'a company domain: nothing');
eq(suggestEmail('sam@a.com'), null, 'a short unknown domain is never turned into aol.com');
eq(suggestEmail('sam@mavya.app'), null, 'mavya.app: nothing');
eq(suggestEmail('sam@email.com'), null, 'email.com is a real mail domain: nothing (Codex)');
eq(suggestEmail('sam@emial.com'), 'sam@email.com', 'emial.com: email.com');
eq(suggestEmail('sam@'), null, 'unfinished address: nothing');
eq(suggestEmail('sam'), null, 'no @ yet: nothing');
eq(suggestEmail(''), null, 'empty: nothing');

const modal = fs.readFileSync('src/components/auth-modal.tsx', 'utf8');
ok(!/Confirm password/.test(modal) && !/setConfirm|password !== confirm/.test(modal), 'no Confirm password field (the eye button checks typos)');
ok(!/Name \(optional\)/.test(modal) && !/full_name/.test(modal), 'no Name field');
ok(/supabase\.auth\.signUp\(\{ email: email\.trim\(\), password \}\)/.test(modal), 'signup sends only email and password, signed in at once');
ok(/\{isSignup \? "Create account" : "Log in"\}/.test(modal) && !modal.includes('"Start free trial"'), 'the signup button says Create account (the trial starts on the card screen, founder 2026-12-29)');
const form = modal.indexOf('<form data-clarity-mask="true" onSubmit={handleSubmit} className="mt-6');
const google = modal.indexOf('onClick={() => void handleGoogle()}');
ok(form > 0 && google > form, 'email and password come first, Google below');
ok(/suggestEmail\(email\)/.test(modal) && /onClick=\{\(\) => \{ setEmail\(suggestion\); emailRef\.current\?\.focus\(\); \}\}/.test(modal) && /Did you mean/.test(modal) && /isSignup && suggestion &&/.test(modal), 'signup shows Did you mean, one tap fixes the email and keeps typing there');
ok(/<\/Field>\s*\{isSignup && suggestion &&/.test(modal), 'the Did you mean button sits outside the email label (one control per label)');
ok(/text-\[16px\]/.test(modal) && !/const inputClass = [^\n]*text-\[15px\]/.test(modal), 'inputs are 16px, so iPhone never zooms in on tap');
ok(/inputMode="email"/.test(modal) && /autoCapitalize="none"/.test(modal) && /autoCorrect="off"/.test(modal), 'the phone keyboard does not capitalise or autocorrect the email');
ok(!/if \(env\) return googleInBrowser\(env\);/.test(modal), 'Google starts right here in every browser, no jump to Safari first');
ok(/if \(env\) try \{ sessionStorage\.setItem\(GOOGLE_TRY, JSON\.stringify\(\{ at: Date\.now\(\), app: env\.app\.toLowerCase\(\) \}\)\); \} catch \{\}/.test(modal), 'an in-app Google start is remembered with its app, only just before leaving for Google');
ok(/GOOGLE_TRY_MS = 5 \* 60_000/.test(modal) && /sessionStorage\.removeItem\(GOOGLE_TRY\)/.test(modal), 'the record lasts 5 minutes and is used once');
ok(/const back = \(e: PageTransitionEvent\) => \{ if \(e\.persisted\) void cameBack\(\); \};/.test(modal), 'Back from a refused Google (page restored): checked');
ok(/const user = app \? await sessionState\(\) : false;/.test(modal) && /if \(user\) return window\.location\.assign\(/.test(modal), 'signed in after all (Google worked): never the note, straight on (Codex)');
ok(/error\.name === "AuthSessionMissingError" \? false : null/.test(modal) && /const failed = sure \? googleTried\(\) : null;/.test(modal) && /setSure\(state === false\)/.test(modal), 'a failed session check (no network) is unknown, never a Google failure (Codex)');
ok(/if \(!document\.hidden && leftForGoogle\.current\) \{ leftForGoogle\.current = false; void cameBack\(\); \}/.test(modal) && /leftForGoogle\.current = Boolean\(env\);/.test(modal), 'Google closed in the app\'s own sheet (page never left): checked when it shows again (Codex)');
ok(/sessionStorage\.removeItem\(GOOGLE_TRY\); \} catch \{\} \/\/ signed in/.test(modal), 'a signed-in visitor\'s record is cleared, so no note later');
ok(/const failed = sure \? googleTried\(\) : null;/.test(modal), 'Back from a refused Google (page reloaded): the note shows');
ok(/Google didn&apos;t work here\.<\/b> Use your email below, or/.test(modal) && /open Mavya in \{inApp\.os === "android" \? "Chrome" : "Safari"\}/.test(modal) && /to use Google\./.test(modal), 'the note: use email, or open Mavya in Safari / Chrome');
ok(/googleFailed && inApp && !jumpFailed &&/.test(modal) && /setJumpFailed\(false\);\s*setGoogleFailed\(true\);/.test(modal), 'the note hides once the menu tip shows (never two notes); a new refusal brings the note back');
ok(/if \(left \|\| document\.hidden\) return;/.test(modal) && /document\.removeEventListener\("visibilitychange", hide\);/.test(modal), 'the jump worked (page hid): no "blocked" tip afterwards (Codex)');
ok(/setJumpFailed\(false\);\s*stopJump\.current\(\); \/\/ a pending jump/.test(modal), 'a Google retry cancels a pending jump (no tip or google=1 coming back)');
ok(/if \(checking\) return;/.test(modal) && /finally \{ checking = false; \}/.test(modal), 'Back fires several events: one check at a time');
ok(/catch \{ return null; \}/.test(modal) && /if \(!app \|\| user === null\) return;/.test(modal), 'session check failed: no note, buttons usable again');
ok(/window\.addEventListener\("focus", seen\)/.test(modal) && /window\.removeEventListener\("focus", seen\)/.test(modal), 'an app sheet closing without hiding the page: focus triggers the check');
ok(/disabled=\{loading\} onClick=\{\(\) => \{ track\("google_open_browser"\)/.test(modal), 'open in Safari is off while a signup is running');
ok(/setGoogleFailed\(false\);\s*setJumpFailed\(false\);/.test(modal), 'trying Google again clears both notes');
ok(/track\(auto \? "google_auto_browser" : env \? `google_tap_\$\{env\.app\.toLowerCase\(\)\}` : "google_tap_browser"\)/.test(modal) && /track\(`google_failed_\$\{app\}`\)/.test(modal) && /track\("google_open_browser"\)/.test(modal) && /void handleGoogle\(true\)/.test(modal), 'Clarity counts Google taps per app, failures per app, Safari opens; the auto start is counted apart');
ok(/\(stub\.q \?\?= \[\]\)\.push\(a\)/.test(modal) && /w\.clarity\("event", name\);\s*\} catch \{\}/.test(modal), 'tracking never throws; before Clarity loads, events wait in its queue');
ok(!/[—–]/.test(modal + fs.readFileSync('src/lib/email-typo.ts', 'utf8')), 'no em or en dashes');

// Founder 2026-12-13: /start's own fresh 401 (signedOutNow, 5 minutes) shows the popup at once; the real check still runs.
ok(/const known = Date\.now\(\) - knownOut < 5 \* 60_000;\s*queueMicrotask\(\(\) => \{ if \(active\) \{ setSignedOut\(known\); setSure\(false\); \} \}\);\s*void Promise\.resolve\(\)\.then\(sessionState\)/.test(modal), 'a reopened popup always runs a fresh session check (no stale answer); /start shows it at once meanwhile, and sure comes only from the real check');
// Founder 2026-12-29: Google first, email form below the "or"; phones do not focus the email box (keyboard would cover Google).
ok(modal.indexOf('Continue with Google') < modal.indexOf('<Field label="Password">') && modal.indexOf('>or</span>') < modal.indexOf('<Field label="Password">') && modal.indexOf('Continue with Google') < modal.indexOf('>or</span>') && /Use your email below/.test(modal) && !/email above/.test(modal) && /window\.matchMedia\("\(pointer: fine\)"\)\.matches\) emailRef\.current\?\.focus\(\);\s*else googleRef\.current\?\.focus/.test(modal), 'sign-up popup: Google on top, email below the or, no keyboard pop-up on phones');
ok(/border-\[#8e918f\] bg-\[#131314\][^"]*text-white/.test(modal) && /rounded-lg border border-\[#848f9e\] bg-panel px-5 py-3[^"]*text-text/.test(modal), 'Google is the one solid (dark) button, the email button is the quiet outlined one (founder 2026-12-29)');
// Founder 2026-12-30: from /start the popup says their hook is saved, not "make your first hook" (they already picked it).
{
  const { pendingNext, pendingStep } = load('src/lib/start-pending.ts');
  eq(pendingStep(pendingNext({ step: 'generate', site: '', hook: 'h1', face: 'olivia', n: 'x' })), 'generate', 'popup from Generate hook: generate');
  eq(pendingStep(pendingNext({ step: 'face', site: '', hook: 'h1', face: null, n: 'x' })), 'face', 'popup from Use your own photo: face');
  eq(pendingStep('/library'), null, 'popup from elsewhere: no /start wording');
  eq(pendingStep('/start'), null, '/start with no picks: no /start wording');
  eq(pendingStep('/studio?picks=%7B%22step%22%3A%22generate%22%7D'), null, 'picks on another page: ignored');
  eq(pendingStep('/start?picks=not-json'), null, 'broken picks: no crash, no /start wording');
  ok(/const fromStart = isSignup \? pendingStep\(next\) : null;/.test(modal), 'only the sign-up popup uses the /start wording');
  ok(modal.includes('{fromStart ? "Save your hook" : isSignup ? "Create your account"') && modal.includes('"Your viral hook and face are picked. Sign in so we can make it."') && modal.includes('"Your viral hook is picked. Sign in to add your photo."') && modal.includes('"Make your first hook + demo video."'), 'from /start: Save your hook; landing Sign up keeps its own line');
  ok(!/[\u2013\u2014]/.test(modal.slice(modal.indexOf('Save your hook') - 200, modal.indexOf('Save your hook') + 600)), 'no dashes in the new words');
}
assert.equal(checks, 63);
console.log(`signup-popup-checks: ${checks} checks pass`);
