# Mavya marketing playbook (HARD RULE, founder 2026-12-24)

Based on Greg Isenberg's "How to Become a Marketing Engineer" (2027 edition, 14 slides), read with the founder
on 2026-12-24. We have too little customer data and the ICP is NOT decided yet. So every belief is a hypothesis
until a test proves it. Mavya follows this playbook for all marketing work.

## The loop (never skip a step)
1. **Hypothesis:** write it in log.md BEFORE the test: what we believe, what we expect, the number that decides it,
   how much data we need before we believe it (e.g. "150 viewers", "30 signups", "$60 spent").
2. **Test:** one big change at a time (a new promise, proof, person, format or price, never a button colour).
3. **Result:** write the measured numbers in log.md. Mark each number measured or estimate.
4. **Save:** what worked goes to winning-hooks.md / winning-demo.md / voice.md; what failed goes to failed.md with why.
5. **Do better:** one line in log.md on what to change next.
6. **Upstream:** if customers from one angle leave or never pay, that angle's promise was wrong: score it down.

## What we took from each chapter
- **Ch 1-2, the job:** build a system that finds and keeps customers, then run it. Every part reads from one place
  (this folder + `npm run funnel`). Readers run alone, makers get read before anything goes out, movers (spend, send,
  publish) need the founder's yes.
- **Ch 3, brain and data:** this folder is the brain. Every idea gets an ID that rides in the link, the ad name and
  the signup (utm_source / utm_campaign / utm_content, split in `npm run funnel`). Unknown stays "unknown", never a guess.
- **Ch 4, research:** customers write the best headline. Chain: quote, angle, proof, offer. Score angles
  heard x prove x new (customers.md). No proof = only a claim.
- **Ch 5, one idea every channel:** free tests first, paid only on winners. The landing page repeats the ad's sentence.
- **Ch 6, content:** post what only we can say (our numbers, our mistakes, an opinion that costs us). Hook lab:
  10 first lines per idea, logged by hook; a winner = 3x the median of our last 10 reels; winners become ads.
  Label AI people where the platform asks; never invent a customer.
- **Ch 7, search and AI answers:** be the best answer to a real question; YouTube and Reddit are ~41% of Google AI
  citations. Check what AI tools say about us.
- **Ch 8, website:** one page per angle, headline = customer's words, proof first, one button, top 3 objections.
  A free tool (calculator) gives a number people repeat. With low traffic, show the page to 5 people.
- **Ch 9, ads:** ~5% of ads win, so test many DIFFERENT ideas (new person, reason or format). Organic is our filter
  because $10/day only judges ~5 ideas a month. Ad rules (target $20 per signup): under $60 spent wait; $60 and 0
  signups pause; over $40 per signup pause; 10 signups under $20 add budget. An AI person must not claim a fake result.
- **Ch 10, outbound and partners:** only on a real signal (just launched, asking how to market, hiring a UGC creator).
  Partners = people founders ask (vibe-coding YouTubers, newsletters). Creator posts can run as partnership ads.
- **Ch 11, email and staying:** the first week is the cheapest growth. Email on events: hook ready not exported,
  exported, trial day 2, payment failed, cancelled ("what were you hoping for?").
- **Ch 12, measure:** use three measures and look where they agree: tracked IDs, asking "how did you first hear
  about us?", and turning a channel off. Judge by who pays, not by cheapest signup. Monday memo: keep, change, stop.
- **Ch 13, 90 days:** build one piece, run it 2 weeks, then the next.

## 90-day plan (Jan to Mar 2027)
| Days | Build | Done when |
|---|---|---|
| 1-15 | Brain, IDs, funnel table (mostly done 12-24; ad spend missing) | We can say which idea brought the best signups |
| 16-30 | Weekly research: reviews + comments, quotes into customers.md | A quote we would not have written |
| 31-50 | "No views" angle in 5 channels: IG hook lab, Meta ad, /no-views page, old-leads email, UGC cost calculator | Strangers use the tool |
| 51-70 | Paid with the ad rules above | 2 weeks without a surprise |
| 71-90 | Trial emails + Monday memo | We stop something because the memo said so |

## Open to-dos from the reading (status; * = needs the founder's yes)
- [ ] Voice examples: 5 loved + 5 rejected reels with one line why.
- [ ] Hook lab: 10 first lines for the "no views" angle.
- [ ] New ad H02 when the founder runs it (see log.md), IG bio link with utm_source=ig_summer.
- [ ] * Ask the trial user and non-trial signups one question (who they asked, why no trial).
- [ ] * Email old leads (61 signups since 11-27, no trial) with the new angle.
- [ ] * Landing hero matches the live ad's sentence; /no-views page.
- [ ] * UGC cost calculator (new page, against the no-new-features rule).
- [ ] * Check what AI tools say about Mavya (paid APIs need a yes).
- [ ] * Stripe setting: failed-payment emails on? (ste*** charge failed 12-23).
- [ ] * Trial-period emails (hook ready, day 2, cancel question).
- [ ] * "How did you first hear about us?" box at signup.
- [ ] * Meta token ads_read, so spend lands in the funnel table.
- [ ] AI label on AI-person reels: founder to decide.
- [ ] Hook wait (~90 s): let them edit the demo while the hook makes (later, not top now).
