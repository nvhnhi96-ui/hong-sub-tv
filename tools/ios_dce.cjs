#!/usr/bin/env node
/* Dead-code removal for the iPhone page (called by ios/store_page.py, never by hand in a build).

   ios/store_page.py first writes plain answers where the phone page asks "is this the Windows app?", "is this the
   Android app?", "does this machine have a paid plan?" (false, on an iPhone). This tool then removes the branches
   that can no longer run, so the code of those parts is not in the iPhone app at all (App Store guideline 2.5.19:
   code that is there but switched off is a "hidden feature"; Apple reads the files of an app).

   It only removes: no name is changed (mangle off), and only these passes run: constant folding (evaluate,
   conditionals), single-assignment constants (reduce_vars; a function called from one place may be written at that
   place), unreachable code (dead_code), unused local names (unused) and statements without effect (side_effects).

   stdin:  {"code": "...one script...", "defs": {"window.hsDesktop": null, ...}}
   stdout: the script after the removal                                   exit 1 + message on any error
   A second job lists the names a script uses without declaring them (see "names" below). */
'use strict';
const Module = require('module');
const path = require('path');
const load = Module._load;
/* the bundle asks for its source-map helper when it starts; no source map is made here */
Module._load = function (request) {
  if (request === '@jridgewell/source-map') return { SourceMapConsumer: function () {}, SourceMapGenerator: function () {} };
  return load.apply(this, arguments);
};
const terser = require(path.join(__dirname, 'vendor', 'terser', 'bundle.min.js'));
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', async () => {
  try {
    const job = JSON.parse(input);
    if (job.names) {
      /* {"names": true, "code": ...} -> {"free": [names used but declared nowhere in this script], "top": [names
         declared at the top level of this script]}: ios/store_page.py compares the phone page with the iPhone page,
         so a name whose declaration was cut while a use of it stayed stops the build */
      const ast = (await terser.minify(job.code, { ecma: 2020, compress: false, mangle: false, format: { ast: true, code: false } })).ast;
      ast.figure_out_scope({});
      const free = new Set(), top = new Set();
      ast.globals.forEach((d, name) => { free.add(name); });
      ast.variables.forEach((d, name) => { if (name !== 'arguments') top.add(name); });
      process.stdout.write(JSON.stringify({ free: [...free].sort(), top: [...top].sort() }));
      return;
    }
    const r = await terser.minify(job.code, {
      ecma: 2020, module: false, toplevel: false, mangle: false,
      compress: {
        defaults: false, dead_code: true, evaluate: true, conditionals: true, reduce_vars: true, unused: true,
        side_effects: true, passes: 3, keep_fargs: true, keep_fnames: true, keep_classnames: true,
        global_defs: job.defs || {},
      },
      format: { beautify: true, indent_level: 0, comments: false, ascii_only: false, inline_script: true, quote_style: 3 },
    });
    if (typeof r.code !== 'string') throw new Error('no output');
    process.stdout.write(r.code);
  } catch (e) {
    process.stderr.write('tools/ios_dce.cjs: ' + (e && e.message || e) + '\n');
    process.exit(1);
  }
});
