/* App-styled dropdowns. Every <select> on the page is kept (so all existing code that reads .value or listens for "change"
   still works) but hidden, and a matching button opens a bottom sheet in the app's own look instead of the phone's grey list.
   Works for selects added later too. Add data-native to a select to leave it as the browser's own. */
const CHEV = '<svg class="sel-c" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const btnOf = (s) => s.__selBtn;

function label(s) {
  const o = s.options[s.selectedIndex];
  return o ? o.textContent.trim() : "";
}
function sync(s) {
  const b = btnOf(s); if (!b) return;
  const o = s.options[s.selectedIndex], t = label(s), ph = !o || (o.value === "" && s.options.length > 1);
  b.querySelector(".sel-t").textContent = t || "Select"; b.classList.toggle("ph", ph); b.disabled = s.disabled;
}
function titleOf(s) {
  if (s.getAttribute("aria-label")) return s.getAttribute("aria-label");
  let p = s.previousElementSibling; while (p) { if (p.tagName === "LABEL") return p.textContent.trim(); p = p.previousElementSibling; }
  const par = s.parentElement && s.parentElement.querySelector("label"); return par ? par.textContent.trim() : "Choose";
}
let open = null;
function close() { if (!open) return; const o = open; open = null; o.el.classList.add("out"); document.removeEventListener("keydown", o.key); setTimeout(() => o.el.remove(), 180); if (o.btn) o.btn.focus({ preventScroll: true }); }
function openSheet(s) {
  close(); const opts = [...s.querySelectorAll("option, optgroup")], count = s.options.length;
  const row = (n) => n.tagName === "OPTGROUP" ? `<div class="ss-g">${esc(n.label)}</div>`
    : `<button type="button" class="ss-o${n.selected ? " on" : ""}${n.value === "" ? " ph" : ""}" data-i="${[...s.options].indexOf(n)}"${n.disabled ? " disabled" : ""}><span>${esc(n.textContent.trim())}</span>${TICK}</button>`;
  const el = document.createElement("div"); el.className = "ssheet";
  el.innerHTML = `<div class="ss-bg"></div><div class="ss-card" role="dialog" aria-modal="true" aria-label="${esc(titleOf(s))}"><div class="ss-grab"></div><div class="ss-h"><b>${esc(titleOf(s))}</b><button type="button" class="ss-x" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    ${count > 9 ? `<input class="ss-s" type="search" placeholder="Search" autocomplete="off">` : ""}<div class="ss-l">${opts.map(row).join("")}</div></div>`;
  document.body.appendChild(el);
  const key = (e) => { if (e.key === "Escape") close(); }; document.addEventListener("keydown", key); open = { el, key, btn: btnOf(s) };
  el.querySelector(".ss-bg").onclick = close; el.querySelector(".ss-x").onclick = close;
  el.querySelectorAll(".ss-o").forEach((b) => (b.onclick = () => { const i = +b.dataset.i; if (s.selectedIndex !== i) { s.selectedIndex = i; sync(s); s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); } close(); }));
  const q = el.querySelector(".ss-s"); if (q) q.oninput = () => { const v = q.value.trim().toLowerCase(); el.querySelectorAll(".ss-o").forEach((b) => b.classList.toggle("hide", !!v && !b.textContent.toLowerCase().includes(v))); el.querySelectorAll(".ss-g").forEach((g) => g.classList.toggle("hide", !!v)); };
  const on = el.querySelector(".ss-o.on"); if (on) setTimeout(() => on.scrollIntoView({ block: "center" }), 30);
}
function enhance(s) {
  if (s.__selBtn || s.hasAttribute("data-native") || s.multiple || s.size > 1) return;
  const b = document.createElement("button"); b.type = "button"; b.className = "sel " + s.className; b.setAttribute("style", s.getAttribute("style") || "");
  b.innerHTML = `<span class="sel-t"></span>${CHEV}`; const al = s.getAttribute("aria-label"); if (al) b.setAttribute("aria-label", al);
  if (s.id) b.dataset.for = s.id;
  s.__selBtn = b; s.classList.add("jsel"); s.tabIndex = -1; s.after(b); sync(s);
  b.onclick = () => openSheet(s);
  new MutationObserver(() => sync(s)).observe(s, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "selected"] });
  s.addEventListener("change", () => sync(s));
}
function scan(root) { (root.querySelectorAll ? root.querySelectorAll("select") : []).forEach(enhance); if (root.tagName === "SELECT") enhance(root); }
// code that sets select.value / selectedIndex directly does not fire "change": keep the button text in step anyway
["value", "selectedIndex"].forEach((p) => { const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, p); if (!d || !d.set) return;
  Object.defineProperty(HTMLSelectElement.prototype, p, { configurable: true, enumerable: d.enumerable, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); sync(this); } }); });
const start = () => { scan(document); new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && scan(n)))).observe(document.body, { childList: true, subtree: true }); };
if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
