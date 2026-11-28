'use strict';
/**
 * Stand-ins for the Google services the script uses, so the whole flow can run under Node.
 * They imitate only what the script calls. Passing here shows the logic holds together;
 * it does not prove the live Google services behave the same way.
 */
const { makeDoc } = require('./builders');

function chainable(target) {
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) return t[prop];
      if (typeof prop === 'symbol') return undefined;
      return () => chainable(t);
    }
  });
}

class FakeSheet {
  constructor(ss, name) { this.ss = ss; this.name = name; this.data = []; }
  getName() { return this.name; }
  setName(n) { this.name = n; return this; }
  getLastRow() {
    for (let r = this.data.length - 1; r >= 0; r--) {
      if ((this.data[r] || []).some((v) => v !== '' && v !== null && v !== undefined)) return r + 1;
    }
    return 0;
  }
  getLastColumn() { return this.data.reduce((m, row) => Math.max(m, (row || []).length), 0); }
  setFrozenRows() { return this; }
  appendRow(row) { this.data[this.getLastRow()] = row.slice(); return this; }
  deleteRows(start, n) { this.data.splice(start - 1, n); }
  copyTo(ss) { const s = new FakeSheet(ss, 'Copy of ' + this.name); s.data = this.data.map((r) => (r || []).slice()); ss.sheets.push(s); return s; }
  getRange(row, col, nr, nc) {
    nr = nr || 1; nc = nc || 1;
    const sheet = this;
    return chainable({
      getSheet: () => sheet, getRow: () => row, getColumn: () => col,
      getValues() {
        const out = [];
        for (let r = 0; r < nr; r++) {
          const line = [];
          for (let c = 0; c < nc; c++) { const v = (sheet.data[row - 1 + r] || [])[col - 1 + c]; line.push(v === undefined || v === null ? '' : v); }
          out.push(line);
        }
        return out;
      },
      getValue() { return this.getValues()[0][0]; },
      setValues(vals) {
        if (vals.length !== nr || vals.some((v) => v.length !== nc)) throw new Error('setValues: size mismatch in ' + sheet.name + ' (' + vals.length + 'x' + (vals[0] || []).length + ' into ' + nr + 'x' + nc + ')');
        vals.forEach((line, r) => {
          const target = sheet.data[row - 1 + r] = sheet.data[row - 1 + r] || [];
          line.forEach((v, c) => { target[col - 1 + c] = v; });
        });
        return this;
      },
      setValue(v) { return this.setValues([[v]]); },
      clearContent() {
        for (let r = 0; r < nr; r++) { const target = sheet.data[row - 1 + r]; if (!target) continue; for (let c = 0; c < nc; c++) target[col - 1 + c] = ''; }
        return this;
      }
    });
  }
}

class FakeSpreadsheet {
  constructor(id) { this.id = id; this.sheets = []; }
  getId() { return this.id; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id + '/edit'; }
  getSheetByName(name) { return this.sheets.find((s) => s.name === name) || null; }
  insertSheet(name) { const s = new FakeSheet(this, name); this.sheets.push(s); return s; }
  /** Rows of a tab as objects keyed by header, for assertions. */
  table(name) {
    const s = this.getSheetByName(name);
    const head = s.data[0] || [];
    return s.data.slice(1, s.getLastRow()).filter((r) => r && r.some((v) => v !== '' && v != null)).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] === undefined ? '' : r[i]])));
  }
}

function createWorld() {
  const world = { files: {}, folders: {}, docs: {}, emails: [], alerts: [], triggers: [], props: {}, cache: {}, docGets: [], batchUpdates: [], promptText: '' };
  let clock = Date.now();
  const tick = () => { clock = Math.max(Date.now(), clock) + 1000; return clock; };
  const ss = new FakeSpreadsheet('sheet1');
  world.ss = ss;

  world.addFolder = (id, name) => { world.folders[id] = { id, name }; };
  world.setDoc = (id, name, folderId, paragraphs) => {
    world.docs[id] = makeDoc(paragraphs, { id, name });
    const prev = world.files[id];
    world.files[id] = { id, name, folderId: folderId || (prev && prev.folderId), updated: tick() };
  };
  world.moveFile = (id, folderId) => { world.files[id].folderId = folderId; };
  world.docText = (id) => world.docs[id].tabs[0].documentTab.body.content.filter((e) => e.paragraph).map((e) => e.paragraph.elements.map((x) => x.textRun.content).join('').replace(/\n$/, ''));
  world.docShading = (id) => world.docs[id].tabs[0].documentTab.body.content.filter((e) => e.paragraph).map((e) => !!(e.paragraph.paragraphStyle.shading && e.paragraph.paragraphStyle.shading.backgroundColor && e.paragraph.paragraphStyle.shading.backgroundColor.color));

  function fileObj(id) {
    const f = world.files[id];
    if (!f) throw new Error('No such file ' + id);
    return {
      getId: () => id, getName: () => f.name, getUrl: () => 'https://docs.google.com/document/d/' + id + '/edit',
      getLastUpdated: () => new Date(f.updated),
      moveTo(folder) { f.folderId = folder.getId(); return this; }
    };
  }
  function folderObj(id) {
    if (!world.folders[id]) throw new Error('No such folder ' + id);
    return {
      getId: () => id, getName: () => world.folders[id].name,
      getFilesByType() {
        const ids = Object.keys(world.files).filter((k) => world.files[k].folderId === id);
        let i = 0;
        return { hasNext: () => i < ids.length, next: () => fileObj(ids[i++]) };
      }
    };
  }

  function reindex(tab) {
    let index = 1;
    tab.documentTab.body.content.forEach((el) => {
      if (!el.paragraph) return;
      el.startIndex = index;
      el.paragraph.elements.forEach((pe) => { pe.startIndex = index; index += pe.textRun.content.length; pe.endIndex = index; });
      el.endIndex = index;
    });
  }
  function applyRequest(doc, req) {
    const range = (req.updateParagraphStyle || req.deleteContentRange || req.updateTextStyle).range;
    const tab = doc.tabs.find((t) => !range.tabId || t.tabProperties.tabId === range.tabId);
    const paras = tab.documentTab.body.content.filter((e) => e.paragraph);
    if (req.updateParagraphStyle) {
      if (req.updateParagraphStyle.fields !== 'shading.backgroundColor') throw new Error('Unexpected fields: ' + req.updateParagraphStyle.fields);
      paras.forEach((el) => {
        if (el.startIndex < range.endIndex && el.endIndex > range.startIndex) {
          el.paragraph.paragraphStyle.shading = JSON.parse(JSON.stringify(req.updateParagraphStyle.paragraphStyle.shading));
        }
      });
    } else if (req.deleteContentRange) {
      let removed = 0;
      paras.forEach((el) => el.paragraph.elements.forEach((pe) => {
        const a = Math.max(range.startIndex, pe.startIndex), z = Math.min(range.endIndex, pe.endIndex);
        if (z > a) {
          const c = pe.textRun.content;
          if (c.slice(a - pe.startIndex, z - pe.startIndex).includes('\n')) throw new Error('Tried to delete a paragraph break');
          pe.textRun.content = c.slice(0, a - pe.startIndex) + c.slice(z - pe.startIndex);
          removed += z - a;
        }
      }));
      if (removed !== range.endIndex - range.startIndex) throw new Error('Delete range did not match text');
      reindex(tab);
    } else if (req.updateTextStyle) {
      const fields = req.updateTextStyle.fields.split(',');
      paras.forEach((el) => el.paragraph.elements.forEach((pe) => {
        if (pe.startIndex < range.endIndex && pe.endIndex > range.startIndex) {
          fields.forEach((f) => { pe.textRun.textStyle[f] = JSON.parse(JSON.stringify(req.updateTextStyle.textStyle[f])); });
        }
      }));
    }
  }

  const ui = {
    ButtonSet: { OK_CANCEL: 'OK_CANCEL' }, Button: { OK: 'OK', CANCEL: 'CANCEL' },
    createMenu: () => chainable({ addToUi() {} }),
    alert(a, b) { world.alerts.push(b === undefined || typeof b !== 'string' ? a : a + ': ' + b); return 'OK'; },
    prompt() { return { getSelectedButton: () => 'OK', getResponseText: () => world.promptText }; }
  };

  const globals = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, openById: () => ss, getUi: () => ui },
    DriveApp: { getFolderById: folderObj, getFileById: fileObj },
    Docs: {
      Documents: {
        get(id, opts) {
          if (!opts || !opts.includeTabsContent) throw new Error('includeTabsContent is required');
          world.docGets.push(id);
          if (!world.docs[id]) throw new Error('Document not found: ' + id);
          return JSON.parse(JSON.stringify(world.docs[id]));
        },
        batchUpdate(body, id) {
          world.batchUpdates.push({ id, requests: JSON.parse(JSON.stringify(body.requests)) });
          body.requests.forEach((r) => applyRequest(world.docs[id], r));
          world.files[id].updated = tick();
          return {};
        }
      }
    },
    ScriptApp: {
      WeekDay: { SUNDAY: 'SUNDAY', MONDAY: 'MONDAY', TUESDAY: 'TUESDAY', WEDNESDAY: 'WEDNESDAY', THURSDAY: 'THURSDAY', FRIDAY: 'FRIDAY', SATURDAY: 'SATURDAY' },
      getProjectTriggers: () => world.triggers.map((t) => ({ getHandlerFunction: () => t.fn, _t: t })),
      deleteTrigger(t) { world.triggers = world.triggers.filter((x) => x !== t._t); },
      newTrigger(fn) {
        const t = { fn, spec: [] };
        const builder = new Proxy({}, { get(_, prop) { return (...args) => { if (prop === 'create') { world.triggers.push(t); return t; } t.spec.push(String(prop) + (args.length && typeof args[0] !== 'object' ? ':' + args[0] : '')); return builder; }; } });
        return builder;
      }
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => world.cache[k] || null, put: (k, v) => { world.cache[k] = v; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => world.props[k] || null, setProperty: (k, v) => { world.props[k] = v; } }) },
    MailApp: { sendEmail(m) { world.emails.push(m); } },
    Utilities: { formatDate: (d) => new Date(d).toISOString().slice(0, 16).replace('T', ' ') },
    Session: { getScriptTimeZone: () => 'America/Chicago' },
    HtmlService: { createHtmlOutputFromFile: (f) => chainable({ file: f }) }
  };
  return { world, globals };
}

module.exports = { createWorld, FakeSpreadsheet };
