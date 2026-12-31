// Small helpers shared by every screen.
export const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
export const half = n => { n = +n; const w = Math.floor(n); return n % 1 ? (w ? w : "") + "½" : String(n); };
export const gr = g => +g === 0 ? "K" : g;
export const clone = o => JSON.parse(JSON.stringify(o));
export const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
export const resText = r => r === "W" ? "White won" : r === "B" ? "Black won" : r === "D" ? "Draw" : "no result";

let tt, undoFn = null;
export function toast(m, undo) {
  const t = $("#toast"); if (!t) return;
  $("#tmsg").textContent = m; t.style.display = "flex";
  undoFn = undo || null; $("#tundo").hidden = !undo;
  clearTimeout(tt); tt = setTimeout(() => { t.style.display = "none"; undoFn = null; }, undo ? 5000 : 3600);
}
export function initToast() {
  $("#tundo").onclick = () => { const f = undoFn; $("#toast").style.display = "none"; undoFn = null; if (f) f(); };
}
export function ask(text, buttons) {
  return new Promise(res => {
    $("#mtext").textContent = text;
    $("#mbtns").innerHTML = buttons.map((b, i) => `<button class="${i === 0 ? "main" : ""}" data-i="${i}">${esc(b)}</button>`).join("");
    $("#modal").style.display = "flex";
    $("#mbtns").onclick = e => { const i = e.target.dataset.i; if (i === undefined) return; $("#modal").style.display = "none"; res(+i); };
  });
}
export async function copyText(txt, fallbackEl) {
  try { await navigator.clipboard.writeText(txt); toast("Copied"); return true; }
  catch (e) { if (fallbackEl) { fallbackEl.hidden = false; fallbackEl.value = txt; fallbackEl.select(); } toast("Select the text and copy it"); return false; }
}
// QR code as inline SVG (vendor/qrcode.js is loaded as a plain script)
export function qrSvg(text) {
  if (!window.qrcode) return "";
  const q = window.qrcode(0, "M"); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}
// display name for public screens: first name + last initial (full last name when two would look the same)
export function publicNames(players) {
  const short = p => `${p.first} ${(p.last || "").charAt(0)}.`.trim();
  const count = {}; players.forEach(p => { const s = short(p); count[s] = (count[s] || 0) + 1; });
  const out = {}; players.forEach(p => { out[p.id] = count[short(p)] > 1 ? `${p.first} ${p.last}` : short(p); });
  return out;
}
