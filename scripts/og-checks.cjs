// Link preview (founder 2026-12-30): shared mavya.app links showed a cropped hero video frame; now one designed card.
const fs = require("fs"); const path = require("path"); const assert = require("assert");
const r = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const og = r("src/lib/og.ts"), layout = r("src/app/layout.tsx"), page = r("src/app/page.tsx");
const png = fs.readFileSync(path.join(__dirname, "..", "public/og.png"));
assert.equal(png.readUInt32BE(16), 1200, "og.png is 1200 wide"); assert.equal(png.readUInt32BE(20), 630, "og.png is 630 high");
assert(png.length < 600_000, "og.png stays small for scrapers");
assert(/url: "\/og\.png", width: 1200, height: 630/.test(og) && /SITE_URL = "https:\/\/mavya\.app"/.test(og), "one shared card");
assert(/metadataBase: new URL\(SITE_URL\)/.test(layout) && /openGraph: \{[^}]*images: \[OG_IMAGE\]/.test(layout) && /card: "summary_large_image"/.test(layout), "every page gets the card");
assert(/openGraph: \{[^}]*title: TITLE[^}]*images: \[OG_IMAGE\]/.test(page) && /twitter: \{ card: "summary_large_image"/.test(page), "home sets its full card");
assert(!/[Ss]teal/.test(layout + page), "no 'steal' in shared text");
console.log("og-checks: 7 checks pass");
