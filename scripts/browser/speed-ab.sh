#!/usr/bin/env bash
# Speed A/B (founder 2026-11-29: "make sure the export or the product or nothing is slow"). Builds two production
# copies of the app, BEFORE (a commit, default the one before photos/videos on top) and AFTER (this working tree),
# with the same seeded video (credential-free, local store, no .env), starts both with `next start`, then times the
# same things in real Chrome on each, several runs: JavaScript downloaded, the video page until it is usable, the
# full editor until it shows its clips, long tasks while it plays, and a browser export of the same video. Fails when
# AFTER is meaningfully slower than BEFORE. Never touches production.
# Usage: bash scripts/browser/speed-ab.sh [before-commit]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=lib.sh
. "$ROOT/scripts/browser/lib.sh"
BEFORE="${1:-0d71f3b}"
SERVER=""; SERVER2=""
WORK="$(mktemp -d)"
# The run's own exit status is kept: stopping the second server must not turn a detected slowdown into a pass.
cleanup_both() { local s=$?; set +e; if [ -n "$SERVER2" ]; then stop_server "$SERVER2"; fi; ( exit $s ); cleanup; }
trap cleanup_both EXIT
A=3231; B=3232
WIN_TMP="$(wslpath "$(cmd.exe /c 'echo %TEMP%' 2>/dev/null | tr -d '\r')")/mavya-speed-ab"
for p in $A $B; do if ! port_free $p; then echo "speed-ab: port $p is in use"; exit 1; fi; done
FF="$ROOT/node_modules/ffmpeg-static/ffmpeg"
NODE_DIR="$(dirname "$(command -v node)")"
prepare() { # dir
  local D="$1"
  ln -s "$ROOT/node_modules" "$D/node_modules"
  sed -i 's|  turbopack: {|  turbopack: {\n    root: "/",|' "$D/next.config.ts"
  # Credential-free on purpose: in these throwaway copies only (both the same), the production storage check is off so
  # a production build runs on the local store. The real app keeps it.
  sed -i 's|process.env.NODE_ENV !== "production" \|\||true \|\||' "$D/src/lib/production-config.ts"
  grep -q 'return true ||' "$D/src/lib/production-config.ts" || { echo "speed-ab: could not relax the storage check in $D"; exit 1; }
  mkdir -p "$D/.data/media" "$D/src/app/speed-lab"
  cp -r "$WORK/media/." "$D/.data/media/"
  cp "$WORK/db.json" "$D/.data/db.json"
  cat > "$D/src/app/speed-lab/page.tsx" <<'TSX'
"use client";
import { useEffect } from "react";
import { browserExport } from "@/lib/browser-export";
export default function Lab() {
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__lab = async (spec: Parameters<typeof browserExport>[0]) => {
      const t = performance.now();
      const r = await browserExport(spec, [], () => undefined);
      return { ms: performance.now() - t, bytes: r.video.size };
    };
  }, []);
  return <p>speed lab</p>;
}
TSX
}
# Shared media and run: a generated hook and three demo clips (720x1280, 3 s each, with sound) and two captions.
mkdir -p "$WORK/media"
n=1; for c in 0xC81E1E 0x00C800 0x1E3CDC 0xF08C1E; do
  "$FF" -v error -y -f lavfi -i "testsrc2=s=720x1280:r=30:d=3" -f lavfi -i "sine=f=$((300+n*100)):d=3" -vf "drawbox=color=$c@0.5:t=fill" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest "$WORK/media/22222222-aaaa-4aaa-8aaa-00000000000$n.mp4"; n=$((n+1)); done
M=22222222-aaaa-4aaa-8aaa-00000000000
cat > "$WORK/db.json" <<JSON
{"references":[],"assets":[],"runs":[{"id":"ffffffff-6666-4666-8666-666666666666","title":"Speed","createdAt":"2026-11-29T00:00:00Z","updatedAt":"2026-11-29T00:00:00Z","sourceRefId":null,
"hook":{"mode":"avatar","text":"Speed hook","clip":null,"start":0,"end":3,"avatarIndex":null,"variationIndex":null,"generated":{"src":"/api/media/${M}1.mp4","seconds":3,"at":"2026-11-29T00:00:00Z"}},
"demo":{"clip":null,"frame":"none","mode":"clips","clips":[{"id":"c2","label":"two","mediaId":"${M}2.mp4","name":"two","seconds":3,"start":0,"end":3},{"id":"c3","label":"three","mediaId":"${M}3.mp4","name":"three","seconds":3,"start":0,"end":3},{"id":"c4","label":"four","mediaId":"${M}4.mp4","name":"four","seconds":3,"start":0,"end":3}]},
"texts":[{"id":"hook","text":"Speed hook","start":0,"end":3,"x":50,"y":22,"size":4.6,"font":"TikTok Sans","color":"#ffffff","style":"outline"},{"id":"t2","text":"Second line","start":3,"end":6,"x":50,"y":70,"size":4.6,"font":"TikTok Sans","color":"#ffffff","style":"outline"}],"project":null}]}
JSON
mkdir -p "$WORK/before" "$WORK/after"
(cd "$ROOT" && git archive "$BEFORE" | tar -x -C "$WORK/before")
# Local mockups that never ship (AGENTS.md: never committed) stay out: they are not type-checked with the app.
(cd "$ROOT" && git ls-files -co --exclude-standard | grep -v '^\.env' | grep -v '^\.data/' | grep -vE '^(src/app/design-demo/|public/design-demo/|public/phone-demo/|founder/|docs/onboarding-phone-final)' | tar -cf - -T - | tar -xf - -C "$WORK/after")
prepare "$WORK/before"; prepare "$WORK/after"
for side in before after; do
  echo "speed-ab: building $side"
  (cd "$WORK/$side" && env -i HOME="$HOME" PATH="/usr/local/bin:/usr/bin:/bin:$NODE_DIR" NEXT_TELEMETRY_DISABLED=1 npx next build > "$WORK/$side.build.log" 2>&1) || { echo "speed-ab: $side build failed"; tail -20 "$WORK/$side.build.log"; exit 1; }
done
(cd "$WORK/before" && exec setsid env -i HOME="$HOME" PATH="/usr/local/bin:/usr/bin:/bin:$NODE_DIR" npx next start -p $A > "$WORK/before.log" 2>&1) & SERVER=$!
(cd "$WORK/after" && exec setsid env -i HOME="$HOME" PATH="/usr/local/bin:/usr/bin:/bin:$NODE_DIR" npx next start -p $B > "$WORK/after.log" 2>&1) & SERVER2=$!
for p in $A $B; do
  ok=0; for i in $(seq 1 90); do if curl -s -o /dev/null -w '%{http_code}' "http://localhost:$p/speed-lab" | grep -q 200; then ok=1; break; fi; sleep 1; done
  if [ "$ok" != 1 ]; then echo "speed-ab: server on $p never started"; exit 1; fi
done
rm -rf "$WIN_TMP" && mkdir -p "$WIN_TMP" && cp "$ROOT/scripts/browser/speed-ab.mjs" "$WIN_TMP/"
(cd "$WIN_TMP" && cmd.exe /c "set BEFORE_URL=http://localhost:$A&& set AFTER_URL=http://localhost:$B&& node speed-ab.mjs")
