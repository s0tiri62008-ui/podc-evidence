/**
 * PODC Evidence — menu, setup, the hourly audit, finalizing, the digest.
 * This file talks to Google services. The rules themselves live in the core_ files.
 */

var AUDIT_TIME_BUDGET_MS = 4.5 * 60 * 1000;
var STATUS_PROGRESS = 'In progress';
var STATUS_FINAL = 'Final';
var STATUS_LEGACY = 'Existing final (report only)';
var STATUS_BOUNCED = 'Moved back';
var STATUS_GONE = 'Not in a covered folder';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('PODC')
    .addItem('Check all briefs now', 'podcCheckAllNow')
    .addItem('Finalize ticked briefs', 'podcFinalizeTicked')
    .addItem('Fix formatting in a brief…', 'podcFixFormatting')
    .addItem('Send digest now', 'podcSendDigest')
    .addSeparator()
    .addItem('Set up', 'podcSetup')
    .addItem('Start new season…', 'podcStartNewSeason')
    .addToUi();
}

function podcNow_() {
  return typeof PODC_TEST_NOW !== 'undefined' && PODC_TEST_NOW ? new Date(PODC_TEST_NOW) : new Date();
}

function podcAlert_(msg) {
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { console.log(msg); }
}

/* ------------------------------------------------------------------ setup */

function podcSetup() {
  var ss = ensureTracker_();
  var settings = readSettings_(ss);
  var missing = [];
  if (!settings.progressFolderId) missing.push('In-progress folder link');
  if (!settings.finalFolderId) missing.push('Final folder link');
  if (missing.length) {
    podcAlert_('The tabs are ready. Now open the Settings tab and fill in: ' + missing.join(', ') + '. Add the members to the Roster tab, then run PODC > Set up again.');
    return;
  }
  try {
    DriveApp.getFolderById(settings.progressFolderId).getName();
    DriveApp.getFolderById(settings.finalFolderId).getName();
  } catch (e) {
    podcAlert_('One of the folder links in Settings could not be opened by this Google account. Check both links and that this account can edit those folders.');
    return;
  }
  var roster = readRoster_(ss);
  podcInstallTriggers_(ss, settings);
  var firstTime = !settings.launchDate;
  var result = podcAuditRun_({ baseline: firstTime });
  if (firstTime && result.complete) {
    writeSetting_(ss, 'Launch date', podcNow_());
    logEvent_(ss, 'Launched', 'Cards present at launch are recorded but never counted.');
  }
  var msg = firstTime
    ? (result.complete
      ? 'Set up is complete. ' + result.checked + ' briefs were read. Every card that exists today is marked “Before launch” and will not be counted. New cards count from now on.'
      : 'Set up has read ' + result.checked + ' briefs so far and ran out of time. Run PODC > Set up again to finish; counting starts once every brief has been read.')
    : 'Settings re-read and the schedule refreshed. ' + result.checked + ' briefs checked.';
  if (result.failed) msg += '\n\n' + result.failed + ' brief(s) could not be read. The Log tab says which and why.';
  if (!roster.members.length) msg += '\n\nThe Roster tab is empty. Add each member’s name and a unique tag.';
  if (roster.duplicates.length) msg += '\n\nThese tags appear more than once on the Roster and need to be made unique: ' + roster.duplicates.join(', ') + '.';
  if (!settings.coachEmails.length) msg += '\n\nNo coach emails are set, so no digest will be sent.';
  if (settings.emailMembers && roster.members.length && !roster.members.some(function (x) { return x.email; })) msg += '\n\nNo member has an email on the Roster, so members will not be emailed about failing cards.';
  podcAlert_(msg);
}

function podcInstallTriggers_(ss, settings) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var fn = t.getHandlerFunction();
    if (fn === 'podcHourly' || fn === 'podcSendDigest' || fn === 'podcOnEdit' || fn === 'podcSendMemberEmails') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('podcHourly').timeBased().everyHours(1).create();
  var days = { sunday: 'SUNDAY', monday: 'MONDAY', tuesday: 'TUESDAY', wednesday: 'WEDNESDAY', thursday: 'THURSDAY', friday: 'FRIDAY', saturday: 'SATURDAY' };
  var day = days[String(settings.digestDay).toLowerCase()] || 'MONDAY';
  ScriptApp.newTrigger('podcSendDigest').timeBased().onWeekDay(ScriptApp.WeekDay[day]).atHour(7).create();
  ScriptApp.newTrigger('podcOnEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('podcSendMemberEmails').timeBased().everyDays(1).atHour(16).create();
}

/* ------------------------------------------------------------------ audit */

function podcHourly() {
  var ss = podcSpreadsheet_();
  if (!readSettings_(ss).launchDate) return;   // not launched yet: Set up must finish first
  podcAuditRun_({});
}

function podcCheckAllNow() {
  var r = podcAuditRun_({ force: true });
  podcAlert_(r.locked ? 'A check is already running. Try again in a minute.'
    : r.checked + ' briefs checked.' + (r.failed ? ' ' + r.failed + ' could not be read (see the Log tab).' : '') + (r.complete ? '' : ' Time ran out before every brief was read; the rest will be checked on the next hourly run.'));
}

function listDocs_(folderId) {
  var out = [], it = DriveApp.getFolderById(folderId).getFilesByType('application/vnd.google-apps.document');
  while (it.hasNext()) out.push(it.next());
  return out;
}

/**
 * Reads every covered brief that changed since it was last checked.
 * opts: { baseline, force, onlyId }
 */
function podcAuditRun_(opts) {
  opts = opts || {};
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return { locked: true, checked: 0, complete: false };
  try {
    var started = Date.now();
    var ss = podcSpreadsheet_();
    var settings = readSettings_(ss);
    if (!settings.progressFolderId || !settings.finalFolderId) return { checked: 0, complete: false };
    var roster = readRoster_(ss);
    var state = { ss: ss, settings: settings, roster: roster, rows: readCards_(ss), briefs: readBriefs_(ss), baseline: !!opts.baseline, alerts: [] };

    var files = [];
    listDocs_(settings.progressFolderId).forEach(function (f) { files.push({ file: f, folder: 'progress' }); });
    listDocs_(settings.finalFolderId).forEach(function (f) { files.push({ file: f, folder: 'final' }); });
    var seen = {};
    files.forEach(function (x) { seen[x.file.getId()] = 1; });
    for (var id in state.briefs) {
      if (!seen[id] && state.briefs[id].status !== STATUS_GONE) {
        state.briefs[id].status = STATUS_GONE;
        state.briefs[id].folder = '';
        state.briefs[id].finalize = false;
        state.briefs[id].failing = 0;
        state.briefs[id].blocking = 0;
        state.changed = true;
        state.rows.forEach(function (r) { if (r.briefId === id) r.present = false; });
      }
    }
    // Never-checked briefs first, then the ones checked longest ago.
    files.sort(function (a, b) {
      var ra = state.briefs[a.file.getId()], rb = state.briefs[b.file.getId()];
      return String(ra ? ra.checkedAt : '').localeCompare(String(rb ? rb.checkedAt : ''));
    });

    var checked = 0, complete = true, failed = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i].file, row = state.briefs[f.getId()];
      if (opts.onlyId && f.getId() !== opts.onlyId) continue;
      var edited = f.getLastUpdated().getTime();
      var moved = row && row.folder !== (files[i].folder === 'final' ? 'Final' : 'In progress');
      var due = opts.force || opts.onlyId || !row || moved || (row.finalize && files[i].folder === 'progress') || edited > (row.signature || 0);
      if (!due) continue;
      if (Date.now() - started > AUDIT_TIME_BUDGET_MS) { complete = false; break; }
      try {
        podcAuditOne_(state, f, files[i].folder, opts);
        checked++;
      } catch (e) {
        failed++;
        logEvent_(ss, 'Could not read a brief', f.getName() + ': ' + (e && e.message ? e.message : e));
      }
    }
    // An hourly run that found nothing new leaves the Cards and Briefs tabs untouched.
    if (checked || failed || state.changed) {
      writeCards_(ss, state.rows);
      writeBriefs_(ss, state.briefs);
    }
    writeTotals_(ss, computeTotals(state.rows, roster.members), Utilities.formatDate(podcNow_(), Session.getScriptTimeZone(), 'MMM d, yyyy h:mm a'));
    if (state.alerts.length) podcEmailCoaches_(settings, 'PODC evidence: a brief needs attention', '<p>' + state.alerts.join('</p><p>') + '</p>');
    return { checked: checked, complete: complete, failed: failed, alerts: state.alerts };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Audits one brief, updates the record, shades citations and applies the finalize gate.
 *
 * Gate: a brief may be Final only when no card added since launch is failing. Cards that
 * existed at launch are reported but never block, and briefs that were already Final at
 * launch are never shaded or moved.
 */
function podcAuditOne_(state, file, folder, opts) {
  opts = opts || {};
  var ss = state.ss, id = file.getId(), now = podcNow_();
  var isNew = !state.briefs[id];
  var row = state.briefs[id] || { id: id, cards: 0, failing: 0, blocking: 0, withWarnings: 0, finalize: false, note: '', finalizedOn: '', signature: 0, mode: '', status: '', existing: false };
  state.briefs[id] = row;
  if (isNew && state.baseline) row.existing = true;
  row.name = file.getName();
  row.url = file.getUrl();
  row.editedAt = file.getLastUpdated();

  // What kind of brief is this right now?
  var arrivedInFinal = false;
  if (folder === 'final') {
    row.finalize = false;
    row.finalizeHandled = true;
    if (row.mode === 'legacy' || (state.baseline && row.mode !== 'final')) row.mode = 'legacy';
    else if (row.mode !== 'final') { row.mode = 'final'; arrivedInFinal = true; }
  } else {
    row.mode = 'progress';
  }
  var wantsFinalize = folder === 'progress' && row.finalize;

  var doc = Docs.Documents.get(id, { includeTabsContent: true });
  var blocks = docToBlocks(doc);
  var byId = {};
  state.rows.forEach(function (r) { byId[r.id] = r; });
  var mode = row.mode, baseline = state.baseline;
  var audit = auditBlocks(blocks, {
    today: todayParts(now), rosterTags: state.roster.tags,
    // A tag is needed until the card has been credited. Cards from before launch never need one.
    requireTag: function (cardId) {
      var known = byId[cardId];
      return mode === 'progress' && !baseline && !(known && (known.prelaunch || known.credited));
    }
  });
  var brief = { id: id, name: row.name, url: row.url, mode: mode };
  var rec = reconcileBrief(state.rows, brief, audit, { now: now.toISOString(), baseline: baseline, rosterTags: state.roster.tags });
  rec.events.forEach(function (ev) {
    if (ev.type === 'credited') logEvent_(ss, 'Card credited', ev.contributor + ' — ' + ev.brief + ' — ' + ev.tag);
    if (ev.type === 'tagChanged') logEvent_(ss, 'Tag changed', ev.brief + ' — ' + ev.tag + ': first recorded as ' + ev.first + ', now ' + ev.now);
    if (ev.type === 'tagConflict') logEvent_(ss, 'Same card, two tags', ev.brief + ': first recorded as ' + ev.first + ', here ' + ev.other);
  });

  var after = {};
  state.rows.forEach(function (r) { after[r.id] = r; });
  var failing = audit.summary.failing;
  var blocking = audit.cards.filter(function (c) { return c.status === 'fail' && !(after[c.id] && after[c.id].prelaunch); }).length + (row.existing ? 0 : audit.orphans.length);
  var plural = blocking === 1 ? '' : 's';
  var requests = [];
  row.note = row.mode === 'legacy' ? 'Report only. Not shaded and never moved.' : '';

  if (row.mode === 'final' && blocking > 0) {
    // A brief in Final must be clean. Send it back and say why.
    file.moveTo(DriveApp.getFolderById(state.settings.progressFolderId));
    row.mode = 'progress';
    folder = 'progress';
    row.status = STATUS_BOUNCED;
    row.finalizedOn = '';
    row.note = (arrivedInFinal ? 'Moved back from Final: ' : 'Edited after finalizing and moved back: ') + blocking + ' card' + plural + ' failing.';
    state.alerts.push('“' + htmlEscape_(row.name) + '” was in Final Mega Briefs with ' + blocking + ' failing card' + plural + ' and has been moved back to In Progress. <a href="' + htmlEscape_(row.url) + '">Open it</a>.');
    logEvent_(ss, 'Moved back from Final', row.name + ' (' + blocking + ' failing)');
  } else if (row.mode === 'final' && arrivedInFinal) {
    var strip = buildTagStripRequests(blocks, audit);
    requests = requests.concat(strip.requests);
    row.finalizedOn = now;
    logEvent_(ss, 'Finalized', row.name + ' (placed in Final by hand; ' + strip.removed + ' tags removed)');
  } else if (wantsFinalize) {
    row.finalize = false;
    row.finalizeHandled = true;
    if (blocking > 0) {
      row.note = 'Not finalized: ' + blocking + ' card' + plural + ' still failing.';
      logEvent_(ss, 'Finalize refused', row.name + ' (' + blocking + ' failing)');
    } else {
      var strip2 = buildTagStripRequests(blocks, audit);
      requests = requests.concat(strip2.requests);
      file.moveTo(DriveApp.getFolderById(state.settings.finalFolderId));
      row.mode = 'final';
      folder = 'final';
      row.finalizedOn = now;
      logEvent_(ss, 'Finalized', row.name + ' (' + strip2.removed + ' tags removed)');
    }
  }
  if (row.mode === 'legacy') row.status = STATUS_LEGACY;
  else if (row.mode === 'final') row.status = STATUS_FINAL;
  else if (row.status !== STATUS_BOUNCED || blocking === 0) row.status = STATUS_PROGRESS;
  row.folder = folder === 'final' ? 'Final' : 'In progress';
  if (row.mode === 'progress' && !row.note && failing > blocking) {
    row.note = (failing - blocking) + ' failing card' + (failing - blocking === 1 ? '' : 's') + ' existed at launch and will not block finalizing.';
  }

  // Shading goes first: formatting never moves text, deletions do.
  if (row.mode !== 'legacy') {
    requests = buildShadingRequests(blocks, audit, { shade: state.settings.shade && row.mode === 'progress' }).concat(requests);
  }
  if (requests.length) Docs.Documents.batchUpdate({ requests: requests }, id);

  row.cards = audit.summary.cards;
  row.failing = failing;
  row.blocking = blocking;
  row.withWarnings = audit.summary.withWarnings;
  row.checkedAt = now;
  row.signature = requests.length ? Math.max(DriveApp.getFileById(id).getLastUpdated().getTime(), Date.now()) : file.getLastUpdated().getTime();
  return { audit: audit, blocking: blocking, rowsById: after };
}

/* --------------------------------------------------------------- finalize */

/** Runs when someone edits the tracker. Ticking Finalize on a brief acts at once. */
function podcOnEdit(e) {
  try {
    if (!e || !e.range) return;
    var sh = e.range.getSheet();
    if (sh.getName() !== SHEET_BRIEFS || e.range.getColumn() !== BRIEF_FINALIZE_COL || e.range.getRow() < 2) return;
    if (!toBool_(e.range.getValue())) return;
    podcFinalizeTicked_();
  } catch (err) {
    console.log('podcOnEdit: ' + err);
  }
}

function podcFinalizeTicked() {
  var r = podcFinalizeTicked_();
  podcAlert_(r.locked ? 'A check is already running. Try again in a minute.' : (r.handled ? r.handled + ' brief(s) handled. See the Status and Note columns.' : 'No brief has its Finalize box ticked.'));
}

function podcFinalizeTicked_() {
  var ss = podcSpreadsheet_();
  var briefs = readBriefs_(ss), ticked = [];
  for (var id in briefs) if (briefs[id].finalize) ticked.push(id);
  if (!ticked.length) return { handled: 0 };
  var handled = 0, locked = false;
  ticked.forEach(function (id) {
    var r = podcAuditRun_({ onlyId: id });
    if (r.locked) locked = true; else handled += r.checked;
  });
  return { handled: handled, locked: locked };
}

/* ----------------------------------------------------------------- digest */

function podcEmailCoaches_(settings, subject, html) {
  if (!settings.coachEmails.length) return false;
  MailApp.sendEmail({ to: settings.coachEmails.join(','), subject: subject, htmlBody: html });
  return true;
}

function htmlEscape_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function podcBuildDigest_(ss, settings, now) {
  var roster = readRoster_(ss), rows = readCards_(ss), briefs = readBriefs_(ss);
  var totals = computeTotals(rows, roster.members).sort(function (a, b) { return b.accepted - a.accepted || String(a.name).localeCompare(String(b.name)); });
  var weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString();
  var thisWeek = rows.filter(function (r) { return r.creditedOn && r.creditedOn >= weekAgo; }).length;
  var th = 'style="text-align:left;padding:4px 12px 4px 0;border-bottom:1px solid #ccc"', td = 'style="padding:4px 12px 4px 0"';
  var h = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">';
  h += '<p><b>' + thisWeek + '</b> card' + (thisWeek === 1 ? ' was' : 's were') + ' accepted in the last 7 days.</p>';
  h += '<h3 style="margin:16px 0 4px">Accepted cards by member</h3><table style="border-collapse:collapse"><tr><th ' + th + '>Member</th><th ' + th + '>Accepted</th><th ' + th + '>Failing now</th></tr>';
  totals.forEach(function (t) { h += '<tr><td ' + td + '>' + htmlEscape_(t.name) + '</td><td ' + td + '>' + t.accepted + '</td><td ' + td + '>' + t.failing + '</td></tr>'; });
  h += '</table>';
  var dirty = [];
  for (var id in briefs) if ((briefs[id].status === STATUS_PROGRESS || briefs[id].status === STATUS_BOUNCED) && briefs[id].blocking > 0) dirty.push(briefs[id]);
  dirty.sort(function (a, b) { return b.blocking - a.blocking; });
  h += '<h3 style="margin:16px 0 4px">In-progress briefs with cards blocking finalizing</h3>';
  if (dirty.length) {
    h += '<ul style="margin:0">';
    dirty.forEach(function (b) { h += '<li><a href="' + htmlEscape_(b.url) + '">' + htmlEscape_(b.name) + '</a>: ' + b.blocking + ' of ' + b.cards + (b.status === STATUS_BOUNCED ? ' (moved back from Final)' : '') + '</li>'; });
    h += '</ul>';
  } else h += '<p style="margin:0">None.</p>';
  var flagged = rows.filter(function (r) { return r.flags && r.present; });
  if (flagged.length) {
    h += '<h3 style="margin:16px 0 4px">Cards to look at</h3><ul style="margin:0">';
    flagged.slice(0, 25).forEach(function (r) { h += '<li>' + htmlEscape_(r.briefName) + ' — ' + htmlEscape_(r.tag) + ': ' + htmlEscape_(r.flags) + '</li>'; });
    h += '</ul>';
  }
  h += '<p style="margin-top:16px"><a href="' + htmlEscape_(ss.getUrl()) + '">Open the tracker</a>' + (settings.checkerUrl ? ' · <a href="' + htmlEscape_(settings.checkerUrl) + '">Checker page</a>' : '') + '</p>';
  h += '<p style="color:#666;font-size:12px">Counts cover format checks only. A passing card has a complete, correctly laid out citation and quote; it has not been checked for accuracy or for whether it supports its tag.</p></div>';
  return h;
}

function podcSendDigest() {
  var ss = podcSpreadsheet_();
  var settings = readSettings_(ss);
  if (!settings.launchDate) return;
  var now = podcNow_();
  var sent = podcEmailCoaches_(settings, 'PODC evidence digest — ' + Utilities.formatDate(now, Session.getScriptTimeZone(), 'MMM d'), podcBuildDigest_(ss, settings, now));
  logEvent_(ss, sent ? 'Digest sent' : 'Digest not sent', sent ? settings.coachEmails.join(', ') : 'No coach emails in Settings.');
}

/* ---------------------------------------------------------- member emails */

/** The failing cards that belong to one member: in a brief now, added since launch, carrying their tag. */
function podcMemberFailing_(rows, tag) {
  var key = String(tag).toLowerCase();
  return rows.filter(function (r) {
    return r.present && r.status === 'fail' && !r.prelaunch && String(r.contributor || '').toLowerCase() === key;
  });
}

function podcBuildMemberEmail_(member, cards, settings) {
  var byBrief = {}, order = [];
  cards.forEach(function (r) { if (!byBrief[r.briefName]) { byBrief[r.briefName] = []; order.push(r.briefName); } byBrief[r.briefName].push(r); });
  var h = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">';
  h += '<p>Hi ' + htmlEscape_(String(member.name).split(/\s+/)[0]) + ',</p>';
  h += '<p>' + (cards.length === 1 ? 'One of your cards needs' : cards.length + ' of your cards need') + ' fixing before the brief can be finalized. The citation is shaded light red in the brief.</p>';
  order.forEach(function (name) {
    h += '<h3 style="margin:16px 0 4px">' + htmlEscape_(name) + '</h3><ul style="margin:0">';
    byBrief[name].forEach(function (r) {
      var label = htmlEscape_(r.tag || 'Card with no tag');
      h += '<li style="margin-bottom:6px">' + (r.link ? '<a href="' + htmlEscape_(r.link) + '">' + label + '</a>' : label) + '<br>' + htmlEscape_(r.problems) + '</li>';
    });
    h += '</ul>';
  });
  h += '<p style="margin-top:16px">Fix the card in the brief. The red clears within the hour' + (settings.checkerUrl ? ', or straight away if you press Re-check now on the <a href="' + htmlEscape_(settings.checkerUrl) + '">checker page</a>' : '') + '.</p>';
  h += '<p style="color:#666;font-size:12px">This is an automatic check of citation and quote format only. If you think it is wrong, tell a coach. You get this email only when your list changes, and a reminder after a week if nothing has.</p></div>';
  return h;
}

/**
 * Daily: emails each active member who has an address on the Roster their own failing cards.
 * A member is emailed only when their list differs from the last one sent, or a week has passed.
 */
function podcSendMemberEmails() {
  var ss = podcSpreadsheet_();
  var settings = readSettings_(ss);
  if (!settings.launchDate || !settings.emailMembers) return 0;
  var props = PropertiesService.getScriptProperties();
  var state = {};
  try { state = JSON.parse(props.getProperty('PODC_MEMBER_MAIL') || '{}') || {}; } catch (e) { state = {}; }
  var rows = readCards_(ss), now = podcNow_(), sent = [], skipped = 0;
  var quota = (typeof MailApp.getRemainingDailyQuota === 'function') ? MailApp.getRemainingDailyQuota() : 100;
  readRoster_(ss).members.forEach(function (m) {
    var key = String(m.tag).toLowerCase();
    if (!m.active || !m.email) return;
    var cards = podcMemberFailing_(rows, m.tag);
    if (!cards.length) { delete state[key]; return; }
    var sig = String(hash53(cards.map(function (r) { return r.id + '|' + r.problems; }).sort().join('\n')));
    var last = state[key];
    var stale = last && (now.getTime() - new Date(last.at).getTime()) >= 7 * 86400000;
    if (last && last.sig === sig && !stale) return;
    if (quota - sent.length <= 5) { skipped++; return; }   // keep a few sends in reserve for coach alerts
    MailApp.sendEmail({ to: m.email, subject: 'PODC evidence: ' + (cards.length === 1 ? '1 of your cards needs' : cards.length + ' of your cards need') + ' fixing', htmlBody: podcBuildMemberEmail_(m, cards, settings) });
    state[key] = { sig: sig, at: now.toISOString() };
    sent.push(m.tag);
  });
  props.setProperty('PODC_MEMBER_MAIL', JSON.stringify(state));
  if (sent.length || skipped) logEvent_(ss, 'Member emails', (sent.length ? 'Sent to ' + sent.join(', ') + '.' : 'None sent.') + (skipped ? ' ' + skipped + ' held back by Google’s daily email limit; they will go tomorrow.' : ''));
  return sent.length;
}

/* ------------------------------------------------------------- formatting */

function podcFixFormatting() {
  var ui = SpreadsheetApp.getUi();
  var ss = podcSpreadsheet_();
  var briefs = readBriefs_(ss);
  var resp = ui.prompt('Fix formatting', 'Type the name of an in-progress brief exactly as it appears on the Briefs tab. Only font, size and colour of tags, citations and quotes change. No words change.', ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  var name = String(resp.getResponseText() || '').trim().toLowerCase(), hit = null;
  for (var id in briefs) if (String(briefs[id].name).trim().toLowerCase() === name) hit = briefs[id];
  if (!hit) { ui.alert('No brief with that name is on the Briefs tab.'); return; }
  if (hit.mode !== 'progress') { ui.alert('Formatting is only changed in in-progress briefs.'); return; }
  var n = podcFixFormattingById_(hit.id);
  ui.alert(n ? 'Formatting corrected on ' + n + ' card(s) in “' + hit.name + '”.' : 'No formatting problems were found in “' + hit.name + '”.');
}

function podcFixFormattingById_(id) {
  var doc = Docs.Documents.get(id, { includeTabsContent: true });
  var blocks = docToBlocks(doc);
  var audit = auditBlocks(blocks, { today: todayParts(podcNow_()), requireTag: false });
  var requests = buildFormatRequests(blocks, audit);
  if (!requests.length) return 0;
  Docs.Documents.batchUpdate({ requests: requests }, id);
  return audit.cards.filter(function (c) { return c.warnings.some(function (w) { return w.code === 'format'; }); }).length;
}

/* ------------------------------------------------------------- new season */

function podcStartNewSeason() {
  var ui = SpreadsheetApp.getUi();
  var resp = ui.alert('Start new season', 'This copies the Cards, Briefs and Totals tabs to dated archive tabs, clears them, and clears the launch date. Update the folder links in Settings and the Roster, then run PODC > Set up. Continue?', ui.ButtonSet.OK_CANCEL);
  if (resp !== ui.Button.OK) return;
  var ss = podcSpreadsheet_();
  var stamp = Utilities.formatDate(podcNow_(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  [SHEET_TOTALS, SHEET_BRIEFS, SHEET_CARDS].forEach(function (name) {
    var sh = ss.getSheetByName(name);
    sh.copyTo(ss).setName(name + ' ' + stamp);
    var last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, sh.getLastColumn()).clearContent();
  });
  writeSetting_(ss, 'Launch date', '');
  logEvent_(ss, 'New season started', 'Previous season archived as tabs dated ' + stamp + '.');
  ui.alert('Archived. Update Settings and Roster, then run PODC > Set up.');
}
