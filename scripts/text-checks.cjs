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
const png=load('src/lib/text-png.ts',{'@/lib/studio-data':{FONTS:{},SYSTEM_FONTS:['Arial']},'@/lib/text-styles':styles,'@/lib/text-lines':{textLinesLoaded:async x=>x.text}});assert.equal(styles.STYLE_PRESETS.length,48);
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
console.log('PASS: valid CSS property names across all 48 styles and Webkit stroke/fill/clip');

// Default text style (founder 2026-12-23): new text starts white with a soft shadow, no outline.
{
  const sd=fs.readFileSync('src/lib/studio-data.ts','utf8'), client=fs.readFileSync('src/lib/client.ts','utf8'), view=fs.readFileSync('src/components/run-view.tsx','utf8');
  assert.match(sd,/export const DEFAULT_TEXT_STYLE: TextStyle = "shadow";/,'default text style is "shadow"');
  const shadow=styles.STYLE_PRESETS.find(p=>p.id==='shadow');
  assert.ok(shadow,'shadow preset exists');
  const look=shadow.look('#ffffff','#000000');
  assert.equal(look.text.WebkitTextStroke,undefined,'shadow has no outline');assert.equal(look.box,undefined,'shadow has no box');assert.ok(look.text.textShadow,'shadow has a soft shadow');
  for(const [name,src] of [['client.ts',client],['run-view.tsx',view]]){
    assert.equal(/style: "outline"|\?\? "outline"/.test(src),false,`${name}: no hardcoded "outline" default`);
    if(name==='client.ts'){assert.match(src,/fallbackStyle: TextStyle = DEFAULT_TEXT_STYLE/,'new hook text defaults to shadow');assert.match(src,/h\.start \?\? 0\)\), "outline"\)\]/,'old saved runs without texts keep outline');}
    assert.ok((src.match(/DEFAULT_TEXT_STYLE/g)||[]).length>=3,`${name}: new text uses DEFAULT_TEXT_STYLE`);
  }
  console.log('PASS: new text defaults to the shadow style (white, soft shadow, no outline)');
}
