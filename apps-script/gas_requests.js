/**
 * PODC Evidence — builds the changes the tool makes inside a brief.
 * Pure JavaScript: these functions return Google Docs API requests; they do not send them.
 *
 * The tool makes exactly three kinds of change, and none of them touches quoted evidence:
 *   1. shading the citation of a failing card (and clearing that shading once fixed)
 *   2. removing "Cut by XX." tags when a brief is finalized
 *   3. font, size and colour fixes, only when a coach asks for them
 */

var SHADE_HEX = '#fce8e6';

function hexToRgbColor(hex) {
  var n = parseInt(String(hex).replace('#', ''), 16);
  return { red: ((n >> 16) & 255) / 255, green: ((n >> 8) & 255) / 255, blue: (n & 255) / 255 };
}

function docsRange(start, end, tabId) {
  var r = { startIndex: start, endIndex: end };
  if (tabId) r.tabId = tabId;
  return r;
}

/**
 * Range for a formatting change. A whole paragraph's range ends with its line break; that is left
 * out so the request never reaches the end of the document body.
 */
function styleRangeOf(part) {
  var end = part.partOf != null ? part.end : part.end - 1;
  if (end <= part.start) end = part.start + 1;
  return docsRange(part.start, end, part.tabId);
}

function isOurShade(hex) {
  return !!hex && String(hex).toLowerCase() === SHADE_HEX;
}

/**
 * Shades the citation paragraph of each failing card and clears the tool's own shading
 * everywhere else. Returns [] when the brief already looks right, so nothing is written.
 * opts.shade === false clears only.
 */
function buildShadingRequests(blocks, audit, opts) {
  opts = opts || {};
  var want = {};
  function mark(tabId, blockIndex) { want[(tabId || '') + ':' + blockIndex] = true; }
  if (opts.shade !== false) {
    audit.cards.forEach(function (c) {
      if (c.status !== 'fail') return;
      c.citeRanges.forEach(function (r) { if (r.partOf != null) mark(r.tabId, r.partOf); });
    });
    audit.orphans.forEach(function (o) {
      for (var i = 0; i < blocks.length; i++) {
        if (blocks[i].start === o.range.start && (blocks[i].tabId || null) === (o.range.tabId || null)) { mark(o.range.tabId, i); break; }
      }
    });
  }
  var requests = [];
  blocks.forEach(function (b, i) {
    if (b.start == null || b.end == null) return;
    var wanted = !!want[(b.tabId || '') + ':' + i];
    var ours = isOurShade(b.shading);
    if (wanted && !ours) {
      requests.push({ updateParagraphStyle: {
        range: styleRangeOf(b),
        paragraphStyle: { shading: { backgroundColor: { color: { rgbColor: hexToRgbColor(SHADE_HEX) } } } },
        fields: 'shading.backgroundColor'
      } });
    } else if (!wanted && ours) {
      requests.push({ updateParagraphStyle: {
        range: styleRangeOf(b),
        paragraphStyle: { shading: { backgroundColor: {} } },
        fields: 'shading.backgroundColor'
      } });
    }
  });
  return requests;
}

/** Document index of a character offset inside a block's text, or null if it cannot be located exactly. */
function blockOffsetToIndex(block, offset) {
  var pos = 0, runs = block.runs || [];
  for (var r = 0; r < runs.length; r++) {
    var len = String(runs[r].text || '').length;
    if (offset >= pos && offset < pos + len) {
      return runs[r].start == null || runs[r].isText === false ? null : runs[r].start + (offset - pos);
    }
    pos += len;
  }
  return null;
}

/**
 * Removes "Cut by XX." from every citation. Deletions are ordered last-to-first so earlier
 * positions stay valid. Returns { requests, removed, skipped }.
 */
function buildTagStripRequests(blocks, audit) {
  var found = [], skipped = 0, done = {};
  audit.cards.forEach(function (c) {
    c.citeRanges.forEach(function (r) {
      if (r.partOf == null || done[r.partOf]) return;
      done[r.partOf] = true;
      var b = blocks[r.partOf];
      if (!b) return;
      var re = /[  ]*\bcut\s+by\s*:?\s*[A-Za-z][A-Za-z0-9]{0,7}\b\.?/ig, m, last = null;
      while ((m = re.exec(b.text))) last = m;
      if (!last) return;
      var a = blockOffsetToIndex(b, last.index);
      var z = blockOffsetToIndex(b, last.index + last[0].length - 1);
      if (a == null || z == null || z - a !== last[0].length - 1) { skipped++; return; }
      found.push({ tabId: b.tabId || null, start: a, end: z + 1 });
    });
  });
  found.sort(function (x, y) { return y.start - x.start; });
  return {
    requests: found.map(function (f) { return { deleteContentRange: { range: docsRange(f.start, f.end, f.tabId) } }; }),
    removed: found.length, skipped: skipped
  };
}

/**
 * Font, size and colour corrections for cards that carry a formatting warning.
 * Only tag, citation and quote paragraphs of cards are touched, and only their formatting.
 */
function buildFormatRequests(blocks, audit) {
  var requests = [];
  function style(part, textStyle, fields) {
    if (part.start == null || part.end == null || part.end <= part.start) return;
    requests.push({ updateTextStyle: { range: styleRangeOf(part), textStyle: textStyle, fields: fields } });
  }
  function font(size) {
    return { fontSize: { magnitude: size, unit: 'PT' }, weightedFontFamily: { fontFamily: STANDARD_FONT } };
  }
  audit.cards.forEach(function (c) {
    if (!c.warnings.some(function (w) { return w.code === 'format'; })) return;
    var card = c.card;
    if (card.tag && !card.sharedTag && card.tag.block) {
      var ts = font(12);
      ts.bold = true;
      style(card.tag.block, ts, 'fontSize,weightedFontFamily,bold');
    }
    card.cite.parts.forEach(function (p) {
      style(p, font(10), 'fontSize,weightedFontFamily');
      (p.runs || []).forEach(function (run) {
        if (run.link || run.start == null || run.isText === false || !String(run.text).trim()) return;
        if (run.color && !/^#0{6}$/i.test(run.color)) {
          requests.push({ updateTextStyle: {
            range: docsRange(run.start, run.start + run.text.length, p.tabId),
            textStyle: { foregroundColor: { color: { rgbColor: { red: 0, green: 0, blue: 0 } } } },
            fields: 'foregroundColor'
          } });
        }
      });
    });
    card.quote.parts.forEach(function (p) { style(p, font(12), 'fontSize,weightedFontFamily'); });
  });
  return requests;
}
