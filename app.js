import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager, collection, getDocs, getDoc, doc, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig, APP_NAME, API_URL } from "./firebase-config.js";

export const configured = !String(firebaseConfig.apiKey).startsWith("PASTE");
// Admin and teacher pages set window.__APP so they get their OWN login session, separate from the student app.
const NAME = window.__APP || "[DEFAULT]";
const app = initializeApp(configured ? firebaseConfig : { apiKey: "x", projectId: "x", appId: "x" }, NAME);
export const auth = getAuth(app);
let _db; try { _db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); } catch (e) { _db = getFirestore(app); }
export const db = _db;
export { APP_NAME, API_URL };

export const TRACKS = {
  science:    { label: "Science",    icon: "🔬", note: "Physics, Chemistry, Biology and more" },
  arts:       { label: "Arts",       icon: "📚", note: "Literature, Government, CRK/IRK and more" },
  commercial: { label: "Commercial", icon: "📈", note: "Economics, Accounting, Commerce and more" }
};

export function toast(msg, bad) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.className = "show" + (bad ? " bad" : "");
  clearTimeout(t._h); t._h = setTimeout(() => (t.className = ""), 3500);
}
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Asks the server to email a welcome message. Never blocks sign-up if it fails.
export async function sendWelcome(user) {
  try {
    const token = await user.getIdToken();
    await fetch(API_URL + "/api/welcome", { method: "POST", headers: { Authorization: "Bearer " + token } });
  } catch (e) { console.warn("welcome email skipped", e); }
}

/* ---------- shared UI + data helpers ---------- */
const svg = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
export const ICON = {
  home: svg('<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>'),
  exam: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
  trophy: svg('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>'),
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  bell: svg('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3"/>'),
  chat: svg('<path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/>'),
  gear: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>')
};
export const STREAK_TIERS = [[3, "🔥", "3 days", "streak3"], [7, "⚡", "1 week", "streak7"], [14, "✨", "2 weeks", "streak14"], [30, "🌙", "1 month", "streak30"], [60, "💎", "2 months", "streak60"],
  [100, "🚀", "100 days", "streak100"], [180, "🛡️", "6 months", "streak180"], [365, "👑", "1 year", "streak365"], [500, "🏛️", "500 days", "streak500"], [730, "🐉", "2 years", "streak730"]];
export const ACH_BADGES = { first_exam: ["🎯", "First exam"], veteran: ["🏅", "10 exams"], score70: ["⭐", "Scored 70%+"], score90: ["🌟", "Scored 90%+"], perfect: ["💯", "Perfect score"] };
export const BADGES = { ...ACH_BADGES, ...Object.fromEntries(STREAK_TIERS.map((t) => [t[3], [t[1], t[2] + " streak"]])) };
export function earnBadges(have, { totalExams, pct, streak }) {
  const s = new Set(have); s.add("first_exam"); if (totalExams >= 10) s.add("veteran"); if (pct >= 70) s.add("score70"); if (pct >= 90) s.add("score90"); if (pct === 100) s.add("perfect");
  STREAK_TIERS.forEach((t) => { if (streak >= t[0]) s.add(t[3]); }); return s;
}
export const dayKey = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
export function weekStartKey() { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayKey(d); }
export const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase() || "?";
export const fmtDate = (ts) => (ts && ts.toDate ? ts.toDate().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
export const avatar = (url, name, cls = "av") => url ? `<img class="${cls}" src="${esc(url)}" alt="">` : `<span class="${cls}">${esc(initials(name))}</span>`;

export function buildNav(el, items, onPick) {
  el.innerHTML = items.map((i) => i.label ? `<div class="nav-label">${i.label}</div>` : `<div class="nav-item" data-k="${i.k}">${ICON[i.icon]}<span>${i.t}</span></div>`).join("");
  el.querySelectorAll(".nav-item").forEach((n) => (n.onclick = () => onPick(n.dataset.k)));
}
export function markActive(el, k) { el.querySelectorAll(".nav-item").forEach((n) => n.classList.toggle("active", n.dataset.k === k)); }
export function wireSidebar() {
  const sb = document.getElementById("sb"), ov = document.getElementById("ov");
  const close = () => { sb.classList.remove("open"); ov.classList.remove("show"); };
  document.getElementById("hb").onclick = () => { sb.classList.add("open"); ov.classList.add("show"); };
  ov.onclick = close; return close;
}

export const DEFAULT_BANDS = [
  { grade: "A1", min: 80, remark: "Excellent" }, { grade: "B2", min: 70, remark: "Very Good" }, { grade: "B3", min: 65, remark: "Good" },
  { grade: "C4", min: 60, remark: "Credit" }, { grade: "C5", min: 55, remark: "Credit" }, { grade: "C6", min: 50, remark: "Credit" },
  { grade: "D7", min: 45, remark: "Pass" }, { grade: "E8", min: 40, remark: "Pass" }, { grade: "F9", min: 0, remark: "Fail" }
];
export async function loadBands() {
  try { const s = await getDoc(doc(db, "settings", "grading"));
    if (s.exists() && Array.isArray(s.data().bands) && s.data().bands.length) return s.data().bands.map((b) => ({ grade: String(b.grade), min: Number(b.min), remark: String(b.remark || "") })).sort((a, b) => b.min - a.min);
  } catch (e) {}
  return DEFAULT_BANDS;
}
export function gradeOf(pct, bands) { return bands.find((b) => pct >= b.min) || bands[bands.length - 1]; }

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
  if (!list.length) return '<p class="empty">Nobody has taken an exam yet. Be the first on the board!</p>';
  const medal = ["🥇", "🥈", "🥉"];
  return list.slice(0, max).map((e, i) => `<div class="lb ${e.uid === myUid ? "me" : ""}"><div class="rk">${medal[i] || i + 1}</div>${avatar(e.photoURL, e.name)}
    <div class="grow"><b>${esc(e.name || "Student")}${e.uid === myUid ? " (you)" : ""}</b><br><small style="color:var(--muted)">${esc(e.className || (TRACKS[e.track] ? TRACKS[e.track].label : ""))} · ${e.exams} exam${e.exams === 1 ? "" : "s"}</small></div><div class="pt">${e.points}</div></div>`).join("");
}

// A streak only counts while you practised today or yesterday.
export function liveStreak(me) { const y = new Date(); y.setDate(y.getDate() - 1); return me && (me.lastDay === dayKey() || me.lastDay === dayKey(y)) ? me.streak || 0 : 0; }
export const nextTier = (n) => STREAK_TIERS.find((t) => t[0] > n);
export const skel = (n = 3) => Array.from({ length: n }, () => '<div class="sk"></div>').join("");
export const DEFAULT_SUBJECTS = { all: ["English Language"], science: ["Mathematics", "Physics", "Chemistry", "Biology"], arts: ["Literature in English", "Government", "CRK", "History"], commercial: ["Mathematics", "Economics", "Accounting", "Commerce"] };
export async function loadSubjects() {
  try { const s = await getDoc(doc(db, "settings", "subjects")); if (s.exists()) { const d = s.data(), o = {}; Object.keys(DEFAULT_SUBJECTS).forEach((k) => (o[k] = Array.isArray(d[k]) ? d[k] : DEFAULT_SUBJECTS[k])); return o; } } catch (e) {}
  return JSON.parse(JSON.stringify(DEFAULT_SUBJECTS));
}
export const subjectsFor = (all, track) => [...new Set([...(all.all || []), ...(all[track] || [])])];
export async function loadClasses() { try { return (await getDocs(collection(db, "classes"))).docs.map((d) => ({ id: d.id, ...d.data() })); } catch (e) { return []; } }
