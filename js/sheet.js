// Player form that always stays above the keyboard: it fills exactly the part of the screen the keyboard leaves free.
import { $, esc } from "./ui.js";
let box = null, off = () => {};
const size = () => { if (!box) return; const v = window.visualViewport; box.style.top = (v ? v.offsetTop : 0) + "px"; box.style.height = (v ? v.height : innerHeight) + "px"; };
export function closeSheet() { if (!box) return; off(); box.remove(); box = null; document.body.classList.remove("sheeton"); }
// p: player values, o: { title, divs: [[value, name]], schools, save(values), remove() }
export function openSheet(p, o) {
  closeSheet(); box = document.createElement("div"); box.id = "psheet";
  const v = x => esc(x ?? ""), F = (k, l, x, a = "") => `<div><label for="ps_${k}">${l}</label><input id="ps_${k}" value="${v(x)}" autocomplete="off" ${a}></div>`;
  box.innerHTML = `<form><div class="psh"><button type="button" id="ps_x">Cancel</button><b>${esc(o.title)}</b><button class="main" type="submit">Save</button></div>
    <div class="psb"><div class="ps2">${F("first", "First name", p.first, 'autocapitalize="words" enterkeyhint="next"')}${F("last", "Last name", p.last, 'autocapitalize="words" enterkeyhint="next"')}
      ${F("grade", "Grade (K = 0)", p.grade, 'inputmode="numeric" enterkeyhint="next"')}${F("age", "Age", p.age, 'inputmode="numeric" enterkeyhint="next"')}</div>
      ${F("school", "School", p.school, 'list="ps_sch" autocapitalize="words" enterkeyhint="done"')}<datalist id="ps_sch">${(o.schools || []).map(x => `<option>${esc(x)}</option>`).join("")}</datalist>
      ${o.divs ? `<div><label for="ps_div">Division</label><select id="ps_div"><option value="">By ${esc(o.by)} (automatic)</option>${o.divs.map(([k, n]) => `<option value="${k}" ${String(p.div ?? "") === String(k) ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>` : ""}
      <p class="mute" id="ps_e" role="alert"></p>${o.remove ? `<button type="button" id="ps_rm">Remove from the list</button>` : ""}</div></form>`;
  document.body.appendChild(box); document.body.classList.add("sheeton"); size();
  const vv = window.visualViewport; if (vv) { vv.addEventListener("resize", size); vv.addEventListener("scroll", size); } addEventListener("resize", size);
  off = () => { if (vv) { vv.removeEventListener("resize", size); vv.removeEventListener("scroll", size); } removeEventListener("resize", size); };
  const g = k => $("#ps_" + k).value.trim(), nm = k => { const t = g(k); if (k === "grade" && /^k/i.test(t)) return 0; const n = parseInt(t); return isNaN(n) ? null : n; };
  $("#ps_x").onclick = closeSheet; if (o.remove) $("#ps_rm").onclick = () => o.remove();
  const ids = ["first", "last", "grade", "age", "school"];
  box.querySelector("form").onkeydown = e => { const i = ids.indexOf((e.target.id || "").slice(3)); if (e.key === "Enter" && i >= 0 && i < ids.length - 1) { e.preventDefault(); $("#ps_" + ids[i + 1]).focus(); } };
  box.querySelector("form").onsubmit = e => { e.preventDefault(); if (!g("first")) { $("#ps_e").textContent = "Type at least a first name."; return; }
    const r = { first: g("first"), last: g("last"), grade: nm("grade"), age: nm("age"), school: g("school") }; if (o.divs) r.div = $("#ps_div").value === "" ? null : +$("#ps_div").value; closeSheet(); o.save(r); };
  $("#ps_first").focus({ preventScroll: true });
}
