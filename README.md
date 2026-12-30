# Closer (AJ's CRM)

A small CRM web app for AJ's Success Together work, for iPhone and iPad (Safari, add to Home Screen). It lives at `<GitHub Pages>/crm/`.

The app opens on the **day view**. The menu there (top right) has Full CRM, Refresh, People per day and Settings; the Full CRM screens have a Day view button to come back.

## Day view ("Distance")

One person at a time. Who needs him now stands in front, big; everyone else is further back. He is never asked how it went: in the evening he says "report my day" to Claude, which reads the Sheet.

- **Today's people** (10 by default, 5 to 25, kept on the device): meetings from the calendar first (each takes 3 places), then promised follow-ups (max 40%), new names (30%), other overdue, stalled and reorder (20%), try again (10%); places a group cannot fill go to the others. Only people with a phone number or Instagram. The picks are fixed for the day and shared through the `crmday` tab (the demo does not share).
- **Done** = a contact logged today, or moved to a later date today. Message logs the chat as before; We already talked (We met) logs it with no method. Someone contacted who was not picked counts as done, and the last open pick steps back to tomorrow.
- **Not now**: 1, 2 or 3 months uses the same changes as Contact again later; Next week and Tomorrow only set the next date.
- **Everyone** (tap the bands, or swipe down on the sky): everyone else by when they come up. The future days are a projection only, never written to the Sheet.
- **Month** (tap the GSV line): the sun is GSV against the target.
- **Calendar**: `GET ?name=events&from=&to=` on the same Apps Script link (rows `{id,t,a,loc,s,e}`). An event is matched to a person by full name or nickname, or by a first name in a title that reads like a meeting; a shared first name is asked once and remembered on the device.

## Full CRM

Four screens:

- **Today**: the power hour. One ranked list: hot deals, overdue follow-ups, due today, stalled people, reorders due, Not Now people to try again, and new names never contacted. Done logs what happened, the next step and the date in one sheet. Someone who says no, or is not a fit, goes back into the pool from the clock button on their card (also in their person sheet, or Done > Not now): pick 1, 2 or 3 months, the reason is optional. They are hidden from Today until then and come back under Try again.
- **Pipeline**: this month only, two tracks. Customers (New, Talking, Presented, Closed this month) and Builders (Warming Partner, Partner this month). Under New, "coming back later" lists the Not Now people and their dates. Hold a card (or drag it with a trackpad) and drop it on another column, or on iPhone on a column button at the top, to change the stage; Presented and Closed ask which stage. Needs the crm file version 4.
- **Customers**: everyone who is a customer or has ordered, grouped by reorder timing (Due, Slipping, Lapsed, Active, No order date) plus VIP. Log an order from any row or from + Order.
- **Scoreboard**: GSV this month against the GSV target (from HQ's team volume update, with its as-of date), closes against the closes target, chats, presentations, new names, builders, orders, revenue, GV, stage moves and closes by source, for any month. Settings (gear) holds targets, goals, sources, the connection and the Apps Script check.

A link ending in `#p=<person id>` (URL encoded) opens that person's sheet, from the copy on the device or after the next read of the Sheet.

## Data

Everything is in the HQ Data Google Sheet, through the same Apps Script web app that HQ and Library use (same link and secret code; the app picks them up from Library or HQ on the same site).

| Tab | Used for |
|---|---|
| people | everyone (rows with stage `Merged` are ignored everywhere) |
| purchases | the order log, append only. `src` = `seed` (backfilled from lastOrder, never counts as a close), `crm` (logged here), empty (logged in HQ) |
| touchlog | contact log, append only |
| stagelog | stage history, append only (starts Dec 17, 2026) |
| crmday | one row `date`, `state`, `at`: today's people as the day view picked them. Written by Closer only, so iPhone and iPad show the same list and HQ shows it on its Today. The newer one wins |
| crmcfg | settings as `key`, `value` rows (GSV target, targets, goals, sources, reorder window) |
| teamdata | read only: GSV = the last `tov` row with scope `personal` for the month; as-of date = latest `snap` row of PT. ALVACY HANA UTAMA (or `pv` asof, or the tov note's date). If it can't be read, the ring says so and the rest works. |

The app never rewrites the people tab. Its writes are single changes the Apps Script checks: `move` and `no` (already live; `move` with `free:true` is drag and drop, any stage but Not Now, HQ secret code only, crm 4), plus `set` (next step, next date, last contact, source, hot, waiting, Not Now reason, phone, Instagram) and `order` (one purchases row, sent twice is saved once) from the new crm file. Settings rewrite only the small crmcfg tab, and only if nobody changed it since it was read.

The last good read is kept on the device, so the app opens at once and offline. Changes made offline wait on the device and go to the Sheet when the connection is back. Anything that fails says why.

## Setup (3 steps)

1. In your Apps Script project, open the file `crm`, select everything and paste `apps-script/crm-paste.txt` over it. Save.
2. Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy.
3. Open the app, Scoreboard > gear > Setup, and press **Check Apps Script**. It should say Up to date.

If the app asks for a connection, paste the Apps Script `/exec` link and the secret code (the same as in HQ) in Settings and press Test.

## Files

- `index.html`: the shell. `css/app.css`: the "Cloudlight readout" look, light with a designed dark mode (rules and tokens in `design/MASTER.md`).
- `js/day.js`, `css/day.css`: the day view (styles scoped under `.day`; Hanken Grotesk, self hosted, licence beside the font files).
- `js/logic.js`: all the rules and numbers (no page code; also runs in node).
- `js/data.js`: reading the Sheet, the change queue, plain error messages.
- `js/app.js`: the screens and sheets.
- `sw.js`: offline shell. The page is network first (a new release shows on the next open; the cached copy is only for offline), versioned files are cache first. Bump `V` and the `?v=` numbers when a file changes. The app checks for a new `sw.js` on every open and return, and reloads once when a new version takes over (if a sheet is open it says so and waits).
- `apps-script/crm.gs` and `crm-paste.txt`: the crm file (same content).
- `tests/logic.test.js`: `node tests/logic.test.js`.
- `tests/mock-server.js`: `node tests/mock-server.js`, then open http://localhost:8787/crm/ and connect with link `http://localhost:8787/exec` and secret code `demo` (made-up people). `--old` acts like the Apps Script before the update.
