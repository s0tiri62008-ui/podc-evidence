/**
 * PODC Evidence — the checker page.
 *
 * Published as a web app that runs as the club account, so students never grant any permission.
 * It shows brief names and what is wrong with each card. It never shows totals or the roster,
 * and it only opens documents that are already listed on the Briefs tab.
 */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Checker')
    .setTitle('PODC Evidence Checker')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function podcApiBriefs() {
  var ss = podcSpreadsheet_();
  var briefs = readBriefs_(ss), list = [];
  for (var id in briefs) {
    var b = briefs[id];
    if (b.status === STATUS_GONE) continue;
    list.push({ id: b.id, name: b.name, status: b.status, cards: b.cards, failing: b.failing, blocking: b.blocking, checkedAt: b.checkedAt, url: b.url });
  }
  var order = {};
  order[STATUS_BOUNCED] = 0; order[STATUS_PROGRESS] = 1; order[STATUS_FINAL] = 2; order[STATUS_LEGACY] = 3;
  list.sort(function (a, b) { return (order[a.status] || 0) - (order[b.status] || 0) || String(a.name).localeCompare(String(b.name)); });
  return { briefs: list, layout: CLUB_LAYOUT_TEXT + ' Cut by TAG.' };
}

/**
 * The current state of one brief. With recheck, the tracker and the shading in the brief
 * are updated first (at most once every 30 seconds per brief).
 */
function podcApiReport(id, recheck) {
  var ss = podcSpreadsheet_();
  var briefs = readBriefs_(ss);
  var row = briefs[String(id)];
  if (!row || row.status === STATUS_GONE) throw new Error('That brief is not on the list.');
  var note = '';
  if (recheck) {
    var cache = CacheService.getScriptCache(), key = 'recheck:' + row.id;
    if (cache.get(key)) {
      note = 'This brief was re-checked a moment ago. Showing the current result.';
    } else {
      cache.put(key, '1', 30);
      var r = podcAuditRun_({ onlyId: row.id });
      if (r.locked) note = 'Another check is running, so highlights were not updated this time.';
      row = readBriefs_(ss)[row.id] || row;
    }
  }
  var roster = readRoster_(ss), byId = {};
  readCards_(ss).forEach(function (r) { byId[r.id] = r; });
  var now = podcNow_();
  var doc = Docs.Documents.get(row.id, { includeTabsContent: true });
  var mode = row.mode;
  var audit = auditBlocks(docToBlocks(doc), {
    today: todayParts(now), rosterTags: roster.tags,
    requireTag: function (cardId) {
      var known = byId[cardId];
      return mode === 'progress' && !(known && (known.prelaunch || known.credited));
    }
  });
  var brief = { id: row.id, name: row.name, url: row.url, mode: mode };
  var cards = audit.cards.map(function (c) {
    var known = byId[c.id];
    return {
      n: c.n, tag: c.tag || '(no tag)', status: c.status,
      blocking: c.status === 'fail' && !(known && known.prelaunch),
      existing: !!(known && known.prelaunch),
      problems: c.problems.map(function (p) { return p.msg; }),
      warnings: c.warnings.map(function (w) { return w.msg; }),
      cite: c.citePreview, link: cardLink(brief, c)
    };
  });
  var orphans = audit.orphans.map(function (o) {
    return { tag: o.tag || '(no tag)', preview: o.preview, problem: o.problem.msg, link: row.url };
  });
  return {
    id: row.id, name: row.name, url: row.url, status: row.status, mode: mode, note: note,
    checkedAt: Utilities.formatDate(now, Session.getScriptTimeZone(), 'MMM d, h:mm a'),
    summary: {
      cards: audit.summary.cards, failing: audit.summary.failing,
      blocking: cards.filter(function (c) { return c.blocking; }).length + (row.existing ? 0 : orphans.length),
      passing: audit.summary.passing, paraphrases: audit.summary.paraphrases
    },
    cards: cards, orphans: orphans
  };
}
