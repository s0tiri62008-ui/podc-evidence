'use strict';
/**
 * Loads every Apps Script source file into one shared scope, the way Apps Script does,
 * with stand-in Google services supplied by the caller.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', '..', 'apps-script');

function sourceFiles() {
  return fs.readdirSync(SRC).filter((f) => f.endsWith('.js')).sort();
}

function load(globals) {
  const context = Object.assign({ console }, globals || {});
  vm.createContext(context);
  for (const f of sourceFiles()) {
    vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), context, { filename: f });
  }
  return context;
}

module.exports = { load, sourceFiles, SRC };
