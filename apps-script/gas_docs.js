/**
 * PODC Evidence — turns a Google Docs API document into the flat block list the checker reads.
 * Pure JavaScript: it takes the JSON that Docs.Documents.get returns (with includeTabsContent).
 */

function rgbColorToHex(rgb) {
  function ch(v) {
    var n = Math.round((v || 0) * 255).toString(16);
    return n.length < 2 ? '0' + n : n;
  }
  return '#' + ch(rgb.red) + ch(rgb.green) + ch(rgb.blue);
}

function optionalColorToHex(oc) {
  if (!oc || !oc.color || !oc.color.rgbColor) return null;
  return rgbColorToHex(oc.color.rgbColor);
}

function mergeTextStyles() {
  var out = {};
  for (var i = 0; i < arguments.length; i++) {
    var s = arguments[i];
    if (!s) continue;
    for (var k in s) if (s[k] !== undefined && s[k] !== null) out[k] = s[k];
  }
  return out;
}

function headingLevelOf(namedStyleType) {
  var m = /^HEADING_(\d)$/.exec(namedStyleType || '');
  if (m) return Number(m[1]);
  if (namedStyleType === 'TITLE') return 1;
  return 0;
}

function flattenTabs(tabs, out) {
  (tabs || []).forEach(function (t) {
    out.push(t);
    if (t.childTabs && t.childTabs.length) flattenTabs(t.childTabs, out);
  });
  return out;
}

/** Returns the flat block list for a whole document, every tab included. */
function docToBlocks(doc) {
  var blocks = [];
  var tabs = doc.tabs && doc.tabs.length ? flattenTabs(doc.tabs, []) : [{ tabProperties: { tabId: null, title: '' }, documentTab: { body: doc.body, namedStyles: doc.namedStyles } }];
  tabs.forEach(function (tab) {
    var dt = tab.documentTab;
    if (!dt || !dt.body) return;
    var named = {};
    ((dt.namedStyles && dt.namedStyles.styles) || []).forEach(function (s) { named[s.namedStyleType] = s; });
    var normal = (named.NORMAL_TEXT && named.NORMAL_TEXT.textStyle) || {};
    var tabId = (tab.tabProperties && tab.tabProperties.tabId) || null;
    var tabTitle = (tab.tabProperties && tab.tabProperties.title) || '';

    function walk(content, inTable, isToc) {
      (content || []).forEach(function (el) {
        if (el.paragraph) {
          var p = el.paragraph, ps = p.paragraphStyle || {};
          var type = ps.namedStyleType || 'NORMAL_TEXT';
          var base = mergeTextStyles(normal, named[type] && named[type].textStyle);
          var runs = [], text = '';
          var elements = p.elements || [];
          elements.forEach(function (pe, idx) {
            var content = null, style = null, linkOverride = null;
            if (pe.textRun) {
              content = pe.textRun.content || '';
              style = pe.textRun.textStyle;
              if (idx === elements.length - 1) content = content.replace(/\n$/, '');
            } else if (pe.richLink && pe.richLink.richLinkProperties) {
              content = pe.richLink.richLinkProperties.title || '';
              style = pe.richLink.textStyle;
              linkOverride = pe.richLink.richLinkProperties.uri || null;
            } else if (pe.person && pe.person.personProperties) {
              content = pe.person.personProperties.name || '';
              style = pe.person.textStyle;
            }
            if (content === null || content === '') return;
            var st = mergeTextStyles(base, style);
            var link = linkOverride;
            if (!link && st.link) link = st.link.url || (st.link.headingId ? '#heading=' + st.link.headingId : (st.link.bookmarkId ? '#bookmark=' + st.link.bookmarkId : (st.link.tabId ? '#tab=' + st.link.tabId : '#')));
            runs.push({
              text: content,
              start: pe.textRun ? pe.startIndex : null,
              bold: !!st.bold, italic: !!st.italic, underline: !!st.underline,
              link: link || null,
              size: st.fontSize && st.fontSize.magnitude != null ? st.fontSize.magnitude : null,
              font: st.weightedFontFamily && st.weightedFontFamily.fontFamily ? st.weightedFontFamily.fontFamily : null,
              color: optionalColorToHex(st.foregroundColor),
              isText: !!pe.textRun
            });
            text += content;
          });
          blocks.push({
            i: blocks.length, tabId: tabId, tabTitle: tabTitle, text: text,
            heading: headingLevelOf(type), headingId: ps.headingId || null,
            start: el.startIndex != null ? el.startIndex : null, end: el.endIndex != null ? el.endIndex : null,
            inTable: !!inTable, isToc: !!isToc,
            shading: ps.shading ? optionalColorToHex(ps.shading.backgroundColor) : null,
            runs: runs
          });
        } else if (el.table) {
          (el.table.tableRows || []).forEach(function (row) {
            (row.tableCells || []).forEach(function (cell) { walk(cell.content, true, isToc); });
          });
        } else if (el.tableOfContents) {
          walk(el.tableOfContents.content, inTable, true);
        }
      });
    }
    walk(dt.body.content, false, false);
  });
  return blocks;
}
