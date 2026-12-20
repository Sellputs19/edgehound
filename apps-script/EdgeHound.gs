/**
 * EdgeHound bridge
 *
 * Lets the EdgeHound phone app read and write your Betting Tracker Pro sheet,
 * the same way the Claude version does through Claude's Google Sheets connection.
 *
 * - It answers only requests that carry the private key that edgehoundSetup() makes.
 * - It only ever opens the one sheet below.
 * - It can read a range, write values to a range, or write formulas to a range. Nothing else.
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

function doGet() {
  return out_({ ok: true, app: 'EdgeHound bridge' });
}

function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const key = PropertiesService.getScriptProperties().getProperty('EDGEHOUND_KEY');
    if (!key || typeof req.key !== 'string' || !same_(req.key, key)) {
      return out_({ error: "the private key doesn't match. Check it under Connection.", code: 'bad_key' });
    }
    const inp = req.input || {};
    if (inp.spreadsheetId !== EH_SHEET_ID) return out_({ error: "that isn't your Betting Tracker Pro sheet." });
    const ss = SpreadsheetApp.openById(EH_SHEET_ID);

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
      if (req.tool === 'update_values') target.setValues(grid); else target.setFormulas(grid);
      SpreadsheetApp.flush();
      return out_({ updatedRange: target.getA1Notation() });
    }
    return out_({ error: "EdgeHound can't do that." });
  } catch (err) {
    return out_({ error: String((err && err.message) || err) });
  }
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
