# Chess Cove

A phone app for running scholastic Swiss chess tournaments: check-in, pairings, results from arbiters, a live TV screen and a parents' page. It installs from a link (Add to Home Screen) and needs no app store.

## Who opens what

| Link | Opens | Can do |
| --- | --- | --- |
| Your control link (`?t=…&k=…`) | The full app | Everything. Keep it private. |
| Arbiter link (`&r=arb`, optional `&d=` division) | Results page | Enter results, see pairings and standings |
| TV link (`&r=tv`) | `board.html#tv`, full screen | Follows the TV tab in your app |
| `results.html?t=…` | Parents' page | Pairings, standings, every game, Follow my child (first name + last initial only) |

## Files

- `index.html`, `css/app.css`, `js/app.js`: the app shell, home list, update prompt
- `js/director.js`: setup, check-in, rounds, standings, fixes, share links
- `board.html`: the TV screens, TV remote and Awards page. `results.html`: the parents' page. Both come from the Hopkins Winter Open.
- `js/bridge.js`: turns the app's tournament into what those two pages read. `js/core.js`: ranking code shared by the app, TV and parents' page
- `js/engine.js`: Swiss pairing. `js/model.js`: divisions, even split. `js/sync.js`: Firebase
- `js/parse.js`: reads rosters from PDF, Excel, CSV, photos and scans, all on the device
- `js/sheet.js`: player form that stays above the keyboard. `js/emcee.js` + `data/emcee.json`: emcee script. `js/look.js`: app colors, layouts, backgrounds
- `js/papers.js`: signs, QR codes, sheets and the no-internet pack as PDF
- `js/puzzles.js`: fresh TV puzzles from the Lichess API (CC0), `vendor/chess.js` (BSD) turns them into a board
- `js/failsafe.js`: action log, crash banner, snapshots, Copy for Claude report
- `database.rules.json`: who may read or change what (paste into Firebase > Realtime Database > Rules)
- `vendor/`: Firebase SDK 13.4.0, pdf.js 3.11.174, qrcode-generator 1.4.4, Tesseract.js 5.1.1 (photo reading), jsPDF 2.5.2 (emcee script PDF)

## Updating

Change the files, run `npm test` and `tests/e2e.py`, then raise the version in `sw.js`, `js/failsafe.js` and `whatsnew.json` (its notes are what people see in the "Update ready" box). Push. Phones ask before switching.

This repository is public: never put real names, rosters or control links in it.

## Free plan limits (Firebase Spark)

100 live connections at once (you, arbiters, TV). The parents' page doesn't use one: it checks for changes every 15 seconds. 1 GB stored, 10 GB downloaded per month.

## TV without a laptop

`tv/` shows a code. `js/pair.js` sends the TV link from the director's phone to that code through a temporary record (`t/pair-CODE`), which the TV deletes. No extra database rules needed.

## Offline

`js/sync.js` starts without internet and keeps results and new tournaments in the device's storage until they are sent. `tests/offline.py` checks this with a stand-in for Firebase (`tests/fake`).

## Classes and Play

- `classes/`: school classes and private lessons. Student data never leaves the device. See `classes/README.md`.
- `play/`: puzzles, bots, openings, endings and game review with Stockfish (GPL v3, in `vendor/stockfish/`, unmodified).
- Opening names come from github.com/lichess-org/chess-openings (public domain).
