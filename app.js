import "./select.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager, collection, getDocs, getDoc, doc, query, where, documentId } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig, APP_NAME, API_URL } from "./firebase-config.js";
import { rich, dirAttr, isMathSubject } from "./richtext.js";
import { streakLive } from "./engage.js";
import { emojify } from "./emoji.js";
export { emojify };
export { isMathSubject, mathify, rich, plain, dirOf, dirAttr, norm, decodeText, parseCSV, subjKey, sameSubject, canonSubject } from "./richtext.js";

export const configured = !String(firebaseConfig.apiKey).startsWith("PASTE");
// The admin page sets window.__APP so it gets its OWN login session, separate from the student app.
const NAME = window.__APP || "[DEFAULT]";
const app = initializeApp(configured ? firebaseConfig : { apiKey: "x", projectId: "x", appId: "x" }, NAME);
export const auth = getAuth(app);
let _db; try { _db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); } catch (e) { _db = getFirestore(app); }
export const db = _db;
export { APP_NAME, API_URL };

export const TRACKS = {
  science:    { label: "Science",    icon: "flask", note: "Physics, Chemistry, Biology and more" },
  arts:       { label: "Arts",       icon: "book",  note: "Literature, Government, CRK/IRK and more" },
  commercial: { label: "Commercial", icon: "trend", note: "Economics, Accounting, Commerce and more" }
};

/* ---- one alert style for the whole app: toast, confirmBox, alertBox ---- */
/* Turns any technical error (Firebase, the server, the AI helper, the browser) into a short sentence a student understands.
   Plain sentences that are already friendly pass through unchanged. The real error still goes to the console for you. */
export function friendly(x) {
  const raw = String((x && x.message) || x || ""), m = String((x && x.code) || "") + " " + raw;
  if (/permission|PERMISSION_DENIED|insufficient/i.test(m)) return "You don't have access to this right now. Sign out, sign in again and retry. If it keeps happening, tell your teacher or contact support.";
  if (/unauthenticated|requires-recent-login|token-expired|user-token|user-disabled/i.test(m)) return "Your session has ended. Please sign in again.";
  if (/network|failed to fetch|load failed|offline|unavailable|timed? ?out|deadline|ECONN|reach the server|ERR_|aborted/i.test(m)) return "We can't connect right now. Check your internet and try again.";
  if (/quota|exhausted|too-many|rate.?limit|429/i.test(m)) return "Too many requests at the moment. Please wait a minute and try again.";
  if (/gemini|openrouter|\bllm\b|\bAI (error|service|is not|did not|returned|gave)|The AI /i.test(m)) return "The AI helper isn't available right now. Please try again in a moment.";
  if (/firebase|firestore|vercel|cloudinary|\bgoogleapis|api[_ -]?key|\benv\b|deploy|failed-precondition|invalid-argument|internal|undefined|TypeError|ReferenceError|SyntaxError|is not a function|cannot read|unexpected token|\bJSON\b|\(auth\/|FirebaseError|\.rules|requires an index|status \d{3}/i.test(m)) return "Something went wrong on our side. Please try again in a moment.";
  return raw || "Something went wrong. Please try again.";
}
window.friendly = friendly;
addEventListener("offline", () => toast("You are offline. Some things may not load until you are back online.", "info"));
addEventListener("online", () => toast("You are back online", "info"));
export function toast(msg, kind) {
  const k = kind === true ? "error" : kind === false || kind == null ? "success" : kind;
  if (k === "error") msg = friendly(msg);
  let host = document.getElementById("toasts");
  if (!host) { host = document.createElement("div"); host.id = "toasts"; host.setAttribute("aria-live", "polite"); document.body.appendChild(host); }
  while (host.children.length >= 3) host.firstChild.remove();
  const t = document.createElement("div"); t.className = "toast " + k; t.setAttribute("role", k === "error" ? "alert" : "status");
  t.innerHTML = `<span class="ti">${ic(k === "error" ? "warn" : k === "info" ? "info" : "checkc")}</span><span class="tm">${esc(msg)}</span>`;
  const kill = () => { t.classList.add("out"); setTimeout(() => t.remove(), 220); };
  t.onclick = kill; host.appendChild(t); setTimeout(kill, k === "error" ? 4800 : 3200);
}
function dialog({ title, message, confirmText = "OK", cancelText = "Cancel", danger = false, single = false, icon }) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement; let result = false;
    const el = document.createElement("div"); el.className = "dlg"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-modal", "true");
    el.innerHTML = `<div class="dlg-card"><div class="dlg-ic ${danger ? "danger" : ""}">${ic(icon || (danger ? "warn" : single ? "info" : "help"))}</div>
      <h3>${esc(title || "")}</h3>${message ? `<p>${esc(message)}</p>` : ""}
      <div class="dlg-btns">${single ? "" : `<button class="btn ghost" data-c>${esc(cancelText)}</button>`}<button class="btn ${danger ? "red" : ""}" data-ok>${esc(confirmText)}</button></div></div>`;
    document.body.appendChild(el);
    const ok = el.querySelector("[data-ok]"), cancel = el.querySelector("[data-c]");
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); closeLayer(); }
      if (e.key === "Tab") { const f = [...el.querySelectorAll("button")], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } };
    document.addEventListener("keydown", onKey);
    pushLayer(() => { document.removeEventListener("keydown", onKey); el.classList.add("out"); setTimeout(() => el.remove(), 200); if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) {} resolve(result); });
    ok.onclick = () => { result = true; closeLayer(); }; if (cancel) cancel.onclick = () => closeLayer();
    el.onclick = (e) => { if (e.target === el) closeLayer(); };
    (danger && cancel ? cancel : ok).focus();
  });
}
export const confirmBox = (o) => dialog(o);
export const alertBox = (o) => dialog({ ...o, single: true });
export const SPINNER = '<svg class="spin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="42 60" stroke-linecap="round"/></svg>';
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Calls one of the email endpoints on Vercel as the signed-in user. Returns { ok, status, ...json }.
export async function callApi(path, user, body) {
  try {
    const token = await user.getIdToken();
    const r = await fetch(API_URL + path, { method: "POST", keepalive: true, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    const j = await r.json().catch(() => ({}));
    return { ...j, ok: r.ok && j.ok !== false, status: r.status };
  } catch (e) { return { ok: false, status: 0, message: "We could not reach the server. Check your internet and try again." }; }
}
// Calls an endpoint that needs no login (used before the account exists).
export async function postPublic(path, body) {
  try {
    const r = await fetch(API_URL + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    const j = await r.json().catch(() => ({}));
    return { ...j, ok: r.ok && j.ok !== false, status: r.status };
  } catch (e) { return { ok: false, status: 0, message: "Could not reach the server (" + API_URL.replace(/^https?:\/\//, "") + "). Check your connection, or sign in with Google instead." }; }
}
// Asks the server to email a welcome message. Resolves true only when the server really sent it.
export async function sendWelcome(user) {
  const r = await callApi("/api/welcome", user);
  if (!r.ok) console.warn("welcome email failed:", r.status, r.message || "");
  return r.ok;
}

/* ---------- shared UI + data helpers ---------- */
const svg = (p) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const P = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  exam: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3"/>',
  chat: '<path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 19a1.5 1.5 0 0 0 1.3 2.2h12.4a1.5 1.5 0 0 0 1.3-2.2L14 9V3M7.5 15h9"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  checkc: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  megaphone: '<path d="M3 11v3a1 1 0 0 0 1 1h2l8 4V6L6 10H4a1 1 0 0 0-1 1zM18 9a4 4 0 0 1 0 6"/>',
  school: '<path d="M3 21h18M5 21V9l7-5 7 5v12M10 21v-5h4v5M12 10h.01"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.2 1 2 2 2 0-3-.5-5 1-8z"/>',
  gradcap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5M22 9v6"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-1.5 1.5-2 3-2s2.5.5 3 2M15 10h3M15 14h3"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.1A9.7 9.7 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.1 3.9M6.6 6.6C3.6 8.6 2 12 2 12s4 7 10 7c1.7 0 3.2-.4 4.5-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  whatsapp: '<path d="M3 21l1.6-4.8A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 8.5c0 3.5 3 6.500 6.500 6.500l1-1.500-2-1-1 .8c-1-.4-1.900-1.300-2.300-2.300l.8-1-1-2z"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  sparkles: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3v3a5 5 0 0 0 2 4l1 2-1 2a5 5 0 0 0-2 4v3M17 3v3a5 5 0 0 1-2 4l-1 2 1 2a5 5 0 0 1 2 4v3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  sparkle: '<path d="M12 3l2 6 6 3-6 3-2 6-2-6-6-3 6-3z"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M9 3l-2 6 5 12 5-12-2-6"/>',
  rocket: '<path d="M14 4c3-1 5-1 6-1 0 1 0 3-1 6l-6 6-5-5z"/><path d="M9 11c-2 .5-3.500 2-4 4.500 2.500-.500 4-1.500 4.500-2.500M13 15c-.5 2-2 3.500-4.500 4 .5-2.500 1.500-4 2.500-4.500"/><circle cx="15" cy="9" r="1.4"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  columns: '<path d="M3 21h18M5 21V10M10 21V10M14 21V10M19 21V10M3 10l9-6 9 6z"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="M8.500 14L7 22l5-3 5 3-1.500-8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  warn: '<path d="M12 3.500l10 17.500H2z"/><path d="M12 10v5M12 18h.01"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
  reply: '<path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.500 6.500l4 4"/>',
  chev: '<path d="M6 9l6 6 6-6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-9 9"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  sheet: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5M3 17.500l9 5 9-5"/>',
  plus2: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M7.5 8a2.5 2.5 0 1 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.500 2.500 0 1 1 0 5"/>',
  zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  flag: '<path d="M5 21V4M5 4h12l-2.500 4 2.500 4H5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  signal: '<path d="M4 20h.01M9 20v-5M14 20v-10M19 20V4"/>'
};
/* ---- back button: overlays (modal, sidebar) close first, then pages step back through history ---- */
const layers = []; let dropped = false;
export function pushLayer(close) { layers.push(close); history.pushState({ ...(history.state || {}), layer: 1 }, "", location.href); }
export function closeLayer() { if (layers.length) history.back(); }
export function dropLayer() { if (!layers.length) return false; layers.pop()(); dropped = true; return true; }
export function consumeDrop() { const d = dropped; dropped = false; return d; }
window.addEventListener("popstate", (e) => { if (layers.length) { layers.pop()(); e.stopImmediatePropagation(); } });
export function openModal() { const m = document.getElementById("modal"), b = document.getElementById("mbox"); m.classList.remove("hide"); pushLayer(() => m.classList.add("hide"));
  const x = document.getElementById("mx"); if (x) x.onclick = () => closeLayer(); m.onclick = (e) => { if (e.target === m) closeLayer(); }; hydrate(b); }
export function hideSplash() { if (window.__ghostOff) window.__ghostOff(); const s = document.getElementById("splash"); if (!s) return; s.classList.add("off"); setTimeout(() => s.remove(), 160); }
export const ICON = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, svg(v)]));
export const ic = (n, cls) => (ICON[n] || "").replace('class="i"', 'class="i' + (cls ? " " + cls : "") + '"');
export const LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="var(--btn)"/><path d="M24 12l14 7-14 7-14-7z" fill="#fff"/><path d="M17 24v6c0 2 3.500 4 7 4s7-2 7-4v-6" fill="none" stroke="#fff" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 19v9" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/></svg>';
export const GOOGLE = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45.100 24.500c0-1.600-.1-3.100-.4-4.500H24v8.500h11.800c-.5 2.700-2.100 5-4.400 6.500v5.400h7.100c4.200-3.800 6.600-9.500 6.600-15.900z"/><path fill="#34A853" d="M24 46c5.900 0 10.900-2 14.500-5.300l-7.100-5.400c-2 1.300-4.500 2.100-7.400 2.100-5.700 0-10.500-3.800-12.200-9H4.500v5.600C8.100 41.400 15.500 46 24 46z"/><path fill="#FBBC05" d="M11.800 28.400c-.4-1.300-.7-2.700-.7-4.400s.3-3 .7-4.400v-5.600H4.500C3 17 2.200 20.400 2.200 24s.8 7 2.300 10l7.300-5.600z"/><path fill="#EA4335" d="M24 10.600c3.200 0 6.100 1.100 8.400 3.300l6.300-6.300C34.900 4.100 29.900 2 24 2 15.500 2 8.100 6.600 4.500 14l7.300 5.600c1.700-5.200 6.500-9 12.200-9z"/></svg>';

/* ---- badges: flat SVG medals, no emoji ---- */
const BADGE_DEF = { streak3: ["flame", "#4f9bf2"], streak7: ["bolt", "#2f6bed"], streak14: ["sparkle", "#5b5fe0"], streak30: ["moon", "#8a5be0"], streak60: ["gem", "#0f9aa8"], streak100: ["rocket", "#14a06c"],
  streak180: ["shield", "#d9971a"], streak365: ["crown", "#e5742a"], streak500: ["columns", "#d9485f"], streak730: ["award", "#b07a12"],
  first_exam: ["target", "#2f6bed"], veteran: ["award", "#5b5fe0"], score70: ["star", "#0f9aa8"], score90: ["star", "#d9971a"], perfect: ["checkc", "#14a06c"],
  daily_hero: ["target", "#e5742a"], weekly_warrior: ["shield", "#5b5fe0"], level5: ["bolt", "#14a06c"], level10: ["crown", "#d9971a"], comp_winner: ["trophy", "#d9971a"] };
export function badgeSVG(key, cls = "") {
  const d = BADGE_DEF[key] || ["star", "#2f6bed"], num = key.startsWith("streak") ? key.slice(6) : "", p = P[d[0]];
  const glyph = num ? `<g transform="translate(20 13)" fill="${d[0] === "bolt" || d[0] === "sparkle" || d[0] === "crown" ? "var(--bc)" : "none"}" fill-opacity=".25" stroke="var(--bc)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</g><text x="32" y="53" text-anchor="middle" font-family="DM Sans,sans-serif" font-weight="800" font-size="${num.length > 2 ? 10 : 12}" fill="var(--bc)">${num}</text>`
    : `<g transform="translate(17 19) scale(1.2)" fill="${d[0] === "star" ? "var(--bc)" : "none"}" fill-opacity=".25" stroke="var(--bc)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</g>`;
  return `<svg class="bs ${cls}" viewBox="0 0 64 72" style="--bc:${d[1]}" role="img"><path d="M32 2l27 15.500v33L32 70 5 50.500v-33z" fill="var(--bc)"/><path d="M32 8.500l21.500 12.300v28L32 63.500 10.500 48.800v-28z" fill="var(--surface)"/><path d="M32 8.500l21.500 12.300v28L32 63.500 10.500 48.800v-28z" fill="var(--bc)" fill-opacity=".1"/>${glyph}</svg>`;
}
export function rankSVG(i) {
  const c = ["#d9a21a", "#8d9bb3", "#c47a3a"][i]; if (!c) return String(i + 1);
  return `<svg viewBox="0 0 32 32" role="img" aria-label="Rank ${i + 1}"><circle cx="16" cy="16" r="14" fill="${c}"/><circle cx="16" cy="16" r="10.500" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.500"/><text x="16" y="21" text-anchor="middle" font-family="DM Sans,sans-serif" font-weight="800" font-size="13" fill="#fff">${i + 1}</text></svg>`;
}
export const STREAK_TIERS = [[3, "flame", "3 days", "streak3"], [7, "bolt", "1 week", "streak7"], [14, "sparkle", "2 weeks", "streak14"], [30, "moon", "1 month", "streak30"], [60, "gem", "2 months", "streak60"],
  [100, "rocket", "100 days", "streak100"], [180, "shield", "6 months", "streak180"], [365, "crown", "1 year", "streak365"], [500, "columns", "500 days", "streak500"], [730, "award", "2 years", "streak730"]];
export const ACH_BADGES = { first_exam: ["target", "First exam"], veteran: ["award", "10 exams"], score70: ["star", "Scored 70%+"], score90: ["star", "Scored 90%+"], perfect: ["checkc", "Perfect score"], daily_hero: ["target", "Daily hero"], weekly_warrior: ["shield", "Weekly warrior"], level5: ["bolt", "Level 5"], level10: ["crown", "Level 10"], comp_winner: ["trophy", "Competition winner"] };
export const BADGES = { ...ACH_BADGES, ...Object.fromEntries(STREAK_TIERS.map((t) => [t[3], [t[1], t[2] + " streak"]])) };

/* ---- theme + static icon hydration ---- */
const T = () => window.JPTheme;
function paintTheme() {
  const eff = T() ? T().eff() : "light", mode = T() ? T().get() : "system";
  document.querySelectorAll("[data-theme-toggle]").forEach((b) => (b.innerHTML = ic(eff === "dark" ? "sun" : "moon")));
  document.querySelectorAll("[data-theme-seg] button").forEach((b) => b.classList.toggle("on", b.dataset.m === mode));
}
export function hydrate(root = document) {
  root.querySelectorAll("[data-i]").forEach((e) => { e.innerHTML = ic(e.dataset.i); });
  root.querySelectorAll("[data-logo]").forEach((e) => { e.innerHTML = LOGO; });
  root.querySelectorAll("[data-theme-toggle]").forEach((b) => { if (b.dataset.b) return; b.dataset.b = 1; b.setAttribute("aria-label", "Toggle dark mode"); b.onclick = () => T() && T().toggle(); });
  root.querySelectorAll("[data-theme-seg]").forEach((s) => { if (s.dataset.b) return; s.dataset.b = 1;
    s.innerHTML = [["light", "sun", "Light"], ["dark", "moon", "Dark"], ["system", "monitor", "System"]].map(([m, i, l]) => `<button data-m="${m}">${ic(i)}<span>${l}</span></button>`).join("");
    s.querySelectorAll("button").forEach((b) => (b.onclick = () => T() && T().set(b.dataset.m))); });
  root.querySelectorAll("[data-eye]").forEach((b) => { if (b.dataset.b) return; b.dataset.b = 1; b.innerHTML = ic("eye");
    b.onclick = () => { const i = document.getElementById(b.dataset.eye), show = i.type === "password"; i.type = show ? "text" : "password"; b.innerHTML = ic(show ? "eyeoff" : "eye"); }; });
  paintTheme();
}
document.addEventListener("jp-theme", paintTheme);
hydrate();
export function appearanceHTML() { return '<div class="panel"><div class="panel-h"><h3>' + ic("sun") + 'Appearance</h3></div><p style="font-size:.84rem;margin-bottom:12px">Choose how PrepHub looks on this device. System follows your phone setting.</p><div class="seg" data-theme-seg></div></div>'; }
export function earnBadges(have, { totalExams, pct, streak, level = 0, allDaily = false, weekly = false }) {
  const s = new Set(have); s.add("first_exam"); if (totalExams >= 10) s.add("veteran"); if (pct >= 70) s.add("score70"); if (pct >= 90) s.add("score90"); if (pct === 100) s.add("perfect");
  if (allDaily) s.add("daily_hero"); if (weekly) s.add("weekly_warrior"); if (level >= 5) s.add("level5"); if (level >= 10) s.add("level10");
  STREAK_TIERS.forEach((t) => { if (streak >= t[0]) s.add(t[3]); }); return s;
}
export const dayKey = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
export function weekStartKey() { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayKey(d); }
export const firstName = (u) => String((u && u.name) || "").trim().split(/\s+/)[0] || (u && u.username) || "there";
export const shownName = (u) => String((u && u.name) || "").trim() || (u && u.username ? "@" + u.username : "Student");
export const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase() || "?";
export const fmtDate = (ts) => (ts && ts.toDate ? ts.toDate().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
// Profile pictures: Google photo links need no-referrer to load, a failed load is retried once, and your own picture is
// shown even in low-data mode (only other people's pictures are hidden there).
window.__avErr = (el) => {
  const o = el.dataset.o;
  if (o && el.getAttribute("src") !== o) { el.src = o; return; }   // the small version is not available: try the original picture
  if (!el.dataset.t) { el.dataset.t = "1"; setTimeout(() => { try { el.src = el.getAttribute("src"); } catch (e) {} }, 1200); return; }
  const s = document.createElement("span"); s.className = el.className; s.textContent = el.dataset.i || "?"; if (el.dataset.pu) s.dataset.pu = el.dataset.pu; el.replaceWith(s);
};
/* Other students' pictures. The public profile (profiles/{uid}) always has the newest picture, but ranks, chat and the like carry a copy made when the
   row was written, which can be old or empty. So every picture of another student is checked against the profile (one batched read per 30 students,
   kept on the phone for 6 hours) and fixed on screen as soon as the real one arrives. Pictures are shown at the size they are needed (smaller, faster). */
const PHK = "jp_ph", PH_TTL = 6 * 36e5, PH = new Map(), PH_MISS = new Set(); let phQ = new Set(), phT = 0, phS = 0;
try { const o = JSON.parse(localStorage.getItem(PHK) || "{}"); Object.keys(o).forEach((k) => PH.set(k, { u: o[k][0], t: o[k][1] })); } catch (e) {}
const thumb = (u, cls) => { u = String(u || ""); if (u.indexOf("res.cloudinary.com") < 0 || u.indexOf("/image/upload/") < 0 || /\/upload\/[a-z]{1,3}_/.test(u)) return u;
  const w = /\bxl\b|pf-img|pf-i\b/.test(cls || "") ? 320 : document.documentElement.classList.contains("low") ? 96 : 160;   // Low-data mode: pictures still show, just smaller
  return u.replace("/image/upload/", "/image/upload/w_" + w + ",h_" + w + ",c_fill,g_face,f_auto,q_auto/"); };
const imgHTML = (url, ini, cls, pu) => `<img class="${cls}" src="${esc(thumb(url, cls))}" data-o="${esc(url)}" alt="" data-i="${ini}"${pu ? ` data-pu="${esc(pu)}"` : ""} referrerpolicy="no-referrer" decoding="async" onerror="window.__avErr(this)">`;
function phPaint(uid) {
  const x = PH.get(uid); if (!x || !x.u) return;   // a profile with no picture never blanks one we already have
  document.querySelectorAll('[data-pu="' + String(uid).replace(/["\\]/g, "") + '"]').forEach((el) => {
    const now = el.tagName === "IMG" ? el.dataset.o || "" : ""; if ((x.u || "") === now) return;
    if (el.tagName === "IMG") { delete el.dataset.t; el.dataset.o = x.u; el.src = thumb(x.u, el.className); return; }
    const t = document.createElement("template"); t.innerHTML = imgHTML(x.u, esc(el.textContent), el.className, uid); el.replaceWith(t.content.firstChild);
  });
}
function phQueue(uid) { if (!uid || PH_MISS.has(uid) || phQ.has(uid)) return; const x = PH.get(uid); if (x && Date.now() - x.t < PH_TTL) return; phQ.add(uid); clearTimeout(phT); phT = setTimeout(phRun, 60); }
async function phRun() {
  const ids = [...phQ]; phQ = new Set();
  for (let i = 0; i < ids.length; i += 30) { const part = ids.slice(i, i + 30);
    try { const s = await getDocs(query(collection(db, "profiles"), where(documentId(), "in", part))), got = new Set();
      s.docs.forEach((d) => { got.add(d.id); PH.set(d.id, { u: d.data().photoURL || "", t: Date.now() }); phPaint(d.id); });
      part.forEach((id) => { if (!got.has(id)) PH_MISS.add(id); });
    } catch (e) {} }
  clearTimeout(phS); phS = setTimeout(() => { try { const o = {}; [...PH.entries()].slice(-400).forEach(([k, v]) => (o[k] = [v.u, v.t])); localStorage.setItem(PHK, JSON.stringify(o)); } catch (e) {} }, 300);
}
export const avatar = (url, name, cls = "av", own = false, uid = "") => {
  const ini = esc(initials(name)), other = !!uid && !own;
  if (other) { const x = PH.get(uid); if (x && x.u) url = x.u; phQueue(uid); }
  return url ? imgHTML(url, ini, cls, other ? uid : "") : `<span class="${cls}"${other ? ` data-pu="${esc(uid)}"` : ""}>${ini}</span>`; };

export function buildNav(el, items, onPick) {
  el.innerHTML = items.map((i) => i.label ? `<div class="nav-label">${i.label}</div>` : `<div class="nav-item" data-k="${i.k}">${ICON[i.icon]}<span>${i.t}</span></div>`).join("");
  el.querySelectorAll(".nav-item").forEach((n) => (n.onclick = () => onPick(n.dataset.k)));
}
export function markActive(el, k) { el.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.k === k)); }
export function wireSidebar() {
  const sb = document.getElementById("sb"), ov = document.getElementById("ov");
  const hide = () => { sb.classList.remove("open"); ov.classList.remove("show"); };
  document.getElementById("hb").onclick = () => { sb.classList.add("open"); ov.classList.add("show"); pushLayer(hide); };
  ov.onclick = () => closeLayer();
  return () => { if (sb.classList.contains("open")) dropLayer(); };
}

// Leaderboard: scope "day" (today) or "week" (Monday to now). Points = sum of your BEST score per exam per day.
export async function getBoard(scope, f) {
  f = typeof f === "string" ? { track: f } : f || {};
  const q = scope === "day" ? query(collection(db, "leaderboard"), where("day", "==", dayKey())) : query(collection(db, "leaderboard"), where("day", ">=", weekStartKey()));
  const s = await getDocs(q), m = new Map();
  s.docs.forEach((d) => { const x = d.data(); const e = m.get(x.uid) || { uid: x.uid, name: x.name, photoURL: x.photoURL, track: x.track, classId: x.classId, className: x.className, points: 0, exams: 0 };
    e.points += x.points || 0; e.exams += x.exams || 0; e.name = x.name || e.name; e.photoURL = x.photoURL || e.photoURL; e.track = x.track || e.track; m.set(x.uid, e); });
  let arr = [...m.values()]; if (f.track) arr = arr.filter((e) => e.track === f.track); if (f.classId) arr = arr.filter((e) => e.classId === f.classId);
  return arr.sort((a, b) => b.points - a.points || b.exams - a.exams || String(a.name).localeCompare(String(b.name)));
}
export function boardHTML(list, myUid, max = 20) {
  if (!list.length) return '<p class="empty">No scores yet.</p>';
    return list.slice(0, max).map((e, i) => `<div class="lb ${e.uid === myUid ? "me" : ""}" data-uid="${esc(e.uid)}" data-name="${esc(e.name || "")}" data-photo="${esc(e.photoURL || "")}"><div class="rk">${rankSVG(e._r != null ? e._r : i)}</div>${avatar(e.photoURL, e.name, "av", false, e.uid)}
    <div class="grow"><b>${esc(e.name || "Student")}${e.uid === myUid ? " (you)" : ""}</b><br><small style="color:var(--muted)">${esc(e.className || (TRACKS[e.track] ? TRACKS[e.track].label : ""))} · ${e.exams} exam${e.exams === 1 ? "" : "s"}</small></div><div class="pt">${e.points}</div></div>`).join("");
}

// A streak only counts while you practised today or yesterday.
// A streak only counts while you practised today or yesterday (or missed one day and had a streak shield).
export function liveStreak(me) { return streakLive(me, dayKey()); }
export const nextTier = (n) => STREAK_TIERS.find((t) => t[0] > n);
export const skel = (n = 3) => Array.from({ length: n }, () => '<div class="sk"></div>').join("");
export const DEFAULT_SUBJECTS = { all: ["English Language"], science: ["Mathematics", "Physics", "Chemistry", "Biology", "Agricultural Science"], arts: ["Literature in English", "Government", "CRK", "IRK", "History", "Economics", "Yoruba", "Hausa", "Igbo", "Arabic", "French", "Fine Art", "Music"], commercial: ["Mathematics", "Economics", "Accounting", "Commerce", "Government"] };
export async function loadSubjects() {
  try { const s = await getDoc(doc(db, "settings", "subjects")); if (s.exists()) { const d = s.data(), o = {}; Object.keys(DEFAULT_SUBJECTS).forEach((k) => (o[k] = Array.isArray(d[k]) ? d[k] : DEFAULT_SUBJECTS[k])); return o; } } catch (e) {}
  return JSON.parse(JSON.stringify(DEFAULT_SUBJECTS));
}
export const subjectsFor = (all, track) => [...new Set([...(all.all || []), ...(all[track] || [])])];
export async function loadClasses() { try { return (await getDocs(collection(db, "classes"))).docs.map((d) => ({ id: d.id, ...d.data() })); } catch (e) { return []; } }

// Square-crop and shrink a picture before upload so it is fast on slow data.
export function shrinkImage(file, size = 480) {
  return new Promise((res, rej) => { const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(img.width, img.height), c = document.createElement("canvas"); c.width = c.height = size;
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size); URL.revokeObjectURL(url); c.toBlob((b) => (b ? res(b) : rej(new Error("Could not read picture"))), "image/jpeg", 0.85); };
    img.onerror = () => rej(new Error("Could not read picture")); img.src = url; });
}

/* ---- install app (student pages) ---- */
let deferred = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; document.dispatchEvent(new Event("jp-install")); });
window.addEventListener("appinstalled", () => { deferred = null; document.documentElement.classList.add("app"); document.dispatchEvent(new Event("jp-install")); });
const isApp = () => document.documentElement.classList.contains("app");
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const canInstall = () => !isApp() && (!!deferred || isIOS());
export async function runInstall() { if (!deferred) return false; deferred.prompt(); const r = await deferred.userChoice.catch(() => ({})); deferred = null; document.dispatchEvent(new Event("jp-install")); return r.outcome === "accepted"; }
export function installCardHTML() {
  if (isApp()) return `<div class="panel"><div class="srow" style="cursor:default"><span class="ic">${ic("checkc")}</span><div class="grow"><b>App installed</b></div></div></div>`;
  const body = deferred ? `<button class="btn full" data-install>${ic("download")}Install app</button>`
    : isIOS() ? `<p style="font-size:.84rem">Tap <b>Share</b>, then <b>Add to Home Screen</b>.</p>`
    : `<p style="font-size:.84rem">Browser menu, then <b>Install app</b>.</p>`;
  return `<div class="panel"><div class="panel-h"><h3>${ic("download")}Install PrepHub</h3></div>${body}</div>`;
}
export function bindInstall(root = document) { root.querySelectorAll("[data-install]").forEach((b) => { b.onclick = async () => { await runInstall(); }; }); }


/* ---- join the WhatsApp channel: banner on Home until it is tapped once (even if WhatsApp fails to open), card in Settings always ---- */
export const WA_URL = "https://whatsapp.com/channel/0029VbEUVsy3gvWUazajQx0L";
export const waSeen = () => { try { return !!localStorage.getItem("jp_wa"); } catch (e) { return false; } };
export const waBannerHTML = () => waSeen() ? "" : `<div class="inst" id="waBan">${ic("whatsapp")}<b>Join our WhatsApp channel</b><a class="btn sm" data-wa href="${WA_URL}" target="_blank" rel="noopener noreferrer">Join</a></div>`;
export const waCardHTML = () => `<div class="panel"><div class="panel-h"><h3>${ic("whatsapp")}WhatsApp channel</h3></div><p style="font-size:.84rem;margin-bottom:12px">News, exam dates and study tips from PrepHub.</p><a class="btn full" data-wa href="${WA_URL}" target="_blank" rel="noopener noreferrer">${ic("whatsapp")}${waSeen() ? "Open WhatsApp channel" : "Join WhatsApp channel"}</a></div>`;
document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("[data-wa]"); if (!a) return;
  try { localStorage.setItem("jp_wa", "1"); } catch (x) {}
  const b = document.getElementById("waBan"); if (b) b.remove(); }, true);

export async function askSignOut(doIt) { if (await confirmBox({ title: "Sign out?", confirmText: "Sign out", icon: "logout" })) doIt(); }

/* ---- collapsible panels: fold(id, title, bodyHTML, {icon, sub, open, badge}); clicks are handled for the whole page ---- */
export function fold(title, body, o = {}) {
  return `<div class="fold${o.open ? " open" : ""}"><button type="button" class="fold-h" aria-expanded="${!!o.open}">${o.icon ? `<span class="fi">${ic(o.icon)}</span>` : ""}<span class="grow"><b>${title}</b>${o.sub ? `<small>${o.sub}</small>` : ""}</span>${o.badge != null && o.badge !== "" ? `<span class="tag gray">${o.badge}</span>` : ""}<span class="chev">${ic("chev")}</span></button><div class="fold-b"><div><div class="fold-in">${body}</div></div></div></div>`;
}
document.addEventListener("click", (e) => { const h = e.target.closest && e.target.closest(".fold-h"); if (!h) return; const f = h.parentElement; f.classList.toggle("open"); h.setAttribute("aria-expanded", f.classList.contains("open")); });
export function hydrateFolds(root = document) { root.querySelectorAll("[data-fold]").forEach((el) => { if (el.dataset.b) return; el.dataset.b = 1;
  const t = el.dataset.title || "", ico = el.dataset.icon || "", sub = el.dataset.sub || "", open = el.hasAttribute("data-open"), inner = el.innerHTML;
  el.className = "fold" + (open ? " open" : ""); el.removeAttribute("data-fold");
  el.innerHTML = `<button type="button" class="fold-h" aria-expanded="${open}">${ico ? `<span class="fi">${ic(ico)}</span>` : ""}<span class="grow"><b>${t}</b>${sub ? `<small>${sub}</small>` : ""}</span><span class="chev">${ic("chev")}</span></button><div class="fold-b"><div><div class="fold-in">${inner}</div></div></div>`; }); }

/* ---- loading overlay: const L = loader("Title", ["Step 1", "Step 2"]); L.step(1, "message"); L.pct(60); L.done(); ---- */
export function loader(title, steps = []) {
  let el = document.getElementById("ld"); if (el) el.remove();
  el = document.createElement("div"); el.id = "ld"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
  el.innerHTML = `<div class="ld-card"><div class="ld-stage"><i class="ld-core"></i><i class="ld-dot"></i><i class="ld-dot"></i><i class="ld-dot"></i></div><h3>${esc(title)}</h3><p id="ld-m"></p><div class="ld-bar"><i id="ld-b"></i></div>${steps.length ? `<div class="ld-steps">${steps.map((t) => `<div><i></i>${esc(t)}</div>`).join("")}</div>` : ""}</div>`;
  document.body.appendChild(el);
  let cur = 0, p = 4, cap = 90, t; const rows = [...el.querySelectorAll(".ld-steps div")], bar = el.querySelector("#ld-b"), msg = el.querySelector("#ld-m");
  const paint = () => { bar.style.width = Math.min(100, p) + "%"; rows.forEach((r, i) => { r.className = i < cur ? "ok" : i === cur ? "on" : ""; }); };
  t = setInterval(() => { if (p < cap) { p += (cap - p) * 0.045; paint(); } }, 400); paint();
  return {
    step(i, m) { cur = i; if (m != null) msg.textContent = m; p = Math.max(p, Math.round((i / Math.max(1, steps.length)) * 85) + 4); cap = Math.min(94, p + 22); paint(); },
    msg(m) { msg.textContent = m; },
    pct(v) { p = Math.max(p, v); cap = Math.max(cap, Math.min(96, v + 10)); paint(); },
    done() { clearInterval(t); cur = steps.length; p = 100; paint(); setTimeout(() => el.remove(), 260); },
    fail() { clearInterval(t); el.remove(); }
  };
}

/* ---- spreadsheet (xlsx) support, loaded only when needed ---- */
let _x; export function loadXLSX() { if (window.XLSX) return Promise.resolve(window.XLSX); if (_x) return _x;
  return (_x = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"; s.onload = () => res(window.XLSX); s.onerror = () => { _x = null; rej(new Error("Could not load the spreadsheet tool. Check your internet.")); }; document.head.appendChild(s); })); }
export async function saveXLSX(name, sheets) { const X = await loadXLSX(), wb = X.utils.book_new();
  sheets.forEach(([title, rows]) => { const ws = X.utils.aoa_to_sheet(rows); ws["!cols"] = (rows[0] || []).map((_, c) => ({ wch: Math.min(40, Math.max(8, ...rows.map((r) => String(r[c] ?? "").length)) + 2) })); X.utils.book_append_sheet(wb, ws, title.slice(0, 31)); });
  X.writeFile(wb, name); }
export const fmtMarks = (n) => String(Math.round((Number(n) || 0) * 100) / 100);

/* ---------- exam delivery by subject ---------- */
const nzs = (x) => String(x || "").trim().toLowerCase();
// An exam reaches a group when its subject is in that group's subject list (English and other common subjects count for every group).
// A grouped exam reaches a group only if every one of its subjects is in the list. Old exams set to a group, or to everyone, still reach them.
export function examFits(e, track, subj) {
  if (e.track === "all" || (e.track && e.track === track)) return true;
  const have = new Set(subjectsFor(subj || {}, track).map(nzs));
  if (e.grouped) { const names = (e.subjects || []).map((x) => nzs(x.name)); return names.length > 0 && names.every((n) => have.has(n)); }
  return have.has(nzs(e.subject));
}

/* ---------- search + filter bar (used on every list) ---------- */
// Every typed word must appear somewhere in the given fields (any order, any case).
export const hit = (q, ...fields) => { const t = String(q || "").trim().toLowerCase(); if (!t) return true; const hay = fields.join(" ").toLowerCase(); return t.split(/\s+/).every((w) => hay.includes(w)); };
// filters: [{ id, value, options: [[value, label], ...] }]
export const searchBar = (id, placeholder, value, filters = []) => `<div class="sbar"><div class="sbox"><span class="si">${ic("search")}</span><input id="${id}" type="search" placeholder="${esc(placeholder)}" value="${esc(value || "")}" autocomplete="off" enterkeyhint="search" aria-label="${esc(placeholder)}"></div>${filters.map((f) => `<select id="${f.id}" aria-label="Filter">${f.options.map(([v, l]) => `<option value="${esc(v)}" ${String(f.value || "") === String(v) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`).join("")}</div>`;

/* ---------- answer review: clean cards, "See explanation" dropdown, All / Wrong / Skipped filter ---------- */
export function reviewHTML(answers, opts = {}) {
  const list = answers || [], L = (k) => String(k || "").toUpperCase(), wrong = list.filter((a) => a.a && a.a !== a.c).length, right = list.filter((a) => a.a && a.a === a.c).length, skipped = list.filter((a) => !a.a).length;
  const item = (a, n) => { const right = a.a === a.c, state = !a.a ? "skip" : right ? "ok" : "no";
    return `<div class="rv ${state}"><div class="rv-h"><span class="rv-n">${n + 1}</span><div class="rv-q"${dirAttr(a.t)}>${rich(a.t, { math: (a.m || isMathSubject(a.s)) })}${a.s ? ` <span class="tag gray">${esc(a.s)}</span>` : ""}</div><span class="rv-st">${state === "ok" ? "Correct" : state === "no" ? "Wrong" : "Skipped"}</span></div>
      <div class="rv-a"><div class="rv-ans ${state === "ok" ? "ok" : state === "no" ? "no" : "mute"}"><small>Your answer</small><b${a.a ? dirAttr((a.o || {})[a.a]) : ""}>${a.a ? L(a.a) + ". " + rich((a.o || {})[a.a], { math: (a.m || isMathSubject(a.s)) }) : "Not answered"}</b></div>${right ? "" : `<div class="rv-ans ok"><small>Correct answer</small><b${dirAttr((a.o || {})[a.c])}>${L(a.c)}. ${rich((a.o || {})[a.c], { math: (a.m || isMathSubject(a.s)) })}</b></div>`}</div>
      ${a.e ? `<details class="rv-ex"><summary><span>${ic("bulb")}See explanation</span><i></i></summary><p${dirAttr(a.e)}>${rich(a.e, { math: (a.m || isMathSubject(a.s)) })}</p></details>` : ""}
      ${opts.act ? `<div class="rv-act"><button type="button" class="rvb" data-sv="${n}">${ic("bookmark")}<span>Save</span></button><button type="button" class="rvb" data-rp="${n}">${ic("flag")}<span>Report</span></button></div>` : ""}</div>`; };
  return `<div class="rvwrap" data-f="all"><div class="tabs rvtabs"><button type="button" data-f="all" class="on">All ${list.length}</button><button type="button" data-f="ok">Correct ${right}</button><button type="button" data-f="no">Wrong ${wrong}</button><button type="button" data-f="skip">Skipped ${skipped}</button></div><div class="rvlist">${list.map(item).join("") || '<p class="empty">Nothing to review.</p>'}</div><p class="empty rvnone">Nothing here.</p></div>`;
}
export function wireReview(root) {
  root.querySelectorAll(".rvwrap").forEach((w) => { const tabs = w.querySelectorAll(".rvtabs button");
    tabs.forEach((b) => (b.onclick = () => { w.dataset.f = b.dataset.f; tabs.forEach((x) => x.classList.toggle("on", x === b)); const any = [...w.querySelectorAll(".rv")].some((r) => w.dataset.f === "all" || r.classList.contains(w.dataset.f)); w.classList.toggle("empty-f", !any); })); });
}
