/**
 * EdgeHound bridge
 *
 * Lets the EdgeHound phone app read and write your Betting Tracker Pro sheet,
 * the same way the Claude version does through Claude's Google Sheets connection.
 *
 * - It answers only requests that carry the private key that edgehoundSetup() makes.
 * - It only ever opens the one sheet below.
 * - It can read a range, write values to a range, or write formulas to a range. Nothing else.
 * - Version 2 (Dec 21 2026): it can also save one whole change (a bet, a settle, a cash out, a skip,
 *   a batch of transfers) in one step, under a lock, so your phone and tablet can't write over each other.
 *   Each change carries an id, so a change sent twice (for example after a lost answer) is only saved once.
 *
 * Setup: see README.md in the EdgeHound repo.
 */
const EH_SHEET_ID = '1WdHYIVvUbK6dFLdC_XKzhQK9AlsawgkDNsa9qS7-kkQ';

/** Run once. Makes the private key (if there isn't one) and prints it in the log. */
function edgehoundSetup() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('EDGEHOUND_KEY');
  if (!key) {
    key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty('EDGEHOUND_KEY', key);
  }
  // asks for access to the sheet now, rather than on the first phone request
  console.log('EdgeHound can reach: ' + SpreadsheetApp.openById(EH_SHEET_ID).getName());
  console.log('EdgeHound private key: ' + key);
}

/** Run only if the key ever gets out: makes a new one, and the old one stops working. */
function edgehoundNewKey() {
  PropertiesService.getScriptProperties().deleteProperty('EDGEHOUND_KEY');
  edgehoundSetup();
}

const EH_VERSION = 2;

function doGet() {
  return out_({ ok: true, app: 'EdgeHound bridge', version: EH_VERSION });
}

function doPost(e) {
  try {
    const body = (e && e.postData && e.postData.contents) || '{}';
    if (body.length > 300000) return out_({ error: 'that request is too big.' });
    const req = JSON.parse(body);
    const key = PropertiesService.getScriptProperties().getProperty('EDGEHOUND_KEY');
    if (!key || typeof req.key !== 'string' || !same_(req.key, key)) {
      return out_({ error: "the private key doesn't match. Check it under Connection.", code: 'bad_key' });
    }
    const inp = req.input || {};
    if (inp.spreadsheetId !== EH_SHEET_ID) return out_({ error: "that isn't your Betting Tracker Pro sheet." });
    const ss = SpreadsheetApp.openById(EH_SHEET_ID);

    if (req.tool === 'hello') return out_({ version: EH_VERSION });
    if (req.tool === 'tx') return out_(locked_(function () { return tx_(ss, inp); }));

    if (req.tool === 'get_values') {
      return out_({ values: trim_(ss.getRange(String(inp.range || '')).getDisplayValues()) });
    }
    if (req.tool === 'batch_get') {
      const ranges = Array.isArray(inp.ranges) ? inp.ranges.slice(0, 40) : [];
      return out_({
        valueRanges: ranges.map(function (r) {
          try { return { values: trim_(ss.getRange(String(r)).getDisplayValues()) }; }
          catch (err) { return { error: String((err && err.message) || err) }; }
        })
      });
    }
    if (req.tool === 'update_values' || req.tool === 'update_formulas') {
      const range = ss.getRange(String(inp.range || ''));
      const rows = req.tool === 'update_values' ? inp.values : inp.formulas;
      if (!Array.isArray(rows) || !rows.length || !rows.every(Array.isArray)) return out_({ error: 'nothing to write.' });
      const w = Math.max.apply(null, rows.map(function (r) { return r.length; }));
      if (!w || rows.length > range.getNumRows() || w > range.getNumColumns()) return out_({ error: "the values don't fit the range." });
      const grid = rows.map(function (r) { return r.concat(Array(w - r.length).fill('')); });
      const target = range.offset(0, 0, grid.length, w);
      return out_(locked_(function () {
        if (req.tool === 'update_values') target.setValues(grid); else target.setFormulas(grid);
        SpreadsheetApp.flush();
        return { updatedRange: target.getA1Notation() };
      }));
    }
    return out_({ error: "EdgeHound can't do that." });
  } catch (err) {
    return out_({ error: String((err && err.message) || err) });
  }
}

// one writer at a time: the phone, the tablet and this script's own writes wait their turn (up to 25 seconds)
function locked_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { error: 'the sheet is busy with another save. Try again in a moment.', code: 'busy' };
  try { return fn(); } finally { lock.releaseLock(); }
}

/**
 * One whole change, in one step, under the lock. inp:
 *   id        a random id from the phone; a change with an id that already saved is not saved again
 *   ensure    {sheet, header, dateCols}: make that tab with that header row (and date columns) if it's missing
 *   append    {range: 'Wagers!A1:A1000', first: 1, max: 999, rows: 1, full: 'message'}: the next empty row
 *             after the last row with anything in it becomes {r} (and {rEnd} for several rows)
 *   find      {range, first, match: [[column index, value], ...]}: the first row that matches becomes {f}
 *   checks    [{range, col, is: [allowed values], msg}]: read first; if any fails, nothing is written
 *   writes    [{range, values} or {range, formulas}, optional: true (skip if {f} wasn't found)]
 *   readBack  [range, ...]: read after writing and sent back
 * {r}, {rEnd} and {f} are filled in in every range and every formula.
 */
function tx_(ss, inp) {
  const id = typeof inp.id === 'string' ? inp.id.slice(0, 64) : '';
  const props = PropertiesService.getScriptProperties();
  let done = [];
  if (id) {
    try { done = JSON.parse(props.getProperty('EH_TX_DONE') || '[]'); } catch (err) { done = []; }
    const seen = done.filter(function (d) { return d.id === id; })[0];
    if (seen) return { row: seen.row, found: seen.found, back: seen.back || [], again: true };
  }
  if (inp.ensure && inp.ensure.sheet && !ss.getSheetByName(String(inp.ensure.sheet))) {
    const sh = ss.insertSheet(String(inp.ensure.sheet));
    if (Array.isArray(inp.ensure.header) && inp.ensure.header.length) sh.getRange(1, 1, 1, inp.ensure.header.length).setValues([inp.ensure.header.map(String)]).setFontWeight('bold');
    (Array.isArray(inp.ensure.dateCols) ? inp.ensure.dateCols : []).forEach(function (c) {
      if (/^[A-Z]{1,2}$/.test(String(c))) sh.getRange(c + '2:' + c).setNumberFormat('m/d/yy');
    });
    sh.setFrozenRows(1);
  }
  let r = null, rEnd = null, f = null;
  if (inp.append) {
    const a = inp.append, first = Number(a.first) || 1, n = Math.max(1, Number(a.rows) || 1);
    const vals = ss.getRange(String(a.range)).getDisplayValues();
    let last = first - 1;
    vals.forEach(function (row, i) { if (row.some(function (c) { return String(c).trim() !== ''; })) last = first + i; });
    r = last + 1; rEnd = r + n - 1;
    if (a.max && rEnd > Number(a.max)) return { error: a.full || 'that tab is full.', code: 'full' };
  }
  if (inp.find) {
    const fd = inp.find, first = Number(fd.first) || 1, vals = ss.getRange(String(fd.range)).getDisplayValues();
    const match = Array.isArray(fd.match) ? fd.match : [];
    for (let i = 0; i < vals.length; i++) {
      if (match.every(function (m) { return String(vals[i][m[0]] == null ? '' : vals[i][m[0]]) === String(m[1]); })) { f = first + i; break; }
    }
  }
  const fill = function (t) {
    return String(t).replace(/\{rEnd\}/g, String(rEnd)).replace(/\{r\}/g, String(r)).replace(/\{f\}/g, String(f));
  };
  const needs = function (t) { return (/\{r(End)?\}/.test(t) && r == null) || (/\{f\}/.test(t) && f == null); };
  const checks = Array.isArray(inp.checks) ? inp.checks : [];
  for (let i = 0; i < checks.length; i++) {
    const c = checks[i];
    if (needs(c.range)) return { error: 'that change has a step it can\'t place.', code: 'check' };
    const v = ss.getRange(fill(c.range)).getDisplayValues();
    const got = String((v[0] || [])[Number(c.col) || 0] == null ? '' : (v[0] || [])[Number(c.col) || 0]).trim();
    if ((c.is || []).map(String).indexOf(got) < 0) return { error: c.msg || 'the sheet changed since this page loaded. Tap Refresh.', code: 'check' };
  }
  const writes = (Array.isArray(inp.writes) ? inp.writes : []).filter(function (w) { return !(w.optional && needs(w.range)); });
  const plan = [];
  for (let i = 0; i < writes.length; i++) {
    const w = writes[i], isF = Array.isArray(w.formulas), rows = isF ? w.formulas : w.values;
    if (needs(w.range)) return { error: 'that change has a step it can\'t place.', code: 'check' };
    if (!Array.isArray(rows) || !rows.length || !rows.every(Array.isArray)) return { error: 'nothing to write.' };
    const range = ss.getRange(fill(w.range));
    const wd = Math.max.apply(null, rows.map(function (x) { return x.length; }));
    if (!wd || rows.length > range.getNumRows() || wd > range.getNumColumns()) return { error: "the values don't fit the range." };
    const grid = rows.map(function (x) { return x.map(function (c) { return isF && typeof c === 'string' ? fill(c) : c; }).concat(Array(wd - x.length).fill('')); });
    plan.push({ target: range.offset(0, 0, grid.length, wd), grid: grid, isF: isF });
  }
  // every check passed and every step fits: now write them all
  plan.forEach(function (p) { if (p.isF) p.target.setFormulas(p.grid); else p.target.setValues(p.grid); });
  SpreadsheetApp.flush();
  const back = (Array.isArray(inp.readBack) ? inp.readBack : []).map(function (rg) {
    if (needs(rg)) return [];
    try { return trim_(ss.getRange(fill(rg)).getDisplayValues()); } catch (err) { return []; }
  });
  if (id) {
    done.push({ id: id, row: r, found: f, back: JSON.stringify(back).length < 1500 ? back : [] });
    while (done.length > 40 || JSON.stringify(done).length > 8000) done.shift();
    props.setProperty('EH_TX_DONE', JSON.stringify(done));
  }
  return { row: r, found: f, back: back };
}

// same shape as the Google Sheets API: no empty cells at the end of a row, no empty rows at the end
function trim_(v) {
  const rows = v.map(function (r) {
    let n = r.length;
    while (n > 0 && r[n - 1] === '') n--;
    return r.slice(0, n);
  });
  let m = rows.length;
  while (m > 0 && rows[m - 1].length === 0) m--;
  return rows.slice(0, m);
}

function same_(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
