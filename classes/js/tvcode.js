// Shared by the phone and the lesson TV page.
export const idOf = c => "pair-L" + c, keyOf = c => "lesson-code-key-" + c, clean = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, "");
export const LABELS = ["White to move: mate in 1", "White to move: mate in 2", "White to move: mate in 3", "White to move: win something", "Coach's position", "White to move", "Black to move", "Puzzle"];
