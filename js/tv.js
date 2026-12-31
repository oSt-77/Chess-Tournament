// TV screen (from the TV link): follows the remote in your app. No buttons on screen.
import E from "./engine.js";
import { esc, half, qrSvg } from "./ui.js";
import { overlay, standings, lastLocked, DEFAULT_TV, groups } from "./model.js";
import * as F from "./failsafe.js";

const CSS = `
body.tv{padding:0;overflow:hidden;cursor:none;height:100vh}body.tv #crash{left:auto;right:1vw;top:auto;bottom:1vh;max-width:34vw;font-size:14px;cursor:auto}body.tv header,body.tv nav{display:none}
.tvw{position:fixed;inset:0;display:grid;grid-template-rows:auto minmax(0,1fr) auto;background:var(--tbg);color:var(--tink);font-family:Lexend,system-ui,sans-serif}
.tvw.dark{--tbg:radial-gradient(ellipse at top,#1d3b5c,#0b1626 70%);--tink:#f3f6fa;--tmute:#a9b8cc;--tcard:rgba(255,255,255,.07);--tline:rgba(255,255,255,.14)}
.tvw.light{--tbg:linear-gradient(#f7f4ea,#e8efe9);--tink:#14201a;--tmute:#55645b;--tcard:#fff;--tline:#d9d4c6}
.tvh{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:2vw;align-items:center;padding:1.6vh 2.2vw}
.tvh h1{font-size:4.2vh;line-height:1.05;font-weight:800}.tvh .org{color:var(--tmute);font-size:2.1vh;margin-top:.4vh}
.tvpill{background:#e0b13a;color:#1a1a1a;border-radius:999px;padding:.6vh 1.6vw;font-weight:800;font-size:2.6vh;white-space:nowrap}
.tvqr{background:#fff;border-radius:1vh;padding:.6vh;line-height:0}.tvqr svg{width:12.5vh;height:12.5vh}.tvqrl{font-size:1.5vh;color:var(--tmute);text-align:center;margin-top:.3vh}
.tvb{min-height:0;overflow:hidden;padding:0 2.2vw 1.4vh;position:relative}
.fit{height:100%;overflow:hidden}
.cols{display:grid;gap:1.6vw;height:100%;align-items:start}
.dv h2{font-size:1.25em;margin:0 0 .4em;color:#e0b13a}.tvw.light .dv h2{color:#1f4d3a}
.pr{display:grid;grid-template-columns:2.4em minmax(0,1fr) minmax(0,1fr);gap:.35em;align-items:stretch;margin-bottom:.3em}
.pr .n{font-weight:800;text-align:center;align-self:center}
.nm{border-radius:.35em;padding:.18em .45em;font-weight:600;line-height:1.15;overflow-wrap:normal;word-break:keep-all;border:.14em solid transparent}
.nm.w{background:#fff;color:#111;border-color:#cfcfcf}.nm.b{background:#0b0b0b;color:#fff;border-color:#0b0b0b}
.nm.win{border-color:#e0b13a;box-shadow:0 0 .5em rgba(224,177,58,.6)}.nm.b.win{border-color:#ffcc33}
.nm.draw.w{background:repeating-linear-gradient(45deg,#fff 0 .4em,#cdd1d6 .4em .8em)}.nm.draw.b{background:repeating-linear-gradient(45deg,#0b0b0b 0 .4em,#4a4d52 .4em .8em)}
.hdr{display:grid;grid-template-columns:2.4em minmax(0,1fr) minmax(0,1fr);gap:.35em;font-weight:800;font-size:.8em;color:var(--tmute);margin-bottom:.2em}
.fn{columns:var(--c,3);column-gap:2em}.fn div{break-inside:avoid;display:flex;justify-content:space-between;gap:.6em;padding:.12em 0;border-bottom:1px solid var(--tline)}
.fn b{white-space:nowrap}.L{font-weight:800;color:#e0b13a;margin-top:.3em}
.st{display:grid;grid-template-columns:2.2em minmax(0,1fr) auto;gap:.2em .6em;align-items:center}.st .tr{color:#e0b13a;font-weight:800}
.big{display:grid;place-items:center;height:100%;text-align:center}.big h2{font-size:9vh;line-height:1.05}.big p{font-size:3.2vh;color:var(--tmute)}
.msg{background:#e0b13a;color:#1a1a1a;font-weight:800;font-size:3.4vh;text-align:center;padding:1vh 2vw}
.cd{position:absolute;right:2.2vw;bottom:1.4vh;background:rgba(0,0,0,.75);color:#fff;border-radius:2vh;padding:1.2vh 2vw;font-size:5vh;font-weight:800;text-align:center}.cd small{display:block;font-size:2vh;font-weight:600}
.spot{display:grid;place-items:center;height:100%;text-align:center}
.cup{font-size:22vh;line-height:1;filter:drop-shadow(0 0 3vh rgba(224,177,58,.6))}
.spot h2{font-size:10vh;line-height:1.05;margin:2vh 0 1vh}.spot .pl{font-size:5vh;font-weight:800;color:#e0b13a}.spot p{font-size:3vh;color:var(--tmute)}
@media (prefers-reduced-motion:no-preference){.spot .cup{animation:pop 1.2s ease-out}@keyframes pop{0%{transform:scale(.3);opacity:0}70%{transform:scale(1.08)}}}
`;

export function startTv({ sync, viewerUrl }) {
  document.body.classList.add("tv");
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  let raw = null, res = {}, tv = { ...DEFAULT_TV }, resUnsub = null, round = 0;
  const qr = qrSvg(viewerUrl);
  sync.on("state", s => { raw = s; if (s && s.T && s.T.round !== round) { round = s.T.round; if (resUnsub) resUnsub(); resUnsub = sync.on("results/" + round, r => { res = r || {}; draw(); }); } draw(); },
    e => { document.getElementById("app").innerHTML = `<div class="card"><h2>This TV link doesn't work anymore</h2><p class="mute">Open the new TV link from the director's app.</p></div>`; F.recordError("tv state", e); });
  sync.on("tv", v => { if (v) tv = { ...DEFAULT_TV, ...v }; draw(); });
  addEventListener("resize", () => fit());
  setInterval(() => { if (tv.cd) draw(true); }, 1000);

  function draw(tick) {
    try {
      if (tick && document.querySelector(".cd")) { const left = Math.max(0, tv.cd - Date.now()); const el = document.querySelector(".cd b"); if (el) el.textContent = left ? `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}` : "Begin!"; if (left === 0 && Date.now() - tv.cd > 60000) { tv.cd = 0; draw(); } return; }
      const app = document.getElementById("app");
      if (!raw) { app.innerHTML = `<div class="tvw dark"><div></div><div class="big"><div><h2>Connecting…</h2><p>Waiting for the tournament</p></div></div><div></div></div>`; return; }
      const doc = overlay(raw, res), S = doc.setup, T = doc.T, locked = lastLocked(doc), showRes = tv.showRes && !locked;
      const pill = !T ? "Starting soon" : T.final ? (doc.reveal ? "Final" : "Awards") : `Round ${T.round}${locked ? " 🔒" : ""}`;
      let body = "";
      const scr = !T && ["pairings", "find", "split", "standings"].includes(tv.screen) ? "welcome" : tv.screen;
      if (scr === "welcome") { const here = S.players.filter(p => p.here).length;
        body = `<div class="big"><div><h2>${esc(S.name)}</h2><p>${[S.org, S.venue, S.date].filter(Boolean).map(esc).join(" · ")}</p>${S.start ? `<p>Round 1 starts at <b>${esc(S.start)}</b></p>` : ""}${!T && S.players.length ? `<p><b>${here}</b> of ${S.players.length} players checked in</p>` : ""}<p>Scan the code for pairings and standings on your phone</p></div></div>`; }
      else if (scr === "pairings") body = `<div class="fit"><div class="cols" style="grid-template-columns:repeat(${T.divs.length},minmax(0,1fr))">${T.divs.map(d => pairs(T, d, showRes)).join("")}</div></div>`;
      else if (scr === "find") body = `<div class="fit">${find(T)}</div>`;
      else if (scr === "split") body = `<div class="fit"><div class="cols" style="grid-template-columns:minmax(0,1fr) minmax(0,1.6fr)"><div>${find(T, 1)}</div><div class="cols" style="grid-template-columns:repeat(${Math.min(T.divs.length, 2)},minmax(0,1fr))">${T.divs.map(d => pairs(T, d, showRes)).join("")}</div></div></div>`;
      else if (scr === "standings") body = T.final && !doc.reveal ? `<div class="big"><div><h2>🏆 Final results are a surprise!</h2><p>Awards are coming up</p></div></div>` : !tv.showRes && !T.final ? `<div class="big"><div><h2>Standings coming soon</h2></div></div>` : `<div class="fit">${locked ? `<p style="color:var(--tmute);margin:0 0 .4em">After round ${T.round - 1} · the last round is a surprise</p>` : ""}<div class="cols" style="grid-template-columns:repeat(${T.divs.length},minmax(0,1fr))">${T.divs.map(d => stand(T, d, S.trophies, locked)).join("")}</div></div>`;
      else if (scr === "awards") body = `<div class="big"><div><div class="cup">🏆</div><h2>Awards ceremony</h2><p>${esc(S.name)}</p></div></div>`;
      else if (scr === "spot" && tv.spot) { const c = ["", "#e0b13a", "#c0c6cf", "#cd7f32"][tv.spot.place] || "#5aa0e6";
        body = `<div class="spot"><div><div class="cup" style="filter:drop-shadow(0 0 3vh ${c})">🏆</div><div class="pl" style="color:${c}">${placeWord(tv.spot.place)} place · ${esc(tv.spot.div)}</div><h2>${esc(tv.spot.name)}</h2><p>${half(tv.spot.pts)} points${tv.spot.school ? " · " + esc(tv.spot.school) : ""}</p></div></div>`; }
      const left = tv.cd ? Math.max(0, tv.cd - Date.now()) : 0;
      app.innerHTML = `<div class="tvw ${tv.theme === "light" ? "light" : "dark"}"><div class="tvh"><div><h1>${esc(S.name)}</h1>${S.org ? `<div class="org">${esc(S.org)}</div>` : ""}</div><div class="tvpill">${pill}</div><div><div class="tvqr">${qr}</div><div class="tvqrl">Pairings on your phone</div></div></div>
        <div class="tvb">${body}${tv.cd && (left || Date.now() - tv.cd < 60000) ? `<div class="cd"><small>${T ? "Round " + (T.round) + " starts in" : "Starting in"}</small><b>${left ? `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}` : "Begin!"}</b></div>` : ""}</div>
        ${tv.msg ? `<div class="msg">${esc(tv.msg)}</div>` : "<div></div>"}</div>`;
      fit();
    } catch (e) { F.recordError("tv draw", e); }
  }
  const placeWord = n => ["", "1st", "2nd", "3rd"][n] || n + "th";
  function pairs(T, d, showRes) {
    const R = d.rounds[T.round - 1], P = E.stats({ ...T, round: T.round - 1 }, { ...d, rounds: d.rounds.slice(0, T.round - 1) }), nm = id => esc(E.name(d, id));
    const cls = (x, side) => showRes && x.r ? (x.r === "D" ? " draw" : x.r === side ? " win" : "") : "";
    return `<div class="dv"><h2>${esc(d.name)}</h2><div class="hdr"><span></span><span>WHITE</span><span>BLACK</span></div>${R.boards.map(x => `<div class="pr"><div class="n">${x.b}</div><div class="nm w${cls(x, "W")}">${nm(x.w)} <small>(${half(P[x.w].pts)})</small></div><div class="nm b${cls(x, "B")}">${nm(x.k)} <small>(${half(P[x.k].pts)})</small></div></div>`).join("")}${R.bye ? `<div style="color:var(--tmute)">Bye: ${nm(R.bye)}</div>` : ""}</div>`;
  }
  function find(T, cols) {
    const rows = [];
    T.divs.forEach(d => { const R = d.rounds[T.round - 1]; R.boards.forEach(x => { rows.push([E.name(d, x.w), x.b, "⚪"]); rows.push([E.name(d, x.k), x.b, "⚫"]); }); if (R.bye) rows.push([E.name(d, R.bye), "Bye", ""]); });
    rows.sort((a, b) => a[0].localeCompare(b[0]));
    let L = "", h = "";
    rows.forEach(([n, b, c]) => { const l = n[0].toUpperCase(); if (l !== L) { h += `<div class="L">${esc(l)}</div>`; L = l; } h += `<div><span>${esc(n)}</span><b>${b === "Bye" ? "Bye" : "Board " + b + " " + c}</b></div>`; });
    return `<div class="fn" style="--c:${cols || 3}">${h}</div>`;
  }
  function stand(T, d, tro, locked) {
    const { St, ord, tie } = standings(T, d, locked);
    return `<div class="dv"><h2>${esc(d.name)}</h2><div class="st">${ord.filter(id => !(d.players[id].withdrawnFrom && d.players[id].withdrawnFrom <= T.round)).slice(0, tro + 3).map((id, j) => `<span class="${j < tro ? "tr" : ""}">${tie[ord.indexOf(id)] ? "T" : ""}${j + 1}</span><span class="nm ${j < tro ? "" : ""}" style="background:none;border:0;padding:0">${j < tro ? "🏆 " : ""}${esc(E.name(d, id))}</span><b>${half(St[id].pts)}</b>`).join("")}</div></div>`;
  }
  // grow the text as big as it can go without cutting anything off
  function fit() {
    const box = document.querySelector(".fit"); if (!box) return;
    let lo = 0.6, hi = 4.2;
    for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; box.style.fontSize = mid + "vh"; if (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1) hi = mid; else lo = mid; }
    box.style.fontSize = lo + "vh";
  }
  draw();
}
