# What makes a winning hook (library analysis, 2026-12-24)

Source: 358 curated Instagram hook + demo reels in the Mavya library (views, followers, hook text, hook length).
All 358 are already winners (median 141k views), so these compare winners with winners. Correlation only, not proof.
Re-run when the library grows: data is in Supabase table `library` (views, followers, recipe.onScreenText, hookEnd).

## Hook types ranked (median views; all-library median = 141k)
| Hook type | Example from library | n | Median views |
|---|---|---|---|
| Judgment words (nuts, insane, genius, am i wrong) | "My sister is actually nuts why is this her wedding invitation 😭😭" (5.0M) | 10 | 554k |
| A real person + drama (sister, bestie, IT guy, recruiter, agency) | "im so dead look what my sister just sent out to the WHOLE family 😭💀" (3.6M) | 48 | 234k |
| Years of pain + "NOW I find this??!" | "Been living paycheck to paycheck for 3 yrs and NOW i find this??!" (5.6M, 6,793x followers) | 32 | 227k |
| "THIS" in caps (product never named) | "nerdy guy at work asked for my email and then he sent me THIS" (1.6M) | 22 | 228k |
| "A + AI = 💰" formula | "faceless youtube + AI = 💰💰💰💰 look at the VIEWS!!" (1.3M) | 22 | 203k |
| 😭 or 💀 emoji in the hook | | 80 | 198k (vs 134k without) |
| Question mark | | 49 | 156k |
| "X ❌ Y ✅" | "Part Time job ❌ Coloring Book ✅" | 32 | 130k |
| POV | | 69 | 129k |
| Names "this app / website / AI" in the hook | | 9 | 79k (worst) |

"Years of pain + NOW I find this" is the best type relative to account size: median 178x the account's followers.
It works for tiny accounts, which fits us.

## Shape
- Hook length 3-4 s does best (218k median). Under 3 s is clearly worse (122-128k).
- 10-15 words of hook text does best (182k). 6-10 words is lower (126k).
- Spoken hooks are not better than text + music (153k vs 138k, and much worse relative to followers).
- Top 40 reels: median hook 3.2 s.

## Rules we take from it
1. Make the hook about a person or a pain, never about the app. Say "THIS", not "this app".
2. Add a judgment or drama word and end on 😭 / 💀 / ??!.
3. Hold the hook 3-4 s, about 10-15 words.
4. Best fit for us: "[time] paying UGC creators and NOW I find this??!" and person drama ("i fired my UGC girlie, am i wrong??").
   Our "Spent $5k on UGC creators for my app and NOW i find this??!" (12-21) was the right hook type; its 1 s shots hurt it.

Rules 1-4 are suggestions until the founder approves them for src/lib/script-rules.ts.
