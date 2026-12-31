# Chess Tournament

A phone app for running scholastic Swiss chess tournaments: check-in, pairings, results from arbiters, a live TV screen and a parents' page. It installs from a link (Add to Home Screen) and needs no app store.

## Who opens what

| Link | Opens | Can do |
| --- | --- | --- |
| Your control link (`?t=…&k=…`) | The full app | Everything. Keep it private. |
| Arbiter link (`&r=arb`, optional `&d=` division) | Results page | Enter results, see pairings and standings |
| TV link (`&r=tv`) | Full-screen TV view | Follows the TV tab in your app |
| Parents' link (`&r=view`) | View-only page | Pairings, standings, Follow my child (first name + last initial) |

Links are made in the app under More > Share links. "Make new arbiter and TV links" turns old ones off.

## Files

- `index.html`, `css/app.css`: the page and its look
- `js/app.js`: decides which screen a link opens; home list
- `js/director.js`: your control app (setup, check-in, rounds, standings, TV remote, fixes, share links, fail switch screens)
- `js/views.js`: arbiter page and parents' page
- `js/tv.js`: TV screen
- `js/engine.js`: Swiss pairing engine (pure logic, tested by `tests/simulate.js`)
- `js/model.js`: tournament data helpers and the public summary for parents
- `js/sync.js`: Firebase sync (or this-device-only mode before Firebase is set up)
- `js/failsafe.js`: action log, crash banner, snapshots, Copy for Claude report
- `js/parse.js`: reads a roster from a PDF, CSV or pasted text
- `firebase-config.js`: which Firebase database to use (public values)
- `database.rules.json`: who may read or change what (paste into Firebase > Realtime Database > Rules)
- `sw.js`, `manifest.webmanifest`, `icons/`: installable app and offline support
- `vendor/`: Firebase SDK 13.4.0, pdf.js 3.11.174, qrcode-generator 1.4.4 (bundled so the app doesn't depend on other servers)

## Updating

Ask Claude for the change. Claude edits the files, runs `npm test` (1,500 simulated tournaments) and the browser tests, raises the version in `sw.js` and `js/failsafe.js`, and pushes. Phones show "Update ready" and only switch when you tap it.

## Free plan limits (Firebase Spark)

100 live connections at once (you, arbiters, TV). The parents' page doesn't use one: it checks for changes every 15 seconds. 1 GB stored, 10 GB downloaded per month.
