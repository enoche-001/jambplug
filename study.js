/* Study tools for students: saved questions, "report this question", and friend challenges.
   Pages call these; the rules for what may be written are in firestore.rules (users/{uid}/saved, reports, challenges). */
import { db, auth, toast, esc, ic, avatar, pushLayer, closeLayer } from "./app.js";
import { ranked } from "./comp.js";
import { doc, getDoc, getDocs, setDoc, deleteDoc, writeBatch, collection, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

export const okSvg = (s) => typeof s === "string" && /^<svg[\s>]/i.test(s.trim()) && !/<\s*(script|style|foreignObject|image|use|a|iframe)\b|\son\w+\s*=|javascript:|href\s*=|xlink/i.test(s);
const cut = (s, n) => String(s == null ? "" : s).slice(0, n);
const mmss = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

/* One short, stable key per question (same question in two exams = one saved question). */
export function qKey(text) {
  const s = String(text || "").toLowerCase().replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/* ---------------- saved questions ---------------- */
export const MAX_SAVED = 200;
let cache = null; // { uid, map: Map(key -> data) }
export async function loadSaved(uid, force) {
  if (cache && cache.uid === uid && !force) return cache;
  const map = new Map();
  try { (await getDocs(collection(db, "users", uid, "saved"))).docs.forEach((d) => map.set(d.id, d.data())); } catch (e) { console.warn("saved questions not loaded", e); }
  cache = { uid, map }; return cache;
}
export const isSaved = (k) => !!(cache && cache.map.has(k));
export const savedCount = () => (cache ? cache.map.size : 0);
export const savedList = () => (cache ? [...cache.map].map(([k, v]) => ({ k, ...v })).sort((a, b) => (b.at || 0) - (a.at || 0)) : []);

async function fetchDiagram(examId, q) {
  // questions of mock exams are stored as "<examId>_<questionId>"; Firestore ids have no underscore
  try { if (!examId || !q) return ""; let e = String(examId), id = String(q); if (id.includes("_")) { e = id.slice(0, id.indexOf("_")); id = id.slice(id.indexOf("_") + 1); }
    const s = await getDoc(doc(db, "exams", e, "questions", id)); return s.exists() ? s.data().diagramSvg || "" : ""; } catch (e) { return ""; }
}
/* a = one answer from the review list { t, o, c, a, e, s, j, m, q, g }; ctx = { examId, examTitle, subject, fig(i) } */
export async function saveQuestion(uid, a, ctx = {}, i = 0) {
  const k = qKey(a.t); await loadSaved(uid);
  if (!cache.map.has(k) && cache.map.size >= MAX_SAVED) { toast("You can keep up to " + MAX_SAVED + " saved questions. Remove some first.", true); return false; }
  let d = ctx.fig ? ctx.fig(i) : ""; if (!d && a.g) d = await fetchDiagram(ctx.examId, a.q);
  const o = a.o || {}, data = { t: cut(a.t, 3000), o: { a: cut(o.a, 600), b: cut(o.b, 600), c: cut(o.c, 600), d: cut(o.d, 600) }, c: String(a.c || ""), e: cut(a.e, 3000), s: cut(a.j || a.s || ctx.subject, 80), m: a.m ? 1 : 0, src: cut(ctx.examTitle, 120), d: okSvg(d) ? d : "", at: Date.now() };
  await setDoc(doc(db, "users", uid, "saved", k), data); cache.map.set(k, data); return true;
}
export async function unsaveQuestion(uid, k) { await deleteDoc(doc(db, "users", uid, "saved", k)); if (cache) cache.map.delete(k); }

/* ---------------- report this question ---------------- */
const REASONS = ["Wrong answer", "Unclear question", "Typo", "Missing picture", "Other"];
const reportedSet = () => { try { return new Set(JSON.parse(localStorage.getItem("jp_reported")) || []); } catch (e) { return new Set(); } };
const markReported = (k) => { try { const s = reportedSet(); s.add(k); localStorage.setItem("jp_reported", JSON.stringify([...s].slice(-300))); } catch (e) {} };

function sheet(html) {
  const el = document.createElement("div"); el.className = "dlg"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
  el.innerHTML = `<div class="dlg-card rpt">${html}</div>`; document.body.appendChild(el);
  pushLayer(() => { el.classList.add("out"); setTimeout(() => el.remove(), 200); }); el.onclick = (e) => { if (e.target === el) closeLayer(); }; return el;
}
function reportSheet(a, ctx, onDone) {
  const uid = auth.currentUser && auth.currentUser.uid; if (!uid) return; const k = qKey(a.t);
  const el = sheet(`<div class="dlg-ic">${ic("flag")}</div><h3>Report this question</h3><p>What is wrong with it?</p>
    <div class="rs-opts">${REASONS.map((r, i) => `<button type="button" class="rs-o ${i === 0 ? "on" : ""}" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>
    <textarea id="rsn" rows="3" maxlength="300" placeholder="Tell us more (optional)" aria-label="More details"></textarea>
    <div class="dlg-btns"><button type="button" class="btn ghost" data-c>Cancel</button><button type="button" class="btn" data-ok>Send report</button></div>`);
  let reason = REASONS[0];
  el.querySelectorAll(".rs-o").forEach((b) => (b.onclick = () => { reason = b.dataset.r; el.querySelectorAll(".rs-o").forEach((x) => x.classList.toggle("on", x === b)); }));
  el.querySelector("[data-c]").onclick = () => closeLayer();
  const ok = el.querySelector("[data-ok]");
  ok.onclick = async () => {
    ok.disabled = true;
    try {
      const o = a.o || {};
      await setDoc(doc(db, "reports", k + "_" + uid), { key: k, uid, name: cut(ctx.username, 40), reason, note: cut(el.querySelector("#rsn").value.trim(), 300), text: cut(a.t, 1500), options: { a: cut(o.a, 300), b: cut(o.b, 300), c: cut(o.c, 300), d: cut(o.d, 300) }, correct: String(a.c || ""), yours: String(a.a || ""),
        examId: String(ctx.examId || ""), examTitle: cut(ctx.examTitle, 120), qid: String(a.q || ""), subject: cut(a.j || a.s || ctx.subject, 80), status: "open", createdAt: serverTimestamp() });
      markReported(k); toast("Thanks. We will check this question."); closeLayer(); onDone && onDone();
    } catch (e) { ok.disabled = false; toast(e && e.code === "permission-denied" ? "Could not send the report. Try again later." : "Could not send: " + (e.message || e), true); }
  };
}

/* Wires the Save / Report buttons that reviewHTML(answers, { act: true }) draws inside root. */
export function wireStudy(root, answers, ctx = {}) {
  const uid = auth.currentUser && auth.currentUser.uid; if (!uid) return;
  const list = answers || [], rep = reportedSet();
  const paint = () => root.querySelectorAll("[data-sv]").forEach((b) => { const a = list[+b.dataset.sv], on = !!a && isSaved(qKey(a.t)); b.classList.toggle("on", on); b.querySelector("span").textContent = on ? "Saved" : "Save"; });
  const done = (b) => { b.classList.add("on"); b.disabled = true; b.querySelector("span").textContent = "Reported"; };
  root.querySelectorAll("[data-rp]").forEach((b) => { const a = list[+b.dataset.rp]; if (a && rep.has(qKey(a.t))) done(b); b.onclick = () => a && reportSheet(a, ctx, () => done(b)); });
  root.querySelectorAll("[data-sv]").forEach((b) => (b.onclick = async () => {
    const i = +b.dataset.sv, a = list[i]; if (!a) return; b.disabled = true;
    try {
      if (isSaved(qKey(a.t))) { await unsaveQuestion(uid, qKey(a.t)); toast("Removed from My saved", "info"); }
      else if (await saveQuestion(uid, a, ctx, i)) toast("Saved. Practise it from My saved.");
    } catch (e) { toast("Could not save: " + (e.message || e), true); }
    b.disabled = false; paint();
  }));
  loadSaved(uid).then(paint);
}

/* ---------------- friend challenges ---------------- */
export const chLink = (cid) => location.href.replace(/[^/]*(\?.*)?$/, "") + "exam.html?ch=" + cid;
const newId = () => { const a = new Uint8Array(9); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => (a[i] = Math.random() * 256)); return [...a].map((x) => (x % 36).toString(36)).join(""); };
export const scoreDoc = (user, me, { pct, score, total, seconds }) => ({ uid: user.uid, name: cut(me.username || me.name || "student", 40), photoURL: me.photoURL || "", pct, score, total, seconds, createdAt: serverTimestamp() });

/* Saves the exact questions of a finished Quick 10 so a friend can take the same ones, plus the creator's own score. */
export async function createChallenge({ user, me, exam, flat, pct, score, total, seconds }) {
  const qs = flat.map((q) => ({ text: String(q.text || ""), options: { a: String((q.options || {}).a || ""), b: String((q.options || {}).b || ""), c: String((q.options || {}).c || ""), d: String((q.options || {}).d || "") }, correct: String(q.correct || ""), explanation: String(q.explanation || ""), subject: String(q.subject || ""), diagramSvg: okSvg(q.diagramSvg) ? q.diagramSvg : "" }));
  const cid = newId(), b = writeBatch(db);
  b.set(doc(db, "challenges", cid), { uid: user.uid, name: cut(me.username || me.name || "student", 40), subject: String(exam.subject || ""), title: String(exam.title || ""), duration: Number(exam.duration) || 10, n: qs.length, qs, createdAt: serverTimestamp() });
  b.set(doc(db, "challenges", cid, "scores", user.uid), scoreDoc(user, me, { pct, score, total, seconds }));
  await b.commit(); return cid;
}
export async function shareChallenge(cid, { pct, subject }) {
  const url = chLink(cid), text = pct == null ? `Take my JambPlug Quick 10${subject ? " (" + subject + ")" : ""}. Same 10 questions for everyone. Can you beat me?` : `I got ${pct}% on a JambPlug Quick 10${subject ? " (" + subject + ")" : ""}. Same 10 questions. Can you beat me?`;
  try { if (navigator.share) { await navigator.share({ title: "JambPlug challenge", text, url }); return "shared"; } } catch (e) { if (e && e.name === "AbortError") return "cancel"; }
  try { await navigator.clipboard.writeText(text + " " + url); } catch (e) {} return "copied";
}
export async function challengeScores(cid) { return (await getDocs(collection(db, "challenges", cid, "scores"))).docs.map((d) => d.data()); }
export async function myChallenges(uid) { try { return (await getDocs(query(collection(db, "challenges"), where("uid", "==", uid)))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0)).slice(0, 10); } catch (e) { return []; } }
export function chBoardHTML(list, uid) {
  const r = ranked(list);
  return r.map((x, k) => `<div class="cb-row ${x.uid === uid ? "me" : ""} ${k < 3 ? "top" + (k + 1) : ""}"><span class="cb-r">${k < 3 ? ic("trophy") : ""}<b>${k + 1}</b></span>${avatar(x.photoURL, x.name, "av")}<div class="grow"><b>${esc(x.name || "student")}${x.uid === uid ? " (you)" : ""}</b><small>${x.seconds ? mmss(x.seconds) : ""}</small></div><span class="cb-p">${x.pct}%</span></div>`).join("") || '<p class="empty">No scores yet.</p>';
}
