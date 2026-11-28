/**
 * PODC Evidence — shared helpers.
 * Pure JavaScript: no Google services here, so it runs in Apps Script and in Node tests.
 * Apps Script puts every file in one global scope, so names are unique across files.
 */

var PODC_VERSION = '0.1.0';

var QUOTE_OPENERS = '“"«';
var QUOTE_CLOSERS = '”"»';

function normSpace(s) {
  return String(s == null ? '' : s).replace(/[   ]/g, ' ').replace(/[\u000B\u000C\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
}

function startsWithQuoteMark(s) {
  var t = String(s || '').replace(/^[\s ]+/, '');
  return t.length > 0 && QUOTE_OPENERS.indexOf(t.charAt(0)) !== -1;
}

function endsWithQuoteMark(s) {
  var t = String(s || '').replace(/[\s ]+$/, '');
  return t.length > 0 && QUOTE_CLOSERS.indexOf(t.charAt(t.length - 1)) !== -1;
}

function countWords(s) {
  var m = String(s || '').match(/[A-Za-z0-9À-ɏ][A-Za-z0-9À-ɏ'’.-]*/g);
  return m ? m.length : 0;
}

/** Deterministic 53-bit string hash (cyrb53), returned as hex. Same result in Apps Script and Node. */
function hash53(str) {
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  str = String(str);
  for (var i = 0; i < str.length; i++) {
    var ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  var n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  var hex = n.toString(16);
  while (hex.length < 14) hex = '0' + hex;
  return hex;
}

/* ---------- dates ---------- */

var MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
var MONTH_RE_SRC = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

function monthNumber(word) {
  var w = String(word || '').toLowerCase().replace(/\./g, '');
  if (w === 'sept') w = 'sep';
  for (var i = 0; i < 12; i++) {
    if (MONTH_NAMES[i] === w || MONTH_NAMES[i].slice(0, 3) === w) return i + 1;
  }
  return 0;
}

function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function todayParts(d) {
  d = d || new Date();
  return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
}

function dateNumber(p) {
  return p.y * 10000 + (p.m || 0) * 100 + (p.d || 0);
}

function formatDateParts(p) {
  if (!p) return '';
  if (p.precision === 'year') return String(p.y);
  var name = MONTH_NAMES[p.m - 1] || '?';
  name = name.charAt(0).toUpperCase() + name.slice(1);
  if (p.precision === 'month') return name + ' ' + p.y;
  return name + ' ' + p.d + ', ' + p.y;
}

/**
 * Finds every date written in the text. Never guesses a date from a bare number
 * unless allowBareYear is set, and never treats digits inside a longer number as a year.
 * Returns [{start, end, y, m, d, precision, raw}] in reading order.
 */
function findDates(text, allowBareYear) {
  var out = [];
  text = String(text || '');
  function overlaps(s, e) {
    for (var i = 0; i < out.length; i++) if (s < out[i].end && e > out[i].start) return true;
    return false;
  }
  function add(m, y, mo, d, precision) {
    var s = m.index, e = m.index + m[0].length;
    if (overlaps(s, e)) return;
    out.push({ start: s, end: e, y: y, m: mo, d: d, precision: precision, raw: m[0] });
  }
  var m, re;
  re = new RegExp('\\b' + MONTH_RE_SRC + '\\.?\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s*(\\d{4})\\b', 'gi');
  while ((m = re.exec(text))) add(m, +m[3], monthNumber(m[1]), +m[2], 'day');
  re = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+' + MONTH_RE_SRC + '\\.?,?\\s+(\\d{4})\\b', 'gi');
  while ((m = re.exec(text))) add(m, +m[3], monthNumber(m[2]), +m[1], 'day');
  re = /(?<![\d\/\\.-])(\d{1,2})[\/\\-](\d{1,2})[\/\\-](\d{4}|\d{2})(?![\d\/\\-])/g;
  while ((m = re.exec(text))) add(m, m[3].length === 2 ? 2000 + (+m[3]) : +m[3], +m[1], +m[2], 'day');
  re = /(?<![\d\/\\.-])(\d{1,2}) (\d{1,2}) ((?:19|20)\d{2})(?![\d\/\\-])/g;
  while ((m = re.exec(text))) add(m, +m[3], +m[1], +m[2], 'day');
  re = new RegExp('\\b' + MONTH_RE_SRC + '\\.?,?\\s+(\\d{4})\\b', 'gi');
  while ((m = re.exec(text))) add(m, +m[2], monthNumber(m[1]), 0, 'month');
  if (allowBareYear) {
    re = /(?<![\w\/\\.:#-])(?<!\b(?:H\.\s?R\.|S\.|No\.|Res\.|Rep\.|L\.|Vol\.|pp?\.|Sec\.|\u00A7)\s?)((?:19|20)\d{2})(?![\w\/\\:-]|\.\d)/g;
    while ((m = re.exec(text))) add(m, +m[1], 0, 0, 'year');
  }
  out.sort(function (a, b) { return a.start - b.start; });
  return out;
}

/** Why a date cannot be real, or '' when it is fine. `today` is {y,m,d}. */
function dateProblem(p, today) {
  if (!p) return 'missing';
  if (p.y < 1800) return 'the year ' + p.y + ' is not possible';
  if (p.precision !== 'year') {
    if (p.m < 1 || p.m > 12) return 'month ' + p.m + ' does not exist';
    if (p.precision === 'day' && (p.d < 1 || p.d > daysInMonth(p.y, p.m))) return 'day ' + p.d + ' does not exist in that month';
  }
  if (today) {
    var cmp = { y: p.y, m: p.precision === 'year' ? 1 : p.m, d: p.precision === 'day' ? p.d : 1 };
    if (dateNumber(cmp) > dateNumber(today)) return 'it is in the future';
  }
  return '';
}

/* ---------- links ---------- */

function extractUrls(text) {
  var out = [], m, re = /https?:\/\/[^\s<>"“”]+/gi;
  while ((m = re.exec(String(text || '')))) {
    var u = m[0].replace(/[.,;:!?)\]>'’]+$/, '');
    if (u.length > 10) out.push({ url: u, start: m.index, end: m.index + u.length });
  }
  return out;
}

function isWellFormedUrl(u) {
  return /^https?:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:[\/?#]\S*)?$/i.test(String(u || '').trim());
}

/** True when the visible text contains something that was meant to be a link but is broken. */
function hasBrokenLinkText(text) {
  var t = String(text || '');
  return /\bhttps?:\/(?!\/)/i.test(t) || /\bhttps?:\/\/\s*:/i.test(t) || /\bhttps?;\/\//i.test(t) || /\bhttps?:\/\/\s/i.test(t) || /\bhtp+s?:\/\//i.test(t) && !/\bhttps?:\/\//i.test(t);
}

/** Canonical form of a link for comparing cards: host and path, no scheme, www, fragment or tracking. */
function urlKey(u) {
  var s = String(u || '').trim().replace(/^<|>$/g, '');
  s = s.replace(/#.*$/, '');
  var m = s.match(/^https?:\/\/([^\/?]+)([^?]*)(\?.*)?$/i);
  if (!m) return s.toLowerCase();
  var host = m[1].toLowerCase().replace(/^www\./, '');
  var path = (m[2] || '').replace(/\/+$/, '');
  var query = (m[3] || '').replace(/^\?/, '').split('&').filter(function (kv) {
    return kv && !/^(utm_[a-z]+|fbclid|gclid|authuser|hl|usp|ouid|v)=/i.test(kv);
  }).join('&');
  return host + path + (query ? '?' + query : '');
}

/** Text reduced to its letters and digits, for comparing quotes regardless of spacing, quote marks or brackets. */
function normForCompare(s) {
  return String(s || '').toLowerCase().replace(/[‘’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Finds top-level balanced parenthesised spans. Returns [{start, end, inner}] with end exclusive. */
function findParenSpans(text) {
  var spans = [], depth = 0, start = -1;
  for (var i = 0; i < text.length; i++) {
    var c = text.charAt(i);
    if (c === '(') {
      if (depth === 0) start = i;
      depth++;
    } else if (c === ')' && depth > 0) {
      depth--;
      if (depth === 0) spans.push({ start: start, end: i + 1, inner: text.slice(start + 1, i) });
    }
  }
  return spans;
}

/** Replaces the given spans with spaces so positions in the rest of the string do not move. */
function maskSpans(text, spans) {
  var chars = text.split('');
  for (var k = 0; k < spans.length; k++) {
    for (var i = spans[k].start; i < spans[k].end && i < chars.length; i++) chars[i] = ' ';
  }
  return chars.join('');
}
