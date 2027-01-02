// Chess Cove Classes: attendance, points, class tournament, unfinished games, lessons, puzzles. All data stays on this device.
import { $, $$, esc, initToast, toast, ask, half } from "../../js/ui.js";
import * as Look from "../../js/look.js";
import * as S from "./store.js";
import { parseRoster, weekly, iso, DAYS } from "./roster.js";
import { parse, play, svg } from "./board.js";

let D = null, LES = [], PUZ = [], V = { p: "home" }, urls = [];
const THEMES = [["hanging", "Free pieces"], ["mateIn1", "Mate in 1"], ["backRank", "Back rank mates"], ["mateIn2", "Mate in 2"], ["mateIn3", "Mate in 3"], ["fork", "Forks"], ["pin", "Pins"], ["skewer", "Skewers"], ["sacrifice", "Sacrifices"]], LV = ["", "Easy", "Medium", "Hard"], TN = Object.fromEntries(THEMES);
const WHY = [["challenge", "Today's challenge", 1], ["puzzle", "Puzzle", 1], ["help", "Helping", 1], ["kind", "Kindness", 1], ["idea", "Great answer", 1]];
let saving = Promise.resolve();
const save = () => (saving = saving.then(() => S.put("doc", D)).catch(e => toast("Couldn't save: " + e.message)));
const today = () => iso(new Date()), fmt = d => d ? new Date(d + "T12:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : "No date";
const C = () => D.classes.find(c => c.id === V.c), kid = (c, id) => c.students.find(s => s.id === id) || { first: "?", last: "" }, act = c => c.students.filter(s => !s.gone);
const full = s => (s.first + " " + s.last).trim();
// first name only, plus as much of the last name as it takes to tell two kids apart
const short = (c, s) => { const same = act(c).filter(x => x !== s && x.first.toLowerCase() === s.first.toLowerCase()); if (!same.length || !s.last) return s.first; let n = 1; while (n < s.last.length && same.some(x => x.last.slice(0, n).toLowerCase() === s.last.slice(0, n).toLowerCase())) n++; return s.first + " " + s.last.slice(0, n) + "."; };
const M = (c, n) => c.meets[n] || (c.meets[n] = { absent: [], pts: [], games: [], photos: [], note: "", done: false });
const nowMeet = c => { const t = today(), i = c.dates.findIndex(d => d >= t); return i < 0 ? Math.max(1, c.dates.length) : i + 1; };
const nextDate = c => c.dates.find(d => d >= today()) || "";
const plan = n => n <= 6 ? [[1], [2], [3], [4], [5, 6], [7, 8]].slice(0, n) : n === 7 ? [[1], [2], [3], [4], [5], [6, 7], [8]] : n === 8 ? [[1], [2], [3], [4], [5], [6], [7], [8]] : [[1], [2], [3], [4], [0], [5], [6], [7], ...Array(Math.max(0, n - 9)).fill([0]), [8]].slice(n === 9 ? 0 : 0);
const lessonsFor = (c, n) => (M(c, n).lessons || plan(c.dates.length)[n - 1] || [0]);
const stats = c => { const T = {}; c.students.forEach(s => T[s.id] = { s, w: 0, d: 0, l: 0, pts: 0, games: [] }); Object.keys(c.meets).map(Number).sort((a, b) => a - b).forEach(n => { const m = c.meets[n]; m.pts.forEach(p => { if (T[p.s]) T[p.s].pts += p.v; }); m.games.forEach(g => { const a = T[g.a], b = T[g.b]; if (!a || !b) return; a.games.push({ vs: full(b.s), r: g.r === "A" ? "W" : g.r === "D" ? "D" : "L" }); b.games.push({ vs: full(a.s), r: g.r === "B" ? "W" : g.r === "D" ? "D" : "L" }); if (g.r === "D") { a.d++; b.d++; } else { const [x, y] = g.r === "A" ? [a, b] : [b, a]; x.w++; y.l++; } }); }); return Object.values(T).filter(t => !t.s.gone).sort((a, b) => b.w - a.w || b.d - a.d || b.pts - a.pts || a.s.first.localeCompare(b.s.first)); };
const go = (v, back) => { V = { ...V, ...v }; if (!back) history.pushState(V, ""); render(); scrollTo(0, 0); };
addEventListener("popstate", e => { closeShow(); V = e.state || { p: "home" }; render(); });
const on = (q, f) => $$(q).forEach(b => b.onclick = e => f(b, e));
const seg = (k, v, o) => `<div class="seg">${o.map(([a, t]) => `<button data-seg="${k}" data-a="${a}" class="${v === a ? "on" : ""}">${t}</button>`).join("")}</div>`;
const opt = (L, v) => L.map(([a, t]) => `<option value="${esc(a)}" ${String(a) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("");

// ---------- share a file: email, Drive, print ----------
async function give(blob, name) { const f = new File([blob], name, { type: blob.type }); if (matchMedia("(pointer:coarse)").matches && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === "AbortError") return false; } } const a = document.createElement("a"), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); toast("Saved to your downloads"); return true; }

// ---------- boards you can step through ----------
let FIG = [];
const figHtml = (p, cap) => { const i = FIG.push({ p, at: 0, cap: cap ?? p.cap }) - 1; return `<div class="fig" data-fig="${i}"></div>`; };
function drawFig(el, big) { const F = FIG[+el.dataset.fig], p = F.p; let b = parse(p.fen); const L = p.line || []; for (let i = 0; i < F.at; i++) b = play(b, L[i]); const first = p.fen.split(" ")[1] === "b" ? 1 : 0, k = F.at - 1 + first, num = F.at ? `${Math.floor(k / 2) + 1}${k % 2 ? "..." : "."} ${p.san[F.at - 1]}` : "Start";
  el.innerHTML = `<div class="bd">${svg(b, { arrows: F.at ? [] : (p.ar || []).filter(Boolean), last: F.at ? L[F.at - 1] : null })}</div>${F.cap ? `<p class="${big ? "" : "mute"}">${esc(F.cap)}</p>` : ""}<div class="row">${L.length ? `<button data-st="-1" ${F.at ? "" : "disabled"} aria-label="Back">‹</button><span class="mv">${esc(num)}</span><button data-st="1" ${F.at < L.length ? "" : "disabled"}>Next ›</button>` : ""}${big ? "" : `<button data-st="big">Full screen</button>`}</div>`;
  el.querySelectorAll("[data-st]").forEach(x => x.onclick = () => { if (x.dataset.st === "big") return showBoard(+el.dataset.fig, () => drawFig(el)); F.at += +x.dataset.st; drawFig(el, big); }); }
const drawFigs = root => root.querySelectorAll("[data-fig]").forEach(e => drawFig(e));
let onClose = null;
function openShow(html, cb) { const s = $("#show"); s.innerHTML = `<button class="x" aria-label="Close">✕</button>` + html; s.hidden = false; onClose = cb || null; s.querySelector(".x").onclick = closeShow; }
function closeShow() { const s = $("#show"); if (s.hidden) return; s.hidden = true; s.innerHTML = ""; const f = onClose; onClose = null; if (f) f(); }
addEventListener("keydown", e => { if (e.key === "Escape") closeShow(); if (/^Arrow(Left|Right)$/.test(e.key) && !$("#show").hidden) { const b = $(`#show [data-st="${e.key === "ArrowRight" ? 1 : -1}"]`); if (b) b.click(); } });
const showBoard = (i, cb) => { openShow(`<div data-fig="${i}"></div>`, cb); drawFig($("#show [data-fig]"), true); };

// ---------- home ----------
function home() {
  $("#nav").style.display = "none"; document.body.classList.add("nonav"); $("#ttl").textContent = "Classes"; $("#status").textContent = "On this device only";
  const L = [...D.classes].sort((a, b) => (nextDate(a) || "9") < (nextDate(b) || "9") ? -1 : 1), old = D.backupAt ? Math.floor((Date.now() - D.backupAt) / 864e5) : null;
  $("#app").innerHTML = `<div class="card"><h2>My classes</h2><div class="clist">${L.map(c => { const n = nowMeet(c), d = nextDate(c); return `<button data-c="${c.id}" class="${d === today() ? "today" : ""}"><span><b>${esc(c.school)}</b><br><span class="mute">${d ? (d === today() ? "Today" : fmt(d)) + (c.time ? ", " + esc(c.time) : "") + ` · class ${n} of ${c.dates.length}` : c.dates.length ? "Finished" : "No dates yet"} · ${act(c).length} students</span></span><span>›</span></button>`; }).join("") || `<p class="mute">None yet. Add one from a roster, or try it with pretend students.</p>`}</div></div>
  <div class="card add"><h2>Add a class</h2><p class="mute">Reads names, grades, parents, allergies and dates. It's read on this device and never uploaded.</p><div class="row" style="margin-top:10px"><label class="filebtn main">Choose roster<input type="file" id="rf" accept=".pdf,.csv,.txt,.xlsx,image/*"></label><button id="paste">Paste text</button><button id="hand">Type it in</button></div>${D.classes.some(c => c.demo) ? "" : `<p style="margin:10px 0 0"><button id="demo">Try it with pretend students</button></p>`}<p id="prog" class="mute" role="status"></p></div>
  <div class="card"><h2>Backup</h2><p class="mute">${old === null ? "No backup yet. If you lose this phone, your classes are gone." : old ? `Last backup ${old} day${old > 1 ? "s" : ""} ago.` : "Backed up today."} The file is locked with your password, so it's safe to keep in Google Drive.</p><div class="row" style="margin-top:10px"><button class="main" id="bk">Back up now</button><label class="filebtn">Restore<input type="file" id="rs" accept=".txt"></label></div></div>
  <div class="card"><details><summary>Where is student information kept?</summary><p class="mute">Only in this browser on this device. This page can't send it to any other website. Anyone who can unlock this phone can open it, so keep a screen lock on. Clearing the browser's data erases it, so back up after class.</p></details></div>
  <p class="mute foot"><button class="lk" id="cove">Open tournaments</button></p>`;
  on("[data-c]", b => go({ p: "class", c: b.dataset.c, tab: "today", n: nowMeet(D.classes.find(c => c.id === b.dataset.c)) }));
  $("#rf").onchange = async e => { const f = e.target.files[0]; if (!f) return; const say = t => $("#prog") && ($("#prog").textContent = t); say("Reading the roster…"); try { const { fileText } = await import("../../js/parse.js"); review(parseRoster(await fileText(f, p => say("Reading the picture… " + p + "%"))), f); } catch (x) { say(x.message); } };
  $("#paste").onclick = () => { $("#app").innerHTML = `<div class="card"><h2>Paste the roster</h2><textarea id="pt" placeholder="School, dates, then one student per line"></textarea><div class="row" style="margin-top:10px"><button class="main" id="pg">Read it</button><button id="pc">Cancel</button></div></div>`; $("#pc").onclick = render; $("#pg").onclick = () => review(parseRoster($("#pt").value)); };
  $("#hand").onclick = () => review({ school: "", day: "", time: "", dates: [], skips: [], students: [] });
  if ($("#demo")) $("#demo").onclick = async () => { const { demo } = await import("./demo.js"); D.classes.push(demo()); await save(); render(); };
  $("#bk").onclick = doBackup; $("#rs").onchange = e => doRestore(e.target.files[0]); $("#cove").onclick = () => { location.href = "../"; };
}
function pwForm(title, text, again) { return new Promise(res => { openShow(`<div style="max-width:420px;margin:12vh auto 0;text-align:left"><h2 style="margin:0 0 8px">${title}</h2><p>${text}</p><input id="p1" type="password" autocomplete="off" placeholder="Password" aria-label="Password">${again ? `<input id="p2" type="password" autocomplete="off" placeholder="Same password again" aria-label="Password again" style="margin-top:8px">` : ""}<p id="pe" role="alert"></p><button id="pok" style="background:var(--gold);color:#1a1a1a;font-weight:700">Continue</button></div>`, () => res(null)); $("#p1").focus(); $("#pok").onclick = () => { const a = $("#p1").value; if (again && a.length < 8) return void ($("#pe").textContent = "Use at least 8 characters."); if (again && a !== $("#p2").value) return void ($("#pe").textContent = "The two don't match."); if (!a) return; onClose = null; closeShow(); res(a); }; }); }
const askText = (title, text) => new Promise(res => { openShow(`<div style="max-width:420px;margin:12vh auto 0;text-align:left"><h2 style="margin:0 0 8px">${title}</h2><p>${text}</p><input id="p1" autocomplete="off" aria-label="${title}"><button id="pok" style="background:var(--gold);color:#1a1a1a;font-weight:700;margin-top:10px">Add</button></div>`, () => res("")); const ok = () => { const v = $("#p1").value; onClose = null; closeShow(); res(v); }; $("#p1").focus(); $("#pok").onclick = ok; $("#p1").onkeydown = e => { if (e.key === "Enter") ok(); }; });
async function doBackup() {
  if (!(await S.hasPassword())) { const p = await pwForm("Pick a backup password", "You type it once here. You'll need it to restore on a new phone, and nobody can recover it for you, so write it down.", true); if (!p) return; await S.setPassword(p); }
  toast("Making the backup…"); try { const b = await S.backup(D); if (await give(b, `Chess Cove Classes backup ${today()}.txt`)) { D.backupAt = Date.now(); await save(); render(); } } catch (e) { toast("Backup failed: " + e.message); }
}
async function doRestore(f) { if (!f) return; if (D.classes.length && await ask("This replaces the classes on this phone with the ones in the backup.", ["Replace", "Cancel"]) !== 0) return render(); const p = await pwForm("Backup password", "The one you picked when you first backed up."); if (!p) return render(); try { D = await S.restore(await f.text(), p); await S.setPassword(p); toast("Restored"); } catch (e) { toast(e.message); } render(); }

// ---------- check the roster before saving ----------
function review(R, file, c) {
  const st = R.students; let rows = st.map(s => ({ ...s, on: true }));
  const draw = () => {
    $("#nav").style.display = "none"; $("#ttl").textContent = c ? "Class details" : "Check the roster";
    $("#app").innerHTML = `<div class="card"><h2>Class</h2><div class="grid2" style="margin-top:10px"><div><label for="r1">School</label><input id="r1" value="${esc(R.school)}"></div><div><label for="r2">Time</label><input id="r2" value="${esc(R.time)}" placeholder="2:45-3:45 pm"></div></div>
      <label for="r3" style="margin-top:10px">Class dates, one per line (${R.dates.length})</label><textarea id="r3" class="note">${R.dates.join("\n")}</textarea><div class="row"><span class="mute">Or fill weekly:</span><input id="w1" type="date" style="width:auto" aria-label="First class"><input id="w2" type="number" min="1" max="30" placeholder="How many" style="width:110px" aria-label="How many classes"><button id="wg">Fill</button></div>
      ${R.skips.length ? `<div class="okbox">No class: ${R.skips.map(x => fmt(x.date)).join(", ")}</div>` : ""}</div>
    ${c ? "" : `<div class="card"><h2>${rows.length} student${rows.length === 1 ? "" : "s"}</h2>${rows.length ? `<div class="warnbox"><b>Check allergies against the roster yourself.</b> The reader can miss things. Tap a name to see the original line.</div>` : `<p class="mute">No students found. Add them below.</p>`}
      ${rows.map((s, i) => `<details class="kid"><summary><span>${esc(full(s)) || "New student"}${s.grade ? ` <span class="mute">grade ${esc(s.grade)}</span>` : ""}</span><span class="mute" style="text-align:right;${s.allergy ? "color:var(--warn);font-weight:700" : ""}">${esc(s.allergy || "No allergy found")}</span></summary><div class="grid2">${[["first", "First name"], ["last", "Last name"], ["grade", "Grade"], ["allergy", "Allergies"]].map(([k, t]) => `<div><label>${t}</label><input data-r="${i}" data-k="${k}" value="${esc(s[k])}"></div>`).join("")}</div>${s.parents.map(p => `<p class="mute">${esc([p.name, p.phone, p.email].filter(Boolean).join(" · "))}</p>`).join("")}${s.raw ? `<p class="mute" style="white-space:pre-wrap"><b>On the roster:</b> ${esc(s.raw)}</p>` : ""}<button data-rm="${i}">Remove</button></details>`).join("")}
      <button id="ra" style="margin-top:10px">+ Student</button></div>`}
    <div class="row" style="margin:14px 0"><button class="main bigbtn" id="rs1">${c ? "Save" : "Save class"}</button><button class="bigbtn" id="rc">Cancel</button></div>`;
    const keep = () => { R.school = $("#r1").value.trim(); R.time = $("#r2").value.trim(); R.dates = [...new Set($("#r3").value.match(/20\d\d-\d\d-\d\d/g) || [])].sort(); };
    $$("[data-r]").forEach(i => i.oninput = () => { rows[+i.dataset.r][i.dataset.k] = i.value.trim(); });
    on("[data-rm]", b => { keep(); rows.splice(+b.dataset.rm, 1); draw(); });
    $("#wg").onclick = () => { const a = $("#w1").value, n = +$("#w2").value; if (!a || !n) return toast("Pick the first date and how many"); keep(); const no = new Set(R.skips.map(x => x.date)), o = [], e = new Date(a + "T12:00"); for (let i = 0; o.length < n && i < 60; i++) { const d = iso(e); if (!no.has(d)) o.push(d); e.setDate(e.getDate() + 7); } R.dates = o; draw(); };
    if ($("#ra")) $("#ra").onclick = () => { keep(); rows.push({ first: "", last: "", grade: "", allergy: "", parents: [], note: "" }); draw(); const k = $$(".kid"); k[k.length - 1].open = true; };
    $("#rc").onclick = render;
    $("#rs1").onclick = async () => { keep(); if (!R.school) return toast("Add the school name"); if (!R.dates.length) return toast("Add the class dates");
      if (c) { Object.assign(c, { school: R.school, time: R.time, dates: R.dates }); await save(); V.n = Math.min(V.n, c.dates.length); return render(); }
      const k = { id: S.uid(), school: R.school, time: R.time, dates: R.dates, skips: R.skips, meets: {}, sheets: [], students: rows.filter(s => s.first).map(({ on, ...s }) => ({ ...s, id: S.uid(), adv: false })) }; if (file) { k.roster = "roster_" + k.id; await S.putBlob(k.roster, file); } D.classes.push(k); await save(); toast("Class saved"); go({ p: "class", c: k.id, tab: "today", n: nowMeet(k) }); };
  }; draw();
}

// ---------- class shell ----------
function klass() {
  const c = C(); if (!c) return go({ p: "home" }); $("#nav").style.display = ""; document.body.classList.remove("nonav"); $("#ttl").textContent = c.school;
  $("#status").textContent = `Class ${V.n} of ${c.dates.length} · ${fmt(c.dates[V.n - 1])}`; $$("#nav button").forEach(b => { b.classList.toggle("on", b.dataset.v === V.tab); b.onclick = () => go({ tab: b.dataset.v }); });
  ({ today: todayV, games: gamesV, lesson: lessonV, puzzles: puzzlesV, kids: kidsV })[V.tab](c, M(c, V.n));
}
const meetPick = c => `<label class="lbl" for="mp">Class</label><select id="mp">${c.dates.map((d, i) => `<option value="${i + 1}" ${i + 1 === V.n ? "selected" : ""}>${i + 1} of ${c.dates.length}: ${fmt(d)}</option>`).join("")}</select>`;
const bindPick = () => { $("#mp").onchange = e => go({ n: +e.target.value }); };

let why = null, mode = "att";
function todayV(c, m) {
  const A = act(c), alg = A.filter(s => s.allergy && !/^(none|no|n\/a)$/i.test(s.allergy)), here = A.filter(s => !m.absent.includes(s.id)), open = photosOpen(c), ls = lessonsFor(c, V.n).map(n => LES[n - 1]).filter(Boolean), P = {}; m.pts.forEach(p => P[p.s] = (P[p.s] || 0) + p.v);
  $("#app").innerHTML = `<div class="card">${meetPick(c)}<p class="lbl">Lesson</p><button id="tl" style="width:100%;text-align:left;padding:10px 14px"><b>${esc(ls.map(l => l.title).join(" + ") || "Catch-up day")}</b><br><span class="mute">${esc(ls.map(l => l.goal).join(" ") || "Finish saved games, play a round, shuffle some puzzles.")}</span></button></div>
  ${alg.length ? `<div class="warnbox"><b>Allergies:</b> ${alg.map(s => `${esc(short(c, s))} (${esc(s.allergy)})`).join(", ")}</div>` : ""}
  ${open.length ? `<div class="card"><h2>Unfinished games</h2><div id="phs"></div></div>` : ""}
  <div class="card">${seg("mode", mode, [["att", `Here ${here.length}/${A.length}`], ["pts", "Points"]])}
    ${mode === "att" ? `<p class="mute" style="margin:10px 0 0">Everyone starts as here. Tap who's absent.</p>` : `<div class="pills wrapp">${WHY.concat((D.why || []).map(w => [w, w, 1])).map(([k, t, v]) => `<button data-why="${esc(k)}" class="${why === k ? "on" : ""}">${esc(t)} +${v}</button>`).join("")}<button data-why="+">Other…</button></div><p class="mute" style="margin:8px 0 0">${why ? "Now tap each student who earned it." : "Pick a reason, then tap names."}</p>`}
    <div class="names2">${(mode === "att" ? A : here).map(s => `<button data-s="${s.id}" class="${mode === "att" && m.absent.includes(s.id) ? "off" : ""} ${s.allergy ? "alg" : ""}">${esc(short(c, s))}<small>${mode === "att" ? (m.absent.includes(s.id) ? "Absent" : s.adv ? "Advanced" : s.grade ? "Grade " + esc(s.grade) : "&nbsp;") : (P[s.id] || 0) + " today"}</small></button>`).join("")}</div></div>
  <div class="card"><h2>Names</h2><p class="mute">A quick review before class: read the clue, say the name, then check.</p><button id="nq" style="margin-top:8px">Practice names</button></div>
  <div class="card"><h2>Notes for next time</h2><textarea class="note" id="mn" aria-label="Notes" placeholder="What to repeat, who was stuck, what to bring">${esc(m.note)}</textarea></div>`;
  bindPick(); $("#tl").onclick = () => go({ tab: "lesson" }); $("#mn").oninput = e => { m.note = e.target.value; save(); }; if (open.length) photoList(c, open, $("#phs"));
  on("[data-seg=mode]", b => { mode = b.dataset.a; render(); }); $("#nq").onclick = () => quiz(c);
  on("[data-why]", async b => { if (b.dataset.why !== "+") { why = why === b.dataset.why ? null : b.dataset.why; return render(); } const w = await askText("Other reason", "Add -1 at the end to take a point away, like: Talking -1"); if (!w) return; why = w.trim(); if (!/-\d+$/.test(why) && !(D.why || []).includes(why)) { D.why = (D.why || []).concat(why).slice(-6); save(); } render(); });
  on("[data-s]", b => { const id = b.dataset.s; if (mode === "att") { const i = m.absent.indexOf(id); i < 0 ? m.absent.push(id) : m.absent.splice(i, 1); save(); return keepScroll(render); }
    if (!why) return toast("Pick a reason first"); const neg = why.match(/-(\d+)$/), p = { s: id, r: why.replace(/\s*-\d+$/, ""), v: neg ? -neg[1] : 1, at: Date.now() }; m.pts.push(p); save(); keepScroll(render); toast(`${short(c, kid(c, id))} ${p.v > 0 ? "+" : ""}${p.v}`, () => { m.pts.splice(m.pts.indexOf(p), 1); save(); render(); }); });
}
const keepScroll = f => { const y = scrollY; f(); scrollTo(0, y); };
function quiz(c) { const L = act(c).sort(() => Math.random() - .5); let i = 0; const draw = shown => { if (i >= L.length) return closeShow(); const s = L[i]; openShow(`<div style="margin-top:14vh"><p style="opacity:.7">${i + 1} of ${L.length}</p><h2 style="margin:10px auto;max-width:700px">${esc([s.clue, s.grade && "Grade " + s.grade, s.adv && "Advanced"].filter(Boolean).join(" · ") || "No clue yet")}</h2><p style="font-size:44px;font-weight:800;min-height:70px;margin:20px 0">${shown ? esc(full(s)) : `<span style="opacity:.35">${esc(s.first[0])}…</span>`}</p><div class="row"><button id="qn" class="bigbtn" style="background:var(--gold);color:#1a1a1a;font-weight:700">${shown ? "Next" : "Show name"}</button></div>${s.clue ? "" : `<p style="opacity:.7;margin-top:24px">Add a clue in Students, like "red glasses, loves knights".</p>`}</div>`); $("#qn").onclick = () => { if (shown) i++; draw(!shown); }; }; draw(false); }

// ---------- unfinished games ----------
const photosOpen = c => Object.entries(c.meets).flatMap(([n, m]) => m.photos.filter(p => !p.done).map(p => ({ p, n: +n }))).sort((a, b) => b.n - a.n);
async function shrink(f) { const b = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = b.width * k; c.height = b.height * k; c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, "image/jpeg", .85)); }
async function photoList(c, L, el) {
  el.innerHTML = L.map(({ p, n }) => `<div class="ph"><img data-ph="${p.id}" alt="Photo of the board"><div><b>${esc(short(c, kid(c, p.a)))}</b> (White) vs <b>${esc(short(c, kid(c, p.b)))}</b> (Black)<br><span class="mute">Class ${n} · ${p.move === "b" ? "Black" : "White"} to move</span><div class="row"><button data-fin="${p.id}|A">${esc(kid(c, p.a).first)} won</button><button data-fin="${p.id}|D">Draw</button><button data-fin="${p.id}|B">${esc(kid(c, p.b).first)} won</button></div></div></div>`).join("");
  for (const i of el.querySelectorAll("img")) { const b = await S.getBlob(i.dataset.ph); if (b) { const u = URL.createObjectURL(b); urls.push(u); i.src = u; i.onclick = () => openShow(`<h2>${esc(i.closest(".ph").querySelector("b").textContent)} is White</h2><img src="${u}" alt="Photo of the board">`); } }
  el.querySelectorAll("[data-fin]").forEach(b => b.onclick = () => { const [id, r] = b.dataset.fin.split("|"), { p } = L.find(x => x.p.id === id), g = { a: p.a, b: p.b, r, at: Date.now() }, m = M(c, V.n); p.done = true; m.games.push(g); save(); render(); toast("Result saved", () => { p.done = false; m.games.splice(m.games.indexOf(g), 1); save(); render(); }); });
}

// ---------- games and scoreboard ----------
let gv = "in", sel = [], photo = null;
function gamesV(c, m) {
  const A = act(c), here = A.filter(s => !m.absent.includes(s.id)), N = id => esc(short(c, kid(c, id))), open = photosOpen(c), T = stats(c);
  const pad = `<div class="names2">${here.map(s => `<button data-g="${s.id}" class="${sel.includes(s.id) ? "sel" : ""}">${esc(short(c, s))}${sel.includes(s.id) ? `<small>${photo ? (sel[0] === s.id ? "White" : "Black") : "Picked"}</small>` : ""}</button>`).join("")}</div>`;
  $("#app").innerHTML = `<div style="margin-top:12px">${seg("gv", gv, [["in", "Results"], ["board", "Scoreboard"]])}</div>` + (gv === "in" ? `<div class="card"><h2>${photo ? "Whose game is this?" : "Who played?"}</h2><p class="mute">${photo ? "Tap White first, then Black." : "Tap two names, then the result."}</p>${photo ? `<img src="${photo.u}" alt="Your photo" style="max-width:100%;max-height:240px;border-radius:8px;display:block;margin:8px auto">` : ""}${pad}
      ${sel.length === 2 ? (photo ? `<p class="lbl">Whose turn is it?</p><div class="row"><button class="main" data-mv="w">White to move</button><button class="main" data-mv="b">Black to move</button></div>` : `<div class="row" style="margin-top:12px"><button class="main" data-r="A">${N(sel[0])} won</button><button data-r="D">Draw</button><button class="main" data-r="B">${N(sel[1])} won</button></div>`) : ""}
      ${photo ? `<button id="px" style="margin-top:10px">Cancel photo</button>` : `<div class="row" style="margin-top:14px"><label class="filebtn">📷 Save an unfinished game<input type="file" id="pf" accept="image/*" capture="environment"></label></div>`}</div>
    ${open.length ? `<div class="card"><h2>Unfinished games</h2><div id="phs"></div></div>` : ""}
    <div class="card"><h2>Results, class ${V.n}</h2>${m.games.map((g, i) => `<div class="spot"><span>${g.r === "D" ? `${N(g.a)} and ${N(g.b)} drew` : `<b>${N(g.r === "A" ? g.a : g.b)}</b> beat ${N(g.r === "A" ? g.b : g.a)}`}</span><button data-dg="${i}">Remove</button></div>`).join("") || `<p class="mute">None yet.</p>`}</div>`
    : `<div class="card"><h2>Scoreboard</h2><div class="scroll"><table><tr><th>#</th><th>Student</th><th class="n">Wins</th><th class="n">Draws</th><th class="n">Losses</th><th class="n">Points</th></tr>${T.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(short(c, t.s))}</td><td class="n"><b>${t.w}</b></td><td class="n">${t.d}</td><td class="n">${t.l}</td><td class="n">${t.pts}</td></tr>`).join("")}</table></div><div class="row" style="margin-top:12px"><button class="main" id="sb">Show the kids</button><button id="ss">Print score sheets</button></div><p class="mute">Score sheets have each name in big letters, with games so far filled in. Set one by each player and it shows in your board photos.</p></div>`);
  on("[data-seg=gv]", b => { gv = b.dataset.a; render(); }); if (open.length && $("#phs")) photoList(c, open, $("#phs"));
  on("[data-g]", b => { const id = b.dataset.g, i = sel.indexOf(id); i >= 0 ? sel.splice(i, 1) : sel.length < 2 ? sel.push(id) : sel = [id]; keepScroll(render); });
  on("[data-r]", b => { const g = { a: sel[0], b: sel[1], r: b.dataset.r, at: Date.now() }; m.games.push(g); sel = []; save(); render(); toast("Saved", () => { m.games.splice(m.games.indexOf(g), 1); save(); render(); }); });
  on("[data-dg]", b => { const g = m.games.splice(+b.dataset.dg, 1)[0]; save(); render(); toast("Removed", () => { m.games.push(g); save(); render(); }); });
  if ($("#pf")) $("#pf").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const b = await shrink(f); photo = { b, u: URL.createObjectURL(b) }; sel = []; render(); } catch (x) { toast("That picture couldn't be opened"); } };
  if ($("#px")) $("#px").onclick = () => { photo = null; sel = []; render(); };
  on("[data-mv]", async b => { const id = "ph_" + S.uid(); try { await S.putBlob(id, photo.b); } catch (e) { return toast("Couldn't save the photo: " + e.message); } m.photos.push({ id, a: sel[0], b: sel[1], move: b.dataset.mv, done: false }); photo = null; sel = []; await save(); render(); toast("Saved for next class"); });
  if ($("#sb")) $("#sb").onclick = () => openShow(`<h2>${esc(c.school)}</h2><table><tr><th>#</th><th>Player</th><th class="n">Wins</th><th class="n">Points</th></tr>${T.map((t, i) => `<tr><td>${i + 1}</td><td><b>${esc(short(c, t.s))}</b></td><td class="n"><b>${t.w}</b>${t.d ? ` <small>+${t.d} draw${t.d > 1 ? "s" : ""}</small>` : ""}</td><td class="n">${Math.max(0, t.pts)}</td></tr>`).join("")}</table>`);
  if ($("#ss")) $("#ss").onclick = async () => { toast("Making the PDF…"); const { scoreSheets } = await import("./paper.js"); await give(await scoreSheets({ school: c.school, rows: 10, kids: [...T].sort((a, b) => a.s.first.localeCompare(b.s.first)).map(t => ({ name: full(t.s), wins: t.w, points: t.pts, games: t.games })) }), `Score sheets ${c.school.replace(/[^\w -]/g, "")}.pdf`); };
}

// ---------- lessons ----------
const partHtml = p => `<details class="qa les"><summary><span>${esc(p.t)}</span><em>${p.min} min</em></summary><p class="lbl">Say</p><ul class="say">${p.say.map(x => `<li>${esc(x)}</li>`).join("")}</ul>${(p.show || []).map(x => figHtml(x)).join("")}${p.ask ? `<p class="lbl">Ask them (tap for the answer)</p>${p.ask.map(([q, a]) => `<details class="qa"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}` : ""}${p.tip ? `<div class="okbox">${esc(p.tip)}</div>` : ""}</details>`;
const lesHtml = (l, open) => `<details class="card les" ${open ? "open" : ""}><summary><span>${l.n}. ${esc(l.title)}</span></summary><p class="mute" style="margin-top:0">${esc(l.sub)}</p><p><b>Goal:</b> ${esc(l.goal)}</p>${l.parts.map(partHtml).join("")}
  <details class="qa les"><summary><span>Play: ${esc(l.game.t)}</span></summary><ul class="say">${l.game.how.map(x => `<li>${esc(x)}</li>`).join("")}</ul>${l.game.show ? figHtml(l.game.show) : ""}</details>
  <div class="okbox"><b>Today's challenge:</b> ${esc(l.challenge)}</div>${l.wrong.length ? `<details class="qa"><summary>Watch for these mistakes</summary><ul class="say">${l.wrong.map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
  <p class="lbl">Advanced kids and middle school</p><p class="mute" style="margin:0 0 4px">${esc(l.adv.intro)}</p>${l.adv.parts.map(partHtml).join("")}</details>`;
function lessonV(c, m) {
  const ns = lessonsFor(c, V.n), f = LES[ns[0] - 1]; FIG = [];
  $("#app").innerHTML = `<div class="card">${meetPick(c)}<label class="lbl" for="lp">Lesson for this class</label><select id="lp">${opt([[0, "Catch-up day"], ...LES.map(l => [l.n, `${l.n}. ${l.title}`])], ns[0])}</select><p class="mute">The hour: 5 warm-up, 15 to 20 lesson, 10 puzzle sheet, 20 to 25 games, 5 photos and cleanup. Skip any part they already know.</p>${f ? `<div class="row"><button id="lw">Warm-up puzzle</button><button id="ls">Make today's sheets</button></div>` : ""}</div>${ns.map(n => LES[n - 1]).filter(Boolean).map(l => lesHtml(l, true)).join("") || `<div class="card"><h2>Catch-up day</h2><ul class="say"><li>Finish every saved game.</li><li>Play a tournament round.</li><li>Puzzle shuffle on the TV: one point for each first correct hand.</li><li>Repeat whatever your notes say was hard.</li></ul></div>`}
  <div class="card"><details><summary>All lessons</summary><div class="clist">${LES.map(l => `<button data-l="${l.n}"><span><b>${l.n}. ${esc(l.title)}</b><br><span class="mute">${esc(l.sub)}</span></span><span>›</span></button>`).join("")}</div></details></div>`;
  bindPick(); drawFigs($("#app")); $("#lp").onchange = e => { m.lessons = [+e.target.value]; save(); render(); };
  if (f) { $("#lw").onclick = () => { Z = { t: f.theme, l: pool(f.theme, 1).length > 11 ? 1 : 0 }; go({ tab: "puzzles" }); nextPuzzle(); }; $("#ls").onclick = () => { pv = "sheets"; mk = { t: f.theme, l: pool(f.theme, 1).length > 11 ? 1 : 0, who: null }; go({ tab: "puzzles" }); }; }
  on("[data-l]", b => { const l = LES[+b.dataset.l - 1]; FIG = []; openLesson(l, c); });
}
function openLesson(l) { const a = $("#app"); a.innerHTML = `<button id="lb" style="margin-top:12px">‹ Back to this class</button>` + lesHtml(l, true); drawFigs(a); $("#lb").onclick = render; scrollTo(0, 0); }

// ---------- puzzles ----------
let pv = "shuf", Z = { t: "", l: 0 }, cur = null, bag = [], mk = { t: "hanging", l: 1, who: null };
const pool = (t, l) => PUZ.filter(p => (!t || p.t.includes(t)) && (!l || p.l === +l)), mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
const nextPuzzle = () => { bag = bag.filter(p => (!Z.t || p.t.includes(Z.t)) && (!Z.l || p.l === +Z.l)); if (!bag.length) bag = mix(pool(Z.t, Z.l)); cur = bag.pop() || null; if (V.tab === "puzzles") render(); };
const pName = p => { const t = p.t.includes("mateIn1") ? "mate in 1" : p.t.includes("mateIn2") ? "mate in 2" : p.t.includes("mateIn3") ? "mate in 3" : "win something"; return "White to move: " + t; };
function puzzlesV(c, m) {
  FIG = []; const A = act(c); let h = `<div style="margin-top:12px">${seg("pv", pv, [["shuf", "Shuffle"], ["sheets", "Sheets"]])}</div>`;
  if (pv === "shuf") { if (!cur) { bag = mix(pool(Z.t, Z.l)); cur = bag.pop(); }
    h += `<div class="card"><div class="grid2" style="grid-template-columns:1fr 1fr"><div><label for="zt">Idea</label><select id="zt">${opt([["", "Surprise me"], ...THEMES], Z.t)}</select></div><div><label for="zl">Level</label><select id="zl">${opt([[0, "Any"], [1, "Easy"], [2, "Medium"], [3, "Hard"]], Z.l)}</select></div></div>${cur ? figHtml({ fen: cur.f, line: cur.m, san: cur.s }, pName(cur)) + `<p class="mute" style="text-align:center">${LV[cur.l]} · ${/^c\d/.test(cur.i) ? "Chess Cove" : "Lichess"} puzzle · Next shows the answer</p>` : `<p class="mute">No puzzles match. Try another level.</p>`}<button class="main bigbtn" id="zn" style="width:100%">🎲 New puzzle</button></div>`; }
  else { const who = mk.who || (mk.who = A.filter(s => !m.absent.includes(s.id)).map(s => s.id));
    h += `<div class="card"><h2>New sheet</h2><div class="grid2" style="grid-template-columns:1fr 1fr;margin-top:10px"><div><label for="kt">Idea</label><select id="kt">${opt(THEMES, mk.t)}</select></div><div><label for="kl">Level</label><select id="kl">${opt([[0, "Mixed"], [1, "Easy"], [2, "Medium"], [3, "Hard"]].map(([a, t]) => [a, `${t} (${pool(mk.t, a).length})`]), mk.l)}</select></div></div>
      <p class="lbl">Who gets it?</p><div class="pills wrapp"><button data-w="all">Everyone here</button><button data-w="beg">Beginners</button><button data-w="adv">Advanced</button></div><div class="names2">${A.map(s => `<button data-k="${s.id}" class="${who.includes(s.id) ? "sel" : ""}">${esc(short(c, s))}</button>`).join("")}</div>
      <button class="main bigbtn" id="km" style="width:100%;margin-top:12px">Make PDF (${who.length} + answers)</button><p class="mute">12 puzzles, a name on every page. Print, email or save it from the menu that opens.</p></div>
    <div class="card"><h2>Check sheets</h2>${[...c.sheets].reverse().map(s => `<details class="qa"><summary><span>${esc(TN[s.t])} · class ${s.n}</span></summary><div class="clist">${s.who.map(id => { const r = s.res[id]; return `<button data-gr="${s.id}|${id}"><span>${esc(full(kid(c, id)))}</span><b>${r ? 12 - r.length + "/12" : "Check"}</b></button>`; }).join("")}</div><button data-again="${s.id}" style="margin-top:8px">PDF again</button></details>`).join("") || `<p class="mute">Sheets you make show up here.</p>`}</div>`; }
  $("#app").innerHTML = h; drawFigs($("#app")); on("[data-seg=pv]", b => { pv = b.dataset.a; render(); });
  if (pv === "shuf") { $("#zt").onchange = e => { Z.t = e.target.value; nextPuzzle(); }; $("#zl").onchange = e => { Z.l = +e.target.value; nextPuzzle(); }; $("#zn").onclick = () => keepScroll(nextPuzzle); return; }
  $("#kt").onchange = e => { mk.t = e.target.value; render(); }; $("#kl").onchange = e => { mk.l = +e.target.value; render(); };
  on("[data-k]", b => { const i = mk.who.indexOf(b.dataset.k); i < 0 ? mk.who.push(b.dataset.k) : mk.who.splice(i, 1); keepScroll(render); });
  on("[data-w]", b => { mk.who = A.filter(s => !m.absent.includes(s.id) && (b.dataset.w === "all" || (b.dataset.w === "adv") === !!s.adv)).map(s => s.id); render(); });
  const pdf = async s => { toast("Making the PDF…"); const { puzzleSheet } = await import("./paper.js"); await give(await puzzleSheet({ names: s.who.map(id => full(kid(c, id))), title: TN[s.t] + (s.l ? ", " + LV[s.l].toLowerCase() : ""), puzzles: s.p.map(i => PUZ.find(p => p.i === i)).filter(Boolean) }), `Puzzles ${TN[s.t]} class ${s.n}.pdf`); };
  $("#km").onclick = async () => { if (!mk.who.length) return toast("Pick at least one student"); const used = new Set(c.sheets.flatMap(s => s.p)), P = mix(pool(mk.t, mk.l)).sort((a, b) => used.has(a.i) - used.has(b.i)).slice(0, 12).sort((a, b) => a.l - b.l); if (P.length < 12) return toast("Not enough puzzles at this level. Pick Mixed."); const s = { id: S.uid(), n: V.n, t: mk.t, l: mk.l, p: P.map(p => p.i), who: [...mk.who], res: {} }; c.sheets.push(s); await save(); try { await pdf(s); } catch (e) { toast(e.message); } render(); };
  on("[data-again]", b => pdf(c.sheets.find(s => s.id === b.dataset.again))); on("[data-gr]", b => { const [a, k] = b.dataset.gr.split("|"); gradeV(c, c.sheets.find(s => s.id === a), k); });
}
function gradeV(c, s, id, note) {
  const wrong = new Set(s.res[id] || []), i = s.who.indexOf(id), nxt = s.who.find((x, j) => j > i && !s.res[x]) || s.who.find(x => x !== id && !s.res[x]);
  const draw = msg => { $("#app").innerHTML = `<button id="gb" style="margin-top:12px">‹ All sheets</button><div class="card"><h2>${esc(full(kid(c, id)))}</h2><p class="mute">${esc(TN[s.t])}, class ${s.n}. Tap the ones that are wrong.</p>${msg ? `<div class="${msg[0] ? "okbox" : "warnbox"}">${esc(msg[1])}</div>` : ""}<div class="twelve">${s.p.map((_, k) => `<button data-x="${k}" class="${wrong.has(k) ? "bad" : ""}">${k + 1}<span style="font-size:13px;font-weight:600">${wrong.has(k) ? " ✗" : ""}</span></button>`).join("")}</div><p class="big" style="text-align:center">${12 - wrong.size}/12</p>
    <div class="row"><button class="main bigbtn" id="gs">${nxt ? "Save, next student" : "Save"}</button><label class="filebtn">📷 Read red marks<input type="file" id="gf" accept="image/*" capture="environment"></label></div><p class="mute">Testing: put a red mark inside the box of each WRONG answer. Leave right ones empty. Always check what it found.</p><details class="qa"><summary>Answers</summary><ol>${s.p.map(x => `<li>${esc((PUZ.find(p => p.i === x) || { s: [] }).s.join(" "))}</li>`).join("")}</ol></details></div>`;
    on("[data-x]", b => { const k = +b.dataset.x; wrong.has(k) ? wrong.delete(k) : wrong.add(k); keepScroll(() => draw()); }); $("#gb").onclick = render;
    $("#gs").onclick = () => { s.res[id] = [...wrong].sort((a, b) => a - b); save(); toast(`${kid(c, id).first}: ${12 - wrong.size}/12`); nxt ? gradeV(c, s, nxt) : render(); scrollTo(0, 0); };
    $("#gf").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const { readPhoto } = await import("./paper.js"), r = await readPhoto(f); if (!r.ok) return draw([0, r.why]); wrong.clear(); r.wrong.forEach(k => wrong.add(k)); draw([1, r.wrong.length ? "Red found in " + r.wrong.map(k => k + 1).join(", ") + ". Check it, then save." : "No red found, so all 12 are right. Check it, then save."]); } catch (x) { draw([0, "That picture couldn't be read."]); } }; }; draw();
}

// ---------- students ----------
function kidsV(c) {
  const T = Object.fromEntries(stats(c).map(t => [t.s.id, t])), gone = c.students.filter(s => s.gone);
  const seen = s => { let h = 0, n = 0; Object.entries(c.meets).forEach(([k, m]) => { if (c.dates[k - 1] <= today()) { n++; if (!m.absent.includes(s.id)) h++; } }); return n ? `Here ${h} of ${n}` : ""; };
  $("#app").innerHTML = `<div class="card"><h2>Students (${act(c).length})</h2>${act(c).sort((a, b) => a.first.localeCompare(b.first)).map(s => { const t = T[s.id], sh = c.sheets.filter(x => x.res[s.id]); return `<details class="kid" data-id="${s.id}"><summary><span>${esc(full(s))}</span><span class="mute">${t.w} win${t.w === 1 ? "" : "s"} · ${t.pts} pts</span></summary>${s.allergy ? `<div class="warnbox"><b>Allergy:</b> ${esc(s.allergy)}</div>` : ""}
    <p class="mute">${[s.grade && "Grade " + esc(s.grade), seen(s), sh.length && `${sh.reduce((a, x) => a + 12 - x.res[s.id].length, 0)} of ${sh.length * 12} puzzles right`].filter(Boolean).join(" · ")}</p>
    ${s.parents.map(p => `<p style="margin:6px 0">${esc(p.name || "Parent")}${p.phone ? p.phone.split(", ").map(x => ` · <a href="tel:${esc(x.replace(/[^\d+]/g, ""))}">${esc(x)}</a>`).join("") : ""}${p.email ? p.email.split(", ").map(x => ` · <a href="mailto:${esc(x)}">${esc(x)}</a>`).join("") : ""}</p>`).join("")}
    ${t.games.length ? `<p class="mute">Games: ${t.games.map(g => `${g.r === "W" ? "beat" : g.r === "D" ? "drew" : "lost to"} ${esc(g.vs)}`).join(", ")}</p>` : ""}
    <label>Clue to remember the name</label><input data-f="clue" value="${esc(s.clue || "")}" placeholder="Red glasses, loves knights"><label class="chk"><input type="checkbox" data-f="adv" ${s.adv ? "checked" : ""}> Advanced (gets harder sheets)</label>
    <div class="grid2">${[["first", "First name"], ["last", "Last name"], ["grade", "Grade"], ["allergy", "Allergies"], ["note", "Notes"]].map(([k, l]) => `<div><label>${l}</label><input data-f="${k}" value="${esc(s[k] || "")}"></div>`).join("")}</div><button data-gone="${s.id}" style="margin-bottom:12px">Left the class</button></details>`; }).join("")}<button id="ka" style="margin-top:12px">+ Student</button></div>
  ${gone.length ? `<div class="card"><details><summary>Left the class (${gone.length})</summary>${gone.map(s => `<div class="spot"><span>${esc(full(s))}</span><button data-back="${s.id}">Bring back</button></div>`).join("")}</details></div>` : ""}
  <div class="card"><h2>Class</h2><div class="row" style="margin-top:10px"><button id="kd">School, time and dates</button>${c.roster ? `<button id="kr">Open original roster</button>` : ""}<button id="kx">Delete class</button></div></div>`;
  $$(".kid [data-f]").forEach(i => i.onchange = () => { const s = kid(c, i.closest(".kid").dataset.id); s[i.dataset.f] = i.type === "checkbox" ? i.checked : i.value.trim(); save(); });
  on("[data-gone]", b => { const s = kid(c, b.dataset.gone); s.gone = true; save(); render(); toast(s.first + " moved to Left the class", () => { s.gone = false; save(); render(); }); }); on("[data-back]", b => { kid(c, b.dataset.back).gone = false; save(); render(); });
  $("#ka").onclick = async () => { const n = await askText("Add a student", "First and last name"); if (!n || !n.trim()) return; const w = n.trim().split(/\s+/); c.students.push({ id: S.uid(), first: w[0], last: w.slice(1).join(" "), grade: "", allergy: "", parents: [], note: "", adv: false }); save(); render(); };
  $("#kd").onclick = () => review({ school: c.school, time: c.time, dates: c.dates, skips: c.skips || [], students: [] }, null, c);
  if ($("#kr")) $("#kr").onclick = async () => { const b = await S.getBlob(c.roster); if (b) { const u = URL.createObjectURL(b); urls.push(u); /^image/.test(b.type) ? openShow(`<img src="${u}" alt="Roster">`) : window.open(u, "_blank"); } };
  $("#kx").onclick = async () => { if (await ask(`Delete ${c.school} and everything in it from this phone? This can't be undone.`, ["Delete", "Cancel"]) !== 0) return; for (const k of Object.values(c.meets).flatMap(m => m.photos.map(p => p.id)).concat(c.roster || [])) await S.delBlob(k).catch(() => {}); D.classes.splice(D.classes.indexOf(c), 1); await save(); go({ p: "home" }); };
}

function render() { if (V.p === "class") klass(); else home(); }
(async () => {
  Look.apply(); initToast(); $("#homeb").onclick = () => V.p === "class" ? go({ p: "home" }) : (location.href = "../");
  const j = n => fetch(new URL("../data/" + n, import.meta.url)).then(r => r.json());
  [D, LES, PUZ] = await Promise.all([S.get("doc"), j("lessons.json"), j("puzzles.json")]); D = D || { v: 1, classes: [] };
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  V = history.state && history.state.p ? history.state : { p: "home" }; history.replaceState(V, ""); render();
})().catch(e => { $("#app").innerHTML = `<div class="card"><h2>Couldn't open your classes</h2><p>${esc(e.message)}</p></div>`; });
