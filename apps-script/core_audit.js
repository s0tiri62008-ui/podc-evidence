/**
 * PODC Evidence — audits a brief and keeps the card record straight.
 * Pure JavaScript. The Google side reads documents and sheets and hands plain data in.
 */

/** A card is identified by its source link plus its quoted text, so it survives being moved or re-tagged. */
function cardFingerprint(cite, card) {
  // The contributor tag is left out, so removing it at finalization never changes a card's identity.
  var citeText = normForCompare(String(card.cite.text).replace(/[\s.,;]*\bcut\s+by\s*:?\s*[A-Za-z][A-Za-z0-9]{0,7}\b[\s.]*$/i, ''));
  var key = cite.sourceUrl ? urlKey(cite.sourceUrl) : 'nolink:' + citeText.slice(0, 80);
  var q = normForCompare(card.quote.text);
  // The leading letter keeps spreadsheets from reading an all-digit ID as a number.
  return { id: 'c' + hash53(key + '|' + (q || 'cite:' + citeText.slice(0, 160))), urlKey: key, quoteKey: q.slice(0, 60) };
}

function paragraphRanges(parts) {
  var out = [], seen = {};
  parts.forEach(function (p) {
    if (p.start == null || p.end == null) return;
    var k = (p.tabId || '') + ':' + p.start;
    if (seen[k]) return;
    seen[k] = 1;
    out.push({ start: p.start, end: p.end, tabId: p.tabId || null, shading: p.shading || null, partOf: p.partOf != null ? p.partOf : p.i });
  });
  return out;
}

/**
 * Checks every card in a list of blocks.
 * ctx: { today, rosterTags, checkFormat, requireTag: boolean or function(cardId) }
 */
function auditBlocks(blocks, ctx) {
  ctx = ctx || {};
  var seg = segmentCards(blocks);
  var firstById = {}, cards = [];
  seg.cards.forEach(function (card, n) {
    var base = { today: ctx.today, rosterTags: ctx.rosterTags, checkFormat: ctx.checkFormat, requireTag: false };
    var res = checkCard(card, base);
    var fp = cardFingerprint(res.cite, card);
    var need = typeof ctx.requireTag === 'function' ? ctx.requireTag(fp.id) : !!ctx.requireTag;
    if (need && !card.paraphrase) {
      base.requireTag = true;
      res = checkCard(card, base);
    }
    var entry = {
      id: fp.id, urlKey: fp.urlKey, quoteKey: fp.quoteKey, n: n + 1,
      tabId: card.tabId,
      tag: card.tag ? card.tag.text : '',
      tagHeadingId: card.tag && card.tag.isHeadingStyle ? card.tag.headingId : null,
      contributor: res.cite.contributor || '',
      title: res.cite.title || '',
      sourceUrl: res.cite.sourceUrl || '',
      citePreview: card.cite.text.slice(0, 140),
      problems: res.problems, warnings: res.warnings,
      status: card.paraphrase ? 'paraphrase' : (res.problems.length ? 'fail' : 'pass'),
      citeRanges: paragraphRanges(card.cite.parts),
      card: card, duplicateOf: null
    };
    if (firstById[fp.id] != null) {
      entry.duplicateOf = firstById[fp.id];
      entry.warnings = entry.warnings.concat([{ code: 'duplicate', msg: 'This card appears earlier in the same brief (card ' + firstById[fp.id] + ').' }]);
    } else {
      firstById[fp.id] = n + 1;
    }
    cards.push(entry);
  });
  var orphans = seg.orphans.map(function (o) {
    return {
      tag: o.tag, tabId: o.tabId, preview: o.text.slice(0, 140),
      range: { start: o.block.start, end: o.block.end, tabId: o.block.tabId || null, shading: o.block.shading || null },
      problem: { code: 'cite.none', msg: 'Quoted, underlined text with no citation above it. Add the citation, or put the text in italics if it is your own analysis.' }
    };
  });
  var failing = cards.filter(function (c) { return c.status === 'fail'; }).length + orphans.length;
  return {
    cards: cards, orphans: orphans,
    summary: {
      cards: cards.filter(function (c) { return c.status !== 'paraphrase'; }).length,
      failing: failing,
      passing: cards.filter(function (c) { return c.status === 'pass'; }).length,
      paraphrases: cards.filter(function (c) { return c.status === 'paraphrase'; }).length,
      withWarnings: cards.filter(function (c) { return c.warnings.length > 0; }).length
    }
  };
}

function joinMessages(list) {
  return list.map(function (x) { return x.msg; }).join(' | ');
}

function quoteKeysSimilar(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  var n = Math.min(a.length, b.length, 40);
  if (n >= 20 && a.slice(0, n) === b.slice(0, n)) return true;
  var ta = a.split(' '), tb = {}, hit = 0;
  b.split(' ').forEach(function (w) { tb[w] = 1; });
  ta.forEach(function (w) { if (tb[w]) hit++; });
  return ta.length >= 4 && hit / ta.length >= 0.7;
}

function canonicalTag(tag, rosterTags) {
  if (!tag) return '';
  var hit = rosterTags && rosterTags[String(tag).toLowerCase()];
  return typeof hit === 'string' ? hit : String(tag);
}

/**
 * Brings the card record up to date with one brief's audit.
 *
 * rows   every card row the tracker holds (objects; this function edits and returns them)
 * brief  { id, name, url, mode } where mode is 'progress', 'final' or 'legacy'
 * opts   { now: ISO string, baseline: boolean, rosterTags: { sp: 'SP' } }
 *
 * Credit rules: a card is credited once, to the first contributor tag seen on it, the first time it
 * passes every rejection rule. Cards that existed before launch (baseline) are never credited.
 * Credit is never moved or removed afterwards.
 */
function reconcileBrief(rows, brief, audit, opts) {
  opts = opts || {};
  var now = opts.now || new Date().toISOString();
  var events = [], byId = {}, auditedIds = {};
  rows.forEach(function (r) { byId[r.id] = r; });
  audit.cards.forEach(function (c) { auditedIds[c.id] = 1; });
  var seenHere = {};

  audit.cards.forEach(function (c) {
    if (c.duplicateOf != null) return;
    var row = byId[c.id];
    if (!row) {
      // An edited quote changes the fingerprint. Treat it as the same card when the old one has
      // vanished from this brief and the link and wording still match.
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r.briefId === brief.id && !auditedIds[r.id] && !seenHere[r.id] && r.urlKey === c.urlKey && quoteKeysSimilar(r.quoteKey, c.quoteKey)) {
          delete byId[r.id];
          r.id = c.id;
          byId[c.id] = r;
          row = r;
          break;
        }
      }
    }
    var tagNow = canonicalTag(c.contributor, opts.rosterTags);
    if (!row) {
      row = {
        id: c.id, briefId: brief.id, briefName: brief.name, tag: c.tag,
        contributor: tagNow, currentTag: tagNow, status: c.status,
        problems: '', warnings: '', firstSeen: now, lastSeen: now,
        credited: '', creditedOn: '', present: true, prelaunch: !!opts.baseline,
        flags: '', alsoIn: '', approved: false, link: '', sourceUrl: c.sourceUrl,
        urlKey: c.urlKey, quoteKey: c.quoteKey, title: c.title
      };
      rows.push(row);
      byId[row.id] = row;
      events.push({ type: 'new', id: row.id, brief: brief.name, tag: c.tag, contributor: tagNow });
    } else if (row.briefId !== brief.id) {
      if (row.present) {
        // Same card in a second brief: it counts once, for whoever was first.
        var names = row.alsoIn ? row.alsoIn.split(' | ') : [];
        if (names.indexOf(brief.name) === -1) names.push(brief.name);
        row.alsoIn = names.join(' | ');
        if (tagNow && row.contributor && tagNow.toLowerCase() !== row.contributor.toLowerCase()) {
          addFlag(row, 'Also in “' + brief.name + '” under tag ' + tagNow);
          events.push({ type: 'tagConflict', id: row.id, brief: brief.name, first: row.contributor, other: tagNow });
        }
        return;
      }
      row.briefId = brief.id;
      row.briefName = brief.name;
    }
    seenHere[row.id] = 1;
    row.present = true;
    row.briefName = brief.name;
    row.tag = c.tag;
    row.status = c.status;
    row.problems = joinMessages(c.problems);
    row.warnings = joinMessages(c.warnings);
    row.lastSeen = now;
    row.link = cardLink(brief, c);
    row.sourceUrl = c.sourceUrl;
    row.title = c.title || row.title;
    row.urlKey = c.urlKey;
    row.quoteKey = c.quoteKey;
    if (tagNow) {
      if (!row.contributor) {
        row.contributor = tagNow;
      } else if (tagNow.toLowerCase() !== row.contributor.toLowerCase() && tagNow.toLowerCase() !== String(row.currentTag || '').toLowerCase()) {
        addFlag(row, 'Tag changed from ' + row.contributor + ' to ' + tagNow);
        events.push({ type: 'tagChanged', id: row.id, brief: brief.name, first: row.contributor, now: tagNow, tag: c.tag });
      }
      row.currentTag = tagNow;
    }
    var onRoster = !opts.rosterTags || !!opts.rosterTags[String(row.contributor).toLowerCase()];
    if (!row.credited && !row.prelaunch && c.status === 'pass' && row.contributor && onRoster) {
      row.credited = row.contributor;
      row.creditedOn = now;
      events.push({ type: 'credited', id: row.id, brief: brief.name, contributor: row.contributor, tag: c.tag });
    }
  });

  rows.forEach(function (r) {
    if (r.briefId === brief.id && r.present && !seenHere[r.id]) {
      r.present = false;
      r.lastSeen = r.lastSeen || now;
    }
  });
  return { rows: rows, events: events };
}

function addFlag(row, text) {
  var list = row.flags ? row.flags.split(' | ') : [];
  if (list.indexOf(text) === -1) list.push(text);
  row.flags = list.join(' | ');
}

/** Link straight to the card's tag when it is a real heading, otherwise to the brief. */
function cardLink(brief, c) {
  var url = String(brief.url || '').replace(/[?#].*$/, '');
  if (!url) return '';
  var q = c.tabId ? '?tab=' + c.tabId : '';
  return url + q + (c.tagHeadingId ? '#heading=' + c.tagHeadingId : '');
}

/**
 * Totals per roster member. roster: [{ name, tag, active }].
 * Returns [{ name, tag, accepted, failing, waiting, firstCredit, lastCredit }] plus a row for tags not on the roster.
 */
function computeTotals(rows, roster) {
  var byTag = {}, out = [];
  (roster || []).forEach(function (m) {
    if (!m.tag) return;
    var t = { name: m.name, tag: m.tag, accepted: 0, failing: 0, firstCredit: '', lastCredit: '' };
    byTag[String(m.tag).toLowerCase()] = t;
    out.push(t);
  });
  var other = { name: '(tag not on roster)', tag: '', accepted: 0, failing: 0, firstCredit: '', lastCredit: '' };
  rows.forEach(function (r) {
    if (r.credited) {
      var t = byTag[String(r.credited).toLowerCase()] || other;
      t.accepted++;
      if (!t.firstCredit || r.creditedOn < t.firstCredit) t.firstCredit = r.creditedOn;
      if (!t.lastCredit || r.creditedOn > t.lastCredit) t.lastCredit = r.creditedOn;
    } else if (r.present && r.status === 'fail' && !r.prelaunch && r.contributor) {
      (byTag[String(r.contributor).toLowerCase()] || other).failing++;
    }
  });
  if (other.accepted || other.failing) out.push(other);
  return out;
}
