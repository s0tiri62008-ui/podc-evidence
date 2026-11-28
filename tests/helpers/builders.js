'use strict';
/**
 * Builds documents shaped like the Google Docs API's JSON, for tests.
 *
 * makeDoc([{ style: 'HEADING_2', headingId: 'h.1', runs: [{ t: 'Tag', b: true }] }, ...])
 * A run: { t: text, b: bold, i: italic, u: underline, link: url, size: pt, font: name, color: '#rrggbb' }
 * A paragraph may instead be { table: [[ [paragraphs], ... ], ...] } or { toc: [paragraphs] }.
 */

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return { red: ((n >> 16) & 255) / 255, green: ((n >> 8) & 255) / 255, blue: (n & 255) / 255 };
}

function textStyleOf(run) {
  const s = {};
  if (run.b) s.bold = true;
  if (run.i) s.italic = true;
  if (run.u) s.underline = true;
  if (run.link) { s.link = { url: run.link }; s.underline = true; }
  if (run.size != null) s.fontSize = { magnitude: run.size, unit: 'PT' };
  if (run.font) s.weightedFontFamily = { fontFamily: run.font, weight: 400 };
  if (run.color) s.foregroundColor = { color: { rgbColor: hexToRgb(run.color) } };
  return s;
}

function makeTab(paragraphs, opts) {
  opts = opts || {};
  let index = 1;
  function para(p) {
    const start = index;
    const runs = (p.runs && p.runs.length ? p.runs : [{ t: '' }]).map((r) => Object.assign({}, r));
    runs[runs.length - 1].t += '\n';
    const elements = runs.map((r) => {
      const el = { startIndex: index, endIndex: index + r.t.length, textRun: { content: r.t, textStyle: textStyleOf(r) } };
      index += r.t.length;
      return el;
    });
    const paragraphStyle = { namedStyleType: p.style || 'NORMAL_TEXT' };
    if (p.headingId) paragraphStyle.headingId = p.headingId;
    if (p.shading) paragraphStyle.shading = { backgroundColor: { color: { rgbColor: hexToRgb(p.shading) } } };
    return { startIndex: start, endIndex: index, paragraph: { elements, paragraphStyle } };
  }
  function element(p) {
    if (p.table) {
      const start = index;
      index += 1;
      const tableRows = p.table.map((row) => {
        index += 1;
        return { tableCells: row.map((cell) => { index += 1; return { content: cell.map(para) }; }) };
      });
      index += 1;
      return { startIndex: start, endIndex: index, table: { tableRows } };
    }
    if (p.toc) {
      const start = index;
      const content = p.toc.map(para);
      return { startIndex: start, endIndex: index, tableOfContents: { content } };
    }
    return para(p);
  }
  const content = [{ endIndex: 1, sectionBreak: {} }].concat(paragraphs.map(element));
  return {
    tabProperties: { tabId: opts.tabId || 't.0', title: opts.title || 'Tab 1', index: 0 },
    documentTab: {
      body: { content },
      namedStyles: {
        styles: [
          { namedStyleType: 'NORMAL_TEXT', textStyle: { fontSize: { magnitude: opts.normalSize || 11, unit: 'PT' }, weightedFontFamily: { fontFamily: opts.normalFont || 'Arial', weight: 400 }, foregroundColor: { color: { rgbColor: {} } } } },
          { namedStyleType: 'HEADING_1', textStyle: { fontSize: { magnitude: 20, unit: 'PT' } } },
          { namedStyleType: 'HEADING_2', textStyle: { fontSize: { magnitude: 16, unit: 'PT' } } },
          { namedStyleType: 'HEADING_3', textStyle: { fontSize: { magnitude: 14, unit: 'PT' } } },
          { namedStyleType: 'TITLE', textStyle: { fontSize: { magnitude: 26, unit: 'PT' } } }
        ]
      }
    }
  };
}

function makeDoc(paragraphs, opts) {
  opts = opts || {};
  const tabs = opts.tabs ? opts.tabs : [makeTab(paragraphs, opts)];
  return { documentId: opts.id || 'doc1', title: opts.name || 'Test brief', tabs };
}

/* ----- shorthand for the club layout ----- */

const TNR = 'Times New Roman';
const BLUE = '#1155cc';

function tag(text, extra) {
  return Object.assign({ style: 'HEADING_2', headingId: 'h.' + Math.abs(hash(text)), runs: [{ t: text, b: true, size: 12, font: TNR }] }, extra || {});
}

function cite(text, url, extra) {
  const runs = [{ t: text + (url ? ' ' : ''), size: 10, font: TNR, color: '#000000' }];
  if (url) runs.push({ t: url, link: url, size: 10, font: TNR, color: BLUE });
  if (extra && extra.cutBy) runs.push({ t: ' Cut by ' + extra.cutBy + '.', size: 10, font: TNR, color: '#000000' });
  return { runs, shading: extra && extra.shading };
}

/** quote('Plain start ', ['underlined middle'], ' plain end') — arrays are underlined. */
function quote() {
  const runs = [];
  Array.from(arguments).forEach((part) => {
    if (Array.isArray(part)) runs.push({ t: part[0], u: true, size: 12, font: TNR });
    else runs.push({ t: part, size: 12, font: TNR });
  });
  return { runs };
}

function analysis(text) {
  return { runs: [{ t: text, i: true, size: 12, font: TNR }] };
}

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

module.exports = { makeDoc, makeTab, tag, cite, quote, analysis, TNR, BLUE, hexToRgb };
