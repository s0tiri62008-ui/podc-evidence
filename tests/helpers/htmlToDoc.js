'use strict';
/**
 * Test-only: converts a Google Docs HTML export into Docs-API-shaped JSON, so the real
 * reader and checker can be exercised on real briefs kept outside the repository.
 * The live system never uses this; it reads documents through the Docs API.
 */
const { makeDoc } = require('./builders');

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', mdash: '—', ndash: '–', hellip: '…', sect: '§', para: '¶', copy: '©', reg: '®', trade: '™', deg: '°', middot: '·', bull: '•', eacute: 'é', times: '×' };

function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e] !== undefined ? ENT[e] : m;
  });
}

function styleMap(str) {
  const out = {};
  decode(str || '').split(';').forEach((d) => {
    const i = d.indexOf(':');
    if (i > 0) out[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim();
  });
  return out;
}

function attr(tagText, name) {
  const m = new RegExp('\\b' + name + '="([^"]*)"', 'i').exec(tagText);
  return m ? m[1] : null;
}

function runFromStyle(st, text, link) {
  const run = { t: text };
  if (/^(700|bold)$/.test(st['font-weight'] || '')) run.b = true;
  if (st['font-style'] === 'italic') run.i = true;
  if (/underline/.test(st['text-decoration'] || '')) run.u = true;
  const size = parseFloat(st['font-size']);
  if (!isNaN(size)) run.size = size;
  if (st['font-family']) run.font = st['font-family'].replace(/["']/g, '').split(',')[0].trim();
  if (/^#[0-9a-f]{6}$/i.test(st.color || '')) run.color = st.color.toLowerCase();
  if (link) run.link = link;
  return run;
}

function htmlToDoc(html, opts) {
  const body = html.slice(html.indexOf('<body'));
  const re = /<(\/?)([a-z0-9]+)((?:"[^"]*"|[^>"])*)>|([^<]+)/gi;
  const paragraphs = [];
  let cur = null, stack = [], link = null, skip = 0, inToc = false, m;
  const BLOCK = /^(p|h[1-6]|li)$/;
  while ((m = re.exec(body))) {
    if (m[4] !== undefined) {
      if (cur && !skip) {
        const st = Object.assign({}, cur.base, ...stack);
        if (link && link.internal) cur.internalLinks++;
        cur.runs.push(runFromStyle(st, decode(m[4]), link && !link.internal ? link.url : null));
        if (link && link.internal) cur.runs[cur.runs.length - 1].link = '#internal';
      }
      continue;
    }
    const closing = m[1] === '/', name = m[2].toLowerCase(), rest = m[3] || '';
    if (!closing && BLOCK.test(name)) {
      cur = { base: styleMap(attr(rest, 'style')), runs: [], name, id: attr(rest, 'id'), internalLinks: 0, comment: false };
      stack = []; link = null; skip = 0;
    } else if (closing && BLOCK.test(name)) {
      if (cur && !cur.comment) {
        const hm = /^h([1-6])$/.exec(cur.name);
        const text = cur.runs.map((r) => r.t).join('');
        const p = { style: hm ? 'HEADING_' + hm[1] : 'NORMAL_TEXT', runs: cur.runs };
        if (hm && cur.id) p.headingId = cur.id;
        const tocLine = cur.internalLinks > 0 && cur.runs.every((r) => !r.link || r.link === '#internal') && /\d\s*$/.test(text);
        if (tocLine) paragraphs.push({ toc: [p] }); else paragraphs.push(p);
      }
      cur = null;
    } else if (name === 'span' && cur) {
      if (closing) stack.pop(); else stack.push(styleMap(attr(rest, 'style')));
    } else if (name === 'a' && cur) {
      if (closing) { link = null; } else {
        const href = decode(attr(rest, 'href') || '');
        const id = attr(rest, 'id') || '';
        if (/^cmnt\d+$/.test(id)) cur.comment = true;
        if (/^#/.test(href) || !href) link = { internal: true };
        else {
          let url = href;
          const g = /^https?:\/\/www\.google\.com\/url\?q=([^&]+)/.exec(href);
          if (g) url = decodeURIComponent(g[1]);
          link = { url };
        }
      }
    } else if (name === 'sup' && cur) {
      skip += closing ? -1 : 1;
      if (skip < 0) skip = 0;
    } else if (name === 'br' && cur && !skip) {
      cur.runs.push(runFromStyle(Object.assign({}, cur.base, ...stack), '\u000B', null));
    }
  }
  return makeDoc(paragraphs, Object.assign({ normalFont: 'Arial', normalSize: 11 }, opts || {}));
}

module.exports = { htmlToDoc };
