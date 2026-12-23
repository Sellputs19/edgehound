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
    var p;
    try { p = await r.json(); }
    catch (e) { throw { message: "your Google script sent back something unexpected. Check its web address under Connection." }; }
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
        batch.forEach(function (b, i) {
          var v = (p.valueRanges || [])[i];
          if (!v) b.rej({ message: "the script didn't send back " + b.input.range + "." });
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

  // ---- Connection panel ----
  var css = "#eh-conn{position:fixed;inset:0;z-index:50;background:var(--bg,#fff);color:var(--ink,#111);overflow:auto;padding:24px 16px}" +
    "#eh-conn .in{max-width:520px;margin:0 auto;display:grid;gap:14px}" +
    "#eh-conn img{width:88px;height:88px;border-radius:22px}" +
    "#eh-conn h2{font-size:28px;margin:0;line-height:1.1}" +
    "#eh-conn p{margin:0;color:var(--mute,#555);font-size:15px}" +
    "#eh-conn .err{color:light-dark(#b0123f,#ff8fab);font-weight:600}" +
    "#eh-conn .good{color:var(--gdeep,#00804f);font-weight:600}" +
    "#eh-conn .qr img{width:min(320px,80vw);height:auto;border-radius:12px;background:#fff;display:block;margin:4px 0 8px}" +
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
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(function () {}); });
  }
})();
