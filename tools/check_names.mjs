/* A name used in the app's pages that is declared nowhere (28/12/2026).
   The Windows/Mac page stopped with "tvRep is not defined" when an install on a Samsung TV failed, and with "A is not
   defined" when the Mac kept the screen from Hóng Sub: each part of pc/desk.js is a function of its own and a name of one
   part was used in another. Nothing showed it, because only a failure runs those lines.
   Usage: node tools/check_names.mjs   (needs the packages eslint and globals: npm i --no-save eslint@9 globals@17) */
import fs from 'node:fs';
import { Linter } from 'eslint';
import g from 'globals';
/* names the pages get from outside: the readers' library, the phone apps, the TVs, and what one script leaves for the next (window.x = ...) */
const out = ['ort', 'tizen', 'webapis', 'webOS', 'PalmServiceBridge', 'webkit', 'HSPhone', 'HSIOS', 'HsOcr', 'hsGo', 'hsDeskApi', 'hsLgHdmi', '__push', 'tvSyncSoon', 'HS_VIRTUAL', 'HS_PRESET', 'hsTv', 'process', 'Buffer', 'require'];   /* the last three: a library inside the page that asks first where it runs */
const globals = { ...g.browser, ...g.worker }; for (const n of out) globals[n] = false;
const files = ['pc/desk.js', 'pc/web.html', 'webos/index.html', 'webos/lite.html', 'webos/loader.html', 'tizen/app/app.html', 'tizen/app/lite.html', 'tizen/app/index.html'];
const L = new Linter({ configType: 'flat' }); let bad = 0;
for (const f of files) {
  if (!fs.existsSync(f)) continue; let s = fs.readFileSync(f, 'utf8');
  if (f.endsWith('.html')) { let o = '', last = 0; for (const m of s.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="(?!text\/javascript|module)[^"]*")[^>]*>([\s\S]*?)<\/script>/gi)) { const at = m.index + m[0].indexOf('>') + 1; o += '\n'.repeat(s.slice(last, at).split('\n').length - 1) + m[1]; last = at + m[1].length; } s = o; }
  for (const m of L.verify(s, [{ languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals }, linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' }, rules: { 'no-undef': 2 } }], { filename: 'x.js' })) { bad++; console.log(f + ':' + m.line + ' ' + m.message); }
}
console.log(bad ? bad + ' name(s) used but declared nowhere' : 'names: ok'); process.exit(bad ? 1 : 0);
