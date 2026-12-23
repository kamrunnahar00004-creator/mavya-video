const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, stubs={}) {
  const module={exports:{}};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require(id){if(id in stubs)return stubs[id];throw Error(id);}});
  return module.exports;
}
const styles=load('src/lib/text-styles.ts');
const png=load('src/lib/text-png.ts',{'@/lib/studio-data':{FONTS:{},SYSTEM_FONTS:['Arial']},'@/lib/text-styles':styles,'@/lib/text-lines':{textLinesLoaded:async x=>x.text}});assert.equal(styles.STYLE_PRESETS.length,49);
for(const preset of styles.STYLE_PRESETS){
  const look=preset.look('#ffffff','#111111');
  for(const [key,value] of Object.entries({...look.text,...look.box})){
    const prop=png.cssProperty(key);
    assert.match(prop,/^-?[a-z]+(?:-[a-z]+)*$/);
    assert.equal(prop.includes('--'),false,`${preset.id}: ${prop}`);
    assert.ok(png.textCss({[key]:value}).startsWith(`${prop}:`));
  }
}
assert.equal(png.cssProperty('WebkitTextStroke'),'-webkit-text-stroke');
assert.equal(png.cssProperty('WebkitTextFillColor'),'-webkit-text-fill-color');
assert.equal(png.cssProperty('WebkitBackgroundClip'),'-webkit-background-clip');
const {ffmpegAdjust}=load('src/lib/adjust.ts');
const filters=ffmpegAdjust({brightness:10,contrast:20,saturation:10,warmth:20},1080,1920);
assert.ok(filters[0].startsWith('lutrgb='));assert.ok(filters[1].startsWith('lutrgb='));assert.ok(filters[2].startsWith('eq='));assert.ok(filters[3].startsWith('colorchannelmixer'));
console.log('PASS: valid CSS property names across all 49 styles and Webkit stroke/fill/clip');

// Default text look (founder 2026-12-23): new text = TikTok Classic (TikTok Sans locked to 685 / 90%), thin 0.14em outline, size 3.4.
{
  const sd=fs.readFileSync('src/lib/studio-data.ts','utf8'), client=fs.readFileSync('src/lib/client.ts','utf8'), view=fs.readFileSync('src/components/run-view.tsx','utf8');
  const css=fs.readFileSync('src/app/globals.css','utf8'), png=fs.readFileSync('src/lib/text-png.ts','utf8'), prev=fs.readFileSync('src/components/run-preview.tsx','utf8');
  assert.match(sd,/export const DEFAULT_TEXT_STYLE: TextStyle = "outline-classic";/,'default style is the Classic outline');
  assert.match(sd,/export const CLASSIC_FONT = "TikTok Classic";/);assert.match(sd,/export const NEW_TEXT_FONT = CLASSIC_FONT;/);assert.match(sd,/export const NEW_TEXT_SIZE = 3\.4;/);
  assert.match(sd,/lineHeightFor = \(font: string\) => \(font === CLASSIC_FONT \? 1\.19 : 1\.12\)/,'Classic line spacing 1.19, others 1.12');
  assert.match(sd,/font-weight:685;font-stretch:90%/,'export face locks weight 685 and width 90%');
  assert.match(css,/font-family:"TikTok Classic";src:url\(\/fonts\/tiktok-sans-var-latin\.woff2\) format\("woff2"\);font-weight:685;font-stretch:90%/,'editor face locks weight 685 and width 90%');
  assert.ok(fs.existsSync('public/fonts/tiktok-sans-var-latin.woff2')&&fs.statSync('public/fonts/tiktok-sans-var-latin.woff2').size>50000,'font file is shipped');
  assert.match(sd,/\{ id: CLASSIC_FONT, label: CLASSIC_FONT \},\n  \{ id: DEFAULT_FONT/,'Classic is first in the font picker, TikTok Sans still offered');
  assert.match(sd,/f !== CLASSIC_FONT && !\(f === DEFAULT_FONT/,'Classic is never fetched from Google');
  assert.match(png,/font === CLASSIC_FONT\) return \{ family: `"\$\{CLASSIC_FONT\}", sans-serif`, face: CLASSIC_FACE\(/,'export inlines the same Classic file');
  assert.match(png,/lineHeight: lineHeightFor\(x\.font\)/);assert.match(prev,/lineHeight: lineHeightFor\(x\.font\)/,'preview and export use the same line spacing');
  const classic=styles.STYLE_PRESETS.find(p=>p.id==='outline-classic');
  assert.ok(classic&&classic.group==='Outline'&&classic.label==='Classic');
  assert.equal(classic.look('#ffffff','#000000').text.WebkitTextStroke,'0.14em #000000','Classic outline is 0.14em');
  assert.equal(styles.STYLE_PRESETS.find(p=>p.id==='outline').look('#fff','#000').text.WebkitTextStroke,'0.16em #000','old Outline unchanged');
  for(const [name,src,n] of [['client.ts',client,2],['run-view.tsx',view,2]]){
    assert.equal(/size: (4\.6|5\.2), font: DEFAULT_FONT|style: "shadow"/.test(src),false,`${name}: no old default left`);
    assert.ok((src.match(/size: NEW_TEXT_SIZE, font: NEW_TEXT_FONT, color: "#ffffff", style: DEFAULT_TEXT_STYLE/g)||[]).length>=n,`${name}: new text uses the new look`);
  }
  assert.match(client,/OLD_TEXT_LOOK = \{ style: "outline", font: DEFAULT_FONT, size: 4\.6 \}/,'old runs keep TikTok Sans, outline, 4.6');
  assert.match(client,/h\.start \?\? 0\)\), OLD_TEXT_LOOK\)\]/,'runTexts rebuilds old runs with the old look');
  assert.match(client,/fallback: \{ style: string; font: string; size: number \} = NEW_TEXT_LOOK/,'a new hook text gets the new look');
  console.log('PASS: new text defaults to TikTok Classic 685/90%, 0.14em outline, size 3.4; old runs keep their look');
}
