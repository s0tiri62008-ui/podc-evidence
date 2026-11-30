/**
 * PODC Evidence — the tracker spreadsheet: its tabs, columns, and reading and writing them.
 */

var SHEET_TOTALS = 'Totals';
var SHEET_BRIEFS = 'Briefs';
var SHEET_CARDS = 'Cards';
var SHEET_ROSTER = 'Roster';
var SHEET_SETTINGS = 'Settings';
var SHEET_LOG = 'Log';

var CARD_COLUMNS = [
  ['briefName', 'Brief'], ['tag', 'Tag'], ['contributor', 'Contributor'], ['status', 'Status'],
  ['problems', 'Problems (block finalizing)'], ['warnings', 'For a coach to look at'], ['flags', 'Flags'],
  ['credited', 'Credited to'], ['creditedOn', 'Credited on'], ['firstSeen', 'First seen'], ['lastSeen', 'Last seen'],
  ['present', 'In brief now'], ['prelaunch', 'Before launch'], ['alsoIn', 'Also in'], ['approved', 'Coach approved'],
  ['link', 'Link'], ['sourceUrl', 'Source'], ['title', 'Title'],
  ['id', 'Card ID'], ['briefId', 'Brief ID'], ['currentTag', 'Tag now'], ['urlKey', 'Link key'], ['quoteKey', 'Quote key']
];
var CARD_BOOLEAN_FIELDS = { present: 1, prelaunch: 1, approved: 1 };
var CARD_APPROVED_COL = 15;

var BRIEF_COLUMNS = [
  ['name', 'Brief'], ['folder', 'Folder'], ['status', 'Status'], ['cards', 'Cards'], ['failing', 'Failing'],
  ['blocking', 'Blocking finalize'], ['finalize', 'Finalize'], ['note', 'Note'], ['withWarnings', 'To look at'],
  ['checkedAt', 'Last checked'], ['editedAt', 'Last edited'], ['url', 'Link'], ['existing', 'Existed at launch'],
  ['finalizedOn', 'Finalized on'], ['id', 'Brief ID'], ['mode', 'Mode'], ['signature', 'Checked version']
];
var BRIEF_FINALIZE_COL = 7;

var STATUS_LABELS = { pass: 'Passes', fail: 'Fails', paraphrase: 'Paraphrase (not counted)' };

var SETTINGS_ROWS = [
  ['In-progress folder link', '', 'Paste the link to “Negative Briefs - In Progress”.'],
  ['Final folder link', '', 'Paste the link to “Final Mega Briefs - Ready to Print”.'],
  ['Coach emails', '', 'Who gets the weekly digest and alerts. Separate addresses with commas.'],
  ['Digest day', 'Monday', 'Day of the week the digest is sent.'],
  ['Shade failing citations', 'yes', 'yes or no. Shading is light red and clears itself when the card is fixed.'],
  ['Email members', 'yes', 'yes or no. Each member with an email on the Roster gets an email listing their own failing cards, at most once a day and only when the list has changed.'],
  ['Launch date', '', 'Filled in by Set up. Cards that existed before this are never counted.'],
  ['Checker page link', '', 'Paste the web app link here after publishing the checker page. It is included in emails.']
];

function podcSpreadsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) return ss;
  var id = PropertiesService.getScriptProperties().getProperty('PODC_SHEET_ID');
  if (!id) throw new Error('The tracker spreadsheet is not set up yet. Open it and run PODC > Set up.');
  return SpreadsheetApp.openById(id);
}

function ensureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (headers && sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Creates any missing tab with its headers. Existing tabs and their contents are left alone. */
function ensureTracker_() {
  var ss = podcSpreadsheet_();
  ensureSheet_(ss, SHEET_TOTALS, ['Member', 'Tag', 'Accepted cards', 'Currently failing', 'First credit', 'Last credit']);
  ensureSheet_(ss, SHEET_BRIEFS, BRIEF_COLUMNS.map(function (c) { return c[1]; }));
  ensureSheet_(ss, SHEET_CARDS, CARD_COLUMNS.map(function (c) { return c[1]; }));
  ensureSheet_(ss, SHEET_ROSTER, ['Name', 'Tag', 'Active', 'Email', 'Notes']);
  var st = ss.getSheetByName(SHEET_SETTINGS);
  if (!st) {
    st = ss.insertSheet(SHEET_SETTINGS);
    st.getRange(1, 1, 1, 3).setValues([['Setting', 'Value', 'What it is']]).setFontWeight('bold');
    st.getRange(2, 1, SETTINGS_ROWS.length, 3).setValues(SETTINGS_ROWS);
    st.setFrozenRows(1);
  }
  ensureSheet_(ss, SHEET_LOG, ['Time', 'Event', 'Details']);
  PropertiesService.getScriptProperties().setProperty('PODC_SHEET_ID', ss.getId());
  return ss;
}

function sheetRows_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues();
}

function folderIdFromLink(link) {
  var s = String(link || '').trim();
  var m = s.match(/\/folders\/([A-Za-z0-9_-]{10,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{10,})/) || s.match(/^([A-Za-z0-9_-]{20,})$/);
  return m ? m[1] : '';
}

function readSettings_(ss) {
  var out = {};
  sheetRows_(ss.getSheetByName(SHEET_SETTINGS)).forEach(function (r) { out[String(r[0]).trim()] = r[1]; });
  var shade = String(out['Shade failing citations'] === '' || out['Shade failing citations'] == null ? 'yes' : out['Shade failing citations']).toLowerCase();
  return {
    progressFolderId: folderIdFromLink(out['In-progress folder link']),
    finalFolderId: folderIdFromLink(out['Final folder link']),
    coachEmails: String(out['Coach emails'] || '').split(/[,;\s]+/).filter(function (e) { return /@/.test(e); }),
    digestDay: String(out['Digest day'] || 'Monday').trim(),
    shade: !/^(no|false|off|0)$/.test(shade),
    emailMembers: !/^(no|false|off|0)$/.test(String(out['Email members'] == null || out['Email members'] === '' ? 'yes' : out['Email members']).toLowerCase()),
    launchDate: out['Launch date'] ? String(toIso_(out['Launch date'])) : '',
    checkerUrl: String(out['Checker page link'] || '').trim()
  };
}

function writeSetting_(ss, key, value) {
  var sh = ss.getSheetByName(SHEET_SETTINGS);
  var rows = sheetRows_(sh);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === key) { sh.getRange(i + 2, 2).setValue(value); return; }
  }
  sh.appendRow([key, value, '']);
}

/** Roster rows with a tag. Returns { members: [{name, tag, active, email}], tags: { sp: 'SP' }, duplicates: ['BF'] }. */
function readRoster_(ss) {
  var members = [], tags = {}, dup = [];
  sheetRows_(ss.getSheetByName(SHEET_ROSTER)).forEach(function (r) {
    var name = String(r[0] || '').trim(), tag = String(r[1] || '').trim();
    if (!name || !tag) return;
    var active = !(r[2] === false || /^(no|false|n)$/i.test(String(r[2])));
    var key = tag.toLowerCase();
    if (tags[key]) { if (dup.indexOf(tag) === -1) dup.push(tag); return; }
    var email = [r[3], r[4]].map(function (v) { return String(v == null ? '' : v).trim(); }).filter(function (v) { return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v); })[0] || '';
    members.push({ name: name, tag: tag, active: active, email: email });
    if (active) tags[key] = tag;
  });
  return { members: members, tags: tags, duplicates: dup };
}

function toIso_(v) {
  if (v instanceof Date) return v.toISOString();
  if (v && typeof v === 'object' && typeof v.getTime === 'function') return new Date(v.getTime()).toISOString();
  return v == null ? '' : String(v);
}

function toBool_(v) {
  return v === true || /^(true|yes|y|1)$/i.test(String(v));
}

function cardRowToObject(arr) {
  var o = {};
  CARD_COLUMNS.forEach(function (c, i) {
    var v = arr[i];
    if (CARD_BOOLEAN_FIELDS[c[0]]) o[c[0]] = toBool_(v);
    else if (c[0] === 'status') o.status = statusFromLabel(v);
    else o[c[0]] = toIso_(v);
  });
  return o;
}

var DATE_FIELDS = { creditedOn: 1, firstSeen: 1, lastSeen: 1, checkedAt: 1, editedAt: 1, finalizedOn: 1 };

/** Stored times are ISO text in memory and real date cells in the sheet, so coaches see normal dates. */
function toCellDate_(v) {
  if (!v) return '';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v);
  return v;
}

function cardObjectToRow(o) {
  return CARD_COLUMNS.map(function (c) {
    var v = o[c[0]];
    if (CARD_BOOLEAN_FIELDS[c[0]]) return !!v;
    if (c[0] === 'status') return STATUS_LABELS[v] || v || '';
    if (DATE_FIELDS[c[0]]) return toCellDate_(v);
    return v == null ? '' : v;
  });
}

function statusFromLabel(v) {
  for (var k in STATUS_LABELS) if (STATUS_LABELS[k] === v || k === v) return k;
  return String(v || '');
}

function readCards_(ss) {
  return sheetRows_(ss.getSheetByName(SHEET_CARDS)).filter(function (r) { return r.join('') !== ''; }).map(cardRowToObject).filter(function (o) { return o.id; });
}

/** Rewrites the Cards tab. Coach ticks made while the audit ran are re-read first so they are not lost. */
function writeCards_(ss, rows) {
  var sh = ss.getSheetByName(SHEET_CARDS);
  var idCol = 0;
  CARD_COLUMNS.forEach(function (c, i) { if (c[0] === 'id') idCol = i; });
  var approvedNow = {};
  sheetRows_(sh).forEach(function (r) { if (r[idCol]) approvedNow[r[idCol]] = toBool_(r[CARD_APPROVED_COL - 1]); });
  rows.forEach(function (o) { if (approvedNow[o.id] !== undefined) o.approved = approvedNow[o.id]; });
  rows.sort(function (a, b) {
    return String(a.briefName).localeCompare(String(b.briefName)) || (a.status === 'fail' ? -1 : 0) - (b.status === 'fail' ? -1 : 0) || String(a.firstSeen).localeCompare(String(b.firstSeen));
  });
  var last = sh.getLastRow();
  if (last > 1) {
    sh.getRange(2, CARD_APPROVED_COL, last - 1, 1).removeCheckboxes();
    sh.getRange(2, 1, last - 1, CARD_COLUMNS.length).clearContent();
  }
  if (rows.length) {
    sh.getRange(2, 1, rows.length, CARD_COLUMNS.length).setValues(rows.map(cardObjectToRow));
    sh.getRange(2, CARD_APPROVED_COL, rows.length, 1).insertCheckboxes();
  }
}

function briefRowToObject(arr) {
  var o = {};
  BRIEF_COLUMNS.forEach(function (c, i) {
    var v = arr[i];
    if (c[0] === 'finalize' || c[0] === 'existing') o[c[0]] = toBool_(v);
    else if (c[0] === 'cards' || c[0] === 'failing' || c[0] === 'blocking' || c[0] === 'withWarnings' || c[0] === 'signature') o[c[0]] = Number(v) || 0;
    else o[c[0]] = toIso_(v);
  });
  return o;
}

function readBriefs_(ss) {
  var map = {};
  sheetRows_(ss.getSheetByName(SHEET_BRIEFS)).map(briefRowToObject).forEach(function (o) { if (o.id) map[o.id] = o; });
  return map;
}

/** Rewrites the Briefs tab. A Finalize box ticked while the check was running is kept for the next run. */
function writeBriefs_(ss, map) {
  var sh = ss.getSheetByName(SHEET_BRIEFS);
  var idCol = 0;
  BRIEF_COLUMNS.forEach(function (c, i) { if (c[0] === 'id') idCol = i; });
  sheetRows_(sh).forEach(function (r) {
    var o = map[r[idCol]];
    if (o && toBool_(r[BRIEF_FINALIZE_COL - 1]) && !o.finalizeHandled && o.mode === 'progress') o.finalize = true;
  });
  var list = [];
  for (var id in map) list.push(map[id]);
  var order = { 'In progress': 0, 'Moved back': 0, 'Final': 1, 'Existing final (report only)': 2, 'Not in a covered folder': 3 };
  list.sort(function (a, b) {
    return (order[a.status] || 0) - (order[b.status] || 0) || String(a.name).localeCompare(String(b.name));
  });
  var last = sh.getLastRow();
  if (last > 1) {
    sh.getRange(2, BRIEF_FINALIZE_COL, last - 1, 1).removeCheckboxes();
    sh.getRange(2, 1, last - 1, BRIEF_COLUMNS.length).clearContent();
  }
  if (!list.length) return;
  sh.getRange(2, 1, list.length, BRIEF_COLUMNS.length).setValues(list.map(function (o) {
    return BRIEF_COLUMNS.map(function (c) {
      var v = o[c[0]];
      if (c[0] === 'finalize' || c[0] === 'existing') return !!v;
      if (DATE_FIELDS[c[0]]) return toCellDate_(v);
      return v == null ? '' : v;
    });
  }));
  sh.getRange(2, BRIEF_FINALIZE_COL, list.length, 1).insertCheckboxes();
}

function writeTotals_(ss, totals, whenText) {
  var sh = ss.getSheetByName(SHEET_TOTALS);
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, 6).clearContent();
  var rows = totals.slice().sort(function (a, b) { return b.accepted - a.accepted || String(a.name).localeCompare(String(b.name)); }).map(function (t) {
    return [t.name, t.tag, t.accepted, t.failing, shortDate_(t.firstCredit), shortDate_(t.lastCredit)];
  });
  rows.push(['', '', '', '', '', '']);
  rows.push(['Updated ' + whenText, '', '', '', '', '']);
  sh.getRange(2, 1, rows.length, 6).setValues(rows);
}

function shortDate_(iso) {
  return iso ? String(iso).slice(0, 10) : '';
}

function logEvent_(ss, event, details) {
  var sh = ss.getSheetByName(SHEET_LOG);
  sh.appendRow([new Date(), event, details || '']);
  var extra = sh.getLastRow() - 2001;
  if (extra > 0) sh.deleteRows(2, extra);
}
