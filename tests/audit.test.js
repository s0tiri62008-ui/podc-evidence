'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers/load');
const B = require('./helpers/builders');

const P = load();
const TODAY = { y: 2026, m: 11, d: 28 };
const plain = (x) => JSON.parse(JSON.stringify(x));
const codes = (list) => plain(list).map((p) => p.code);

// Invented sources only.
const CITE = 'Maria Lopez (agricultural economist at Fictional State University), Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, “Why Crop Rotations Pay.” Accessed October 20, 2026.';
const URL = 'https://example.org/rotations';
const QUOTE_A = '“Rotating corn with a legume raised yields in every trial we ran. ';
const QUOTE_B = 'Farms that rotated spent a third less on nitrogen fertilizer over five years.';
const QUOTE_C = ' The effect held in wet and dry seasons alike.”';

function goodCard(extra) {
  extra = extra || {};
  return [
    B.tag(extra.tag || 'Rotation raises yields'),
    B.cite(extra.cite || CITE, extra.url === undefined ? URL : extra.url, { cutBy: extra.cutBy }),
    B.quote(QUOTE_A, [QUOTE_B], QUOTE_C),
    B.analysis('Impact: rotation is cheaper than the plan.')
  ];
}

function audit(paragraphs, ctx) {
  const blocks = P.docToBlocks(B.makeDoc(paragraphs));
  return P.auditBlocks(blocks, Object.assign({ today: TODAY }, ctx || {}));
}

test('a correctly written card passes with no warnings', () => {
  const a = audit(goodCard());
  assert.equal(a.cards.length, 1);
  assert.equal(a.cards[0].status, 'pass');
  assert.deepEqual(codes(a.cards[0].problems), []);
  assert.deepEqual(codes(a.cards[0].warnings), []);
  assert.equal(a.cards[0].tag, 'Rotation raises yields');
  assert.equal(a.summary.failing, 0);
});

test('the card keeps its identity when its tag changes or it moves', () => {
  const a = audit(goodCard());
  const b = audit([B.tag('Something else first'), B.analysis('An analytic argument.')].concat(goodCard({ tag: 'A new tag' })));
  assert.equal(a.cards[0].id, b.cards[0].id);
  const c = audit(goodCard({ url: 'https://example.org/other' }));
  assert.notEqual(a.cards[0].id, c.cards[0].id);
});

test('each missing citation part is reported in plain words', () => {
  const cases = [
    ['Maria Lopez, Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, “T.” Accessed October 20, 2026.', 'credentials.missing'],
    ['Maria Lopez (economist), Prairie Policy Review, March 3, 2025, “T.” Accessed October 20, 2026.', 'description.missing'],
    ['Maria Lopez (economist), PPR (quarterly journal on farm policy), March 3, 2025, “T.” Accessed October 20, 2026.', 'publication.name'],
    ['Maria Lopez (economist), Prairie Policy Review (quarterly journal on farm policy), “T.” Accessed October 20, 2026.', 'date.missing'],
    ['Maria Lopez (economist), Prairie Policy Review (quarterly journal on farm policy), August 4, 0000, “T.” Accessed October 20, 2026.', 'date.impossible'],
    ['Maria Lopez (economist), Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, “T.”', 'access.missing'],
    ['Maria Lopez (economist), Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, “T.” Accessed June 7, 6767.', 'access.impossible'],
    ['Maria Lopez (economist), Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, Why Rotations Pay. Accessed October 20, 2026.', 'title.missing'],
    ['Maria Lopez et al. (economists), Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, “T.” Accessed October 20, 2026.', 'author.etal'],
    ['Fictional Grain Council (trade group for grain growers), March 3, 2025, “T.” Accessed October 20, 2026.', 'author.missing'],
    ['Lopez, Maria. “T.” Prairie Policy Review, 3 Mar. 2025. Accessed 20 Oct. 2026.', 'author.order']
  ];
  for (const [citeText, code] of cases) {
    const a = audit(goodCard({ cite: citeText }));
    assert.ok(codes(a.cards[0].problems).includes(code), code + ' expected, got ' + codes(a.cards[0].problems).join(','));
    assert.equal(a.cards[0].status, 'fail');
  }
});

test('explicit "No credentials provided" and "No date provided" are accepted', () => {
  const a = audit(goodCard({ cite: 'Maria Lopez (No credentials provided), Prairie Policy Review (quarterly journal on farm policy), No date provided, “T.” Accessed October 20, 2026.' }));
  assert.deepEqual(codes(a.cards[0].problems), []);
});

test('missing and malformed links are rejected', () => {
  assert.ok(codes(audit(goodCard({ url: null })).cards[0].problems).includes('link.missing'));
  const broken = [B.tag('T'), { runs: [{ t: CITE + ' Https:/:example.org/x', size: 10, font: B.TNR }] }, B.quote(QUOTE_A, [QUOTE_B], QUOTE_C)];
  assert.ok(codes(audit(broken).cards[0].problems).includes('link.malformed'));
});

test('quote rules: quotation marks, underline, ellipsis', () => {
  const noMarks = [B.tag('T'), B.cite(CITE, URL), B.quote('Rotating corn with a legume raised yields in every trial we ran across the whole region. ', [QUOTE_B])];
  assert.ok(codes(audit(noMarks).cards[0].problems).includes('quote.marks'));

  const noUnderline = [B.tag('T'), B.cite(CITE, URL), B.quote(QUOTE_A + QUOTE_B + QUOTE_C)];
  assert.deepEqual(codes(audit(noUnderline).cards[0].problems), ['quote.underline']);

  const ellipsis = [B.tag('T'), B.cite(CITE, URL), B.quote('“Rotating corn ... raised yields. ', [QUOTE_B], QUOTE_C)];
  assert.deepEqual(codes(audit(ellipsis).cards[0].problems), ['quote.ellipsis']);

  const original = [B.tag('T'), B.cite(CITE, URL), B.quote('“Rotating corn ... [ellipsis in original] raised yields. ', [QUOTE_B], QUOTE_C)];
  assert.deepEqual(codes(audit(original).cards[0].problems), []);
});

test('a short quoted definition counts as a quote', () => {
  const a = audit([B.tag('Definition of reform'), B.cite('No author provided, Fictional Dictionary (dictionary for learners of English), September 28, 2026, “reform.” Accessed October 3, 2026.', 'https://example.org/reform'), B.quote(['“to make better”']), B.analysis('T: they abolish, not reform.')]);
  assert.equal(a.cards[0].status, 'pass');
  assert.deepEqual(codes(a.cards[0].warnings), ['quote.midsentence']);
});

test('citation and quote in one paragraph are separated', () => {
  const para = { runs: [{ t: CITE + ' ', size: 10, font: B.TNR }, { t: URL, link: URL, size: 10, font: B.TNR }, { t: '      “Rotating corn with a legume raised yields in every trial we ran. ', size: 12, font: B.TNR }, { t: QUOTE_B, u: true, size: 12, font: B.TNR }, { t: '”', size: 12, font: B.TNR }] };
  const a = audit([B.tag('T'), para]);
  assert.equal(a.cards.length, 1);
  assert.deepEqual(codes(a.cards[0].problems), []);
  assert.ok(a.cards[0].card.quote.text.startsWith('“Rotating corn'));
  assert.ok(!/Rotating/.test(a.cards[0].card.cite.text));
});

test('a quote may continue into a second paragraph that carries a link and a year', () => {
  const second = { runs: [{ t: 'Prices fell in the ', size: 12, font: B.TNR }, { t: 'late 1990s', link: 'https://example.org/history', size: 12, font: B.TNR }, { t: ', and payments in 1999 kept many farms open.”', u: true, size: 12, font: B.TNR }] };
  const a = audit([B.tag('T'), B.cite(CITE, URL), B.quote('“Subsidies have averaged a steady share of farm income since the program began.'), second]);
  assert.equal(a.cards.length, 1);
  assert.deepEqual(codes(a.cards[0].problems), []);
});

test('italic text after a citation is a paraphrase, not a card', () => {
  const a = audit([B.tag('T'), B.cite(CITE, URL), B.analysis('The article describes the fires as wind-driven. This is a paraphrase, not a quotation.')]);
  assert.equal(a.cards[0].status, 'paraphrase');
  assert.equal(a.summary.cards, 0);
  assert.equal(a.summary.failing, 0);
});

test('analytic arguments with no citation are ignored', () => {
  const a = audit([B.tag('Lack of specifics'), { runs: [{ t: 'Which office would run the program? The plan never says, and that gap is their burden.', size: 12, font: B.TNR }] }, B.tag('Savings claim outdated'), B.analysis('Their evidence is a decade old.')]);
  assert.equal(a.cards.length, 0);
  assert.equal(a.orphans.length, 0);
});

test('quoted, underlined text with no citation is reported', () => {
  const a = audit([B.tag('T'), B.quote('“Rotating corn with a legume raised yields in every trial we ran, and the gain was largest on the poorest soils. ', [QUOTE_B], QUOTE_C)]);
  assert.equal(a.cards.length, 0);
  assert.equal(a.orphans.length, 1);
  assert.equal(a.summary.failing, 1);
});

test('a link alone on a line is not a card, and table-of-contents lines are skipped', () => {
  const a = audit([{ toc: [{ runs: [{ t: 'Rotation raises yields 2', link: '#heading=h.1' }] }] }].concat(goodCard(), [B.tag('Bill text'), { runs: [{ t: 'https://example.gov/bill/123', link: 'https://example.gov/bill/123' }] }]));
  assert.equal(a.cards.length, 1);
  assert.equal(a.cards[0].status, 'pass');
});

test('a second card under one tag gets a warning, and a missing tag is rejected', () => {
  const two = goodCard().concat([B.cite(CITE, 'https://example.org/second'), B.quote(QUOTE_A, [QUOTE_B], QUOTE_C)]);
  const a = audit(two);
  assert.equal(a.cards.length, 2);
  assert.ok(codes(a.cards[1].warnings).includes('tag.shared'));
  const none = audit([B.cite(CITE, URL), B.quote(QUOTE_A, [QUOTE_B], QUOTE_C)]);
  assert.ok(codes(none.cards[0].problems).includes('tag.missing'));
});

test('contributor tag is required only where asked, and must be on the roster', () => {
  const roster = { sp: 'SP', np: 'NP' };
  assert.deepEqual(codes(audit(goodCard(), { requireTag: true, rosterTags: roster }).cards[0].problems), ['contributor.missing']);
  assert.deepEqual(codes(audit(goodCard({ cutBy: 'ZZ' }), { requireTag: true, rosterTags: roster }).cards[0].problems), ['contributor.unknown']);
  const ok = audit(goodCard({ cutBy: 'sp' }), { requireTag: true, rosterTags: roster });
  assert.deepEqual(codes(ok.cards[0].problems), []);
  assert.equal(ok.cards[0].contributor, 'sp');
  assert.deepEqual(codes(audit(goodCard(), { requireTag: false, rosterTags: roster }).cards[0].problems), []);
  // The tag does not change the card's identity.
  assert.equal(ok.cards[0].id, audit(goodCard()).cards[0].id);
});

test('formatting problems are warnings only', () => {
  const a = audit([B.tag('T'), { runs: [{ t: CITE + ' ', size: 8, font: 'Arial' }, { t: URL, link: URL, size: 8, font: 'Arial' }] }, B.quote(QUOTE_A, [QUOTE_B], QUOTE_C)]);
  assert.equal(a.cards[0].status, 'pass');
  assert.deepEqual(codes(a.cards[0].warnings), ['format']);
  assert.match(a.cards[0].warnings[0].msg, /citation font is not Times New Roman; citation is not 10 pt/);
});

/* ---------- the card record and credit ---------- */

const BRIEF = { id: 'docA', name: 'Rotation Neg', url: 'https://docs.google.com/document/d/docA/edit', mode: 'progress' };
const ROSTER = { sp: 'SP', np: 'NP' };

function run(rows, paragraphs, opts, brief) {
  brief = brief || BRIEF;
  const blocks = P.docToBlocks(B.makeDoc(paragraphs));
  const byId = {};
  rows.forEach((r) => { byId[r.id] = r; });
  const a = P.auditBlocks(blocks, {
    today: TODAY, rosterTags: ROSTER,
    requireTag: (id) => brief.mode === 'progress' && !(opts && opts.baseline) && !(byId[id] && byId[id].prelaunch)
  });
  return P.reconcileBrief(rows, brief, a, Object.assign({ now: '2026-11-28T10:00:00Z', rosterTags: ROSTER }, opts || {}));
}

test('a new passing card is credited once to its tag', () => {
  let rows = [];
  let r = run(rows, goodCard({ cutBy: 'SP' }));
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].credited, 'SP');
  assert.deepEqual(plain(r.events).map((e) => e.type), ['new', 'credited']);
  r = run(r.rows, goodCard({ cutBy: 'SP' }), { now: '2026-11-29T10:00:00Z' });
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].creditedOn, '2026-11-28T10:00:00Z');
  assert.equal(r.events.length, 0);
});

test('a failing card is credited when it is fixed, not before', () => {
  const failing = goodCard({ cutBy: 'SP', cite: 'Maria Lopez, Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, “Why Crop Rotations Pay.” Accessed October 20, 2026.' });
  let r = run([], failing);
  assert.equal(r.rows[0].credited, '');
  assert.equal(r.rows[0].status, 'fail');
  assert.match(r.rows[0].problems, /No author credentials/);
  r = run(r.rows, goodCard({ cutBy: 'SP' }), { now: '2026-12-01T10:00:00Z' });
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].credited, 'SP');
  assert.equal(r.rows[0].creditedOn, '2026-12-01T10:00:00Z');
});

test('cards that existed before launch are never credited', () => {
  let r = run([], goodCard(), { baseline: true });
  assert.equal(r.rows[0].prelaunch, true);
  assert.equal(r.rows[0].status, 'pass');
  r = run(r.rows, goodCard({ cutBy: 'SP' }));
  assert.equal(r.rows[0].credited, '');
});

test('changing the tag later flags the card and leaves credit where it was', () => {
  let r = run([], goodCard({ cutBy: 'SP' }));
  r = run(r.rows, goodCard({ cutBy: 'NP' }));
  assert.equal(r.rows[0].credited, 'SP');
  assert.equal(r.rows[0].contributor, 'SP');
  assert.match(r.rows[0].flags, /Tag changed from SP to NP/);
  assert.deepEqual(plain(r.events).map((e) => e.type), ['tagChanged']);
});

test('removing the tag at finalization keeps the credit', () => {
  let r = run([], goodCard({ cutBy: 'SP' }));
  r = run(r.rows, goodCard(), {}, Object.assign({}, BRIEF, { mode: 'final' }));
  assert.equal(r.rows[0].credited, 'SP');
  assert.equal(r.rows[0].status, 'pass');
  assert.equal(r.rows[0].flags, '');
});

test('editing the quote text does not create a second card', () => {
  let r = run([], goodCard({ cutBy: 'SP' }));
  const edited = [B.tag('Rotation raises yields'), B.cite(CITE, URL, { cutBy: 'SP' }), B.quote(QUOTE_A, [QUOTE_B.replace('a third', 'one third')], QUOTE_C)];
  r = run(r.rows, edited);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].credited, 'SP');
});

test('deleting a card keeps its credit and marks it absent', () => {
  let r = run([], goodCard({ cutBy: 'SP' }));
  r = run(r.rows, [B.tag('Nothing here now'), B.analysis('All gone.')]);
  assert.equal(r.rows[0].present, false);
  assert.equal(r.rows[0].credited, 'SP');
});

test('the same card in a second brief counts once, and a different tag there is flagged', () => {
  let r = run([], goodCard({ cutBy: 'SP' }));
  const other = { id: 'docB', name: 'Generic Neg', url: 'https://docs.google.com/document/d/docB/edit', mode: 'progress' };
  r = run(r.rows, goodCard({ cutBy: 'NP' }), {}, other);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].credited, 'SP');
  assert.equal(r.rows[0].alsoIn, 'Generic Neg');
  assert.match(r.rows[0].flags, /under tag NP/);
  const totals = plain(P.computeTotals(r.rows, [{ name: 'S. P.', tag: 'SP' }, { name: 'N. P.', tag: 'NP' }]));
  assert.deepEqual(totals.map((t) => [t.tag, t.accepted]), [['SP', 1], ['NP', 0]]);
});

test('totals count accepted and currently failing cards per member', () => {
  const failing = goodCard({ tag: 'Second', cutBy: 'NP', url: 'https://example.org/two', cite: 'Maria Lopez, Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, “T.” Accessed October 20, 2026.' });
  const r = run([], goodCard({ cutBy: 'SP' }).concat(failing));
  const totals = plain(P.computeTotals(r.rows, [{ name: 'S. P.', tag: 'SP' }, { name: 'N. P.', tag: 'NP' }]));
  assert.deepEqual(totals.map((t) => [t.tag, t.accepted, t.failing]), [['SP', 1, 0], ['NP', 0, 1]]);
});

test('card links point at the tag heading', () => {
  const r = run([], goodCard({ cutBy: 'SP' }));
  assert.match(r.rows[0].link, /^https:\/\/docs\.google\.com\/document\/d\/docA\/edit\?tab=t\.0#heading=h\.\d+$/);
});

test('a paraphrase or link-less card keeps its identity when its tag is removed', () => {
  const para = (cutBy) => [B.tag('T'), B.cite(CITE, URL, { cutBy }), B.analysis('The article describes the fires as wind-driven.')];
  assert.equal(audit(para('SP')).cards[0].id, audit(para()).cards[0].id);
  const noLink = (cutBy) => [B.tag('T'), B.cite(CITE, null, { cutBy }), B.quote(QUOTE_A, [QUOTE_B], QUOTE_C)];
  assert.equal(audit(noLink('SP')).cards[0].id, audit(noLink()).cards[0].id);
});
