'use strict';
/**
 * Runs the whole flow — setup, hourly audit, credit, finalize gate, bounce-back, digest,
 * checker page — against stand-in Google services. Sources and names are invented.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers/load');
const { createWorld } = require('./helpers/fakes');
const B = require('./helpers/builders');

const plain = (x) => JSON.parse(JSON.stringify(x));
const GOOD = 'Maria Lopez (agricultural economist at Fictional State University), Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, “Why Crop Rotations Pay.” Accessed October 20, 2026.';
const NO_CREDS = 'Ben Okafor, Fictional Grain Council (trade group for grain growers), June 2, 2024, “Annual Outlook.” Accessed October 21, 2026.';
const WITH_CREDS = 'Ben Okafor (policy analyst), Fictional Grain Council (trade group for grain growers), June 2, 2024, “Annual Outlook.” Accessed October 21, 2026.';
const OLD_STYLE = 'Okafor, Ben. “Old Card.” Fictional Grain Council, 2 June 2019, https://example.org/old. Accessed 3 October 2026.';
const Q = (seed) => B.quote('“Rotation raised yields in trial ' + seed + ' across the whole region. ', ['Farms that rotated spent a third less on fertilizer in study ' + seed + '.'], ' The effect held in wet and dry years.”');

function card(tagText, citeText, url, seed, cutBy) {
  return [B.tag(tagText), B.cite(citeText, url, { cutBy }), Q(seed), B.analysis('Impact: this turns their advantage.')];
}

function boot() {
  const { world, globals } = createWorld();
  const P = load(globals);
  world.addFolder('prog', 'Negative Briefs - In Progress');
  world.addFolder('final', 'Final Mega Briefs - Ready to Print');
  P.ensureTracker_();
  const set = world.ss.getSheetByName('Settings');
  set.getRange(2, 2).setValue('https://drive.google.com/drive/folders/prog_folder_id_1234567890');
  set.getRange(3, 2).setValue('https://drive.google.com/drive/folders/final_folder_id_123456789');
  set.getRange(4, 2).setValue('coach@example.org');
  world.folders['prog_folder_id_1234567890'] = world.folders.prog; world.folders.prog.id = 'prog_folder_id_1234567890';
  world.folders['final_folder_id_123456789'] = world.folders.final; world.folders.final.id = 'final_folder_id_123456789';
  const roster = world.ss.getSheetByName('Roster');
  roster.getRange(2, 1, 2, 4).setValues([['Sam Park', 'SP', true, ''], ['Nia Price', 'NP', true, '']]);
  return { world, P, PROG: 'prog_folder_id_1234567890', FINAL: 'final_folder_id_123456789' };
}

test('full season flow', () => {
  const { world, P, PROG, FINAL } = boot();
  const existingA = [].concat(card('Old argument', OLD_STYLE, null, 1), card('Older but fine', GOOD, 'https://example.org/fine', 2));
  world.setDoc('A', 'Rotation Neg', PROG, existingA);
  world.setDoc('L', 'Old Final Neg', FINAL, card('Legacy', OLD_STYLE, null, 9));

  // ---- Set up: everything present today is recorded but never counted.
  P.podcSetup();
  let briefs = world.ss.table('Briefs'), cards = world.ss.table('Cards');
  assert.equal(cards.length, 3);
  assert.ok(cards.every((c) => c['Before launch'] === true && c['Credited to'] === ''));
  const A = () => world.ss.table('Briefs').find((b) => b['Brief ID'] === 'A');
  const L = () => world.ss.table('Briefs').find((b) => b['Brief ID'] === 'L');
  assert.equal(A().Status, 'In progress');
  assert.equal(A().Failing, 1);
  assert.equal(A()['Blocking finalize'], 0);
  assert.equal(A()['Existed at launch'], true);
  assert.equal(L().Status, 'Existing final (report only)');
  assert.deepEqual(world.docShading('A'), [false, true, false, false, false, false, false, false], 'only the failing citation is shaded');
  assert.equal(world.batchUpdates.filter((b) => b.id === 'L').length, 0, 'an existing final brief is never written to');
  assert.deepEqual(world.triggers.map((t) => t.fn).sort(), ['podcHourly', 'podcOnEdit', 'podcSendDigest', 'podcSendMemberEmails']);
  assert.ok(P.readSettings_(world.ss).launchDate, 'launch date recorded');
  assert.match(world.alerts[world.alerts.length - 1], /Set up is complete/);

  // ---- An hourly run with nothing changed reads no documents.
  world.docGets.length = 0;
  P.podcHourly();
  assert.equal(world.docGets.length, 0);

  // ---- A student adds one good tagged card and one card with no credentials and no tag.
  const added = existingA.concat(card('New and right', GOOD, 'https://example.org/new', 3, 'SP'), card('New but incomplete', NO_CREDS, 'https://example.org/outlook', 4));
  world.setDoc('A', 'Rotation Neg', null, added);
  P.podcHourly();
  cards = world.ss.table('Cards');
  const byTag = (t) => world.ss.table('Cards').find((c) => c.Tag === t);
  assert.equal(byTag('New and right')['Credited to'], 'SP');
  assert.equal(byTag('New but incomplete').Status, 'Fails');
  assert.match(byTag('New but incomplete')['Problems (block finalizing)'], /No author credentials/);
  assert.match(byTag('New but incomplete')['Problems (block finalizing)'], /No contributor tag/);
  assert.equal(A()['Blocking finalize'], 1);
  assert.equal(A().Failing, 2);
  let totals = world.ss.table('Totals');
  assert.deepEqual(totals.filter((t) => t.Tag).map((t) => [t.Tag, t['Accepted cards'], t['Currently failing']]), [['SP', 1, 0], ['NP', 0, 0]]);

  // ---- Finalizing is refused while a new card fails.
  const tick = () => { const sh = world.ss.getSheetByName('Briefs'); const row = sh.data.findIndex((r) => r && r[14] === 'A'); sh.getRange(row + 1, 7).setValue(true); return sh.getRange(row + 1, 7); };
  let range = tick();
  P.podcOnEdit({ range });
  assert.equal(A().Status, 'In progress');
  assert.equal(A().Finalize, false);
  assert.match(A().Note, /Not finalized: 1 card still failing/);
  assert.equal(world.files.A.folderId, PROG);

  // ---- The card is fixed and tagged: credited, shading cleared.
  const fixed = existingA.concat(card('New and right', GOOD, 'https://example.org/new', 3, 'SP'), card('New but incomplete', WITH_CREDS, 'https://example.org/outlook', 4, 'NP'));
  world.setDoc('A', 'Rotation Neg', null, fixed);
  P.podcHourly();
  assert.equal(byTag('New but incomplete')['Credited to'], 'NP');
  assert.equal(world.ss.table('Cards').length, 5, 'fixing a card does not create a second row');
  assert.equal(A()['Blocking finalize'], 0);
  assert.equal(world.docShading('A').filter(Boolean).length, 1, 'only the pre-launch failing card is still shaded');
  assert.match(A().Note, /existed at launch and will not block/);

  // ---- Finalize: tags removed, brief moved, quotes untouched, credit kept.
  const quotesBefore = world.docText('A').filter((t) => t.startsWith('“'));
  range = tick();
  P.podcOnEdit({ range });
  assert.equal(A().Status, 'Final');
  assert.equal(world.files.A.folderId, FINAL);
  assert.ok(!world.docText('A').some((t) => /cut by/i.test(t)), 'tags are gone');
  assert.deepEqual(world.docText('A').filter((t) => t.startsWith('“')), quotesBefore, 'quoted evidence is byte-for-byte unchanged');
  assert.ok(world.docText('A').some((t) => t.endsWith('https://example.org/new')), 'the citation itself is intact');
  assert.equal(world.docShading('A').filter(Boolean).length, 0, 'a final brief carries no shading');
  P.podcHourly();
  assert.equal(byTag('New and right')['Credited to'], 'SP');
  assert.equal(byTag('New but incomplete')['Credited to'], 'NP');
  assert.equal(A().Status, 'Final');
  assert.equal(byTag('New and right').Flags, '');

  // ---- Someone edits the final brief and adds a failing card: it is moved back and coaches are told.
  const finalText = fixed.map((p) => p).concat(card('Slipped in', NO_CREDS, 'https://example.org/slipped', 5));
  world.setDoc('A', 'Rotation Neg', null, finalText);
  world.emails.length = 0;
  P.podcHourly();
  assert.equal(world.files.A.folderId, PROG);
  assert.equal(A().Status, 'Moved back');
  assert.equal(world.emails.length, 1);
  assert.equal(world.emails[0].to, 'coach@example.org');
  assert.match(world.emails[0].htmlBody, /moved back to In Progress/);

  // ---- A clean brief dragged into Final by hand is accepted; a failing one is not.
  world.setDoc('N', 'Clean Neg', FINAL, card('Fine', GOOD, 'https://example.org/n1', 6, 'SP'));
  world.setDoc('M', 'Messy Neg', FINAL, card('Not fine', NO_CREDS, 'https://example.org/m1', 7, 'NP'));
  P.podcHourly();
  const row = (id) => world.ss.table('Briefs').find((b) => b['Brief ID'] === id);
  assert.equal(row('N').Status, 'Final');
  assert.equal(world.files.N.folderId, FINAL);
  assert.ok(!world.docText('N').some((t) => /cut by/i.test(t)));
  assert.equal(byTag('Fine')['Credited to'], 'SP', 'credit is recorded before the tag is removed');
  assert.equal(row('M').Status, 'Moved back');
  assert.equal(world.files.M.folderId, PROG);
  assert.equal(L().Status, 'Existing final (report only)');

  // ---- Digest.
  world.emails.length = 0;
  P.podcSendDigest();
  assert.equal(world.emails.length, 1);
  assert.match(world.emails[0].htmlBody, /Sam Park<\/td><td[^>]*>2<\/td>/);
  assert.match(world.emails[0].htmlBody, /Nia Price<\/td><td[^>]*>1<\/td>/);
  assert.match(world.emails[0].htmlBody, /Messy Neg/);
  assert.match(world.emails[0].htmlBody, /format checks only/);

  // ---- Member emails: each member hears only about their own failing cards, once per change.
  world.emails.length = 0;
  const failingNow = world.ss.table('Cards').filter((c) => c['In brief now'] === true && c.Status === 'Fails' && c['Before launch'] !== true && c.Contributor);
  assert.ok(failingNow.length >= 1);
  const owner = failingNow[0].Contributor;
  const other = owner === 'SP' ? 'NP' : 'SP';
  assert.ok(failingNow.every((c) => c.Contributor === owner), 'test data: one member owns the failing cards');
  const rosterSheet = world.ss.getSheetByName('Roster');
  rosterSheet.getRange(2, 4, 2, 1).setValues([['sam@example.org'], ['nia@example.org']]);
  assert.equal(P.podcSendMemberEmails(), 1);
  assert.equal(world.emails.length, 1);
  assert.equal(world.emails[0].to, owner === 'SP' ? 'sam@example.org' : 'nia@example.org');
  assert.match(world.emails[0].htmlBody, /Messy Neg/);
  assert.match(world.emails[0].htmlBody, /No author credentials/);
  assert.ok(!world.emails[0].htmlBody.includes(other === 'SP' ? 'Sam Park' : 'Nia Price'), 'no other member is named');
  assert.ok(!/Accepted/.test(world.emails[0].htmlBody), 'no totals in member emails');
  assert.equal(P.podcSendMemberEmails(), 0, 'unchanged list is not sent again');
  assert.equal(world.emails.length, 1);
  world.ss.getSheetByName('Settings').getRange(1, 1, 20, 2).getValues().forEach((r, i) => { if (r[0] === 'Email members') world.ss.getSheetByName('Settings').getRange(i + 1, 2).setValue('no'); });
  world.props.PODC_MEMBER_MAIL = '{}';
  assert.equal(P.podcSendMemberEmails(), 0, 'switched off in Settings');

  // ---- Checker page.
  const list = plain(P.podcApiBriefs());
  assert.deepEqual(list.briefs.map((b) => b.name).sort(), ['Clean Neg', 'Messy Neg', 'Old Final Neg', 'Rotation Neg']);
  assert.ok(!JSON.stringify(list).includes('Sam Park'), 'the checker page never carries roster names');
  const report = plain(P.podcApiReport('M', false));
  assert.equal(report.summary.blocking, 1);
  assert.match(report.cards[0].problems.join(' '), /No author credentials/);
  assert.match(report.cards[0].link, /#heading=h\./);
  assert.throws(() => P.podcApiReport('not-a-listed-doc', false), /not on the list/);
  const before = world.batchUpdates.length;
  P.podcApiReport('M', false);
  assert.equal(world.batchUpdates.length, before, 'viewing a report changes nothing');
});

test('fix formatting changes fonts and sizes but no words', () => {
  const { world, P, PROG } = boot();
  const ugly = [B.tag('T'), { runs: [{ t: GOOD + ' ', size: 8, font: 'Arial', color: '#444444' }, { t: 'https://example.org/x', link: 'https://example.org/x', size: 8, font: 'Arial' }] }, Q(1)];
  world.setDoc('F', 'Format Neg', PROG, ugly);
  const before = world.docText('F');
  assert.equal(P.podcFixFormattingById_('F'), 1);
  assert.deepEqual(world.docText('F'), before);
  const audit = P.auditBlocks(P.docToBlocks(world.docs.F), { today: { y: 2026, m: 11, d: 28 } });
  assert.deepEqual(plain(audit.cards[0].warnings), []);
  assert.equal(P.podcFixFormattingById_('F'), 0, 'a second run finds nothing to do');
});

test('set up with missing settings explains what to fill in', () => {
  const { world, globals } = createWorld();
  const P = load(globals);
  P.podcSetup();
  assert.match(world.alerts[0], /fill in: In-progress folder link, Final folder link/);
  assert.equal(world.triggers.length, 0);
});

test('duplicate roster tags are reported and not used', () => {
  const { world, P } = boot();
  world.ss.getSheetByName('Roster').getRange(4, 1, 1, 4).setValues([['Second Sam', 'sp', true, '']]);
  const r = plain(P.readRoster_(world.ss));
  assert.deepEqual(r.duplicates, ['sp']);
  assert.equal(r.members.length, 2);
});
