// Speak instead of typing. Uses the browser's own speech-to-text, then tidies it: no um or ah, no repeated words, capitals, chess words and names fixed.
// The sound goes from the browser to its maker (Google, on most Android phones) to be turned into words, unless the browser can do it on the device.
import { toast, ask } from "./ui.js";
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let NAMES = [], cur = null;
export const setNames = L => { NAMES = [...new Set(L.filter(n => n && n.length > 2))]; };
const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; } else { if (++e > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } } return e + (a.length - i) + (b.length - j) <= 1; };
export function tidy(t, names = NAMES) {
  t = " " + String(t).replace(/[ \t]+/g, " ") + " ";
  t = t.replace(/[,.]?\s*\b(?:u+m+|u+h+|e+r+m*|a+h+|hm+|mm+|uh-huh)\b[,.…]*(?=\s|$)/gi, " ");
  t = t.replace(/\s+(new line|new paragraph|next line)\b[.,]?\s*/gi, "\n").replace(/\s+(comma|period|full stop|question mark|exclamation (?:mark|point))(?=[\s.,]|$)/gi, (m, w) => ({ comma: ",", period: ".", "full stop": ".", "question mark": "?" })[w.toLowerCase()] || "!");
  t = t.replace(/\b([\w']+)((?:[ ,]+\1\b)+)/gi, (m, w) => /^(that|had|very|really|no|bye)$/i.test(w) || /^\d+$/.test(w) ? m : w);
  const C = [[/\bcheck ?mates?\b/gi, m => /s$/i.test(m) ? "checkmates" : "checkmate"], [/\bstale ?mate\b/gi, "stalemate"], [/\b(?:on|en|in|um) ?pass(?:ant|ing|aunt|ent|ont)\b/gi, "en passant"], [/\bnight(s?)(?= (?:fork|to [a-h]\b|on [a-h][1-8]|takes|and bishop|moves?|pin))/gi, "knight$1"], [/\b(the|his|her|a|with|two|your|my|their) nights\b/gi, "$1 knights"], [/\bbishop and night\b/gi, "bishop and knight"], [/\brock(s?)(?= (?:and|to|end ?game|takes|on|lift|pawn))/gi, "rook$1"], [/\bqueen and rock\b/gi, "queen and rook"], [/\bpond(s?)\b/gi, "pawn$1"], [/\bcast?ling\b/gi, "castling"], [/\b([a-h]) ([1-8])\b/gi, (m, a, b) => a.toLowerCase() === "a" ? m : a.toLowerCase() + b], [/\bscholar'?s mate\b/gi, "scholar's mate"], [/\bi\b/g, "I"], [/\bi'(m|ll|ve|d)\b/g, "I'$1"]];
  C.forEach(([a, b]) => { t = t.replace(a, b); });
  if (names.length) t = t.replace(/\b[A-Za-z][a-z']{2,}\b/g, w => { const e = names.find(n => n.toLowerCase() === w.toLowerCase()); if (e) return /^(will|grant|mark|drew|chase|hope|grace|may|june|april|august|max|art|rose|ray|sky|jack|rich|king|bishop|rook|faith|joy|ivy|summer|autumn|dawn|miles|page|hunter|angel|reed|dean|gene|bill|rob|pat|sue|frank|christian|mason|cooper|carter|parker|chance|ace|case)$/i.test(w) ? w : e; if (/^[A-Z]/.test(w) && w.length > 4) { const c = names.filter(n => n.length > 4 && n[0] === w[0] && near(n.toLowerCase(), w.toLowerCase())); if (c.length === 1) return c[0]; } return w; });
  t = t.replace(/[ \t]+([,.?!])/g, "$1").replace(/([,.?!])(?:\s*[,.])+/g, "$1").replace(/(^|\n)\s*[,.]+\s*/g, "$1").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
  return t.replace(/(^|[.?!]\s+|\n)([a-z])/g, (m, a, b) => a + b.toUpperCase());
}
async function agree() { try { if (localStorage.getItem("cove_mic")) return true; } catch (e) {} const k = await ask("Your browser turns your voice into text. On most Android phones the sound goes to Google for that, so leave out anything you don't want online, like medical details. Your notes themselves stay on this device.", ["OK, use the mic", "Cancel"]); if (k) return false; try { localStorage.setItem("cove_mic", "1"); } catch (e) {} return true; }
const put = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
async function start(el, btn) {
  if (cur) { const same = cur.el === el; cur.stop(); if (same) return; } if (!(await agree())) return;
  const base = el.value.trim(), S = { el, done: "", live: true, r: null }; let fails = 0, lang = navigator.language && /^en/i.test(navigator.language) ? navigator.language : "en-US", local = false;
  try { if (SR.available && await SR.available({ langs: [lang], processLocally: true }) === "available") local = true; } catch (e) {}
  const full = x => tidy([base, (S.done + " " + x).trim()].filter(Boolean).join(base && !/[.?!\n]$/.test(base) ? ". " : " ")), off = () => { btn.textContent = "🎤 Speak"; btn.classList.remove("rec"); };
  S.stop = () => { S.live = false; cur = null; try { S.r.stop(); } catch (e) {} off(); };
  const go = () => { const r = S.r = new SR(); r.lang = lang; r.interimResults = true; r.continuous = false; if (local) try { r.processLocally = true; } catch (e) {} let fin = "";
    r.onresult = e => { let a = "", b = ""; for (const x of e.results) (x.isFinal ? a += x[0].transcript + " " : b += x[0].transcript + " "); fin = a.trim(); fails = 0; if (el.isConnected) put(el, full((fin + " " + b).trim())); };
    r.onerror = e => { if (e.error === "no-speech") { fails++; return; } if (e.error === "aborted") return; const m = { "not-allowed": "The mic is blocked. Allow it in your browser's site settings.", "service-not-allowed": "This browser doesn't allow speech to text. Use the mic on your keyboard.", network: "Speech to text needs internet here. Use the mic on your keyboard instead.", "audio-capture": "No microphone found." }[e.error] || "Speech to text stopped."; toast(m); S.stop(); };
    r.onend = () => { if (fin) S.done = (S.done + " " + fin.replace(/([^.?!,])$/, "$1.")).trim(); if (el.isConnected && S.done) put(el, full("")); if (S.live && el.isConnected && fails < 4) setTimeout(() => { if (S.live) try { go(); } catch (x) { S.stop(); } }, 120); else if (S.live) S.stop(); }; r.start(); };
  cur = S; btn.textContent = "■ Stop"; btn.classList.add("rec"); try { go(); } catch (e) { toast("Speech to text couldn't start"); S.stop(); }
}
// adds the two buttons under a text box
export function attach(el) {
  if (el.dataset.mic) return; el.dataset.mic = 1; const d = document.createElement("div"); d.className = "microw";
  if (SR) { const b = document.createElement("button"); b.type = "button"; b.textContent = "🎤 Speak"; b.onclick = e => { e.preventDefault(); start(el, b); }; d.append(b); }
  const c = document.createElement("button"); c.type = "button"; c.textContent = "Clean up"; c.title = "Removes um and ah, fixes capitals, names and chess words"; c.onclick = e => { e.preventDefault(); const was = el.value, now = tidy(was); if (now === was.trim()) return toast("Already clean"); put(el, now); toast("Cleaned up", () => put(el, was)); }; d.append(c); el.after(d);
}
export function watch(root, q) { const f = () => root.querySelectorAll(q).forEach(attach); new MutationObserver(f).observe(root, { childList: true, subtree: true }); f(); }
