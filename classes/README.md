# Chess Cove Classes

Attendance, points, class tournament, unfinished games, lessons and puzzle sheets for school chess classes. Opens at `/classes/`.

- **Privacy:** student data is kept only in this browser (IndexedDB). Nothing here imports Firebase, and the page's Content-Security-Policy stops it from sending data to other sites. Never commit a real roster; `js/demo.js` and the tests use made-up people.
- `js/app.js` screens, `js/store.js` storage and locked backup, `js/roster.js` roster reader, `js/board.js` boards, `js/paper.js` PDFs and the red-mark reader.
- `tests/make_lessons.py` is the source of `data/lessons.json`; it checks every position. `tests/make_puzzles.py raw.json` builds `data/puzzles.json` from Chess Cove's Lichess set plus our own (`tests/gen_puzzles.py`).
- Tests: `node classes/tests/roster.mjs`, `python3 classes/tests/e2e.py` (serve the repo on port 8123 first).

To go live: add a button to the home screen that opens `classes/`, add these files to `FILES` in `sw.js`, and raise `VERSION`.
