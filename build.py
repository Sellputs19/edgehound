#!/usr/bin/env python3
"""Build EdgeHound's index.html from the Claude version of the app.

src/app.html is an exact copy of the Bet Tracker Pro page on claude.ai.
This script adds what EdgeHound needs to run on its own and changes nothing else:
  - the install files (manifest, icons, theme color) in <head>
  - eh.js, which stands in for Claude's Google Sheets connection, before the app's own scripts
  - the EdgeHound name in the tab title, the header and the footer note

To bring in later changes to the Claude version: copy its page over src/app.html,
run `python3 build.py`, and push. If a step below can't find its spot, the build stops
instead of shipping a half-changed app.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
src = (ROOT / "src" / "app.html").read_text(encoding="utf-8")

HEAD = """<meta name="theme-color" content="#00a86b">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="EdgeHound">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="48x48" href="icons/favicon-48.png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<script src="eh.js"></script>"""

FOOT = ('<p class="foot" id="foot">EdgeHound reads and writes Betting Tracker Pro through your own '
        'Google script. Phone alerts come from your scan, on Telegram and, once you turn them on under Connection, '
        'as EdgeHound notifications.</p>')

steps = [
    ("title", r"<title>[^<]*</title>", "<title>EdgeHound</title>"),
    ("search meta", r'<meta name="claude:search"[^>]*>\s*', ""),
    ("head tags", r'(<meta name="viewport"[^>]*>)', r"\1\n" + HEAD.replace("\\", "\\\\")),
    ("header name", r"<h1>[^<]*</h1>", "<h1>EdgeHound</h1>"),
    ("footer note", r'<p class="foot" id="foot">.*?</p>', FOOT),
]

out = src
for name, pat, rep in steps:
    out, n = re.subn(pat, rep, out, count=1, flags=re.S)
    if n != 1 and name != "search meta":
        sys.exit(f"build stopped: couldn't find the {name} in src/app.html")

if "window.claude" not in out or 'use("mcp")' not in out:
    sys.exit("build stopped: the app no longer starts its sheet connection with claude.use(\"mcp\"); eh.js needs updating")

# a version tag on eh.js, so phones never keep running an old copy from their cache
import hashlib
ver = hashlib.sha256((ROOT / "eh.js").read_bytes()).hexdigest()[:10]
out = out.replace('<script src="eh.js"></script>', f'<script src="eh.js?v={ver}"></script>', 1)

(ROOT / "index.html").write_text(out, encoding="utf-8")
print(f"index.html built ({len(out):,} bytes)")

# the service worker's cache name and saved files follow the same version (review fix, Dec 28 2026): a new eh.js gets a new cache, and the
# exact eh.js?v= that index.html asks for is saved at install, so EdgeHound opens with no signal even right after an update
sw = (ROOT / "sw.js").read_text(encoding="utf-8")
sw2, n1 = re.subn(r'^const CACHE = "[^"]*";', f'const CACHE = "edgehound-{ver}";', sw, count=1, flags=re.M)
sw2, n2 = re.subn(r'^const SHELL = \[[^\]]*\];', 'const SHELL = ["./", "index.html", "eh.js?v=' + ver + '", "manifest.webmanifest", '
                  '"icons/icon-192.png", "icons/hound-192.png", "icons/badge-96.png"];', sw2, count=1, flags=re.M)
if n1 != 1 or n2 != 1:
    sys.exit("build stopped: couldn't find CACHE or SHELL in sw.js")
if sw2 != sw:
    (ROOT / "sw.js").write_text(sw2, encoding="utf-8")
    print(f"sw.js updated (cache edgehound-{ver})")

# Smoke test (Dec 24 2026): loads src/app.html on a fake sheet (tests/fixture.json, no real data) and clicks through Picks, Stats,
# Book limits and Boosts. A failure stops here, before anything is pushed. Needs Node with jsdom (npm install jsdom); without them it
# says so and skips. The same test runs on GitHub after each push (.github/workflows/test.yml).
import os
import shutil
import subprocess
if shutil.which("node") and os.path.exists(os.path.join(ROOT, "tests", "smoke.js")):
    r = subprocess.run(["node", os.path.join(ROOT, "tests", "smoke.js"), os.path.join(ROOT, "src", "app.html")],
                       capture_output=True, text=True, timeout=300)
    if "Cannot find module 'jsdom'" in (r.stderr or ""):
        print("smoke test skipped: jsdom isn't installed here (npm install jsdom)")
    elif r.returncode != 0 or "ALL OK" not in r.stdout:
        print((r.stdout or "")[-2000:], (r.stderr or "")[-2000:])
        sys.exit("build stopped: the smoke test failed (see above); fix it before pushing")
    else:
        print("smoke test passed")
else:
    print("smoke test skipped: no Node here")
