# EdgeHound

<img src="icons/icon-192.png" width="96" alt="EdgeHound icon">

EdgeHound is the Bet Tracker Pro app as a real phone app: it installs on the home screen with its own
name and icon and opens full screen. It shows the sharp-scan picks, logs bets to Wagers in one tap,
settles open bets, and shows your stats, all in the Betting Tracker Pro Google Sheet.

This repository holds **code only**. There is no sheet data, no API key and no private key in it.
The app reaches the sheet through a small Google Apps Script that runs in your own Google account,
and the phone keeps that script's address and private key to itself.

## One-time setup

### 1. Turn on the web page (GitHub)
1. On GitHub, open this repository, then **Settings**.
2. Under **General**, scroll to **Danger Zone**, tap **Change visibility**, and pick **Public**.
   (GitHub only hosts pages from private repositories on paid plans.)
3. Open **Settings > Pages**. Under **Build and deployment**, set Source to **Deploy from a branch**,
   Branch to **main** and folder **/ (root)**, then **Save**.
4. About a minute later the app is at **https://sellputs19.github.io/edgehound/**

### 2. Make the Google script (easiest on a computer)
1. Go to **script.google.com**, signed in to the Google account that owns Betting Tracker Pro,
   and tap **New project**. Name it **EdgeHound**.
2. Delete what's in `Code.gs` and paste in everything from [`apps-script/EdgeHound.gs`](apps-script/EdgeHound.gs). Save.
3. In the toolbar, pick **edgehoundSetup** and tap **Run**. Google asks you to allow it to see and edit
   your spreadsheets. Because it's your own script, Google shows "Google hasn't verified this app":
   tap **Advanced**, then **Go to EdgeHound**, then **Allow**.
4. The log at the bottom shows **EdgeHound private key: …**. Copy that key.
5. Tap **Deploy > New deployment**, choose type **Web app**, set **Execute as: Me** and
   **Who has access: Anyone**, then **Deploy**. Copy the **Web app URL** (it ends in `/exec`).
   "Anyone" is what lets the phone app reach the script; the private key is what keeps everyone else out.

### 3. Connect, then install on the phone and tablet
1. On the computer, open **https://sellputs19.github.io/edgehound/**, paste the web app URL and the private key, and tap **Connect**.
2. Tap **Connection** in the green header, then **Show scan code for another device**.
3. Scan the code with the phone's camera and open the link in Chrome. That device is now connected, with nothing to type.
4. In Chrome tap **⋮**, then **Add to home screen**, then **Install**. Open EdgeHound from the home screen; it runs full screen.
5. Do steps 3 and 4 again on the tablet.

The scan code holds the private key, so don't share a picture of it.

To change or clear the connection later, tap **Connection** in the app's green header.
If the key ever gets out, run **edgehoundNewKey** in the script and enter the new key in the app.
After you change the script's code, use **Deploy > Manage deployments > Edit > New version**
so the web app URL stays the same.

## How it fits together

| File | What it does |
| --- | --- |
| `src/app.html` | An exact copy of the Bet Tracker Pro page from claude.ai |
| `build.py` | Makes `index.html` from it: adds the install files and `eh.js`, and the EdgeHound name |
| `eh.js` | Stands in for Claude's Google Sheets connection by calling your Google script |
| `apps-script/EdgeHound.gs` | The Google script: reads and writes only the Betting Tracker Pro sheet, only with the key |
| `manifest.webmanifest`, `sw.js`, `icons/` | What makes it install and open full screen |
| `vendor/qrcode.js` | Kazuhiko Arase's QR code generator (MIT), for the scan code |

When the Claude version of the app changes, copy its page over `src/app.html`, run `python3 build.py`
and push. The installed app picks up the new version the next time it opens.

Features that need Claude itself (asking Claude, Claude-only connections) can't run here;
everything that reads or writes the sheet does.

## Script version 2: one-step saves and weak signal (Dec 2026)

Version 2 of `apps-script/EdgeHound.gs` saves each change (a bet, a settle, a cash out, a skip, a batch of
transfers, a bonus bet) in one request, under a lock, so the phone and the tablet can't write over each other.
Each change carries an id, so a change that's sent twice (after a lost answer, or from the waiting list
when the signal comes back) is saved only once. The app still works with version 1; it just saves step by step.

To update: in the EdgeHound script, replace all of `Code.gs` with the new file, save, then
**Deploy > Manage deployments > pencil (Edit) > Version: New version > Deploy**. The web app URL and the
private key stay the same, so nothing changes on the phone or tablet.

With version 2 the app also keeps working with no signal: it opens with the last data it loaded
("Updated X min ago"), and anything you save waits on the phone and goes to the sheet once you're back online.

## Script version 3: Run a scan now (Dec 2026)

Version 3 adds a **Run a scan now** card at the top of the scan schedule (tap the next-scan button in the
green header). It starts the same sharp scan on GitHub that the cron-job.org timers start, then follows the run
and refreshes the picks when it's done. Each scan uses Odds API credits (about 30), so the app asks first, the
script won't start one while another scan is running, and it allows one start from EdgeHound every 10 minutes.
If no game starts within 24 hours, the scan skips itself and uses no credits, the same as a timed scan.

The script needs its own GitHub token, kept in Script Properties. The token never reaches the phone or this repository.

1. On GitHub: **Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token**.
   Name it **EdgeHound scan button**, pick an expiration, set **Repository access** to **Only select repositories:
   betting-models**, and under **Repository permissions** set **Actions** to **Read and write**. Generate it and copy it.
2. In the EdgeHound Apps Script project: **Project Settings** (gear) > **Script Properties** > **Add script property**,
   name **EH_GITHUB_TOKEN**, value: the token. Save.
3. In the editor, replace all of `Code.gs` with the new `apps-script/EdgeHound.gs` and save.
4. Pick **edgehoundCheckGitHub** and tap **Run**. Google asks once more for permission, this time to connect to an
   outside service (GitHub): **Advanced > Go to EdgeHound > Allow**. The log should say **GitHub token works**.
5. **Deploy > Manage deployments > pencil (Edit) > Version: New version > Deploy**. The URL and key stay the same.

The card only shows in EdgeHound; the Claude version of the page can't start a GitHub run.

## One copy of the app code (Dec 24 2026)

`src/app.html` here is the one source of the app. The Claude app (claude.ai artifact "EdgeHound") is published as an exact copy of it:
change `src/app.html`, run `python3 build.py` (it builds `index.html` and runs the smoke test), push, then publish the same
`src/app.html` to the Claude app. Never edit the Claude app on its own; if it ever differs, this file wins.

## Smoke test

`node tests/smoke.js src/app.html` (needs `npm install jsdom`) loads the app on a fake sheet and checks picks, alert edge bars, the
still-live tag, book limits, boosts, the bonus bet helper and the error log. `build.py` runs it and stops if it fails; GitHub runs it
after every push (Actions tab, "Smoke test").
