/**
 * PODC Evidence — citation reader.
 *
 * Reads a citation written in the club layout:
 *   Author (credentials), Publication (description), date, "Title." Accessed date. URL Cut by TAG.
 *
 * It only reports what is written. It never fills in, corrects or guesses a missing detail.
 */

var NO_AUTHOR_RE = /\bno\s+(?:named\s+)?authors?\b|\bauthor\s+(?:unknown|not\s+(?:provided|given|listed|named))\b/i;
var NO_CREDENTIALS_RE = /\bno\s+(?:author\s+)?credentials?\b|\bcredentials?\s+(?:unknown|unavailable|not\s+(?:provided|given|listed|available))\b/i;
var NO_DATE_RE = /\[[^\]]*(?:\bno\s+(?:publication\s+)?date\b|\bundated\b|\bn\.d\.)[^\]]*\]|\bno\s+(?:publication\s+)?date(?:\s+(?:given|provided|listed|available))?\b|\bundated\b|\bn\.d\./i;
var ORG_WORD_RE = /\b(?:U\.?S\.?A?\.?|USDA|FDA|EPA|GAO|Departments?|Services?|Office|Agency|Agencies|Institutes?|Institution|Administration|Government|Governments?|University|College|School|Cent(?:er|re)|Bureau|Federation|Company|Corporation|Corp|News|Library|Team|Publishing|Association|Council|Committee|Commission|Division|Program|Foundation|Group|Inc|LLC|Ltd|Press|Journal|Times|Post|Magazine|Network|National|Federal|State\s+of|Editors?|Editorial|Staff|Board|Congress|Senate|House|Society|Organization|Authority|Service|Dictionary|Encyclopedia|Media|Digital|Online|Blog|Report|Research|Policy|Project|Initiative|Alliance|Coalition|Union|Bank|Fund|Labs?|Laboratory|Museum|Court|Ministry|Parliament|Daily|Weekly|Tribune|Herald|Gazette|Chronicle|Review|TV|Radio|Channel)\b/;
var NAME_SUFFIX_RE = /^(?:ph\.?\s?d\.?|m\.?d\.?|j\.?d\.?|d\.?v\.?m\.?|m\.?b\.?a\.?|m\.?p\.?h\.?|esq\.?|jr\.?|sr\.?|ii|iii|iv|r\.?n\.?|c\.?p\.?a\.?)$/i;
var NAME_PARTICLES = { de: 1, del: 1, della: 1, der: 1, di: 1, da: 1, la: 1, le: 1, van: 1, von: 1, bin: 1, al: 1, el: 1, 'st.': 1, mc: 1, mac: 1, dos: 1, das: 1, du: 1, ten: 1, ter: 1 };
var HELPER_CONTRIBUTOR_RE = /^(?:reviewed|fact[- ]?checked|edited|editors?|updated|medically\s+reviewed|with\s+contributions?|contributors?|compiled|translated|as\s+told)\b/i;

/** True when the text reads as one person's name: two to five capitalised words, no digits, no organisation words. */
function looksLikePersonName(s) {
  var t = normSpace(s).replace(/^(?:dr|prof|professor|mr|mrs|ms|sen|rep|hon|rev|sir|dame)\.?\s+/i, '');
  t = t.replace(/,\s*(?:ph\.?\s?d\.?|m\.?d\.?|j\.?d\.?|esq\.?|jr\.?|sr\.?|ii|iii|iv)\.?$/i, '');
  if (!t || /\d/.test(t) || ORG_WORD_RE.test(t)) return false;
  var tokens = t.split(/\s+/);
  if (tokens.length < 2 || tokens.length > 5) return false;
  for (var i = 0; i < tokens.length; i++) {
    var tok = tokens[i];
    if (NAME_PARTICLES[tok.toLowerCase()]) continue;
    if (/^[A-ZÀ-Þ]\.?$/.test(tok)) continue;
    if (/^(?:[A-ZÀ-Þ]\.){2,3}$/.test(tok)) continue;
    if (!/^[A-ZÀ-Þ][A-Za-zÀ-ɏ'’-]+\.?$/.test(tok)) return false;
  }
  return true;
}

/** Splits "A and B" / "A & B" into separate names. */
function splitJoinedNames(text) {
  return normSpace(text).split(/\s+(?:and|&)\s+/i).map(function (s) {
    return s.replace(/^(?:and|&)\s+/i, '').replace(/[\s,;.:]+$/, '').trim();
  }).filter(function (s) { return s; });
}

/**
 * Breaks the part of a citation before the publication date into comma-separated units,
 * each carrying the parentheses attached to it.
 */
function citationUnits(text) {
  var spans = findParenSpans(text);
  var units = [], cur = { text: '', parens: [] }, si = 0, i = 0;
  function push() {
    var t = cur.text.replace(/^[\s,;:\-–—]+/, '').replace(/^(?:and|&)\s+/i, '').replace(/[\s,;:]+$/, '');
    if (t) {
      units.push({ text: t, parens: cur.parens });
    } else if (cur.parens.length && units.length) {
      units[units.length - 1].parens = units[units.length - 1].parens.concat(cur.parens);
    } else if (cur.parens.length) {
      units.push({ text: '', parens: cur.parens });
    }
    cur = { text: '', parens: [] };
  }
  while (i < text.length) {
    if (si < spans.length && spans[si].start === i) {
      if (!cur.text.trim() && units.length && !cur.parens.length) {
        units[units.length - 1].parens.push(normSpace(spans[si].inner));
      } else {
        cur.parens.push(normSpace(spans[si].inner));
      }
      i = spans[si].end;
      si++;
      continue;
    }
    var c = text.charAt(i);
    if (c === ',' || c === ';') {
      push();
    } else {
      if (cur.parens.length && /\S/.test(c) && !/^[.,;:]$/.test(c)) push();
      cur.text += c;
    }
    i++;
  }
  push();
  // Fold "Ph.D.", "Jr." and the like back into the name they follow.
  var merged = [];
  for (var k = 0; k < units.length; k++) {
    var u = units[k];
    if (merged.length && NAME_SUFFIX_RE.test(u.text.replace(/\s+/g, ''))) {
      var prev = merged[merged.length - 1];
      prev.text += ', ' + u.text;
      prev.parens = prev.parens.concat(u.parens);
    } else {
      merged.push(u);
    }
  }
  return merged;
}

/**
 * Reads a citation. `links` are link targets attached to the citation text in the document.
 * Returns the pieces it found; anything absent is null or empty.
 */
function parseCitation(rawText, links) {
  var text = normSpace(rawText);
  var out = {
    raw: text, layout: 'club', contributor: null, urls: [], brokenLinkText: false,
    accessed: null, title: null, noAuthor: false, authors: [], authorLooksLikeOrg: null,
    lastFirst: false, etAl: false, credentials: [], noCredentialsStated: false,
    publication: null, description: null, pubDate: null, noDateStated: false
  };

  // Links: those attached in the document, plus any typed out in the text.
  var seen = {};
  var typed = extractUrls(text);
  (links || []).forEach(function (u) {
    u = String(u || '').trim();
    if (u && !/^#/.test(u) && !seen[u]) { seen[u] = 1; out.urls.push(u); }
  });
  typed.forEach(function (t) { if (!seen[t.url]) { seen[t.url] = 1; out.urls.push(t.url); } });
  out.brokenLinkText = hasBrokenLinkText(text);
  // The source link is the last one written outside parentheses (links inside a description are not the source).
  var typedParens = findParenSpans(text);
  var outside = typed.filter(function (t) {
    return !typedParens.some(function (p) { return t.start >= p.start && t.end <= p.end; });
  });
  out.sourceUrl = outside.length ? outside[outside.length - 1].url : (out.urls.length ? out.urls[out.urls.length - 1] : null);

  // Work on a copy with links blanked out so their dots, commas and digits cannot be misread.
  var work = maskSpans(text, typed.map(function (t) { return { start: t.start, end: t.end }; }));
  work = work.replace(/h?t?tps?\s*:\s*\/+\s*:?[^\s]*/gi, function (m) { return new Array(m.length + 1).join(' '); });

  // Contributor tag, always at the very end: "Cut by SP."
  var tagMatch = work.match(/[\s.,;]*\bcut\s+by\s*:?\s*([A-Za-z][A-Za-z0-9]{0,7})\b[\s.]*$/i);
  if (tagMatch) {
    out.contributor = tagMatch[1];
    work = work.slice(0, tagMatch.index) + new Array(tagMatch[0].length + 1).join(' ');
  }

  var parenSpans = findParenSpans(work);
  var flat = maskSpans(work, parenSpans);

  // Access date.
  // The word must be followed by a date to count, so "access" inside a title is not mistaken for it.
  var accRe = /\b(?:date\s+(?:of\s+)?)?access(?:ed)?\b(?:\s+(?:date|on))?\s*:?\s*/ig, am, accessStart = -1;
  while ((am = accRe.exec(flat))) {
    var tail = flat.slice(am.index + am[0].length, am.index + am[0].length + 40);
    var ad = findDates(tail, false);
    if (ad.length && ad[0].start <= 6) {
      out.accessed = { raw: normSpace(ad[0].raw), date: ad[0] };
      accessStart = am.index;
    }
  }
  if (accessStart === -1) {
    var bareRe = /\b(?:date\s+(?:of\s+)?access(?:ed)?|access(?:ed)?\s+(?:date|on)|accessed)\b\s*:?\s*/ig, bm;
    while ((bm = bareRe.exec(flat))) {
      accessStart = bm.index;
      out.accessed = { raw: normSpace(flat.slice(bm.index + bm[0].length, bm.index + bm[0].length + 30).split(/[.<]/)[0]), date: null };
    }
  }
  var beforeAccess = accessStart === -1 ? flat : flat.slice(0, accessStart);

  // Title: the first quoted string outside parentheses, before the access date.
  var tm = beforeAccess.match(/[“"]([^“”"]{1,400})[”"]/);
  var header, afterTitle = '';
  if (tm) {
    out.title = normSpace(text.slice(tm.index + 1, tm.index + tm[0].length - 1)).replace(/[.,]$/, '');
    header = work.slice(0, tm.index);
    afterTitle = beforeAccess.slice(tm.index + tm[0].length);
  } else {
    header = work.slice(0, beforeAccess.length);
  }
  var headerFlat = flat.slice(0, header.length);

  out.etAl = /\bet\.?\s+al\b/i.test(header);
  out.noAuthor = NO_AUTHOR_RE.test(header);
  out.noCredentialsStated = NO_CREDENTIALS_RE.test(header);
  out.lastFirst = /^[\s\-–—]*[A-Z][A-Za-z'’-]+,\s+[A-Z][A-Za-z'’-]+(?:\s+[A-Z]\.?)?\.(?:\s*[“"]|\s+[A-Z]|\s*$)/.test(normSpace(text.slice(0, header.length + 1)));

  // Publication date: the date group sitting just before the title.
  var dateRegionStart = header.length;
  var nd = headerFlat.match(NO_DATE_RE);
  // A stated "no date" wins: years mentioned inside the note are not the publication date.
  var hd = findDates(nd ? maskSpans(headerFlat, [{ start: nd.index, end: nd.index + nd[0].length }]) : headerFlat, true);
  if (hd.length) {
    var k = hd.length - 1, start = hd[k].start;
    while (k > 0 && /^[\s,;.A-Za-z]{0,34}$/.test(headerFlat.slice(hd[k - 1].end, hd[k].start))) { k--; start = hd[k].start; }
    var lead = headerFlat.slice(0, start).match(/(?:\b(?:updated|published|publicly\s+released|released|revised|posted|reprint(?:ed)?|edition|last\s+(?:updated|reviewed|modified))\s*(?:on)?\s*:?\s*)$/i);
    if (lead) start = lead.index;
    // A trailing date only counts as the publication date when nothing but punctuation follows it.
    if (/^[\s,;.)\]A-Za-z]{0,40}$/.test(headerFlat.slice(hd[hd.length - 1].end))) {
      dateRegionStart = start;
      out.pubDate = { raw: normSpace(text.slice(start, header.length)).replace(/[\s,;]+$/, ''), date: hd[k] };
    }
  }
  if (nd) {
    out.noDateStated = true;
    dateRegionStart = Math.min(dateRegionStart, nd.index);
  }

  // Layout check: in citation-generator (MLA style) output the title comes straight after the author
  // and the publication and date follow it.
  if (tm && !out.pubDate && !out.noDateStated) {
    var later = findDates(afterTitle, true);
    if (later.length) {
      out.layout = 'other';
      out.pubDateElsewhere = later[0];
    }
  }
  if (!tm) out.layout = 'no-title';

  // Authors, credentials, publication and description from the units before the date.
  var core = header.slice(0, dateRegionStart);
  var units = citationUnits(core);
  units = units.filter(function (u) { return !(NO_DATE_RE.test(u.text) && u.text.replace(NO_DATE_RE, '').trim().length < 3); });
  var hadNoAuthorUnit = false;
  units = units.filter(function (u) {
    var isMarker = NO_AUTHOR_RE.test(u.text) && u.text.replace(/[\[\]]/g, '').replace(NO_AUTHOR_RE, '').replace(/provided|given|listed|named/gi, '').trim().length < 4;
    if (isMarker) hadNoAuthorUnit = true;
    return !isMarker;
  });
  units = units.filter(function (u) { return !/^\d+\s+authors?$/i.test(u.text); });
  // "Agency Name. No author" — keep the name, drop the marker.
  units.forEach(function (u) {
    if (NO_AUTHOR_RE.test(u.text)) u.text = u.text.replace(/[\s.;:\-\[\(]*\bno\s+(?:named\s+)?authors?(?:\s+(?:provided|given|listed|named))?\b[\]\)]*[\s.]*/i, ' ').trim();
  });
  units = units.filter(function (u) { return u.text || u.parens.length; });
  var helpers = units.filter(function (u) { return HELPER_CONTRIBUTOR_RE.test(u.text); });
  units = units.filter(function (u) { return !HELPER_CONTRIBUTOR_RE.test(u.text); });
  out.noCredentialsStated = out.noCredentialsStated || units.some(function (u) {
    return u.parens.some(function (p) { return NO_CREDENTIALS_RE.test(p); });
  });
  if (units.some(function (u) { return u.parens.some(function (p) { return NO_AUTHOR_RE.test(p); }); })) out.noAuthor = true;

  var n = units.length;
  var authorUnits = [], pubUnits = [];
  if (n === 0) {
    // nothing readable before the date
  } else if (out.noAuthor && hadNoAuthorUnit) {
    pubUnits = units;
  } else if (n === 1) {
    if (looksLikePersonName(units[0].text) && !out.noAuthor) authorUnits = units; else pubUnits = units;
  } else {
    var lastCred = -1;
    for (var a = 0; a < n - 1; a++) if (units[a].parens.length) lastCred = a;
    if (lastCred >= 0) {
      authorUnits = units.slice(0, lastCred + 1);
      pubUnits = units.slice(lastCred + 1);
    } else {
      var run = 0;
      while (run < n - 1 && splitJoinedNames(units[run].text).every(looksLikePersonName)) run++;
      authorUnits = units.slice(0, run);
      pubUnits = units.slice(run);
    }
  }

  authorUnits.forEach(function (u) {
    var names = splitJoinedNames(u.text);
    names.forEach(function (name, idx) {
      out.authors.push({ name: name, credentials: idx === names.length - 1 ? u.parens.slice() : [] });
    });
    u.parens.forEach(function (p) { if (!NO_CREDENTIALS_RE.test(p) && !NO_AUTHOR_RE.test(p)) out.credentials.push(p); });
  });
  if (out.authors.length) {
    out.authorLooksLikeOrg = !out.authors.some(function (x) { return looksLikePersonName(x.name); });
    // "Dover, Elicia (journalist), ..." — a surname and a first name split by the comma.
    if (out.authors.length >= 2 && /^[A-Z][A-Za-z'’-]+$/.test(out.authors[0].name) && /^[A-Z][A-Za-z'’-]+(?:\s+[A-Z]\.?)?$/.test(out.authors[1].name)) {
      out.lastFirst = true;
    }
  } else if (pubUnits.length && !out.noAuthor) {
    out.authorLooksLikeOrg = true;
  }

  // Club order puts the publication before the title. If nothing but the author comes first and
  // more follows the title, the citation is in some other order.
  if (tm && out.layout === 'club' && !pubUnits.length && /[A-Za-z]{3,}/.test(afterTitle)) out.layout = 'other';

  if (pubUnits.length) {
    var pubText = pubUnits.map(function (u) { return u.text; }).filter(function (t) { return t; }).join(', ');
    out.publication = pubText.replace(/[\s.,;:]+$/, '') || null;
    var descs = [];
    pubUnits.forEach(function (u) { u.parens.forEach(function (p) { descs.push(p); }); });
    var real = descs.filter(function (p) { return countWords(p) >= 3; });
    out.description = real.length ? real[0] : null;
    out.shortDescription = !real.length && descs.length ? descs[0] : null;
  }
  out.helpers = helpers.map(function (u) { return u.text; });
  return out;
}

/** True when a publication is written as a web address or a bare abbreviation instead of its name. */
function publicationNameProblem(pub) {
  var p = normSpace(pub);
  if (!p) return '';
  if (/^(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:gov|com|org|edu|net|us|io|co|info|mil)\b\S*$/i.test(p)) return 'web-address';
  if (/^[A-Z0-9&.-]{2,6}$/.test(p) && !/[a-z]/.test(p)) return 'abbreviation';
  return '';
}
