'use strict';
/**
 * Developer tool: run the checker over Google Docs HTML exports kept outside the repository.
 *   node tools/audit-html.js [--full] file.html [...]
 */
const fs = require('fs');
const path = require('path');
const { load } = require('../tests/helpers/load');
const { htmlToDoc } = require('../tests/helpers/htmlToDoc');

const args = process.argv.slice(2);
const full = args[0] === '--full';
const files = full ? args.slice(1) : args;
const ctx = load();
let total = 0, failing = 0;
for (const file of files) {
  const doc = htmlToDoc(fs.readFileSync(file, 'utf8'));
  const blocks = ctx.docToBlocks(doc);
  const audit = ctx.auditBlocks(blocks, { today: { y: 2026, m: 11, d: 28 }, requireTag: false });
  console.log(`\n===== ${path.basename(file)}: ${audit.summary.cards} cards, ${audit.summary.failing} failing, ${audit.summary.paraphrases} paraphrases, ${audit.orphans.length} uncited quotes`);
  total += audit.summary.cards; failing += audit.summary.failing;
  if (!full) continue;
  for (const c of audit.cards) {
    console.log(`\n[${c.n}] ${c.status.toUpperCase()}  tag: ${JSON.stringify(c.tag.slice(0, 60))}`);
    console.log(`    cite: ${JSON.stringify(c.citePreview.slice(0, 110))}`);
    for (const p of c.problems) console.log(`     X ${p.code}: ${p.msg}`);
    for (const w of c.warnings) console.log(`     ! ${w.code}: ${w.msg}`);
  }
  for (const o of audit.orphans) console.log(`\n[uncited] under ${JSON.stringify(o.tag)}: ${JSON.stringify(o.preview.slice(0, 90))}`);
}
console.log(`\nTOTAL ${total} cards, ${failing} failing`);
