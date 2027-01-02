// How the app looks on this device: colors, light/dark, layout, text size, background and home-screen icon.
import { $, $$, esc } from "./ui.js";
// id, name, main color, accent, light page, light lines, dark page, dark cards, dark lines
export const PALS = [["green", "Classic green", "#1f4d3a", "#e0b13a", "#f4f1e8", "#dcd8cc", "#121614", "#1c2220", "#2e3734"], ["swiss", "Swiss red", "#b3121d", "#f0c34a", "#faf6f5", "#e8dcd9", "#170f0f", "#241818", "#3d2a2a"], ["navy", "Winter navy", "#16335c", "#f2c14e", "#eef3f9", "#d3deea", "#0a1426", "#13223c", "#2a3f63"], ["walnut", "Walnut board", "#5b3a22", "#e6b566", "#f7f0e4", "#e2d5c0", "#17110c", "#241b14", "#3e3024"],
  ["ocean", "Ocean", "#0b5563", "#ffb454", "#edf6f7", "#cfe2e5", "#06171b", "#0f262c", "#22434b"], ["royal", "Royal purple", "#43276f", "#f2c14e", "#f5f1fa", "#ded3ec", "#130c1f", "#1f1531", "#382852"], ["ink", "Black and white", "#17181a", "#d8a520", "#f6f6f5", "#dcdcda", "#0d0e0f", "#191a1c", "#313336"], ["sunset", "Sunset", "#8f2f4f", "#ffb36b", "#fdf3ef", "#eed9d2", "#1b0d13", "#2a161e", "#48293a"]];
export const LOGOS = [["knight", "Green knight"], ["swiss", "Swiss cross"], ["redboard", "Red board"], ["split", "Split knight"], ["crown", "Navy crown"], ["podium", "Podium"], ["clock", "Chess clock"], ["rounds", "Round table"]];
const DEF = { pal: "green", mode: "auto", nav: "bottom", size: "normal", bg: "plain", logo: "knight" };
export const get = () => { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem("ct_look"))); } catch (e) { return { ...DEF }; } };
export function apply(L = get()) {
  const r = document.documentElement, p = PALS.find(x => x[0] === L.pal) || PALS[0], set = (k, v) => r.style.setProperty(k, v), ld = (a, b) => `light-dark(${a},${b})`;
  L.mode === "auto" ? r.removeAttribute("data-theme") : r.setAttribute("data-theme", L.mode);
  Object.assign(r.dataset, { nav: L.nav, size: L.size, bg: L.bg });
  set("--felt", p[2]); set("--gold", p[3]); set("--bg", ld(p[4], p[6])); set("--line", ld(p[5], p[8])); set("--card", ld("#fff", p[7])); set("--soft", ld(p[4], p[6]));
  const m = $("meta[name=theme-color]"); if (m) m.content = p[2];
  const i = $("link[rel=apple-touch-icon]"), f = $("link[rel=manifest]"); if (i) i.href = `icons/${L.logo}-180.png`; if (f) f.href = `manifest-${L.logo}.webmanifest`; const ic = $("link[rel=icon]"); if (ic) ic.href = `icons/${L.logo}-192.png`;
}
export function view() {
  const L = get(), row = (k, o) => `<div class="pills wrapp">${o.map(([v, n]) => `<button data-lk="${k}" data-v2="${v}" class="${L[k] === v ? "on" : ""}">${n}</button>`).join("")}</div>`;
  return `<div class="card"><h2>App look</h2><p class="mute">Only changes this device. The TV and the parents' page have their own themes.</p>
    <h3>Colors</h3><div class="pals">${PALS.map(p => `<button data-lk="pal" data-v2="${p[0]}" class="${L.pal === p[0] ? "on" : ""}"><i style="background:linear-gradient(135deg,${p[2]} 50%,${p[4]} 50%);box-shadow:inset 0 -6px 0 ${p[3]}"></i>${p[1]}</button>`).join("")}</div>
    <h3>Light or dark</h3>${row("mode", [["auto", "Match my phone"], ["light", "Light"], ["dark", "Dark"]])}
    <h3>Tabs</h3>${row("nav", [["bottom", "Bottom"], ["top", "Top"], ["side", "Left side (tablet, laptop)"]])}
    <h3>Size</h3>${row("size", [["compact", "Compact"], ["normal", "Normal"], ["large", "Large"]])}
    <h3>Background</h3>${row("bg", [["plain", "Plain"], ["board", "Chessboard"], ["pieces", "Chess pieces"]])}</div>
  <div class="card"><h2>Home screen icon</h2><p class="mute">Pick one, then add the app to your home screen. Already added? Remove that icon and add it again: phones only read the picture at that moment. Your tournaments stay.</p>
    <div class="logos">${LOGOS.map(l => `<button data-lk="logo" data-v2="${l[0]}" class="${L.logo === l[0] ? "on" : ""}"><img src="icons/${l[0]}-180.png" alt="" width="72" height="72">${l[1]}</button>`).join("")}</div></div>`;
}
export function bind(redraw) { $$("[data-lk]").forEach(b => b.onclick = () => { const L = get(); L[b.dataset.lk] = b.dataset.v2; try { localStorage.setItem("ct_look", JSON.stringify(L)); } catch (e) {} apply(L); redraw(); }); }
