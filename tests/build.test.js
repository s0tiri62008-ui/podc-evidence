'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { bundle } = require('../tools/build');
const { sourceFiles, SRC } = require('./helpers/load');

const DIST = path.join(__dirname, '..', 'dist');

test('dist/ matches the sources (run npm run build after changing apps-script/)', () => {
  assert.equal(fs.readFileSync(path.join(DIST, 'Code.gs'), 'utf8'), bundle());
  assert.equal(fs.readFileSync(path.join(DIST, 'Checker.html'), 'utf8'), fs.readFileSync(path.join(SRC, 'Checker.html'), 'utf8'));
  assert.equal(fs.readFileSync(path.join(DIST, 'appsscript.json'), 'utf8'), fs.readFileSync(path.join(SRC, 'appsscript.json'), 'utf8'));
});

test('the sources load in any file order, as Apps Script may load them', () => {
  const files = sourceFiles();
  for (const order of [files.slice().reverse(), files.slice(3).concat(files.slice(0, 3))]) {
    const context = { console };
    vm.createContext(context);
    for (const f of order) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), context, { filename: f });
    const c = context.parseCitation('No author provided, Fictional Review (a journal about soil), May 2, 2024, “T.” Accessed October 3, 2026. https://example.org/t', []);
    assert.equal(c.publication, 'Fictional Review');
  }
});

test('no name is declared twice across files (they share one scope in Apps Script)', () => {
  const seen = {};
  for (const f of sourceFiles()) {
    const src = fs.readFileSync(path.join(SRC, f), 'utf8');
    const re = /^(?:function\s+([A-Za-z_$][\w$]*)|var\s+([A-Za-z_$][\w$]*))/gm;
    let m;
    while ((m = re.exec(src))) {
      const name = m[1] || m[2];
      assert.ok(!seen[name], name + ' is declared in both ' + seen[name] + ' and ' + f);
      seen[name] = f;
    }
  }
});

test('the checker page only calls server functions that exist and uses no outside resources', () => {
  const html = fs.readFileSync(path.join(SRC, 'Checker.html'), 'utf8');
  const all = sourceFiles().map((f) => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
  const calls = [...html.matchAll(/\.(podcApi\w+)\(/g)].map((m) => m[1]);
  assert.ok(calls.length >= 2);
  for (const c of calls) assert.match(all, new RegExp('^function ' + c + '\\(', 'm'));
  assert.ok(!/<script[^>]+src=|<link[^>]+href=|@import|https?:\/\//i.test(html), 'no external scripts, styles or links');
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  assert.doesNotThrow(() => new vm.Script(script), 'page script parses');
});
