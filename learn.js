/* Student tutorial page: lesson notes + flashcards for ONE tutorial (learn.html?id=...).
   A student only gets here for a published tutorial whose subject their class offers (same rule as exams).
   Progress (cards known, notes read) is the student's own: users/{uid}/tutProgress/{id}, mirrored on the phone. */
import { auth, db, esc, APP_NAME, hydrate, toast, examFits, loadSubjects, rich, dirAttr, isMathSubject } from "./app.js";
import { watchEmoji } from "./emoji.js";
import { watchUpdates } from "./update.js";
import { dget, dset } from "./store.js";
import { notesHTML, readMins, shuffle, answerCard } from "./tutools.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc, getDocs, setDoc, collection } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const $ = (i) => document.getElementById(i);
const QS = new URLSearchParams(location.search), id = /^[A-Za-z0-9]{6,40}$/.test(QS.get("id") || "") ? QS.get("id") : "";
let user, me, tut, secs = [], cards = [], prog = { known: [], read: false }, math = false, tab = "notes", saveT = 0;
let queue = [], known = [], flipped = false, shuf = false, ignore = 0, shownHint = false;
document.title = APP_NAME; watchEmoji(); watchUpdates(); hydrate();

const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const stop = (t) => { $("msg").innerHTML = `<p style="color:var(--text)">${esc(t)}</p><div class="wrapb"><button class="btn" onclick="location.href='home.html?tab=learn'">Back to Learn</button></div>`; $("msg").classList.remove("hide"); $("main").classList.add("hide"); };
const goBack = () => { if (history.length > 1 && document.referrer && new URL(document.referrer).origin === location.origin) history.back(); else location.href = "home.html?tab=learn"; };
$("back").onclick = goBack;
const rt = (t) => rich(t, { math });

/* ---------- progress ---------- */
const PK = () => "jp_tp_" + user.uid + "_" + id, SK = () => "jp_tps_" + user.uid + "_" + id;
function loadLocalProg() { try { const p = JSON.parse(lsGet(PK())); if (p && Array.isArray(p.known)) return { known: p.known, read: !!p.read }; } catch (e) {} return null; }
function saveProg() {
  prog.known = known.filter((k) => cards.some((c) => c.id === k)).slice(0, 400);
  lsSet(PK(), JSON.stringify(prog)); lsSet(SK(), JSON.stringify({ k: prog.known.length, n: cards.length, r: prog.read ? 1 : 0 }));
  clearTimeout(saveT); saveT = setTimeout(flush, 1200);
}
function flush() { clearTimeout(saveT); if (!user) return; setDoc(doc(db, "users", user.uid, "tutProgress", id), { known: prog.known, read: !!prog.read, total: cards.length, at: Date.now() }, { merge: true }).catch(() => {}); }
addEventListener("pagehide", flush); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });

/* Quietly checks the tutorial against the server and refreshes the saved copy (and the card progress from other devices) for the next open. */
async function freshen(uid, sv) {
  try {
    const t = await getDoc(doc(db, "tutorials", id));
    if (!t.exists() || !t.data().published) return dset("tut_" + id, null);   // taken down: the next open says so
    const d = t.data(); if (!examFits({ grouped: false, subject: d.subject, track: d.track || "auto" }, me.track, await loadSubjects())) return dset("tut_" + id, null);
    const [a, b] = await Promise.all([getDocs(collection(db, "tutorials", id, "sections")), getDocs(collection(db, "tutorials", id, "cards"))]);
    const by = (s) => s.docs.map((x) => ({ id: x.id, ...x.data() })).sort((x, y) => (x.ord || 0) - (y.ord || 0));
    await dset("tut_" + id, { at: Date.now(), tut: { title: d.title, subject: d.subject, track: d.track || "auto" }, secs: by(a), cards: by(b) });
    const p = await getDoc(doc(db, "users", uid, "tutProgress", id));
    if (p.exists()) { const sk = p.data().known || [], mine = new Set(prog.known), add = sk.filter((k) => !mine.has(k)); if (add.length) { lsSet(PK(), JSON.stringify({ known: prog.known.concat(add).slice(0, 400), read: !!(prog.read || p.data().read) })); } }
  } catch (e) {}
}

/* ---------- boot ---------- */
// Instant start: when this tutorial is already saved on the phone, show it at once without waiting for the sign-in check to finish.
const optP = (async () => { try { const uid = lsGet("jp_uid"); if (!uid || lsGet("jp_in") !== "1" || !id) return false;
  const cm = JSON.parse(lsGet("jp_c_" + uid + "_me")); let sv = await dget("tut_" + id); if (!sv) { try { sv = JSON.parse(lsGet("jp_tut_" + id)); } catch (e) {} }
  if (!(cm && cm.classId && sv && sv.tut && (sv.secs || sv.cards))) return false;
  user = { uid }; me = cm; tut = { id, ...sv.tut }; secs = sv.secs || []; cards = sv.cards || [];
  prog = loadLocalProg() || { known: [], read: false }; known = prog.known.filter((k) => cards.some((c) => c.id === k));
  start(); freshen(uid, sv); return true; } catch (e) { return false; } })();
onAuthStateChanged(auth, async (u) => {
  if (!u) { lsSet("jp_next", "learn.html?id=" + id); return (location.href = "index.html"); }
  lsSet("jp_uid", u.uid);
  if (await optP) { if (user && user.uid !== u.uid) return location.reload(); user = u; return; }
  user = u; if (!id) return stop("No tutorial selected.");
  try {
    // Saved copy first: the notes open at once, then the newest version is fetched quietly for the next open.
    let cm = null; try { cm = JSON.parse(lsGet("jp_c_" + u.uid + "_me")); } catch (e) {}
    let sv = await dget("tut_" + id); if (!sv) { try { sv = JSON.parse(lsGet("jp_tut_" + id)); } catch (e) {} }
    if (cm && cm.classId && sv && sv.tut && (sv.secs || sv.cards)) {
      me = cm; tut = { id, ...sv.tut }; secs = sv.secs || []; cards = sv.cards || [];
      prog = loadLocalProg() || { known: [], read: false }; known = prog.known.filter((k) => cards.some((c) => c.id === k));
      start(); freshen(u.uid, sv); return;
    }
    const ms = await getDoc(doc(db, "users", u.uid));
    if (!ms.exists() || !ms.data().classId) return location.replace("home.html");   // finish username + class first
    me = ms.data();
    let cached = await dget("tut_" + id); if (!cached) { try { cached = JSON.parse(lsGet("jp_tut_" + id)); } catch (e) {} }
    try {
      const t = await getDoc(doc(db, "tutorials", id));
      if (!t.exists() || !t.data().published) return stop("This tutorial is not available.");
      tut = { id, ...t.data() };
      if (!examFits({ grouped: false, subject: tut.subject, track: tut.track || "auto" }, me.track, await loadSubjects())) return stop("This tutorial is for another class.");
      const [a, b] = await Promise.all([getDocs(collection(db, "tutorials", id, "sections")), getDocs(collection(db, "tutorials", id, "cards"))]);
      secs = a.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => (x.ord || 0) - (y.ord || 0));
      cards = b.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => (x.ord || 0) - (y.ord || 0));
      dset("tut_" + id, { at: Date.now(), tut: { title: tut.title, subject: tut.subject, track: tut.track || "auto" }, secs, cards });
    } catch (e) {
      if (!cached) throw e;   // offline: open the copy saved the last time
      tut = { id, ...cached.tut }; secs = cached.secs || []; cards = cached.cards || []; toast("You are offline. Showing the saved copy.", "info");
    }
    let p = null; try { const s = await getDoc(doc(db, "users", u.uid, "tutProgress", id)); if (s.exists()) p = { known: s.data().known || [], read: !!s.data().read }; } catch (e) {}
    prog = p || loadLocalProg() || { known: [], read: false }; known = prog.known.filter((k) => cards.some((c) => c.id === k));
    start();
  } catch (e) { console.warn(e); stop("Could not open this tutorial. Check your connection and try again."); }
});

function start() {
  math = isMathSubject(tut.subject);
  document.title = tut.title + " · " + APP_NAME; $("lt").textContent = tut.title; $("lh").textContent = tut.title; $("lsub").textContent = tut.subject;
  $("lmeta").textContent = [secs.length ? secs.length + " section" + (secs.length === 1 ? "" : "s") + " · about " + readMins(secs) + " min read" : "", cards.length ? cards.length + " flashcard" + (cards.length === 1 ? "" : "s") : ""].filter(Boolean).join(" · ");
  $("msg").classList.add("hide"); $("main").classList.remove("hide");
  const seg = $("lseg"); seg.classList.toggle("hide", !(secs.length && cards.length));
  seg.querySelectorAll("button").forEach((b) => (b.onclick = () => show(b.dataset.v)));
  const want = QS.get("v"); show(want === "cards" && cards.length ? "cards" : secs.length ? "notes" : "cards");
}
function show(v) {
  tab = v; $("lseg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  $("vnotes").classList.toggle("hide", v !== "notes"); $("vcards").classList.toggle("hide", v !== "cards");
  if (v === "notes") paintNotes(); else resetDeck(false);
  scrollTo(0, 0);
}

/* ---------- lesson notes ---------- */
function paintNotes() {
  const done = prog.read;
  $("vnotes").innerHTML = (secs.length > 3 ? `<details class="panel toc"><summary>In this lesson<span class="tag gray">${secs.length}</span></summary><ol>${secs.map((s, i) => `<li><a href="#s${i + 1}" data-jump="${i + 1}">${rt(s.heading)}</a></li>`).join("")}</ol></details>` : "")
    + secs.map((s, i) => `<section class="ns" id="s${i + 1}"><h3><i>${i + 1}</i><span${dirAttr(s.heading)}>${rt(s.heading)}</span></h3><div class="nt"${dirAttr(s.body)}>${notesHTML(s.body, { math })}</div></section>`).join("")
    + `<div class="panel"><div class="ldone"><button class="btn ${done ? "ghost" : ""}" id="markRead" type="button">${done ? "Lesson read. Tap to undo" : "I have read this lesson"}</button>${cards.length ? '<button class="btn ghost" id="toCards" type="button">Practise with flashcards</button>' : ""}<button class="btn ghost" id="quiz" type="button">Quiz me on ${esc(tut.subject)}</button></div></div>`;
  $("vnotes").querySelectorAll("[data-jump]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); const t = $("s" + a.dataset.jump); if (t) { t.scrollIntoView({ behavior: "smooth", block: "start" }); const d = $("vnotes").querySelector("details"); if (d) d.open = false; } }));
  $("markRead").onclick = () => { prog.read = !prog.read; saveProg(); toast(prog.read ? "Nice. Lesson marked as read." : "Marked as not read", "info"); paintNotes(); };
  if ($("toCards")) $("toCards").onclick = () => show("cards");
  $("quiz").onclick = quiz;
}
function quiz() {
  try { sessionStorage.setItem("jp_mock", JSON.stringify({ title: "Quick 10 · " + tut.subject, subjects: [tut.subject], counts: { [tut.subject]: 10 }, duration: 10, kind: "quick" })); } catch (e) { return toast("Could not start on this browser", true); }
  location.href = "exam.html?mock=1";
}

/* ---------- flashcards ---------- */
const byId = (cid) => cards.find((c) => c.id === cid);
function resetDeck(all) {
  const left = cards.filter((c) => all || !known.includes(c.id)).map((c) => c.id);
  if (all) known = [];
  queue = left.length ? left : cards.map((c) => c.id); if (!left.length) known = [];
  if (shuf) queue = shuffle(queue); flipped = false; shownHint = false; paintDeck();
}
function paintDeck() {
  const box = $("vcards"), total = cards.length, kn = known.length;
  if (!total) { box.innerHTML = '<div class="panel"><p class="empty">No flashcards in this tutorial yet.</p></div>'; return; }
  if (!queue.length) {
    box.innerHTML = `<div class="panel fc-end"><div class="big">${kn}/${total}</div><h2 style="margin:8px 0 4px">${kn === total ? "You know every card" : "Round finished"}</h2><p style="font-size:.88rem;margin-bottom:16px">${kn === total ? "Come back tomorrow and go through them again to make them stick." : "Go through the missed ones again."}</p>
      <div class="ldone"><button class="btn" id="again2" type="button">${kn === total ? "Revise all again" : "Study the rest"}</button>${secs.length ? '<button class="btn ghost" id="toNotes" type="button">Read the notes</button>' : ""}<button class="btn ghost" id="quiz2" type="button">Quiz me on ${esc(tut.subject)}</button></div></div>`;
    $("again2").onclick = () => resetDeck(kn === total); if ($("toNotes")) $("toNotes").onclick = () => show("notes"); $("quiz2").onclick = quiz; return;
  }
  const c = byId(queue[0]); if (!c) { queue.shift(); return paintDeck(); }
  box.innerHTML = `<div class="fc-top"><div class="fc-bar"><i style="width:${Math.round((kn / total) * 100)}%"></i></div><small>${kn} of ${total} known</small></div>
    <button class="fc ${flipped ? "flip" : ""}" id="fcard" type="button" aria-label="Flip the card"><div class="fc-in"><div class="fc-f"><span class="fc-l">Question</span><div class="fc-t"${dirAttr(c.front)}>${rt(c.front)}</div></div><div class="fc-b"><span class="fc-l">Answer</span><div class="fc-t"${dirAttr(c.back)}>${rt(c.back)}</div></div></div></button>
    <p class="fc-h" id="fch">${c.hint && !flipped ? (shownHint ? "Hint: " + esc(c.hint) : '<a href="#" id="hintBtn" style="color:var(--primary)">Show hint</a>') : ""}</p>
    ${flipped ? '<div class="fc-act"><button class="btn no" id="again" type="button">Again</button><button class="btn yes" id="got" type="button">Got it</button></div><p class="fc-tip">Swipe left for Again, right for Got it</p>' : '<div class="fc-act" style="grid-template-columns:1fr"><button class="btn" id="flipBtn" type="button">Show answer</button></div><p class="fc-tip">Tap the card to flip it</p>'}
    <div class="wrapb" style="justify-content:center"><button class="btn ghost sm" id="shuf" type="button">${shuf ? "Shuffle: on" : "Shuffle: off"}</button><button class="btn ghost sm" id="restart" type="button">Start over</button></div>`;
  $("fcard").onclick = () => { if (Date.now() < ignore) return; flipped = !flipped; paintFlip(); };
  if ($("flipBtn")) $("flipBtn").onclick = () => { flipped = true; paintFlip(); };
  if ($("hintBtn")) $("hintBtn").onclick = (e) => { e.preventDefault(); shownHint = true; $("fch").textContent = "Hint: " + c.hint; };
  if ($("again")) { $("again").onclick = () => answer(false); $("got").onclick = () => answer(true); }
  $("shuf").onclick = () => { shuf = !shuf; queue = shuf ? shuffle(queue) : cards.map((x) => x.id).filter((x) => queue.includes(x)); flipped = false; shownHint = false; paintDeck(); };
  $("restart").onclick = () => resetDeck(true);
  swipe($("fcard"));
}
// Flip without redrawing the card, so the turn animates.
function paintFlip() { const f = $("fcard"); if (!f) return; f.classList.toggle("flip", flipped); const want = flipped; setTimeout(() => { if (flipped === want && tab === "cards") paintDeck(); }, 460); }
function answer(gotIt) {
  const cur = queue[0]; if (!cur) return;
  const r = answerCard(queue, known, cur, gotIt); queue = r.queue; known = r.known; flipped = false; shownHint = false; saveProg(); paintDeck();
}
function swipe(el) {
  let x = 0, y = 0, t = 0;
  el.addEventListener("touchstart", (e) => { const p = e.changedTouches[0]; x = p.clientX; y = p.clientY; t = Date.now(); }, { passive: true });
  el.addEventListener("touchend", (e) => { const p = e.changedTouches[0], dx = p.clientX - x, dy = p.clientY - y; if (Math.abs(dx) < 70 || Math.abs(dy) > 60 || Date.now() - t > 700) return;
    ignore = Date.now() + 400; if (!flipped) { flipped = true; paintFlip(); return; } answer(dx > 0); }, { passive: true });
}
document.addEventListener("keydown", (e) => {
  if (tab !== "cards" || !queue.length || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName)) return;
  if (e.key === "ArrowLeft" && flipped) answer(false); else if (e.key === "ArrowRight" && flipped) answer(true);
  else if (e.key === " " && e.target === document.body) { e.preventDefault(); flipped = !flipped; paintFlip(); }
});
