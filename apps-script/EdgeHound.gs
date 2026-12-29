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
 * - Version 3 (Dec 23 2026): it can start one sharp scan on GitHub (the same manual start the cron-job.org timers use)
 *   and report how that run is going. It needs a GitHub token in Script Properties (EH_GITHUB_TOKEN) that can only
 *   start and read Actions runs on Sellputs19/betting-models. The token never leaves this script.
 *   It won't start a scan while another scan is running, or within 10 minutes of the last one it started.
 * - Version 4 (Dec 28 2026, review 2): it only touches the tabs EdgeHound uses (EH_TABS below; add one without a code change with a
 *   Script Property EH_EXTRA_TABS, comma separated), only writes formulas to Wagers column X and Price_Check column O, and refuses
 *   very large reads or writes. A leaked key can then do much less, and a bad range from the app can't spill across the sheet.
 * - Version 5 (Dec 28 2026): the same, plus the Real_SGP_Prices and Real_SGP_Legs tabs, so an SGP or SGPx boost bet logged in
 *   EdgeHound also saves its copy for the SGP price check. Same size limits.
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

const EH_VERSION = 6;   // 6 (Dec 29 2026, review 5): a save that stops partway finishes on a retry, in the same row
// Every tab EdgeHound reads or writes (from the app's code, Dec 28 2026). A request for any other tab is refused with its name, so a
// new tab shows up as a clear error; add it here or in the EH_EXTRA_TABS Script Property.
const EH_TABS = ['Wagers', 'Skips', 'Price_Check', 'Sharp_Scan', 'Parlay_Legs', 'Parlay_Boosts', 'Book_Limits', 'SGP_Games',
  'Props_Lines', 'Pinnacle_Lines', 'Edge_Life', 'Edge', 'App_Errors', 'Upcoming_Games', 'Settings', 'Schedule', 'Dashboard', 'Calc',
  'Bonus_Bets', 'Bankroll & Cashflow', 'Push_Subs', 'Real_SGP_Prices', 'Real_SGP_Legs'];   // Push_Subs: phone alert sign-ups (eh.js); Real_SGP_*: SGP boost bets (Dec 28 2026)
const EH_FORMULA_COLS = { 'Wagers': ['X'], 'Price_Check': ['O'] };   // the only places the app writes formulas
const EH_MAX_READ_CELLS = 200000;    // all of Wagers (A1:AG5000) is about 165,000 cells
const EH_MAX_WRITE_CELLS = 2000;     // one change writes a few dozen cells; a batch of transfers a few hundred

// ---- Run a scan now (version 3) ----
const EH_REPO = 'Sellputs19/betting-models';
const EH_SCAN_WORKFLOW = 'scan.yml';
const EH_SCAN_COOLDOWN_MS = 10 * 60 * 1000;

/** Run once after you add EH_GITHUB_TOKEN under Project Settings > Script Properties: checks the token can reach the scan. */
function edgehoundCheckGitHub() {
  const r = gh_('get', '/repos/' + EH_REPO + '/actions/workflows/' + EH_SCAN_WORKFLOW);
  if (r.code === 200) console.log('GitHub token works. EdgeHound can start: ' + (r.json && r.json.name));
  else console.log('That did not work: ' + ghErr_(r));
}

function gh_(method, path, payload) {
  const token = PropertiesService.getScriptProperties().getProperty('EH_GITHUB_TOKEN');
  if (!token) return { code: 0 };
  const opt = {
    method: method, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token.trim(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
  };
  if (payload) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(payload); }
  let res;
  try { res = UrlFetchApp.fetch('https://api.github.com' + path, opt); }
  catch (err) { return { code: -1 }; }
  let json = null;
  try { json = JSON.parse(res.getContentText() || 'null'); } catch (err) { json = null; }
  return { code: res.getResponseCode(), json: json };
}

function ghErr_(r) {
  if (r.code === 0) return "your script has no GitHub token yet (EH_GITHUB_TOKEN in Script Properties).";
  if (r.code === -1) return "GitHub didn't answer. Try again in a minute.";
  if (r.code === 401) return 'GitHub turned the token down. It may have expired: make a new one and replace EH_GITHUB_TOKEN.';
  if (r.code === 403 || r.code === 404) return 'the GitHub token can\'t start runs on betting-models. It needs Actions: Read and write on that repository.';
  return 'GitHub answered ' + r.code + '.';
}

function runSum_(run) {
  return run ? { id: run.id, status: run.status, conclusion: run.conclusion || '', created: run.created_at, updated: run.updated_at } : null;
}

function scanRuns_() {
  const r = gh_('get', '/repos/' + EH_REPO + '/actions/workflows/' + EH_SCAN_WORKFLOW + '/runs?per_page=10');
  if (r.code !== 200) return { error: ghErr_(r), code: 'github' };
  return { runs: (r.json && r.json.workflow_runs) || [] };
}

function runScan_() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('EH_GITHUB_TOKEN')) return { error: ghErr_({ code: 0 }), code: 'no_token' };
  const now = Date.now(), last = Number(props.getProperty('EH_SCAN_LAST')) || 0;
  if (now - last < EH_SCAN_COOLDOWN_MS) return { error: 'a scan was started from EdgeHound in the last 10 minutes.', code: 'cooldown', last: last, waitMs: EH_SCAN_COOLDOWN_MS - (now - last) };
  const list = scanRuns_();
  if (list.error) return list;
  const busy = list.runs.filter(function (x) { return x.status !== 'completed'; })[0];
  if (busy) return { already: true, since: Date.parse(busy.created_at), run: runSum_(busy) };   // a scan is already on its way: don't spend credits twice
  const r = gh_('post', '/repos/' + EH_REPO + '/actions/workflows/' + EH_SCAN_WORKFLOW + '/dispatches', { ref: 'main', inputs: { force: 'false' } });
  if (r.code !== 204 && r.code !== 200) return { error: ghErr_(r), code: 'github' };
  props.setProperty('EH_SCAN_LAST', String(now));
  return { started: true, since: now };
}

// the first scan run created at or after `since` (a few seconds of clock slack), and whether its scan step was skipped
function scanStatus_(since) {
  const list = scanRuns_();
  if (list.error) return list;
  const t = Number(since) || 0;
  const runs = list.runs.filter(function (x) { return Date.parse(x.created_at) >= t - 20000; })
    .sort(function (a, b) { return Date.parse(a.created_at) - Date.parse(b.created_at); });
  const run = runs[0];
  if (!run) return { found: false };
  const out = { found: true, run: runSum_(run) };
  if (run.status === 'completed' && run.conclusion === 'success') {
    const j = gh_('get', '/repos/' + EH_REPO + '/actions/runs/' + run.id + '/jobs');
    const steps = j.code === 200 && j.json && j.json.jobs && j.json.jobs[0] ? j.json.jobs[0].steps || [] : [];
    const step = steps.filter(function (s) { return s.name === 'Run scan'; })[0];
    out.skipped = !!(step && step.conclusion === 'skipped');
  }
  return out;
}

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
    if (req.tool === 'run_scan') return out_(locked_(runScan_));
    if (req.tool === 'scan_status') return out_(scanStatus_(inp.since));

    if (req.tool === 'get_values') {
      const a1 = String(inp.range || '');
      return out_({ values: trim_(guard_(a1, ss.getRange(a1), 'read').getDisplayValues()) });
    }
    if (req.tool === 'batch_get') {
      const ranges = Array.isArray(inp.ranges) ? inp.ranges.slice(0, 40) : [];
      return out_({
        valueRanges: ranges.map(function (r) {
          try { return { values: trim_(guard_(String(r), ss.getRange(String(r)), 'read').getDisplayValues()) }; }
          catch (err) { return { error: String((err && err.message) || err) }; }
        })
      });
    }
    if (req.tool === 'update_values' || req.tool === 'update_formulas') {
      const a1 = String(inp.range || '');
      const range = ss.getRange(a1);
      const rows = req.tool === 'update_values' ? inp.values : inp.formulas;
      if (!Array.isArray(rows) || !rows.length || !rows.every(Array.isArray)) return out_({ error: 'nothing to write.' });
      const w = Math.max.apply(null, rows.map(function (r) { return r.length; }));
      if (!w || rows.length > range.getNumRows() || w > range.getNumColumns()) return out_({ error: "the values don't fit the range." });
      const grid = rows.map(function (r) { return r.concat(Array(w - r.length).fill('')); });
      const target = guard_(a1, range.offset(0, 0, grid.length, w), req.tool === 'update_values' ? 'write' : 'formula');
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

// one writer at a time among the calls that come through this script: the phone, the tablet and this script's own writes wait their
// turn (up to 25 seconds). The scan's own sheet writes (Python on GitHub) don't take this lock; they wait for each other through one
// GitHub Actions concurrency group instead (review 2, Dec 28 2026), and the app's row writes check the row first (rowChecks / find).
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
// Saves that stop partway (version 6, Dec 29 2026, review 5). Once a save's checks pass and every step fits, its id and its rows
// ({r}, {rEnd}, {f}) are recorded in EH_TX_PEND before anything is written; it moves to EH_TX_DONE only after every write. A retry
// with the same id that finds it pending skips the checks (they passed, and the first try may already have written) and writes the
// same cells again in the same rows, so it never adds a second row. While a save is pending its rows stay reserved: another save's
// append starts below them. A save that fails partway answers code 'partial', and the app keeps it to send again with the same id.
const EH_PEND_HOURS = 24;
function pendLoad_(props) {
  let p = [];
  try { p = JSON.parse(props.getProperty('EH_TX_PEND') || '[]'); } catch (err) { p = []; }
  const cut = Date.now() - EH_PEND_HOURS * 3600 * 1000;
  return (Array.isArray(p) ? p : []).filter(function (x) { return x && x.id && Number(x.at) > cut; });
}
function pendSave_(props, p) { props.setProperty('EH_TX_PEND', JSON.stringify(p.slice(-30))); }

function tx_(ss, inp) {
  const id = typeof inp.id === 'string' ? inp.id.slice(0, 64) : '';
  const props = PropertiesService.getScriptProperties();
  let done = [];
  if (id) {
    try { done = JSON.parse(props.getProperty('EH_TX_DONE') || '[]'); } catch (err) { done = []; }
    const seen = done.filter(function (d) { return d.id === id; })[0];
    if (seen) return { row: seen.row, found: seen.found, back: seen.back || [], again: true };
  }
  let pend = pendLoad_(props);
  const mine = id ? pend.filter(function (x) { return x.id === id; })[0] : null;
  if (inp.ensure && inp.ensure.sheet && !ss.getSheetByName(String(inp.ensure.sheet))) {
    guard_("'" + String(inp.ensure.sheet).replace(/'/g, "''") + "'!A1", ss.getRange('A1'), 'read');   // only an EdgeHound tab can be made
    const sh = ss.insertSheet(String(inp.ensure.sheet));
    if (Array.isArray(inp.ensure.header) && inp.ensure.header.length) sh.getRange(1, 1, 1, inp.ensure.header.length).setValues([inp.ensure.header.map(String)]).setFontWeight('bold');
    (Array.isArray(inp.ensure.dateCols) ? inp.ensure.dateCols : []).forEach(function (c) {
      if (/^[A-Z]{1,2}$/.test(String(c))) sh.getRange(c + '2:' + c).setNumberFormat('m/d/yy');
    });
    sh.setFrozenRows(1);
  }
  let r = null, rEnd = null, f = null;
  if (mine) {
    r = mine.r == null ? null : Number(mine.r); rEnd = mine.rEnd == null ? null : Number(mine.rEnd); f = mine.f == null ? null : Number(mine.f);
  } else if (inp.append) {
    const a = inp.append, first = Number(a.first) || 1, n = Math.max(1, Number(a.rows) || 1);
    const vals = guard_(String(a.range), ss.getRange(String(a.range)), 'read').getDisplayValues();
    let last = first - 1;
    vals.forEach(function (row, i) { if (row.some(function (c) { return String(c).trim() !== ''; })) last = first + i; });
    const tab = tabOf_(String(a.range));
    pend.forEach(function (x) { if (x.tab === tab && x.rEnd != null && Number(x.rEnd) > last) last = Number(x.rEnd); });   // rows a pending save holds
    r = last + 1; rEnd = r + n - 1;
    if (a.max && rEnd > Number(a.max)) return { error: a.full || 'that tab is full.', code: 'full' };
  }
  if (inp.find && !mine) {
    const fd = inp.find, first = Number(fd.first) || 1, vals = guard_(String(fd.range), ss.getRange(String(fd.range)), 'read').getDisplayValues();
    const match = Array.isArray(fd.match) ? fd.match : [];
    for (let i = 0; i < vals.length; i++) {
      if (match.every(function (m) { return String(vals[i][m[0]] == null ? '' : vals[i][m[0]]) === String(m[1]); })) { f = first + i; break; }
    }
  }
  const fill = function (t) {
    return String(t).replace(/\{rEnd\}/g, String(rEnd)).replace(/\{r\}/g, String(r)).replace(/\{f\}/g, String(f));
  };
  const needs = function (t) { return (/\{r(End)?\}/.test(t) && r == null) || (/\{f\}/.test(t) && f == null); };
  const checks = mine ? [] : (Array.isArray(inp.checks) ? inp.checks : []);   // a pending save already passed them
  for (let i = 0; i < checks.length; i++) {
    const c = checks[i];
    if (needs(c.range)) return { error: 'that change has a step it can\'t place.', code: 'check' };
    const v = guard_(fill(c.range), ss.getRange(fill(c.range)), 'read').getDisplayValues();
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
    plan.push({ target: guard_(fill(w.range), range.offset(0, 0, grid.length, wd), isF ? 'formula' : 'write'), grid: grid, isF: isF });
  }
  // every check passed and every step fits: record the save as pending, then write them all
  if (id && !mine) {
    pend.push({ id: id, r: r, rEnd: rEnd, f: f, tab: inp.append ? tabOf_(String(inp.append.range)) : '', at: Date.now() });
    pendSave_(props, pend);
  }
  try {
    plan.forEach(function (p) { if (p.isF) p.target.setFormulas(p.grid); else p.target.setValues(p.grid); });
    SpreadsheetApp.flush();
  } catch (err) {
    if (!id) throw err;
    return { error: 'the save stopped partway (' + String((err && err.message) || err).slice(0, 80) + '). It is kept on this phone: tap Try again ' +
      'under Waiting to save and it finishes in the same row.', code: 'partial', row: r };
  }
  const back = (Array.isArray(inp.readBack) ? inp.readBack : []).map(function (rg) {
    if (needs(rg)) return [];
    try { return trim_(guard_(fill(rg), ss.getRange(fill(rg)), 'read').getDisplayValues()); } catch (err) { return []; }
  });
  if (id) {
    done.push({ id: id, row: r, found: f, back: JSON.stringify(back).length < 1500 ? back : [] });
    while (done.length > 40 || JSON.stringify(done).length > 8000) done.shift();
    try {
      props.setProperty('EH_TX_DONE', JSON.stringify(done));
      pendSave_(props, pendLoad_(props).filter(function (x) { return x.id !== id; }));
    } catch (err) { /* every write is in; a retry while it still reads pending writes the same cells again, nothing more */ }
  }
  return { row: r, found: f, back: back, resumed: !!mine };
}

// the tab an A1 range names ('Bankroll & Cashflow'!A1:D9 or Wagers!A1); '' when it names none
function tabOf_(a1) {
  const t = String(a1 || '').trim();
  if (t.charAt(0) === "'") {
    const m = t.match(/^'((?:[^']|'')+)'!/);
    return m ? m[1].replace(/''/g, "'") : '';
  }
  const i = t.indexOf('!');
  return i > 0 ? t.slice(0, i) : '';
}

// throws (with the tab's name) unless the range is on an EdgeHound tab, within the size limit, and, for formulas, in an allowed column
function guard_(a1, range, kind) {
  const tab = tabOf_(a1);
  let extra = [];
  try { extra = String(PropertiesService.getScriptProperties().getProperty('EH_EXTRA_TABS') || '').split(',').map(function (x) { return x.trim(); }).filter(String); } catch (err) { extra = []; }
  if (!tab || EH_TABS.concat(extra).indexOf(tab) < 0) throw new Error("EdgeHound isn't set up to use the tab '" + (tab || a1) + "'.");
  const cells = range.getNumRows() * range.getNumColumns();
  if (kind === 'read' && cells > EH_MAX_READ_CELLS) throw new Error('that read is too big (' + cells + ' cells).');
  if (kind !== 'read' && cells > EH_MAX_WRITE_CELLS) throw new Error('that write is too big (' + cells + ' cells).');
  if (kind === 'formula') {
    const cols = EH_FORMULA_COLS[tab] || [];
    const first = columnLetter_(range.getColumn()), last = columnLetter_(range.getLastColumn());
    if (first !== last || cols.indexOf(first) < 0) throw new Error("EdgeHound doesn't write formulas to " + tab + ' column ' + first + '.');
  }
  return range;
}

function columnLetter_(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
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
