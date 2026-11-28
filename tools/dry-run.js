'use strict';
/**
 * Developer tool: rehearse setup and the first checks on real briefs without touching Google.
 *   node tools/dry-run.js <folder of in-progress .html exports> [<folder of final .html exports>]
 * The briefs are Google Docs "Web page (.html)" exports kept outside the repository.
 * Everything runs against in-memory stand-ins, so nothing is read from or written to Drive.
 */
const fs = require('fs');
const path = require('path');
const { load } = require('../tests/helpers/load');
const { createWorld } = require('../tests/helpers/fakes');
const { htmlToDoc } = require('../tests/helpers/htmlToDoc');

const [progDir, finalDir] = process.argv.slice(2);
if (!progDir) { console.error('usage: node tools/dry-run.js <in-progress dir> [<final dir>]'); process.exit(1); }

const { world, globals } = createWorld();
const P = load(globals);
const PROG = 'dryrun_progress_folder_0001', FINAL = 'dryrun_final_folder_00000001';
world.folders[PROG] = { id: PROG, name: 'In progress' };
world.folders[FINAL] = { id: FINAL, name: 'Final' };

function addDir(dir, folderId) {
  if (!dir) return;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html')).sort()) {
    const id = 'doc_' + path.basename(f, '.html');
    world.docs[id] = htmlToDoc(fs.readFileSync(path.join(dir, f), 'utf8'), { id, name: path.basename(f, '.html') });
    world.files[id] = { id, name: path.basename(f, '.html'), folderId, updated: Date.now() };
  }
}
addDir(progDir, PROG);
addDir(finalDir, FINAL);

P.ensureTracker_();
const set = world.ss.getSheetByName('Settings');
set.getRange(2, 2).setValue('https://drive.google.com/drive/folders/' + PROG);
set.getRange(3, 2).setValue('https://drive.google.com/drive/folders/' + FINAL);
set.getRange(4, 2).setValue('coach@example.org');
world.ss.getSheetByName('Roster').getRange(2, 1, 1, 4).setValues([['Test Member', 'TM', true, '']]);

const t0 = Date.now();
P.podcSetup();
console.log(world.alerts[world.alerts.length - 1]);
console.log('\nBriefs:');
for (const b of world.ss.table('Briefs')) console.log(`  ${b.Brief.padEnd(14)} ${String(b.Status).padEnd(30)} cards ${String(b.Cards).padStart(3)}  failing ${String(b.Failing).padStart(3)}  blocking ${b['Blocking finalize']}  ${b.Note}`);
const cards = world.ss.table('Cards');
console.log(`\nCards recorded: ${cards.length}; before launch: ${cards.filter((c) => c['Before launch']).length}; credited: ${cards.filter((c) => c['Credited to']).length}`);
const kinds = {};
for (const u of world.batchUpdates) for (const r of u.requests) kinds[Object.keys(r)[0]] = (kinds[Object.keys(r)[0]] || 0) + 1;
console.log('Changes sent to briefs:', JSON.stringify(kinds), 'in', world.batchUpdates.length, 'brief(s)');
console.log('Log:', world.ss.table('Log').map((l) => l.Event + (l.Details ? ' — ' + l.Details : '')).join(' | '));
console.log(`Took ${Date.now() - t0} ms for ${Object.keys(world.docs).length} briefs.`);
