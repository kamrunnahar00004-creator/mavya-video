#!/usr/bin/env bash
# Phone pictures of the real app (iPhone size, touch, mobile Safari user agent): a credential-free local copy of the
# app with a seeded video, opened in real Chrome. Writes phone-<name>.png to %TEMP%\mavya-phone (founder 2026-12-01:
# the phone version must be checked on a phone-sized screen, not guessed). Usage: bash scripts/browser/phone.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
. "$ROOT/scripts/browser/lib.sh"
SERVER=""
WORK="$(mktemp -d)"
trap cleanup EXIT
PORT=${PORT:-3213}
WIN_TMP="$(wslpath "$(cmd.exe /c 'echo %TEMP%' 2>/dev/null | tr -d '\r')")/mavya-phone"
if ! port_free $PORT; then echo "phone: port $PORT is in use; stop what runs there first"; exit 1; fi
cd "$ROOT" && git ls-files -co --exclude-standard | grep -v '^\.env' | grep -v '^\.data/' | tar -cf - -T - | tar -xf - -C "$WORK"
ln -s "$ROOT/node_modules" "$WORK/node_modules"
sed -i 's|  turbopack: {|  turbopack: {\n    root: "/",|' "$WORK/next.config.ts"
FF="$ROOT/node_modules/ffmpeg-static/ffmpeg"
M="$WORK/.data/media"
mkdir -p "$M"
H=22222222-bbbb-4bbb-8bbb-000000000001
D=22222222-bbbb-4bbb-8bbb-000000000002
# The generated hook: a still from the landing page as a 6 s vertical video; a demo clip.
# HOOK_MP4=<file>: a real hook video instead (the screenshot reels, 2027-01-02).
if [ -n "${HOOK_MP4:-}" ]; then cp "$HOOK_MP4" "$M/$H.mp4"; else
"$FF" -v error -y -loop 1 -i "$ROOT/public/landing/lib-DWp_8nwCPSF.jpg" -f lavfi -i "anullsrc=r=48000:cl=stereo" -t 6 -vf "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,format=yuv420p" -r 30 -c:v libx264 -c:a aac -shortest "$M/$H.mp4"
fi
"$FF" -v error -y -f lavfi -i "color=0x1E3CDC:s=720x1280:r=30:d=4" -f lavfi -i "anullsrc=r=48000:cl=stereo" -t 4 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest "$M/$D.mp4"
NOW="2026-12-01T10:00:00Z"
BRIEF='{"name":"Budget Buddy","oneLiner":"Track every dollar in 10 seconds a day","audience":"Young adults","problem":"Money disappears","features":["Snap receipts"],"wowMoment":"Receipt to chart","demoFlow":["Home","Snap"]}'
cat > "$WORK/.data/db.json" <<JSON
{"references":[{"id":"ref-ig-1","title":"Been living paycheck to paycheck","platform":"instagram","sourceUrl":"https://www.instagram.com/reel/DZAiMMTP2YQ/","views":5600000,"likes":34700,"comments":126,"author":"maya.builds","mediaId":"","mime":"","createdAt":"2026-11-30T00:00:00Z","analysis":null,"owner":"curated","thumbUrl":"/landing/lib-DZAiMMTP2YQ.jpg","summary":"A shocked reaction to a money app."}],"assets":[{"mediaId":"$D.mp4","name":"demo-1.mov","kind":"video","createdAt":"2026-11-30T00:00:01Z"}],
"runs":[
{"id":"aaaaaaaa-1111-4111-8111-111111111111","title":"Budget app hook","createdAt":"$NOW","updatedAt":"$NOW","sourceRefId":"ref-ig-1",
 "product":{"url":"https://budget.example","brief":$BRIEF,"at":"$NOW"},
 "hook":{"mode":"upload","text":"creators: Am I late or is this new?","clip":null,"avatarIndex":0,"variationIndex":null,"face":{"kind":"character","id":"mei"},"generated":{"src":"/api/media/$H.mp4","seconds":6,"at":"$NOW"}},
 "demo":{"clip":null,"frame":"none","mode":"clips","clips":[]},"texts":[],"project":null},
{"id":"aaaaaaaa-2222-4222-8222-222222222222","title":"Untitled video","createdAt":"2026-11-28T10:00:00Z","updatedAt":"2026-11-28T10:00:00Z","sourceRefId":null,
 "hook":{"mode":"upload","text":"","clip":null,"avatarIndex":null,"variationIndex":null},
 "demo":{"clip":null,"frame":"none","mode":"clips","clips":[]},"texts":[],"project":null},
{"id":"aaaaaaaa-3333-4333-8333-333333333333","title":"Habit app hook","createdAt":"2026-11-29T10:00:00Z","updatedAt":"2026-11-29T10:00:00Z","sourceRefId":"ref-ig-1",
 "product":{"url":"https://budget.example","brief":$BRIEF,"at":"$NOW"},
 "hook":{"mode":"upload","text":"","clip":null,"avatarIndex":null,"variationIndex":null,"source":"library"},
 "demo":{"clip":null,"frame":"none","mode":"clips","clips":[]},"texts":[],"project":null},
{"id":"aaaaaaaa-4444-4444-8444-444444444444","title":"Budget app reel","createdAt":"$NOW","updatedAt":"$NOW","sourceRefId":"ref-ig-1",
 "product":{"url":"https://budget.example","brief":$BRIEF,"at":"$NOW"},
 "hook":{"mode":"upload","text":"creators: Am I late or is this new?","clip":null,"avatarIndex":0,"variationIndex":null,"face":{"kind":"character","id":"mei"},"generated":{"src":"/api/media/$H.mp4","seconds":6,"at":"$NOW"}},
 "demo":{"clip":null,"frame":"none","mode":"clips","clips":[
  {"id":"c1","label":"Show the problem","camera":"Over your shoulder, screen fills the frame","steps":["Open the old, messy way"],"text":"doing this by hand again","target":2,"mediaId":"$H.mp4","seconds":6,"start":0,"end":2},
  {"id":"c2","label":"Open your product","camera":"Same angle, phone steady","text":"then I found this","target":1.5,"mediaId":"$H.mp4","seconds":6,"start":1,"end":3},
  {"id":"c3","label":"The magic moment","camera":"Closer, button in frame","steps":["Click the main button","Film until the result shows"],"text":"one click...","target":3},
  {"id":"c4","label":"The result","camera":"Slow push in","text":"how is this free","target":2}]},
 "texts":[{"id":"t1","text":"creators: Am I late or is this new?","start":0,"end":6,"x":50,"y":20,"size":6,"font":"Inter","color":"#ffffff","style":"outline"},{"id":"t2","text":"doing this by hand again","start":6,"end":8,"x":50,"y":70,"size":6,"font":"Inter","color":"#ffffff","style":"outline"}],"project":null}]}
JSON
# More library reels, one of each app kind, so the hook step shows real chips and a full grid (phone plan Phase 4).
python3 - "$WORK/.data/db.json" <<'PY'
import json, sys
p = sys.argv[1]; d = json.load(open(p))
kinds = ["then demos **Vizard** to turn a podcast into clips", "then demos a wedding RSVP website built with **Replit**",
  "then demos **Spyglass** for competitor ad research", "then logs an expense into **TapSheet**, a budgeting tracker",
  "then demos **Mise** to make a weekly meal plan", "then lines up a photo with a pose guide in **Perpic**",
  "then demos **Arcads** to make UGC videos with avatars", "then demos **Lovable** to build an app from one prompt",
  "then demos **Carousel Studio** to make Instagram carousels for marketing", "then demos **Stanley Studio** turning raw footage into an edited vlog",
  "then demos **Mise** to build a grocery list and recipes", "then demonstrates a platform for abandoned patents"]
for i, k in enumerate(kinds):
  d["references"].append({"id": f"ref-seed-{i}", "title": f"Seed reel {i}", "platform": "instagram", "sourceUrl": f"https://www.instagram.com/reel/SEED{i:02d}xx/",
    "views": (i + 1) * 310000, "likes": (i + 1) * 9000, "comments": (i + 1) * 40, "author": f"seed{i}", "mediaId": "", "mime": "",
    "createdAt": f"2026-11-{10 + i}T00:00:00Z", "postedAt": f"2026-10-{10 + i}T00:00:00Z", "analysis": None, "owner": "curated",
    "thumbUrl": "/landing/lib-DZAiMMTP2YQ.jpg", "summary": f"A woman reacts to the camera, {k}."})
json.dump(d, open(p, "w"))
PY
# A copy of the editor video for pages that really upload into it (edit-check): the other pages keep empty shots 3 and
# 4 on every phone of a MATRIX run (the store is seeded once).
python3 - "$WORK/.data/db.json" <<'PY'
import json, sys, copy
p = sys.argv[1]; d = json.load(open(p))
src = next(r for r in d["runs"] if r["id"] == "aaaaaaaa-4444-4444-8444-444444444444")
for n in range(1, 7):
  r = copy.deepcopy(src); r["id"] = f"aaaaaaaa-5555-4555-8555-55555555555{n}"; r["title"] = "Check shots reel"
  d["runs"].append(r)
  # Edit pages that change the reel (batch B): their own copy per phone size, so a size never sees another's edit.
  # Drag trim and hold-drag pages (batches A and F) too: d00<j>, one family per page.
  for fam in ("8888-4888-8888-88888888888", "9999-4999-8999-99999999999", "bbbb-4bbb-8bbb-bbbbbbbbbbb", "cccc-4ccc-8ccc-ccccccccccc", "eeee-4eee-8eee-eeeeeeeeeee", "ffff-4fff-8fff-fffffffffff", *[f"d00{j}-4d00-8d00-d000000000{j}" for j in range(1, 7)]):
    r = copy.deepcopy(src); r["id"] = f"aaaaaaaa-{fam}{n}"; r["title"] = "Edit reel"
    d["runs"].append(r)
json.dump(d, open(p, "w"))
PY
# A reel whose Shot 1 (a wide picture) was cropped and moved on the computer (D0: Fit, Undo, reload), one per size.
python3 - "$WORK/.data/db.json" <<'PY'
import json, sys, copy
p = sys.argv[1]; d = json.load(open(p))
src = next(r for r in d["runs"] if r["id"] == "aaaaaaaa-4444-4444-8444-444444444444")
for n in range(1, 7):
  r = copy.deepcopy(src); r["id"] = f"aaaaaaaa-7a7a-47a7-87a7-7a7a7a7a7a7{n}"; r["title"] = "Cropped reel"
  r["demo"]["clips"][0]["place"] = {"x": 12, "y": 18, "w": 64, "ratio": 1.777778, "crop": [0.1, 0.05, 0.1, 0.2]}
  d["runs"].append(r)
json.dump(d, open(p, "w"))
PY
# A done hook with no product (step 1 skipped) on a reel whose recipe names another product's steps: the editor asks
# "What are you showing?" first (founder 2027-01-02).
python3 - "$WORK/.data/db.json" <<'PY'
import json, sys, copy
p = sys.argv[1]; d = json.load(open(p))
ref = copy.deepcopy(d["references"][0]); ref["id"] = "ref-ig-kind"
ref["recipe"] = {"demo": {"shots": [
  {"label": "Trigger quick shortcut", "hint": "Over-the-shoulder POV at a store display.", "camera": "Over-the-shoulder POV", "steps": ["Tap the back cover"], "text": "triple tap", "seconds": 3, "start": 3, "end": 6},
  {"label": "Input expense details", "steps": ["Type the price"], "seconds": 4, "start": 6, "end": 10},
  {"label": "Live balance update", "steps": ["Film the dashboard"], "seconds": 3, "start": 10, "end": 13}]}}
d["references"].append(ref)
src = next(r for r in d["runs"] if r["id"] == "aaaaaaaa-1111-4111-8111-111111111111")
r = copy.deepcopy(src); r["id"] = "aaaaaaaa-6666-4666-8666-666666666666"; r["title"] = "No product reel"; r["product"] = None; r["sourceRefId"] = "ref-ig-kind"
d["runs"].append(r)
# Its own copy per phone size and page for a MATRIX run (answering the question on one size put shots in for all).
for n in range(1, 7):
  for j, fam in ((0, "6601-4660-8660-66000000000"), (1, "6602-4660-8660-66000000000")):
    c = copy.deepcopy(r); c["id"] = f"aaaaaaaa-{fam}{n}"; d["runs"].append(c)
json.dump(d, open(p, "w"))
PY
# Reels for screenshots into shots (batch E): a done hook, no clips yet, so the editor puts in empty shots.
python3 - "$WORK/.data/db.json" <<'PY'
import json, sys, copy, os
p = sys.argv[1]; d = json.load(open(p))
src = next(r for r in d["runs"] if r["id"] == "aaaaaaaa-1111-4111-8111-111111111111")
for n in range(1, 7):
  r = copy.deepcopy(src); r["id"] = f"aaaaaaaa-7777-4777-8777-77777777777{n}"; r["title"] = "Screenshots reel"
  if os.environ.get("HOOK_SECS"): r["hook"]["generated"]["seconds"] = float(os.environ["HOOK_SECS"])
  if os.environ.get(f"HOOK_TEXT_{n}"): r["hook"]["text"] = os.environ[f"HOOK_TEXT_{n}"]
  d["runs"].append(r)
json.dump(d, open(p, "w"))
PY
NODE_DIR="$(dirname "$(command -v node)")"
(cd "$WORK" && exec setsid env -i HOME="$HOME" PATH="/usr/local/bin:/usr/bin:/bin:$NODE_DIR" npx next dev -p $PORT > "$WORK/dev.log" 2>&1) &
SERVER=$!
ready=0; for i in $(seq 1 180); do
  kill -0 "$SERVER" 2>/dev/null || break
  if grep -q "localhost:$PORT" "$WORK/dev.log" && curl -s -o /dev/null -w '%{http_code}' http://localhost:$PORT/studio | grep -qE '200|307'; then ready=1; break; fi
  sleep 1
done
if [ "$ready" != 1 ]; then echo "phone: the local server never started (see $WORK/dev.log)"; tail -20 "$WORK/dev.log"; exit 1; fi
# SERVE=1: no pictures; keep the seeded copy running to click through by hand (Ctrl+C stops it).
if [ -n "${SERVE:-}" ]; then echo "phone: open http://localhost:$PORT/studio (phone size: browser dev tools)"; wait "$SERVER"; exit 0; fi
rm -rf "$WIN_TMP" && mkdir -p "$WIN_TMP" && cp "$ROOT/scripts/browser/phone-shots.mjs" "$WIN_TMP/"
(cd "$WIN_TMP" && cmd.exe /c "set MAVYA_URL=http://localhost:$PORT&& set PAGES=${PAGES:-}&& set SCREENS=${SCREENS:-}&& set DESKTOP=${DESKTOP:-}&& set WIDTH=${WIDTH:-}&& set HEIGHT=${HEIGHT:-}&& set MATRIX=${MATRIX:-}&& set DESK_STRICT=${DESK_STRICT:-}&& set WATCHDOG_MIN=${WATCHDOG_MIN:-}&& node phone-shots.mjs")
echo "phone: pictures in $WIN_TMP"
