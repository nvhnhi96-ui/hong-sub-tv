#!/usr/bin/env node
/* Shrink a built app page (20/12/2026, shop: "làm 1 và 4"): the Android page (phone/src/main/assets/app.html) and the
   iPhone page (ios/web/index.html) carry about 0.5 MB of notes in their code. This takes the notes and the extra
   spaces out of every plain <script> and <style>, in the build only: the pages in the repository keep their notes.

   Nothing else changes: no name is changed (mangle off), no code is rewritten (compress off); terser only reads each
   script and writes the same code back without notes. A script terser cannot read stops the build (exit 1), so a
   page is never shipped half-shrunk.

   Usage: node tools/shrink_page.cjs page.html [more.html ...]     (each file is rewritten in place) */
'use strict';
const fs = require('fs');
const path = require('path');
const Module = require('module');
const load = Module._load;
/* the bundle asks for its source-map helper when it starts; no source map is made here */
Module._load = function (request) {
  if (request === '@jridgewell/source-map') return { SourceMapConsumer: function () {}, SourceMapGenerator: function () {} };
  return load.apply(this, arguments);
};
const terser = require(path.join(__dirname, 'vendor', 'terser', 'bundle.min.js'));

/* CSS: notes out, runs of spaces and line breaks to one space; text inside quotes is kept as it is */
function shrinkCss(css) {
  let out = '', i = 0, n = css.length;
  while (i < n) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') { const e = css.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && css[j] !== c) { if (css[j] === '\\') j++; j++; }
      out += css.slice(i, j + 1); i = j + 1; continue;
    }
    if (/\s/.test(c)) { while (i < n && /\s/.test(css[i])) i++; if (out && !/[\s{};:,>]$/.test(out)) out += ' '; continue; }
    if (/[{};,>]/.test(c)) out = out.replace(/ $/, '');
    out += c; i++;
  }
  return out.trim();
}

async function shrinkPage(file) {
  const t = fs.readFileSync(file, 'utf8');
  const parts = [];
  const re = /<(script|style)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  let last = 0, m, js = 0, css = 0;
  while ((m = re.exec(t))) {
    parts.push(t.slice(last, m.index));
    const tag = m[1].toLowerCase(), attrs = m[2] || '', body = m[3];
    if (tag === 'script' && !attrs.trim() && body.trim()) {
      let r;
      try {
        r = await terser.minify(body, {
          ecma: 2020, module: false, toplevel: false, compress: false, mangle: false,
          format: { comments: false, ascii_only: false, inline_script: true, quote_style: 3, semicolons: false },
        });
      } catch (e) {
        throw new Error(file + ': a script could not be read (' + (e && e.message) + ' line ' + (e && e.line) + ')');
      }
      parts.push('<script>' + r.code + '</script>'); js += body.length - r.code.length;
    } else if (tag === 'style') {
      const s = shrinkCss(body);
      parts.push('<style' + attrs + '>' + s + '</style>'); css += body.length - s.length;
    } else parts.push(m[0]);
    last = re.lastIndex;
  }
  parts.push(t.slice(last));
  const out = parts.join('');
  fs.writeFileSync(file, out);
  const kb = (x) => Math.round(Buffer.byteLength(x) / 1024);
  console.log('shrink ' + file + ': ' + kb(t) + ' KB -> ' + kb(out) + ' KB (scripts -' + Math.round(js / 1024) + ' KB, styles -' + Math.round(css / 1024) + ' KB)');
}

(async () => {
  const files = process.argv.slice(2);
  if (!files.length) { console.error('usage: node tools/shrink_page.cjs page.html [...]'); process.exit(1); }
  try { for (const f of files) await shrinkPage(f); } catch (e) { console.error(String(e && e.message || e)); process.exit(1); }
})();
