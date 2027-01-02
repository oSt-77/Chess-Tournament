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
  // proper CSV: quotes may hold commas; empty cells stay in place so columns line up with the header
  const cells = l => { const out = []; let c = "", qt = false; for (const ch of l) { if (ch === '"') qt = !qt; else if (!qt && ch === (csv ? "," : "\t")) { out.push(c.trim()); c = ""; } else c += ch; } out.push(c.trim()); return out; };
  const split = l => (csv ? cells(l) : l.split(/\t|\s{2,}|\s[|\-–—]\s|;|,/)).map(x => x.trim()).filter(Boolean);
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
    const full = map && (csv || l.includes("\t")) ? cells(l) : f;
    if (map && full.length >= Math.max(...Object.values(map)) + 1) {
      f = full;
      if (map.first != null) r.first = f[map.first] || ""; if (map.last != null) r.last = f[map.last] || "";
      if (map.name != null) Object.assign(r, nameParts(f[map.name] || ""));
      if (map.grade != null) r.grade = gradeOf(f[map.grade] || "");
      if (map.age != null) r.age = parseInt(f[map.age]) || null;
      if (map.school != null) r.school = f[map.school] || "";
    } else {
      if (map && map.first != null && map.last != null && f.length > 1) { r.first = f[map.first] || ""; r.last = f[map.last] || ""; f = f.filter((_, i) => i !== map.first && i !== map.last); }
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
export async function loadPdfjs() { if (!window.pdfjsLib) { await loadScript(PDFJS + "pdf.min.js"); window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js"; } return window.pdfjsLib; }
export async function pdfText(file) {
  await loadPdfjs();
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



// ---------- photos, screenshots and scanned PDFs: read on the device, nothing is uploaded ----------
const OCR = new URL("../vendor/ocr/", import.meta.url).href;
export async function imageText(src, onProgress = () => {}) {
  if (!window.Tesseract) await loadScript(OCR + "tesseract.min.js");
  let canvas = src;
  if (src instanceof Blob) {
    const img = new Image(), url = URL.createObjectURL(src);
    await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(new Error("This picture type can't be opened. Take a screenshot of it and use that.")); img.src = url; });
    // small screenshots are enlarged and big photos shrunk: letters about 30 px high read best
    const k = Math.min(3, Math.max(.3, 2200 / Math.max(img.naturalWidth, 1)));
    canvas = document.createElement("canvas"); canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k);
    const c = canvas.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, canvas.width, canvas.height); c.filter = "grayscale(1) contrast(1.25)"; c.drawImage(img, 0, 0, canvas.width, canvas.height); URL.revokeObjectURL(url);
  }
  const w = await window.Tesseract.createWorker("eng", 1, { workerPath: OCR + "worker.min.js", corePath: OCR, langPath: OCR, workerBlobURL: false, logger: m => m.status === "recognizing text" && onProgress(Math.round(m.progress * 100)) });
  try {
    await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
    const t = (await w.recognize(canvas)).data.text;
    // table lines come through as | or stray marks: turn them into column gaps
    return t.split("\n").map(l => l.replace(/\s*[|\[\]{}]+\s*/g, "   ").replace(/^\W+/, "").trimEnd()).join("\n");
  } finally { await w.terminate(); }
}

// ---------- Excel (.xlsx): first sheet with data ----------
export async function xlsxText(file) {
  const b = new Uint8Array(await file.arrayBuffer()), v = new DataView(b.buffer), td = new TextDecoder();
  let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("This isn't an .xlsx file. In Excel use Save As > .xlsx or .csv.");
  const files = {}; let p = v.getUint32(e + 16, true);
  for (let i = 0, n = v.getUint16(e + 10, true); i < n; i++) {
    const nl = v.getUint16(p + 28, true), name = td.decode(b.subarray(p + 46, p + 46 + nl));
    files[name] = { m: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) };
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const read = async n => { const f = files[n]; if (!f) return null; const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = b.subarray(s, s + f.size);
    return new DOMParser().parseFromString(f.m ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : td.decode(raw), "application/xml"); };
  const tx = n => [...n.getElementsByTagName("t")].map(x => x.textContent).join("");
  const ss = await read("xl/sharedStrings.xml"), S = ss ? [...ss.getElementsByTagName("si")].map(tx) : [];
  for (const n of Object.keys(files).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
    const X = await read(n), rows = [...X.getElementsByTagName("row")].map(r => { const o = []; [...r.getElementsByTagName("c")].forEach((c, i) => {
      const ref = (c.getAttribute("r") || "").replace(/\d/g, ""), k = ref ? [...ref].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : i, t = c.getAttribute("t"), val = (c.getElementsByTagName("v")[0] || {}).textContent || "";
      o[k] = (t === "s" ? S[+val] : t === "inlineStr" ? tx(c) : val || "").replace(/\s+/g, " "); }); return Array.from(o, x => x || ""); }).filter(r => r.some(Boolean));
    if (rows.length > 1) return rows.map(r => r.length === 1 ? r[0] : r.join("\t")).join("\n");
  }
  throw new Error("No list found in that spreadsheet.");
}

// one door for every kind of file
export async function fileText(file, onProgress) {
  const n = file.name.toLowerCase();
  if (/^image\//.test(file.type) || /\.(png|jpe?g|webp|heic)$/.test(n)) return imageText(file, onProgress);
  if (/\.xlsx$/.test(n)) return xlsxText(file);
  if (/\.xls$/.test(n)) throw new Error("Old Excel files (.xls) can't be read. Save it as .xlsx or .csv first.");
  if (/\.docx?$/.test(n)) throw new Error("Word files can't be read here. Copy the list and paste it below, or save it as a PDF.");
  if (/\.pdf$/.test(n) || file.type === "application/pdf") {
    const t = await pdfText(file); if (t.replace(/\s/g, "").length > 20) return t;
    // a scan: no text inside, so read the page pictures
    const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise, out = [];
    for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i), vp = pg.getViewport({ scale: 2200 / pg.getViewport({ scale: 1 }).width }), c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height; await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; out.push(await imageText(c, onProgress)); }
    return out.join("\n");
  }
  return file.text();
}
