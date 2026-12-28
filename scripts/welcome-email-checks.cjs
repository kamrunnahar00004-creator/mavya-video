// Welcome email (founder 2026-11-26; since 2026-12-28 sent when the free trial starts, not at signup): the link to the
// video whose first hook is being made, to finish on a computer. Checks the name, the copy (no em or en dashes, never
// claims the hook is done), escaping, the once-per-account Idempotency-Key, that a failure never throws, and where it
// is sent from. Offline: fetch is a stub.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load, finish } = require('./check-module.cjs');
process.chdir(path.join(__dirname, '..'));

let checks = 0;
const EXPECTED = 22;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.equal(a, b, msg); };
const w = load('src/lib/server/welcome-email.ts');

finish('welcome-email-checks', EXPECTED, () => checks, async () => {
  eq(w.firstName({ full_name: 'Maya Grace' }), 'Maya', 'Google full name: first word');
  eq(w.firstName({ given_name: 'Ana' }), 'Ana', 'given name used');
  eq(w.firstName({}), '', 'no name: empty');
  eq(w.firstName({ name: '<script>' }), '', 'odd name dropped');

  const link = w.welcomeLink('run-1');
  eq(link, 'https://mavya.app/studio/run-1', 'the link opens the video its first hook is being made in');
  const m = w.welcomeEmail('Maya', link);
  ok(m.text.startsWith('Hey Maya,') && w.welcomeEmail('', link).text.startsWith('Hey there,'), 'greets by name, or Hey there');
  ok(m.text.includes(link) && m.html.includes(`href="${link}"`) && m.html.includes('Open my hook'), 'link in text and button');
  ok(m.subject === 'your hook is being made 🎬' && m.text.includes('Your trial is on, and your hook is being made right now.') && /open Mavya on your laptop/.test(m.text), "the founder's copy, with the open-on-a-laptop line");
  ok(m.text.includes('1. Add your app demo (Mavya shows you what to film)') && m.text.includes('2. Export') && m.text.includes('3. Post it') && m.html.includes('<ol'), 'three steps, numbered in text and HTML');
  ok(!/is ready|is done/i.test(m.subject + m.text) && m.text.includes('Farhan\nFounder, Mavya'), 'never claims the hook is made; signed by the founder');
  const n = w.welcomeEmail('Maya', w.welcomeLink(null), false);
  ok(n.subject === 'your trial is on 🎬' && !/being made/i.test(n.subject + n.text + n.html) && n.text.includes('1. Open your video') && n.html.includes('href="https://mavya.app/studio"') && n.html.includes('Open Mavya &rarr;'), 'hook not started (or the cron fallback): never says it is being made; no video: the app');
  ok(!/[\u2013\u2014]/.test(n.subject + n.text + n.html), 'fallback copy: no em or en dashes');
  ok(!/[\u2013\u2014]/.test(m.subject + m.text + m.html), 'no em or en dashes');
  ok(w.welcomeEmail('O\'Neil', link).html.includes('Hey O&#39;Neil,') && w.welcomeEmail('a', 'https://x.co/?a="><b>').html.includes('&#34;&#62;&#60;b&#62;'), 'name and link escaped in HTML');

  const user = { id: 'u1', email: 'maya@example.com', user_metadata: { full_name: 'Maya Grace' } };
  const sent = [];
  const fetcher = async (url, init) => { sent.push({ url, init }); return new Response('{}', { status: 200 }); };
  ok(await w.sendWelcome(user, 'run-1', true, { RESEND_API_KEY: 'k' }, fetcher), 'sent');
  const h = sent[0].init.headers, body = JSON.parse(sent[0].init.body);
  ok(sent[0].url === 'https://api.resend.com/emails' && h['idempotency-key'] === 'trial-welcome/u1' && body.html.includes('https://mavya.app/studio/run-1'), 'one email per account (Idempotency-Key), with their video link');
  ok(body.to[0] === 'maya@example.com' && body.reply_to === 'hello@mavya.app' && /hello@mavya\.app/.test(body.from), 'to the user, from and reply to hello@mavya.app');
  ok(!(await w.sendWelcome(user, 'r', true, {}, fetcher)) && !(await w.sendWelcome({ id: 'u2', email: 'bad' }, 'r', true, { RESEND_API_KEY: 'k' }, fetcher)) && sent.length === 1, 'no key or bad email: nothing sent');
  let tries = 0;
  ok(!(await w.sendWelcome(user, 'r', true, { RESEND_API_KEY: 'k' }, async () => { tries++; throw new Error('down'); }, 1)) && tries === 2, 'Resend unreachable: one retry, then false, never throws');
  tries = 0;
  ok(await w.sendWelcome(user, 'r', true, { RESEND_API_KEY: 'k' }, async () => (++tries === 1 ? new Response('x', { status: 503 }) : new Response('{}', { status: 200 })), 1) && tries === 2, '5xx then ok: sent on the retry');

  // Where it goes from: the trial start, never signup.
  const signIn = fs.readFileSync('src/lib/server/after-sign-in.ts', 'utf8');
  const ret = fs.readFileSync('src/app/checkout/return/route.ts', 'utf8');
  ok(!/sendWelcome/.test(signIn), 'no welcome email at signup (it pulled people out of /start)');
  ok(ret.includes('if (sub && fresh && result !== "duplicate" && sub.status === "trialing") after(() => welcomeTrial(user, started?.runId ?? null, started?.job ?? null));'), 'sent after the redirect, on the first return from a fresh trial checkout; "being made" only when the hook job started');
});
