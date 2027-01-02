// Turns a class roster (text from a PDF, photo, Excel or paste) into a class: students, grades, contacts, allergies and dates.
// Anything it can't place is kept as a note, so nothing on the roster is silently dropped.
const EMAIL = /[\w.+'-]+@[\w-]+(?:\.[\w-]+)+/g, PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]{0,2}\d{3}[\s.-]?\d{4}\b/g;
const ALLERGY = /allerg|intoleran|peanut|tree ?nut|\bnuts?\b|dairy|lactose|milk|gluten|celiac|wheat|\beggs?\b|\bsoy\b|sesame|shellfish|\bfish\b|epi-?pen|asthma|inhaler|\bbees?\b|penicillin|amoxicillin|red dye|strawberr|latex|\bcats?\b|\bdogs?\b|pollen/i, NONE = /^(none|n\/?a|no|nka|nkda|-+|no (?:known )?allergies|none known)$/i;
const SCHOOL = /\b(elementary|middle school|school|academy|montessori|immersion)\b/i, HEAD = /student|first|last|name|grade|parent|guardian|phone|email|e-mail|allerg|medical|contact|emergency|notes?|age|dob|birth|teacher|dismissal|pick-?up|gender/i;
const MON = "jan feb mar apr may jun jul aug sep oct nov dec".split(" "), DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const grade = t => { t = t.trim(); let m; if (/^(k|kg|kindergarten|grade k)$/i.test(t)) return "K"; if ((m = t.match(/^(?:grade|gr\.?)\s*(\d{1,2})$/i) || t.match(/^(\d{1,2})(?:st|nd|rd|th)?(?:\s*grade)?$/i)) && +m[1] >= 1 && +m[1] <= 12) return String(+m[1]); return null; };
export function datesIn(line, now = new Date()) {
  const out = [], re = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/gi; let m;
  while ((m = re.exec(line))) {
    const mo = m[1] ? +m[1] - 1 : MON.indexOf(m[4].toLowerCase()), d = +(m[2] || m[5]); let y = m[3] || m[6]; if (mo > 11 || d < 1 || d > 31) continue;
    if (y) y = +y < 100 ? 2000 + +y : +y; else { y = now.getFullYear(); const t = new Date(y, mo, d); if (t - now < -120 * 864e5) y++; else if (t - now > 245 * 864e5) y--; }
    const D = new Date(y, mo, d); if (D.getDate() === d) out.push(iso(D));
  }
  // "Feb 4, 11, 18": more days of the same month
  const more = line.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}((?:\s*(?:,|&|and)\s*\d{1,2}\b(?!\d))+)/gi) || [];
  more.forEach(s => { const mo = MON.indexOf(s.slice(0, 3).toLowerCase()), base = out.find(x => +x.slice(5, 7) === mo + 1); if (base) s.replace(/^[a-z.]+\s+/i, "").match(/\d{1,2}/g).slice(1).forEach(d => { if (+d <= 31) out.push(base.slice(0, 8) + String(+d).padStart(2, "0")); }); });
  return [...new Set(out)];
}
const weekly = (a, b) => { const o = [], d = new Date(a + "T12:00"), e = new Date(b + "T12:00"); while (d <= e && o.length < 40) { o.push(iso(d)); d.setDate(d.getDate() + 7); } return o; };
const nm = t => { t = t.replace(/\s+/g, " ").trim(); if (t.includes(",")) { const [l, f] = t.split(",").map(x => x.trim()); return [f, l]; } const w = t.split(" "); return [w[0], w.slice(1).join(" ")]; };
const isName = t => /^[\p{L}][\p{L}'’. ,-]{1,45}$/u.test(t) && !ALLERGY.test(t) && !NONE.test(t) && !SCHOOL.test(t) && t.split(/[ ,]+/).length <= 5;

export function parseRoster(text, now = new Date()) {
  const R = { school: "", day: "", time: "", dates: [], skips: [], students: [] }, lines = text.split(/\r?\n/).map(l => l.replace(/\u00a0/g, " ").trimEnd()).filter(l => l.trim());
  const csv = lines.filter(l => (l.match(/,/g) || []).length >= 3 && !l.includes("\t")).length > lines.length / 2;
  const cells = l => (csv ? l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(x => x.replace(/,$/, "").replace(/^"|"$/g, "")) : l.split(/\t|\s{2,}|\s\|\s/)).map(x => x.trim());
  let H = null, cur = null;
  for (const line of lines) {
    const all = cells(line), f = all.filter(Boolean);
    if (f.length >= 2 && !/\d|@/.test(line) && f.filter(x => HEAD.test(x)).length >= Math.max(2, f.length * .6)) { const h = all.map(x => x.toLowerCase()), at = re => h.findIndex(x => re.test(x)); H = { n: h.length, last: at(/last/), first: at(/first/), par: at(/parent|guardian|emergency|contact name/), alg: at(/allerg|medical/), stu: at(/student|first|last|^name/) }; cur = null; continue; }
    const emails = line.match(EMAIL) || [], phones = line.replace(EMAIL, " ").match(PHONE) || [];
    let rest = f.map(x => x.replace(EMAIL, "").replace(PHONE, "").replace(/\b(cell|home|work|phone|email|ph|mobile)\b\s*:?/gi, "").replace(/^[\s:;,/|-]+|[\s:;,/|-]+$/g, "").trim()).filter(Boolean);
    let g = null, alg = ""; const names = [], other = [];
    rest = rest.map((x, i) => i || !/^\d{1,3}[.)]?$/.test(x) || rest.length < 3 ? x.replace(/^\d{1,3}[.)]\s+/, "") : "").filter(Boolean);
    rest.forEach(x => {
      if (g === null && grade(x) !== null) { g = grade(x); return; }
      const m = x.match(/^(.+?)\s+(K|(?:grade|gr\.?)\s*\d{1,2}|\d{1,2}(?:st|nd|rd|th)?)$/i); if (g === null && m && isName(m[1]) && grade(m[2]) !== null) { g = grade(m[2]); x = m[1]; }
      if (NONE.test(x)) return; if (ALLERGY.test(x)) { alg = alg ? alg + "; " + x : x; return; } (isName(x) ? names : other).push(x);
    });
    const ds = datesIn(line, now), info = ds.length || SCHOOL.test(line) || /\b(no class|no school|location|room|instructor|coach|session|time|dates?|enrolled|total|page)\b/i.test(line);
    // a lone name with no grade, under a student who has one, is that student's other parent
    const second = cur && cur.grade && g === null && names.length === 1 && H && H.par >= 0;
    // a student row: a name, plus a grade or contact details, and it isn't a line about the class
    if (!second && names.length && (g !== null || emails.length || phones.length || (H && alg)) && !(ds.length && !emails.length && !phones.length && g === null) && !(info && g === null)) {
      let first, last; const N = names.slice();
      if (H && H.first >= 0 && H.last >= 0 && N.length >= 2 && !N[0].includes(",")) { const a = N.shift(), b = N.shift();[first, last] = H.first < H.last ? [a, b] : [b, a]; }
      else { const i = H && H.par >= 0 && H.stu >= 0 && H.par < H.stu && N.length > 1 ? 1 : 0;[first, last] = nm(N.splice(i, 1)[0]); }
      cur = { first, last, grade: g || "", allergy: alg, parents: [], note: "", raw: line.replace(/\t/g, "  ") }; R.students.push(cur);
      const c = { name: N.shift() || "", phone: phones.join(", "), email: emails.join(", ") }; if (c.name || c.phone || c.email) cur.parents.push(c);
      const left = N.concat(other); if (left.length) cur.note = "From roster: " + left.join("; "); continue;
    }
    if (info) {
      if (/no class|no school|holiday|break|\boff\b|cancel/i.test(line) && ds.length) { const why = line.replace(/\t/g, " ").trim(), rg = ds.length === 2 && /\d\s*(?:-|–|to|through)\s*[a-z\d]/i.test(line); (rg ? (() => { const o = [], d = new Date(ds[0] + "T12:00"); while (iso(d) <= ds[1] && o.length < 60) { o.push(iso(d)); d.setDate(d.getDate() + 1); } return o; })() : ds).forEach(d => R.skips.push({ date: d, why })); }
      else if (ds.length === 2 && /(-|–|\bto\b|through)/.test(line)) R.dates.push(...weekly(ds[0], ds[1])); else if (ds.length && !/print|report|generated|as of|birth|dob/i.test(line)) R.dates.push(...ds);
      if (!R.school && SCHOOL.test(line)) R.school = (f.find(x => SCHOOL.test(x)) || "").replace(/^(school|location|site)\s*:\s*/i, "").trim();
    }
    const t = line.match(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*(?:-|–|to)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i); if (t && !R.time) R.time = t[0].replace(/\s+/g, " ");
    const d = !R.day && !cur && DAYS.find(x => new RegExp("\\b" + x.slice(0, -3), "i").test(line) && new RegExp("\\b" + x + "s?\\b", "i").test(line)); if (d) R.day = d;
    // a second line for the same student (another parent, a phone number, an allergy)
    if (cur && !info) { if (emails.length || phones.length) cur.parents.push({ name: names.shift() || "", phone: phones.join(", "), email: emails.join(", ") }); if (alg) cur.allergy = cur.allergy ? cur.allergy + "; " + alg : alg; const l = names.concat(other); if (l.length) cur.note += (cur.note ? "; " : "From roster: ") + l.join("; "); cur.raw += "\n" + line.replace(/\t/g, "  "); }
  }
  const no = new Set(R.skips.map(x => x.date)); R.dates = [...new Set(R.dates)].sort().filter(d => !no.has(d));
  if (!R.day && R.dates.length) R.day = DAYS[new Date(R.dates[0] + "T12:00").getDay()];
  return R;
}
export { DAYS, iso, weekly };
