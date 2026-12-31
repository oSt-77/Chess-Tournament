// Reads a roster from pasted text, CSV or a PDF and returns rows to preview before importing.
const GRADE_WORDS = /^(k|kg|kinder|kindergarten)$/i;
function gradeOf(t) {
  t = t.trim();
  let m;
  if (GRADE_WORDS.test(t)) return 0;
  if ((m = t.match(/^(?:grade|gr\.?)\s*(k|\d{1,2})$/i))) return /k/i.test(m[1]) ? 0 : +m[1];
  if ((m = t.match(/^(\d{1,2})(?:st|nd|rd|th)?(?:\s*grade)?$/i)) && +m[1] <= 12) return +m[1];
  return null;
}
const SCHOOLISH = /school|elementary|middle|academy|homeschool|home school|charter|montessori|\bel\b|\bes\b|\bms\b|\bk-8\b|stem/i;
function nameParts(t) {
  t = t.replace(/\s+/g, " ").trim();
  if (t.includes(",")) { const [l, f] = t.split(",").map(x => x.trim()); return { first: f || "", last: l || "" }; }
  const w = t.split(" "); return { first: w[0] || "", last: w.slice(1).join(" ") };
}
export function parseList(text, knownSchools = []) {
  const known = new Set(knownSchools.map(x => x.toLowerCase()));
  let lines = text.split(/\r?\n/).map(l => l.replace(/\u00a0/g, " ").trim()).filter(l => l && /[a-z]/i.test(l));
  const csv = lines.filter(l => (l.match(/,/g) || []).length >= 2 && !l.includes("\t")).length > lines.length / 2;
  const split = l => (csv ? l.split(",") : l.split(/\t|\s{2,}|\s[|\-–—]\s|;|,/)).map(x => x.trim()).filter(Boolean);
  let map = null;
  // a header row can sit under a title: look in the first 6 lines
  const hi = lines.slice(0, 6).findIndex(l => { const h = split(l).map(x => x.toLowerCase()); return h.length > 1 && !/\d/.test(l) && h.some(x => /first|last|name|player|student/.test(x)) && h.some(x => /grade|school|age/.test(x) || /last|first/.test(x)); });
  if (hi >= 0) {
    const h = split(lines[hi]).map(x => x.toLowerCase());
    map = {}; h.forEach((x, i) => { if (/first/.test(x)) map.first = i; else if (/last|surname/.test(x)) map.last = i; else if (/name|player|student/.test(x)) map.name = i; else if (/grade|^gr/.test(x)) map.grade = i; else if (/age/.test(x)) map.age = i; else if (/school/.test(x)) map.school = i; });
    lines = lines.slice(hi + 1);
  }
  const rows = [];
  for (let l of lines) {
    if (/^(page \d|total|roster|registration|tournament|name\s*$)/i.test(l)) continue;
    l = l.replace(/^\s*\d{1,3}[.)]\s+/, "");
    let f = split(l), r = { first: "", last: "", grade: null, age: null, school: "" };
    if (map) {
      if (map.first != null) r.first = f[map.first] || ""; if (map.last != null) r.last = f[map.last] || "";
      if (map.name != null) Object.assign(r, nameParts(f[map.name] || ""));
      if (map.grade != null) r.grade = gradeOf(f[map.grade] || "");
      if (map.age != null) r.age = parseInt(f[map.age]) || null;
      if (map.school != null) r.school = f[map.school] || "";
    } else {
      // "Smith, John ..." : last name, comma, first name
      if (/^[a-z'’-]+,\s*[a-z'’-]+(\s|,|\t|$)/i.test(l) && f.length >= 2 && /^[a-z' -]+$/i.test(f[0]) && /^[a-z' -]+$/i.test(f[1]) && !SCHOOLISH.test(f[1]) && gradeOf(f[1]) === null && f[0].split(" ").length === 1 && f[1].split(" ").length === 1) { r.first = f[1]; r.last = f[0]; r._csvNames = 1; f = f.slice(2); }
      const rest = [];
      f.forEach(x => {
        let m;
        if (r.age == null && (m = x.match(/^(?:age\s*)?(\d{1,2})\s*(?:yrs?|years?)(?: old)?$|^age\s*(\d{1,2})$/i))) { r.age = +(m[1] || m[2]); return; }
        if (r.grade == null && gradeOf(x) !== null) { r.grade = gradeOf(x); return; }
        // grade written inside a longer piece, e.g. "John Smith 3rd grade"
        const g = x.match(/\s((?:grade|gr\.?)\s*(?:k|\d{1,2})|\d{1,2}(?:st|nd|rd|th)(?:\s*grade)?|k(?:indergarten)?)$/i);
        if (r.grade == null && g) { r.grade = gradeOf(g[1]); x = x.slice(0, -g[0].length).trim(); }
        const a = x.match(/\s(?:age\s*(\d{1,2})|(\d{1,2})\s*(?:yrs?|years?)(?: old)?)$/i);
        if (r.age == null && a) { r.age = +(a[1] || a[2]); x = x.slice(0, -a[0].length).trim(); }
        if (x) rest.push(x);
      });
      if (!r.first) { const nm = rest.find(x => !SCHOOLISH.test(x)) || rest[0] || ""; Object.assign(r, nameParts(nm)); rest.splice(rest.indexOf(nm), 1); }
      r.school = rest.find(x => SCHOOLISH.test(x) || known.has(x.toLowerCase())) || rest[0] || "";
    }
    r.first = r.first.trim(); r.last = r.last.trim();
    if (!r.first) continue;
    if (r.school && /^(none|n\/?a|-)$/i.test(r.school)) r.school = "";
    if (/^home ?school(ed)?$/i.test(r.school)) r.school = "Homeschool";
    r.on = true; rows.push(r);
  }
  return rows;
}
const PDFJS = new URL("../vendor/", import.meta.url).href;
const loadScript = src => new Promise((ok, bad) => { const sc = document.createElement("script"); sc.src = src; sc.onload = ok; sc.onerror = () => bad(new Error("Couldn't load the PDF reader. Check the internet connection.")); document.head.appendChild(sc); });
export async function pdfText(file) {
  if (!window.pdfjsLib) { await loadScript(PDFJS + "pdf.min.js"); window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js"; }
  const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items.filter(i => i.str.trim());
    const rows = [];
    items.forEach(i => { const y = i.transform[5], x = i.transform[4]; let r = rows.find(r => Math.abs(r.y - y) < 3); if (!r) rows.push(r = { y, it: [] }); r.it.push({ x, s: i.str, w: i.width }); });
    rows.sort((a, b) => b.y - a.y).forEach(r => { r.it.sort((a, b) => a.x - b.x); let line = "", end = null; r.it.forEach(i => { line += end === null ? i.s : (i.x - end > 10 ? "\t" : i.x - end > 1 ? " " : "") + i.s; end = i.x + i.w; }); out.push(line); });
  }
  return out.join("\n");
}

