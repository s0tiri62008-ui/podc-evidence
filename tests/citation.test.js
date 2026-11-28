'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers/load');

const P = load();
const plain = (x) => JSON.parse(JSON.stringify(x));
const TODAY = { y: 2026, m: 11, d: 28 };
// Every source below is invented for testing.
const GOOD = 'Maria Lopez (agricultural economist at Fictional State University), Prairie Policy Review (quarterly journal on farm policy), March 3, 2025, “Why Crop Rotations Pay.” Accessed October 20, 2026. https://example.org/rotations Cut by SP.';

test('reads every part of a citation in the club layout', () => {
  const c = P.parseCitation(GOOD, []);
  assert.equal(c.layout, 'club');
  assert.deepEqual(plain(c.authors).map((a) => a.name), ['Maria Lopez']);
  assert.equal(c.credentials.length, 1);
  assert.equal(c.publication, 'Prairie Policy Review');
  assert.equal(c.description, 'quarterly journal on farm policy');
  assert.deepEqual([c.pubDate.date.y, c.pubDate.date.m, c.pubDate.date.d], [2025, 3, 3]);
  assert.equal(c.title, 'Why Crop Rotations Pay');
  assert.deepEqual([c.accessed.date.y, c.accessed.date.m, c.accessed.date.d], [2026, 10, 20]);
  assert.equal(c.sourceUrl, 'https://example.org/rotations');
  assert.equal(c.contributor, 'SP');
  assert.equal(c.noAuthor, false);
});

test('accepts an explicit no-author citation', () => {
  const c = P.parseCitation('No author provided, Fictional Grain Council (trade group for grain growers), June 2024, “Annual Outlook.” Accessed 10/21/2026. https://example.org/outlook', []);
  assert.equal(c.noAuthor, true);
  assert.equal(c.authors.length, 0);
  assert.equal(c.publication, 'Fictional Grain Council');
  assert.equal(c.pubDate.date.precision, 'month');
  assert.equal(c.accessed.date.d, 21);
});

test('an organisation in the author position is not treated as a person', () => {
  const c = P.parseCitation('Fictional Department of Soil, Office of Tillage (state agency that sets tillage rules), May 1, 2023, “Tillage Rules.” Accessed October 2, 2026. https://example.gov/t', []);
  assert.equal(c.authors.length, 0);
  assert.equal(c.noAuthor, false);
  assert.equal(c.publication, 'Fictional Department of Soil, Office of Tillage');
  assert.ok(c.description);
});

test('recognises citation-generator output as a different layout', () => {
  const c = P.parseCitation('Lopez, Maria. “Why Crop Rotations Pay.” Prairie Policy Review, 3 Mar. 2025, https://example.org/r. Accessed 20 Oct. 2026.', []);
  assert.equal(c.layout, 'other');
  assert.equal(c.lastFirst, true);
  assert.equal(c.accessed.date.m, 10);
});

test('handles several authors sharing one credentials note', () => {
  const c = P.parseCitation('Ana Ruiz, Ben Okafor, and Chen Wei (authors of a review of 40 field trials), Fictional Soil Science Program (interagency research program), December 2021, “Cover Crops at Scale.” Report 19-S; final report, Abstract. Accessed October 20, 2026. https://example.org/cc.pdf', []);
  assert.deepEqual(plain(c.authors).map((a) => a.name), ['Ana Ruiz', 'Ben Okafor', 'Chen Wei']);
  assert.equal(c.credentials.length, 1);
  assert.equal(c.publication, 'Fictional Soil Science Program');
  assert.equal(c.pubDate.date.y, 2021);
});

test('handles two authors with their own credentials and a comma before the parenthesis', () => {
  const c = P.parseCitation('Ana Ruiz (soil scientist) and Ben Okafor,(farm policy analyst), Fictional Resources Institute (research group on land use), [no date given], “Smarter Payments.” Accessed October 4, 2026. https://example.org/sp', []);
  assert.deepEqual(plain(c.authors).map((a) => a.name), ['Ana Ruiz', 'Ben Okafor']);
  assert.equal(c.credentials.length, 2);
  assert.equal(c.publication, 'Fictional Resources Institute');
  assert.equal(c.noDateStated, true);
  assert.equal(c.pubDate, null);
});

test('keeps a multi-part publication name together', () => {
  const c = P.parseCitation('Dana Park (author of the cited study), Fictional Forest Agency, Northern Research Station (federal research unit), April 5, 2024, “Thinning and Fire.” Accessed October 20, 2026. https://example.gov/x', []);
  assert.deepEqual(plain(c.authors).map((a) => a.name), ['Dana Park']);
  assert.equal(c.publication, 'Fictional Forest Agency, Northern Research Station');
});

test('a year inside a "no date" note is not taken as the publication date', () => {
  const c = P.parseCitation('No author provided, Fictional Forest Agency (federal land agency), [undated; discusses FY 2022], “Barriers Report.” Accessed October 20, 2026. https://example.gov/b', []);
  assert.equal(c.noDateStated, true);
  assert.equal(c.pubDate, null);
  assert.equal(c.publication, 'Fictional Forest Agency');
});

test('the word "access" inside a title is not the access date', () => {
  const c = P.parseCitation('No author provided, Fictional Farm Bureau (member organization of farmers), December 5, 2025, “Agency to Expand Insurance Access for Growers.” Accessed November 18, 2026. https://example.org/a', []);
  assert.equal(c.title, 'Agency to Expand Insurance Access for Growers');
  assert.equal(c.accessed.date.d, 18);
});

test('numbers that are not dates are left alone', () => {
  assert.equal(P.findDates('H.R. 2091 and DOI 10.1029/2023EF003778 and page 2014-15', true).length, 0);
  assert.equal(P.findDates('Report 2024', true).length, 1);
  const d = P.findDates('04 August 0000', false)[0];
  assert.equal(d.y, 0);
  assert.match(P.dateProblem(d, TODAY), /not possible/);
  assert.match(P.dateProblem(P.findDates('June 7, 6767', false)[0], TODAY), /future/);
  assert.equal(P.dateProblem(P.findDates('February 29, 2024', false)[0], TODAY), '');
  assert.match(P.dateProblem(P.findDates('February 30, 2024', false)[0], TODAY), /does not exist/);
});

test('reads the access-date spellings seen in real briefs', () => {
  const forms = ['Accessed 3 October 2026', 'Accessed :9/29/26', 'Access date: Oct. 11, 2026', 'Date Accessed: November 16, 2026', 'accessed september 28,2026', 'Accessed 9 15 2026', 'Date accessed 11/19/2026'];
  for (const f of forms) {
    const c = P.parseCitation('No author provided, Fictional Review (a review), May 2, 2024, “T.” https://example.org/t ' + f, []);
    assert.ok(c.accessed && c.accessed.date, f);
    assert.equal(c.accessed.date.y, 2026, f);
  }
});

test('picks the source link, not a link inside a description', () => {
  const c = P.parseCitation('Maria Lopez (economist), Prairie Policy Review (published by https://example.edu/press for farm policy readers), March 3, 2025, “T.” Accessed October 20, 2026. https://example.org/real', ['https://example.edu/press', 'https://example.org/real']);
  assert.equal(c.sourceUrl, 'https://example.org/real');
});

test('spots abbreviations and web addresses used as publication names', () => {
  assert.equal(P.publicationNameProblem('FGC'), 'abbreviation');
  assert.equal(P.publicationNameProblem('farmnews.example.com'), 'web-address');
  assert.equal(P.publicationNameProblem('Prairie Policy Review'), '');
});

test('person-name test', () => {
  for (const n of ['Maria Lopez', 'Kimberley T. Davis', 'Tara O’Neill Hayes', 'Jan van der Berg', 'Dr. Faith Parum, Ph.D.', 'J. Morgan Varner']) assert.equal(P.looksLikePersonName(n), true, n);
  for (const n of ['USDA Forest Service', 'National Institute of Soil', 'Editor in Chief Staff', 'Lopez', 'Fictional Grain Council']) assert.equal(P.looksLikePersonName(n), false, n);
});

test('link checks', () => {
  assert.equal(P.isWellFormedUrl('https://example.org/a?b=1'), true);
  assert.equal(P.isWellFormedUrl('Https:/:example.com/a'), false);
  assert.equal(P.hasBrokenLinkText('see Https:/:example.com/news'), true);
  assert.equal(P.hasBrokenLinkText('see https://example.com/news'), false);
  assert.equal(P.urlKey('https://www.Example.org/a/?utm_source=x#frag'), P.urlKey('http://example.org/a'));
});
