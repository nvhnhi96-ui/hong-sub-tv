// Hóng Sub: the game's own order of lines, for "the next line is known before it is read" (7/12/2026).
// Input: a table made from the game's files, one entry per subtitle line:
//   [{ "en": "the line as the game shows it", "next": [index of each line that can come right after], "dur": seconds of voice (0: unknown) }, ...]
// Output: presets/seq/<game>.json with NO text of the game in it, only a fingerprint of each line (the same one the
// app computes for the lines of the shared store), who can follow whom, and the voice lengths.
//   node tools/seq_build.js "Mortal Shell II" /path/to/lines.json
const fs = require('fs'), path = require('path');
function norm(s){ return (s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim(); }          // as in pc/web.html
function trKey(t){ return norm(t).replace(/ /g,''); }                                                // as in pc/web.html
function seqHash(k){ var a=0x811c9dc5|0, b=0x9747b28c|0; for(var i=0;i<k.length;i++){ var c=k.charCodeAt(i); a=Math.imul(a^c,0x01000193); b=Math.imul(b^c,0x5bd1e995); b^=b>>>13; } return (a>>>0).toString(36)+'.'+(b>>>0).toString(36); }   // as in pc/web.html
function tmGame(n){ return String(n||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim().slice(0,80); }
const game = process.argv[2], src = process.argv[3];
if(!game || !src){ console.error('usage: node tools/seq_build.js "<game name>" lines.json'); process.exit(1); }
const L = JSON.parse(fs.readFileSync(src,'utf8'));
const h = [], x = [], d = [];
L.forEach(function(o){ h.push(seqHash(trKey(o.en))); x.push((o.next||[]).filter(function(i){ return i>=0 && i<L.length; })); d.push(Math.max(0,Math.min(600,Math.round((o.dur||0)*10)))); });
const g = tmGame(game), file = g.replace(/ /g,'-') + '.json', dir = path.join(__dirname,'..','presets','seq');
fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,file), JSON.stringify({v:1,game:g,n:L.length,h:h,x:x,d:d}));
const ixp = path.join(dir,'index.json'); let ix = {}; try{ ix = JSON.parse(fs.readFileSync(ixp,'utf8')); }catch(e){}
ix[g] = {f:file,n:L.length,one:x.filter(function(a){ return a.length===1; }).length};
fs.writeFileSync(ixp, JSON.stringify(ix,null,1)+'\n');
console.log(g, file, L.length, 'lines,', ix[g].one, 'with one next line,', fs.statSync(path.join(dir,file)).size, 'bytes');
