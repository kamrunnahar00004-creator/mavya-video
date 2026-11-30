#!/usr/bin/env bash
# Photos and videos on top of a clip, in real Chrome (founder 2026-11-29: "Add photos/videos"). Builds a credential-free
# local copy of the app (no .env), seeds a run, clips, a photo and a wide video in My files, adds a test-only page that
# runs browserExport, then drives Windows Chrome: the button beside the settings, My files picker, Upload, presets,
# drag, Cut, Delete, settings without Speed, the phone preview. Then measures the exported file here with ffmpeg: the
# photo and the video on top at their places and times, and the video's sound. Never touches production.
# Usage: bash scripts/browser/layers.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=lib.sh
. "$ROOT/scripts/browser/lib.sh"
SERVER=""
WORK="$(mktemp -d)"
trap cleanup EXIT
PORT=3211
WIN_TMP="$(wslpath "$(cmd.exe /c 'echo %TEMP%' 2>/dev/null | tr -d '\r')")/mavya-layers"
if ! port_free $PORT; then echo "layers: port $PORT is in use; stop what runs there first"; exit 1; fi
cd "$ROOT" && git ls-files -co --exclude-standard | grep -v '^\.env' | grep -v '^\.data/' | tar -cf - -T - | tar -xf - -C "$WORK"
ln -s "$ROOT/node_modules" "$WORK/node_modules"
sed -i 's|  turbopack: {|  turbopack: {\n    root: "/",|' "$WORK/next.config.ts"
FF="$ROOT/node_modules/ffmpeg-static/ffmpeg"
M="$WORK/.data/media"
mkdir -p "$M" "$WORK/src/app/layer-lab"
G=11111111-aaaa-4aaa-8aaa-000000000001
B=11111111-aaaa-4aaa-8aaa-000000000002
O=11111111-aaaa-4aaa-8aaa-000000000003
R=11111111-aaaa-4aaa-8aaa-000000000004
# The clip: green, silent. On top: an orange photo (16:9) and a blue wide video with an 880 Hz tone (16:9).
"$FF" -v error -y -f lavfi -i "color=0x00C800:s=360x640:r=30:d=3" -f lavfi -i "anullsrc=r=48000:cl=stereo" -t 3 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest "$M/$G.mp4"
"$FF" -v error -y -f lavfi -i "color=0x1E3CDC:s=640x360:r=30:d=3" -f lavfi -i "sine=f=880:d=3" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest "$M/$B.mp4"
"$FF" -v error -y -f lavfi -i "color=0xF08C1E:s=320x180" -frames:v 1 "$M/$O.png"
"$FF" -v error -y -f lavfi -i "color=0xC81E1E:s=360x640:r=30:d=3" -f lavfi -i "sine=d=3" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest "$M/$R.mp4"
cat > "$WORK/.data/db.json" <<JSON
{"references":[],"assets":[{"mediaId":"$O.png","name":"orange.png","kind":"image","createdAt":"2026-11-29T00:00:02Z"},{"mediaId":"$B.mp4","name":"blue.mp4","kind":"video","createdAt":"2026-11-29T00:00:01Z"}],
"runs":[{"id":"eeeeeeee-5555-4555-8555-555555555555","title":"Layer checks","createdAt":"2026-11-29T00:00:00Z","updatedAt":"2026-11-29T00:00:00Z","sourceRefId":null,
"hook":{"mode":"upload","text":"Hook","clip":{"mediaId":"$R.mp4","name":"red","kind":"video","offset":0,"length":3},"start":0,"end":3,"avatarIndex":null,"variationIndex":null},
"demo":{"clip":null,"frame":"none","mode":"clips","clips":[{"id":"cg","label":"green","mediaId":"$G.mp4","name":"green","seconds":3,"start":0,"end":3}]},"texts":[],"project":null}]}
JSON
# Test-only page: runs the real browser export on a spec and hands the file back.
cat > "$WORK/src/app/layer-lab/page.tsx" <<'TSX'
"use client";
import { useEffect } from "react";
import { browserExport } from "@/lib/browser-export";
export default function Lab() {
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__lab = async (spec: Parameters<typeof browserExport>[0]) => {
      const r = await browserExport(spec, [], () => undefined);
      const b = new Uint8Array(await r.video.arrayBuffer());
      let s = "";
      for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
      return { encoder: r.encoder, b64: btoa(s) };
    };
  }, []);
  return <p>layer lab</p>;
}
TSX
NODE_DIR="$(dirname "$(command -v node)")"
(cd "$WORK" && exec setsid env -i HOME="$HOME" PATH="/usr/local/bin:/usr/bin:/bin:$NODE_DIR" npx next dev -p $PORT > "$WORK/dev.log" 2>&1) &
SERVER=$!
ready=0; for i in $(seq 1 180); do
  kill -0 "$SERVER" 2>/dev/null || break
  if grep -q "localhost:$PORT" "$WORK/dev.log" && curl -s -o /dev/null -w '%{http_code}' http://localhost:$PORT/layer-lab | grep -q 200; then ready=1; break; fi
  sleep 1
done
if [ "$ready" != 1 ]; then echo "layers: the local server never started (see $WORK/dev.log)"; tail -20 "$WORK/dev.log"; exit 1; fi
rm -rf "$WIN_TMP" && mkdir -p "$WIN_TMP" && cp "$ROOT/scripts/browser/layers-browser-checks.mjs" "$WIN_TMP/" && cp "$M/$B.mp4" "$WIN_TMP/upload.mp4"
(cd "$WIN_TMP" && cmd.exe /c "set MAVYA_URL=http://localhost:$PORT&& set SHOTS=${SHOTS:-}&& set SHOT_SCALE=${SHOT_SCALE:-1.5}&& node layers-browser-checks.mjs")

# The exported file, measured here: green clip, orange photo top half from 1 s to 2 s, blue video in the bottom right
# the whole time, and the tone from the video.
OUT="$WIN_TMP/out.mp4"
fails=0; checks=0
px() { "$FF" -v error -ss "$1" -i "$OUT" -frames:v 1 -vf "crop=1:1:$2:$3,format=rgb24" -f rawvideo - | od -An -tu1 | tr -s ' ' | sed 's/^ //'; }
is() { # name, "r g b", expected r g b, tolerance
  checks=$((checks+1)); read -r r g b <<<"$2"
  if [ $(( (r-$3)*(r-$3) + (g-$4)*(g-$4) + (b-$5)*(b-$5) )) -le $(( $6*$6 )) ]; then :; else echo "FAIL $1: got $2, expected $3 $4 $5"; fails=$((fails+1)); fi
}
is "clip at 0.5 s, top" "$(px 0.5 540 300)" 0 200 0 40
is "no photo yet at 0.5 s" "$(px 0.5 540 300)" 0 200 0 40
is "photo on top at 1.5 s" "$(px 1.5 540 300)" 240 140 30 40
is "photo fills the top half's edge at 1.5 s" "$(px 1.5 4 950)" 240 140 30 40
is "clip under the bottom half at 1.5 s" "$(px 1.5 200 1100)" 0 200 0 40
is "video on top at 0.5 s" "$(px 0.5 850 1700)" 30 60 220 40
is "video on top at 2.5 s" "$(px 2.5 850 1700)" 30 60 220 40
is "clip beside the video" "$(px 2.5 400 1700)" 0 200 0 40
is "photo gone at 2.5 s" "$(px 2.5 540 300)" 0 200 0 40
# A placed clip (Top half): the clip above, black below.
OUT="$WIN_TMP/out2.mp4"
is "placed clip in the top half" "$(px 1.0 540 400)" 0 200 0 40
is "black below a placed clip" "$(px 1.0 540 1500)" 0 0 0 20
OUT="$WIN_TMP/out.mp4"
checks=$((checks+1))
vol=$("$FF" -hide_banner -i "$OUT" -af volumedetect -vn -f null - 2>&1 | sed -n 's/.*mean_volume: \(-\?[0-9.]*\) dB/\1/p')
if awk "BEGIN{exit !($vol > -40)}"; then :; else echo "FAIL the video's sound is in the export (mean $vol dB)"; fails=$((fails+1)); fi
echo "layers export: $((checks-fails)) of $checks pixel and sound checks pass"
[ "$fails" -eq 0 ]
