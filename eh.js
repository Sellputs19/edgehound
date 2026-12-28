// EdgeHound: runs the Bet Tracker Pro app outside Claude.
// It stands in for Claude's Google Sheets connection: every read and write goes to your own
// Google Apps Script web app (apps-script/EdgeHound.gs). That script's address and private key
// are typed in once on the phone and kept only there (localStorage). Nothing secret is in this file.
(function () {
  "use strict";
  var KEY = "eh.conn";
  var SHEET_ID = "1WdHYIVvUbK6dFLdC_XKzhQK9AlsawgkDNsa9qS7-kkQ";   // Betting Tracker Pro (your script only opens this one)
  var conn = null;
  try { conn = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { conn = null; }
  // a connection handed over from another device by scan code: #c=<base64url of {u,k}>; it never reaches any server
  var handed = null;
  (function () {
    var m = /^#c=([A-Za-z0-9_-]+)$/.exec(location.hash || "");
    if (!m) return;
    try {
      var o = JSON.parse(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (o && /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(o.u) && typeof o.k === "string" && o.k.length >= 20) handed = { url: o.u, key: o.k };
    } catch (e) {}
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
  })();
  if (handed) { conn = handed; try { localStorage.setItem(KEY, JSON.stringify(conn)); } catch (e) {} }
  function pairLink(c) {
    var b = btoa(JSON.stringify({ u: c.url, k: c.key })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return location.origin + location.pathname + "#c=" + b;
  }
  var waiting = [];

  function goodUrl(u) { return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u); }

  async function post(c, tool, input) {
    var r;
    try { r = await fetch(c.url, { method: "POST", body: JSON.stringify({ key: c.key, tool: tool, input: input }) }); }
    catch (e) { throw { message: "couldn't reach your Google script. Check your signal and tap Refresh.", code: "offline" }; }
    var p, txt = "";
    try { txt = await r.text(); } catch (e) { txt = ""; }
    try { p = JSON.parse(txt); }
    catch (e) {
      // review fix (Dec 28 2026): when Google limits the script it answers with a web page, not JSON; say so instead of blaming the address
      if (/too many times|quota|rate limit|exceeded/i.test(txt)) throw { message: "Google is limiting your script for a few minutes (too many requests). Tap Refresh in a little while.", code: "quota" };
      if (!r.ok) throw { message: "your Google script answered with an error (HTTP " + r.status + "). Tap Refresh in a little while; if it keeps happening, check its web address under Connection.", code: "http" };
      throw { message: "your Google script sent back something unexpected. Check its web address under Connection." };
    }
    if (p && p.error) throw { message: p.error, code: p.code };
    return p || {};
  }

  // reads asked for at the same moment go to the script as one request, which is much faster
  var queue = [], timer = null;
  function flush() {
    timer = null;
    var all = queue; queue = [];
    // one request per sheet, so a read is never sent to the wrong spreadsheet
    var bySheet = {};
    all.forEach(function (b) { var k = String(b.input.spreadsheetId); (bySheet[k] = bySheet[k] || []).push(b); });
    Object.keys(bySheet).forEach(function (k) { flushOne(bySheet[k]); });
  }
  function flushOne(batch) {
    if (!batch.length) return;
    if (batch.length === 1) {
      var one = batch[0];
      post(conn, "get_values", one.input).then(function (p) { one.res({ payload: p }); }, one.rej);
      return;
    }
    post(conn, "batch_get", { spreadsheetId: batch[0].input.spreadsheetId, ranges: batch.map(function (b) { return b.input.range; }) })
      .then(function (p) {
        var got = Array.isArray(p && p.valueRanges) ? p.valueRanges : [];
        batch.forEach(function (b, i) {
          var v = got[i];
          // a range missing from the answer (Dec 26: seen once while a scan was writing): ask for it on its own once, quietly
          if (!v) post(conn, "get_values", b.input).then(function (q) {
              if (q && Array.isArray(q.values)) b.res({ payload: q });
              else b.rej({ message: "the script didn't send back " + b.input.range + "." }); },
            function () { b.rej({ message: "the script didn't send back " + b.input.range + (p && typeof p === "object" ? " (it answered with " + (Object.keys(p).join(", ") || "nothing") + ")" : "") + "." }); });
          else if (v.error) b.rej({ message: v.error });
          else b.res({ payload: { values: v.values || [] } });
        });
      }, function (e) { batch.forEach(function (b) { b.rej(e); }); });
  }

  var mcp = {
    callTool: function (server, tool, input) {
      if (server !== "Google Sheets") return Promise.reject({ message: "EdgeHound only talks to your sheet." });
      if (!conn) return Promise.reject({ message: "EdgeHound isn't connected yet. Tap Connection." });
      if (tool === "get_values") {
        return new Promise(function (res, rej) {
          queue.push({ input: input, res: res, rej: rej });
          if (!timer) timer = setTimeout(flush, 25);
        });
      }
      return post(conn, tool, input).then(function (p) { return { payload: p }; });
    },
    // version 2 of your Google script saves a whole change in one locked step (see EdgeHound.gs, tx_)
    version: (function () { var v = Number(localStorage.getItem("eh.ver")); return v > 0 ? v : 0; })(),
    hello: function () {
      if (!conn) return Promise.resolve(0);
      return post(conn, "hello", { spreadsheetId: SHEET_ID }).then(function (p) { return Number(p.version) || 1; }, function (e) {
        if (e && e.message === "EdgeHound can't do that.") return 1;   // the version 1 script
        throw e;
      }).then(function (v) { mcp.version = v; try { localStorage.setItem("eh.ver", String(v)); } catch (e) {} return v; });
    },
    // version 3 of your Google script can start one sharp scan on GitHub and say how it's going (see EdgeHound.gs, runScan_)
    runScan: function () {
      if (!conn) return Promise.reject({ message: "EdgeHound isn't connected yet. Tap Connection." });
      return post(conn, "run_scan", { spreadsheetId: SHEET_ID });
    },
    scanStatus: function (since) {
      if (!conn) return Promise.reject({ message: "EdgeHound isn't connected yet. Tap Connection." });
      return post(conn, "scan_status", { spreadsheetId: SHEET_ID, since: since });
    },
    tx: function (input) {
      if (!conn) return Promise.reject({ message: "EdgeHound isn't connected yet. Tap Connection." });
      return post(conn, "tx", input).catch(function (e) {
        if (e && e.message === "EdgeHound can't do that.") { mcp.version = 1; try { localStorage.setItem("eh.ver", "1"); } catch (x) {} throw { message: e.message, code: "no_tx" }; }
        throw e;
      });
    }
  };

  // the app asks for "mcp" once at start; it waits here until the phone is connected
  window.claude = {
    use: function (name) {
      if (name !== "mcp") return Promise.resolve(null);
      return new Promise(function (res) { if (conn) res(mcp); else waiting.push(function () { res(mcp); }); });
    }
  };

  // ---- Phone alerts (Web Push) ----
  // The scan (scan.py push_alerts) sends one notification per new pick, the same picks as Telegram, to every device listed in the
  // hidden Push_Subs tab. This part turns alerts on or off on this device and keeps its sign-up current. The scan writes the public
  // "alert key" in Push_Subs!J2; the sign-up (endpoint and its two public keys) goes in the device's row. Nothing secret is stored.
  var PUSH_TAB = "Push_Subs", DEV = "eh.dev", PUSHED = "eh.push";
  var PUSH_HEADER = ["Device", "Name", "Endpoint", "p256dh", "auth", "Turned on", "Status", "Last result"];
  function pushOk() { return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; }
  function devId() {
    var d = null; try { d = localStorage.getItem(DEV); } catch (e) {}
    if (!d) { d = "d" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); try { localStorage.setItem(DEV, d); } catch (e) {} }
    return d;
  }
  function devName() { var ua = navigator.userAgent || ""; return /Mobile/.test(ua) ? "Phone" : /Android/.test(ua) ? "Tablet" : "Computer"; }
  function pushState() { try { return JSON.parse(localStorage.getItem(PUSHED) || "null"); } catch (e) { return null; } }
  function b64u(buf) { var s = "", b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64u(t) { var s = atob(t.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((t.length + 3) % 4)), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function keyOf(sub) { var k = sub && sub.options && sub.options.applicationServerKey; return k ? b64u(k) : ""; }
  function azNow() { return new Date().toLocaleString("en-US", { timeZone: "America/Phoenix", month: "numeric", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); }
  async function alertKey() {
    var p;
    try { p = await post(conn, "get_values", { spreadsheetId: SHEET_ID, range: PUSH_TAB + "!J2" }); }
    catch (e) {
      if (e && e.code === "offline") throw e;
      throw { message: "your scan hasn't set up alerts yet. It does that on its next run: on the Scans view tap Run a scan now, wait for it to finish, then tap Turn on alerts again." };
    }
    var k = String(((p.values || [])[0] || [])[0] || "").trim();
    if (!/^[A-Za-z0-9_-]{80,100}$/.test(k)) throw { message: "your scan hasn't set up alerts yet. It does that on its next run: on the Scans view tap Run a scan now, wait for it to finish, then tap Turn on alerts again." };
    return k;
  }
  // one row per device in Push_Subs: updated if this device has one, added if not (needs version 2 or later of your Google script)
  async function saveSub(sub, status) {
    var j = sub ? sub.toJSON() : { keys: {} };
    var row = [devId(), devName(), j.endpoint || "", j.keys.p256dh || "", j.keys.auth || "", azNow(), status];
    var id = "push-" + devId() + "-" + Date.now();
    try {
      var r = await post(conn, "tx", { spreadsheetId: SHEET_ID, id: id, ensure: { sheet: PUSH_TAB, header: PUSH_HEADER },
        find: { range: PUSH_TAB + "!A2:A60", first: 2, match: [[0, devId()]] },
        writes: [{ range: PUSH_TAB + "!A{f}:G{f}", values: [row], optional: true }] });
      if (r.found == null) {
        await post(conn, "tx", { spreadsheetId: SHEET_ID, id: id + "a", append: { range: PUSH_TAB + "!A2:A60", first: 2, max: 60, full: "the Push_Subs tab is full." },
          writes: [{ range: PUSH_TAB + "!A{r}:G{r}", values: [row] }] });
      }
    } catch (e) {
      if (e && e.message === "EdgeHound can't do that.") throw { message: "alerts need version 2 or later of your EdgeHound Google script." };
      throw e;
    }
  }
  function swReady() {
    return Promise.race([navigator.serviceWorker.ready, new Promise(function (res, rej) { setTimeout(function () { rej({ message: "EdgeHound's background helper didn't start. Close EdgeHound fully, open it again from its icon, and try again." }); }, 10000); })]);
  }
  async function signUp(key) {
    var reg = await swReady();
    var sub = await reg.pushManager.getSubscription();
    if (sub && keyOf(sub) !== key) { try { await sub.unsubscribe(); } catch (e) {} sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(key) });
    return sub;
  }
  async function turnOn() {
    if (!pushOk()) throw { message: "this browser can't get push alerts. Open EdgeHound from its home screen icon (installed from Chrome)." };
    if (!conn) throw { message: "connect EdgeHound to your sheet first." };
    var key = await alertKey();
    var perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm !== "granted") throw { message: perm === "denied"
      ? "notifications are blocked for EdgeHound. Long-press the EdgeHound icon, tap App info, then Notifications, and allow them. Then tap Turn on alerts again."
      : "alerts stay off until you allow notifications." };
    var sub = await signUp(key);
    await saveSub(sub, "new");
    try { localStorage.setItem(PUSHED, JSON.stringify({ on: true, endpoint: sub.endpoint, key: key })); } catch (e) {}
  }
  async function turnOff() {
    try { var reg = await swReady(), sub = await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) {}
    try { localStorage.removeItem(PUSHED); } catch (e) {}
    await saveSub(null, "off");
  }
  // each time EdgeHound opens: if alerts are on here but the browser dropped the sign-up or the alert key changed, sign up again quietly
  async function pushCheck() {
    var st = pushState();
    if (!st || !st.on || !conn || !pushOk() || Notification.permission !== "granted") return;
    try {
      var key = await alertKey(), reg = await swReady(), sub = await reg.pushManager.getSubscription();
      if (sub && sub.endpoint === st.endpoint && keyOf(sub) === key) return;
      sub = await signUp(key);
      await saveSub(sub, "on");
      localStorage.setItem(PUSHED, JSON.stringify({ on: true, endpoint: sub.endpoint, key: key }));
    } catch (e) {}
  }
  function pushBox(onDone) {
    var box = el("div", { class: "eh-push" }), st = pushState(), on = !!(st && st.on);
    box.append(el("h3", null, "Phone alerts"));
    if (!pushOk()) { box.append(el("p", null, "This browser can't get push alerts. Open EdgeHound from its home screen icon (installed from Chrome).")); return box; }
    var blocked = Notification.permission === "denied";
    box.append(el("p", null, on && !blocked ? "On for this device. Every new pick the scan alerts on Telegram also shows up here, and tapping it opens that pick."
      : "Get a notification on this device for every new pick, the same picks as your Telegram alerts. Tapping one opens that pick."));
    var b = el("button", { class: on && !blocked ? "btn alt" : "btn", type: "button" }, on && !blocked ? "Turn off alerts" : "Turn on alerts");
    var m = el("p", { role: "status" });
    b.onclick = async function () {
      b.disabled = true; m.className = ""; m.textContent = on && !blocked ? "Turning alerts off…" : "Turning alerts on…";
      try {
        if (on && !blocked) { await turnOff(); m.className = "good"; m.textContent = "Alerts are off on this device."; }
        else { await turnOn(); m.className = "good"; m.textContent = "Alerts are on. Your next scan or closing-line run sends a short \"alerts are on\" note to this device."; }
        if (onDone) setTimeout(onDone, 2500);
      } catch (e) { m.className = "err"; m.textContent = "That didn't work: " + (e && e.message ? e.message : "no answer.") ; b.disabled = false; }
    };
    box.append(b, m, el("p", null, "On Samsung, set EdgeHound's battery use to Unrestricted so alerts aren't held back: long-press the EdgeHound icon, tap App info, then Battery, then Unrestricted."));
    return box;
  }
  // a tap on an alert while EdgeHound is already open: the background helper sends the pick here and the app moves to it
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", function (e) {
      var d = e.data || {};
      if (d.eh !== "pick" || typeof d.url !== "string") return;
      var h = d.url.split("#")[1] || "";
      // review fix (Dec 28 2026): boost alerts (#boost) and the other views open too, not only picks
      if (!/^(pick=[^#]+|boost|open|scans|money|add|stats|hist)$/.test(h)) return;
      if (location.hash === "#" + h && typeof window.openHashView === "function") window.openHashView("#" + h); else location.hash = "#" + h;
    });
  }

  // ---- Connection panel ----
  var css = "#eh-conn{position:fixed;inset:0;z-index:50;background:var(--bg,#fff);color:var(--ink,#111);overflow:auto;padding:24px 16px}" +
    "#eh-conn .in{max-width:520px;margin:0 auto;display:grid;gap:14px}" +
    "#eh-conn img{width:88px;height:88px;border-radius:22px}" +
    "#eh-conn h2{font-size:28px;margin:0;line-height:1.1}" +
    "#eh-conn p{margin:0;color:var(--mute,#555);font-size:15px}" +
    "#eh-conn .err{color:light-dark(#b0123f,#ff8fab);font-weight:600}" +
    "#eh-conn .good{color:var(--gdeep,#00804f);font-weight:600}" +
    "#eh-conn .qr img{width:min(320px,80vw);height:auto;border-radius:12px;background:#fff;display:block;margin:4px 0 8px}" +
    "#eh-conn .eh-push{display:grid;gap:10px;border-top:1px solid var(--line,#ddd);padding-top:14px}" +
    "#eh-conn h3{margin:0;font-size:20px}" +
    "#eh-pushbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#eh-pushbar span{flex:1 1 200px}" +
    ".eh-gear{float:right;margin:2px 0 0 10px;min-height:40px;padding:0 12px;border-radius:20px;border:1.5px solid rgba(255,255,255,.6);background:transparent;color:#fff;font:600 14px 'Schibsted Grotesk',system-ui,sans-serif}";

  function el(t, attrs, txt) { var e = document.createElement(t); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (txt != null) e.textContent = txt; return e; }

  function panel() {
    if (document.getElementById("eh-conn")) return;
    var box = el("div", { id: "eh-conn", role: "dialog", "aria-label": "Connect EdgeHound" }), inner = el("div", { class: "in" });
    var img = el("img", { src: "icons/icon-192.png", alt: "" });
    var h = el("h2", null, conn ? "Connection" : "Connect EdgeHound to your sheet");
    var p = el("p", null, "Paste the web address and private key from your EdgeHound Google script. They stay on this phone only.");
    var lu = el("label", null, "Script web address"), u = el("input", { id: "eh-url", type: "url", inputmode: "url", autocomplete: "off", placeholder: "https://script.google.com/macros/s/…/exec" });
    var lk = el("label", null, "Private key"), k = el("input", { id: "eh-key", type: "password", autocomplete: "off", spellcheck: "false" });
    if (conn) { u.value = conn.url; k.value = conn.key; }
    lu.append(u); lk.append(k);
    var msg = el("p", { role: "status" });
    var row = el("div", { class: "row" });
    var save = el("button", { class: "btn", type: "button" }, conn ? "Test and save" : "Connect");
    row.append(save);
    if (conn) {
      var close = el("button", { class: "btn alt", type: "button" }, "Close");
      close.onclick = function () { box.remove(); };
      var qrBtn = el("button", { class: "btn", type: "button" }, "Show scan code for another device");
      var qrBox = el("div", { class: "qr" });
      qrBtn.onclick = function () {
        if (qrBox.firstChild) { qrBox.textContent = ""; return; }
        var go = function () {
          try {
            var q = window.qrcode(0, "M"); q.addData(pairLink(conn)); q.make();
            var img = el("img", { alt: "Scan code that connects another device to EdgeHound" }); img.src = q.createDataURL(6, 3);
            qrBox.append(img, el("p", null, "Scan this with your phone or tablet camera and open the link. It connects that device and installs nothing. The code holds your private key, so don't share a picture of it."));
          } catch (e) { qrBox.textContent = "The scan code couldn't be made here."; }
        };
        if (window.qrcode) go();
        else { var sc = document.createElement("script"); sc.src = "vendor/qrcode.js"; sc.onload = go; sc.onerror = function () { qrBox.textContent = "The scan code couldn't load. Check your connection."; }; document.head.append(sc); }
      };
      var forget = el("button", { class: "btn pink", type: "button" }, "Forget on this device");
      forget.onclick = function () { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); };
      row.append(close, forget);
    }
    save.onclick = async function () {
      var c = { url: u.value.trim(), key: k.value.trim() };
      if (!goodUrl(c.url)) { msg.className = "err"; msg.textContent = "The web address should start with https://script.google.com/macros/s/ and end with /exec."; return; }
      if (c.key.length < 20) { msg.className = "err"; msg.textContent = "Paste the whole private key from the script's log."; return; }
      save.disabled = true; msg.className = ""; msg.textContent = "Checking your sheet…";
      try {
        await post(c, "get_values", { spreadsheetId: SHEET_ID, range: "Dashboard!F26" });
        try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {}
        var first = !conn; conn = c;
        msg.className = "good"; msg.textContent = "Connected.";
        if (first) { box.remove(); waiting.splice(0).forEach(function (f) { f(); }); } else location.reload();
      } catch (e) {
        msg.className = "err"; msg.textContent = "That didn't work: " + (e && e.message ? e.message : "no answer from the script.");
        save.disabled = false;
      }
    };
    inner.append(img, h, p, lu, lk, row, msg);
    if (conn && typeof qrBtn !== "undefined") inner.append(qrBtn, qrBox);
    if (conn) inner.append(pushBox(function () { box.remove(); panel(); }));
    box.append(inner);
    document.body.append(box);
    (conn ? save : u).focus();
  }

  document.addEventListener("DOMContentLoaded", function () {
    var s = el("style"); s.textContent = css; document.head.append(s);
    var hw = document.querySelector("header .wrap");
    if (hw) { var g = el("button", { class: "eh-gear", type: "button" }, "Connection"); g.onclick = panel; hw.prepend(g); }
    if (!conn) panel();
    else if (handed) { var t = el("div", { class: "msg good" }, "This device is connected to your sheet."); var st = document.getElementById("status"); if (st) st.append(t); }
    if (conn) {
      setTimeout(pushCheck, 4000);
      var said = false; try { said = !!localStorage.getItem("eh.pushAsked"); } catch (e) {}
      var ps = pushState(), stat = document.getElementById("status");
      if (pushOk() && !(ps && ps.on) && !said && Notification.permission !== "denied" && stat) {
        var bar = el("div", { class: "msg", id: "eh-pushbar" }), txt = el("span", null, "Get a phone notification for every new pick, the same ones as Telegram.");
        var yes = el("button", { class: "btn", type: "button" }, "Turn on alerts"), no = el("button", { class: "btn alt", type: "button" }, "Not now");
        var done = function () { try { localStorage.setItem("eh.pushAsked", "1"); } catch (e) {} bar.remove(); };
        no.onclick = done;
        yes.onclick = async function () {
          yes.disabled = true; txt.textContent = "Turning alerts on…";
          try { await turnOn(); txt.textContent = "Alerts are on. Your next scan or closing-line run sends a short \"alerts are on\" note."; no.textContent = "OK"; yes.remove(); try { localStorage.setItem("eh.pushAsked", "1"); } catch (e) {} }
          catch (e) { txt.textContent = "That didn't work: " + (e && e.message ? e.message : "no answer."); yes.disabled = false; }
        };
        bar.append(txt, yes, no); stat.parentNode.insertBefore(bar, stat);   // beside #status, which the app clears
      }
    }
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(function () {}); });
  }
})();
