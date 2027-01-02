# Chess Cove Classes

Attendance, points, class tournament, unfinished games, lessons and puzzle sheets for school chess classes. Opens at `/classes/`.

- **Privacy:** student data is kept only in this browser (IndexedDB). Nothing here imports Firebase, and the page's Content-Security-Policy stops it from sending data to other sites. Never commit a real roster; `js/demo.js` and the tests use made-up people.
- `js/app.js` screens, `js/store.js` storage and locked backup, `js/roster.js` roster reader, `js/board.js` boards, `js/paper.js` PDFs and the red-mark reader.
- `link.html`, `js/link.js`, `tv/`: lesson TV. `link.html` is the only part that goes online. It passes on board positions and text from the public lesson file, nothing else.
- `js/extra.js` prizes, own positions, speed rounds, saved games. `js/scan.js` finds and reads a board in a picture.
- `../play/`: rated puzzles, bots, famous games, openings, game review. `../vendor/stockfish/` is Stockfish.js (GPL v3, unmodified, source linked there).
- `tests/make_lessons.py` is the source of `data/lessons.json`; it checks every position. `tests/make_puzzles.py raw.json` builds `data/puzzles.json` from Chess Cove's Lichess set plus our own (`tests/gen_puzzles.py`).
- Tests: `node classes/tests/roster.mjs`, `python3 classes/tests/e2e.py`, `python3 classes/tests/e2e2.py`, `python3 classes/tests/e2e3.py`, `node play/tests/review.mjs <engine.js outside the repo>`, `python3 play/tests/e2e.py`, `node play/tests/ladder.mjs <engine.cjs> 12` (serve the repo on port 8123 first).

- `js/school.js` lesson plans, returning students, level, reports, invoices. Pay rates and addresses are typed in the app and stored on the device, never in this repo.
- After adding a file here, add it to `FILES` in `/sw.js` and raise `VERSION`.
