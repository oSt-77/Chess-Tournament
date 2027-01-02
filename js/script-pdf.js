// The emcee script on paper: a PDF made on the device (save, or share to your own email) and a print view.
import { esc, toast } from "./ui.js";
let lib = null;
const load = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/jspdf.js"; s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => { lib = null; no(new Error("Couldn't load the PDF maker. Are you online?")); }; document.head.append(s); }));
// the built-in PDF fonts only know Western letters: drop accents they can't draw instead of printing garbage
const safe = t => String(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2026/g, "...").replace(/[\u2013\u2014]/g, "-").replace(/[^\x00-\xff]/g, c => c.normalize("NFD").replace(/[^\x00-\xff]/g, ""));
// book: { title, sub, parts: [{ name, cards: [{ t, w, pts: [[bold, ...lines]] }] }] }
export async function makePdf(book) {
  const PDF = await load(), d = new PDF({ unit: "pt", format: "letter" }), W = 612, H = 792, M = 46; let y = M;
  const room = h => { if (y + h > H - M) { d.addPage(); y = M; } };
  const put = (txt, size, style, color, gap, indent = 0) => { d.setFont("helvetica", style); d.setFontSize(size); d.setTextColor(...color); const L = d.splitTextToSize(safe(txt), W - 2 * M - indent); for (const l of L) { room(size * 1.3); d.text(l, M + indent, y + size); y += size * 1.3; } y += gap; };
  put(book.title, 24, "bold", [20, 24, 28], 2); put(book.sub, 11, "normal", [95, 100, 105], 14);
  book.parts.forEach((p, i) => {
    if (i) { d.addPage(); y = M; }
    d.setFillColor(31, 77, 58); d.rect(M, y, W - 2 * M, 26, "F"); d.setFont("helvetica", "bold"); d.setFontSize(14); d.setTextColor(255, 255, 255); d.text(safe(p.name), M + 10, y + 18); y += 40;
    p.cards.forEach(c => {
      room(110); put(c.t, 17, "bold", [31, 77, 58], 0); put(c.w, 10.5, "italic", [95, 100, 105], 6);
      c.pts.forEach(([b, ...r]) => { room(36 + r.length * 30); put(b, 13.5, "bold", [20, 24, 28], 1); r.forEach(x => put(x, 12, "normal", [45, 50, 55], 1, 12)); y += 7; });
      y += 12;
    });
  });
  const n = d.getNumberOfPages(); for (let k = 1; k <= n; k++) { d.setPage(k); d.setFont("helvetica", "normal"); d.setFontSize(9); d.setTextColor(130, 135, 140); d.text(`${safe(book.title)}  |  ${k} of ${n}`, W / 2, H - 26, { align: "center" }); }
  return d.output("blob");
}
const fname = t => safe(t).replace(/[^\w -]+/g, "").trim() + ".pdf";
export async function savePdf(book) {
  const b = await makePdf(book), a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = fname(book.title); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast("PDF saved to your downloads");
}
// the phone's own share sheet: pick Gmail or Mail and send it to yourself
export async function sharePdf(book) {
  const f = new File([await makePdf(book)], fname(book.title), { type: "application/pdf" });
  if (!navigator.canShare || !navigator.canShare({ files: [f] })) { await savePdf(book); return toast("This browser can't share files, so the PDF was saved. Attach it to an email."); }
  try { await navigator.share({ files: [f], title: book.title }); } catch (e) { if (e.name !== "AbortError") { await savePdf(book); toast("Sharing didn't open, so the PDF was saved instead"); } }
}
export function printBook(book) {
  let p = document.getElementById("paper"); if (!p) { p = document.createElement("div"); p.id = "paper"; document.body.append(p); }
  p.innerHTML = `<h1>${esc(book.title)}</h1><p class="w">${esc(book.sub)}</p>` + book.parts.map(x => `<section><h2>${esc(x.name)}</h2>${x.cards.map(c => `<h3>${esc(c.t)}</h3><p class="w">${esc(c.w)}</p>${c.pts.map(([b, ...r]) => `<div class="pt"><b>${esc(b)}</b>${r.map(l => `<p>${esc(l)}</p>`).join("")}</div>`).join("")}`).join("")}</section>`).join("");
  document.body.classList.add("paper"); const off = () => document.body.classList.remove("paper"); addEventListener("afterprint", off, { once: true }); window.print(); 
}
