/**
 * PODC Evidence — finds evidence cards in a brief.
 *
 * Input is a flat list of blocks (one per paragraph) produced by a document reader:
 *   { i, tabId, text, heading, headingId, start, end, inTable, isToc, shading,
 *     runs: [{ text, start, bold, italic, underline, link, size, font, color }] }
 * block.text is exactly the run texts joined, so a character offset in the text maps to a document index.
 *
 * A card is: a tag (the nearest heading above), a citation, then the quoted text.
 * Italic text is analysis and is never treated as evidence.
 */

function blockFeatures(b) {
  var f = { len: 0, bold: 0, italic: 0, underline: 0, linkChars: 0, links: [], sizes: {}, fonts: {}, nonBlack: 0 };
  var runs = b.runs || [];
  for (var r = 0; r < runs.length; r++) {
    var run = runs[r];
    var n = String(run.text || '').replace(/\s/g, '').length;
    if (!n) continue;
    f.len += n;
    if (run.bold) f.bold += n;
    if (run.italic) f.italic += n;
    if (run.link) {
      f.linkChars += n;
      if (f.links.indexOf(run.link) === -1) f.links.push(run.link);
    } else {
      if (run.underline) f.underline += n;
      if (run.color && !/^#0{6}$/i.test(run.color) && !/^#(?:[0-2][0-9a-f]){3}$/i.test(run.color)) f.nonBlack += n;
    }
    if (run.size != null) f.sizes[run.size] = (f.sizes[run.size] || 0) + n;
    if (run.font) f.fonts[run.font] = (f.fonts[run.font] || 0) + n;
  }
  var plain = f.len - f.linkChars;
  f.boldFrac = f.len ? f.bold / f.len : 0;
  f.italicFrac = f.len ? f.italic / f.len : 0;
  f.underlineFrac = plain > 0 ? f.underline / plain : 0;
  f.domSize = null;
  var best = 0;
  for (var s in f.sizes) if (f.sizes[s] > best) { best = f.sizes[s]; f.domSize = Number(s); }
  f.text = normSpace(b.text);
  return f;
}

var ACCESS_DATED_RE_CACHE = null;

/** "Accessed" followed directly by a date. Built on first use so file load order does not matter. */
function accessDatedRe() {
  if (!ACCESS_DATED_RE_CACHE) {
    ACCESS_DATED_RE_CACHE = new RegExp('\\b(?:date\\s+(?:of\\s+)?)?access(?:ed)?\\b(?:\\s+(?:date|on))?\\s*:?\\s*(?:' + MONTH_RE_SRC + '|\\d{1,2}[\\s\\/\\\\-])', 'i');
  }
  return ACCESS_DATED_RE_CACHE;
}

/**
 * 'strong' when the paragraph is certainly a citation, 'weak' when it only looks like one
 * (a quote paragraph can carry links and years copied from its source), '' otherwise.
 */
function citationStrength(f) {
  var t = f.text;
  var typedUrl = /https?:\/\//i.test(t) || hasBrokenLinkText(t);
  var hasUrl = typedUrl || f.links.some(function (u) { return !/^#/.test(u); });
  var dated = accessDatedRe().test(t);
  if (f.italicFrac >= 0.9 && !dated) return '';
  if (dated && (hasUrl || t.length < 900)) return 'strong';
  if (/^\W{0,3}https?:\/\//i.test(t) && t.length < 400) return 'strong';
  var small = f.domSize != null && f.domSize <= 10.5;
  var quoted = startsWithQuoteMark(t);
  if (typedUrl && !quoted && (small || t.length < 400)) return 'strong';
  if (NO_AUTHOR_RE.test(t.slice(0, 40)) && t.length < 900) return 'strong';
  if (hasUrl && small && t.length < 1500 && !quoted) return 'weak';
  if (hasUrl && t.length < 400 && !quoted && findDates(t, true).length) return 'weak';
  if (small && !quoted && t.length < 1500 && t.length > 25 && findDates(t, true).length && /,/.test(t)) return 'weak';
  return '';
}

function isCitationLike(f) {
  return citationStrength(f) !== '';
}

function classifyBlock(b, f) {
  if (!f.text) return 'empty';
  if (b.isToc) return 'skip';
  if (b.heading > 0) return 'heading';
  if (isCitationLike(f)) return 'cite';
  if (f.boldFrac >= 0.9 && f.text.length < 140 && !f.links.length && !startsWithQuoteMark(f.text)) return 'heading';
  if (f.italicFrac >= 0.8) return 'analysis';
  if (startsWithQuoteMark(f.text) && f.text.length >= 40) return 'quote';
  if (f.underlineFrac > 0.25 && f.text.length > 80) return 'quote';
  return 'other';
}

/** Returns part of a block as its own block, keeping document indices right. Offsets are in block.text. */
function sliceBlock(b, from, to) {
  var runs = [], pos = 0, src = b.runs || [];
  for (var r = 0; r < src.length; r++) {
    var run = src[r], len = String(run.text || '').length;
    var a = Math.max(from, pos), z = Math.min(to, pos + len);
    if (z > a) {
      var copy = {};
      for (var key in run) copy[key] = run[key];
      copy.text = run.text.slice(a - pos, z - pos);
      copy.start = run.start != null ? run.start + (a - pos) : null;
      runs.push(copy);
    }
    pos += len;
  }
  var out = {};
  for (var k in b) out[k] = b[k];
  out.runs = runs;
  out.text = String(b.text || '').slice(from, to);
  out.partOf = b.i;
  out.start = runs.length && runs[0].start != null ? runs[0].start : b.start;
  out.end = runs.length && runs[runs.length - 1].start != null ? runs[runs.length - 1].start + runs[runs.length - 1].text.length : b.end;
  return out;
}

/** Where a quote begins inside a paragraph that also holds its citation, or -1. */
function quoteStartInsideCitation(text) {
  var anchor = -1, m;
  var re = new RegExp(accessDatedRe().source + '[^\\u201C"]{0,40}', 'ig');
  while ((m = re.exec(text))) anchor = m.index + m[0].length;
  if (anchor === -1) return -1;
  for (var i = anchor; i < text.length; i++) {
    if (QUOTE_OPENERS.indexOf(text.charAt(i)) !== -1) {
      return text.length - i >= 60 ? i : -1;
    }
    if (i - anchor > 60) break;
  }
  return -1;
}

function mergeFeatureCounts(into, f) {
  var k;
  for (k in f.sizes) into.sizes[k] = (into.sizes[k] || 0) + f.sizes[k];
  for (k in f.fonts) into.fonts[k] = (into.fonts[k] || 0) + f.fonts[k];
  into.nonBlack += f.nonBlack;
  into.len += f.len;
  into.underline += f.underline;
  into.plain += f.len - f.linkChars;
  into.bold += f.bold;
}

function newPartFeatures() {
  return { sizes: {}, fonts: {}, nonBlack: 0, len: 0, underline: 0, plain: 0, bold: 0 };
}

/**
 * Groups blocks into cards. Returns { cards, orphans }.
 * orphans are quoted, underlined paragraphs with no citation above them.
 */
function segmentCards(blocks) {
  var cards = [], orphans = [];
  var tag = null, cardsUnderTag = 0, cur = null;

  function close() {
    if (!cur) return;
    cur.paraphrase = cur.quote.parts.length === 0 && cur.italicAfterCite;
    cur.cite.text = normSpace(cur.cite.parts.map(function (p) { return p.text; }).join(' '));
    cur.quote.text = normSpace(cur.quote.parts.map(function (p) { return p.text; }).join(' '));
    cur.quote.underlineFrac = cur.quote.features.plain > 0 ? cur.quote.features.underline / cur.quote.features.plain : 0;
    cards.push(cur);
    cur = null;
  }
  function addPart(target, part) {
    target.parts.push(part);
    mergeFeatureCounts(target.features, blockFeatures(part));
    blockFeatures(part).links.forEach(function (u) { if (target.links.indexOf(u) === -1) target.links.push(u); });
  }
  function open(b) {
    cur = {
      tabId: b.tabId || null,
      tag: tag ? { text: normSpace(tag.text), block: tag, isHeadingStyle: tag.heading > 0, headingId: tag.headingId || null, features: blockFeatures(tag) } : null,
      sharedTag: cardsUnderTag > 0,
      cite: { parts: [], links: [], features: newPartFeatures(), text: '' },
      quote: { parts: [], links: [], features: newPartFeatures(), text: '', unmarked: false },
      italicAfterCite: false, plainAfterQuote: false, paraphrase: false
    };
    cardsUnderTag++;
  }

  function quoteStillOpen() {
    if (!cur || !cur.quote.parts.length) return false;
    var last = cur.quote.parts[cur.quote.parts.length - 1];
    return !endsWithQuoteMark(last.text);
  }

  for (var i = 0; i < blocks.length; i++) {
    var b = blocks[i], f = blockFeatures(b), kind = classifyBlock(b, f);
    if (kind === 'empty' || kind === 'skip') continue;
    // A paragraph that only resembles a citation, arriving while a quote is still open, is more quote.
    if (kind === 'cite' && citationStrength(f) === 'weak' && quoteStillOpen()) kind = 'other';
    if (kind === 'heading') {
      close();
      tag = b;
      cardsUnderTag = 0;
      continue;
    }
    if (kind === 'cite') {
      // A link sitting alone on a line belongs to the citation above it; by itself it is not a card.
      if (f.text.replace(/https?:\/\/\S+/gi, '').replace(/[^A-Za-z]/g, '').length < 12) {
        if (cur && cur.quote.parts.length === 0 && !cur.italicAfterCite) addPart(cur.cite, b);
        continue;
      }
      var split = quoteStartInsideCitation(b.text);
      var citePart = split === -1 ? b : sliceBlock(b, 0, split);
      if (cur && cur.quote.parts.length === 0 && !cur.italicAfterCite) {
        addPart(cur.cite, citePart);
      } else {
        close();
        open(b);
        addPart(cur.cite, citePart);
      }
      if (split !== -1) addPart(cur.quote, sliceBlock(b, split, b.text.length));
      continue;
    }
    if (kind === 'quote') {
      if (cur) {
        addPart(cur.quote, b);
      } else if (startsWithQuoteMark(f.text) && f.text.length >= 120 && f.underlineFrac > 0) {
        orphans.push({ block: b, tag: tag ? normSpace(tag.text) : '', tabId: b.tabId || null, text: f.text });
      }
      continue;
    }
    if (kind === 'analysis') {
      if (cur && cur.quote.parts.length === 0) cur.italicAfterCite = true;
      continue;
    }
    // Plain, non-italic text.
    if (cur && cur.quote.parts.length === 0 && !cur.italicAfterCite && startsWithQuoteMark(f.text)) {
      addPart(cur.quote, b);                       // a short quote, such as a dictionary definition
    } else if (cur && cur.quote.parts.length === 0 && !cur.italicAfterCite && f.text.length >= 80) {
      addPart(cur.quote, b);                       // quoted text with no quotation marks
      cur.quote.unmarked = true;
    } else if (quoteStillOpen() && !cur.plainAfterQuote) {
      addPart(cur.quote, b);                       // the quote continues in a second paragraph
    } else if (cur && cur.quote.parts.length > 0 && f.text.length >= 20) {
      cur.plainAfterQuote = true;
    }
  }
  close();
  return { cards: cards, orphans: orphans };
}
