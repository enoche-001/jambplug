import { auth, db, API_URL, TRACKS, toast, confirmBox, esc, APP_NAME, ic, hydrate, appearanceHTML, hideSplash, openModal, closeLayer, consumeDrop, buildNav, markActive, wireSidebar, avatar, fmtDate, getBoard, boardHTML, dayKey, loadSubjects, subjectsFor, askSignOut, fold, loader, saveXLSX, loadXLSX, fmtMarks, liveStreak, badgeSVG, BADGES, skel, examFits, hit, searchBar, rich, dirAttr, isMathSubject, norm, decodeText, parseCSV, canonSubject, sameSubject } from "./app.js";
import { renderReports, openReportCount } from "./modtab.js";
import { renderOfficial, compose, stopOfficial, watchOfficialUnread } from "./adminofficial.js";
import { renderHall, reviewCount } from "./adminhall.js";
import { renderTutorials } from "./admintut.js";
import { subjKey } from "./app.js";
import { takeFor, examQCount, poolShort, SEPS, buildTitles, parseExamLines, buildPrompts, continuePrompt, suggestCount, stripFences, parseMulti } from "./examtools.js";
import { watchEmoji } from "./emoji.js"; import { watchUpdates } from "./update.js"; watchEmoji(); watchUpdates();
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { doc, getDoc, addDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, orderBy, limit, where, writeBatch, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const $ = (i) => document.getElementById(i);
let exams = [], users = [], results = [], anns = [], classes = [], counts = {}, subj = {}, lbScope = "day", closeSb, curTab = "dash";
let cur = null, qs = [], tgt = "", pv = null, pfiles = [], sQuery = "", sClass = "", sSort = "name";
// Remembers each panel's search and filters while you move around.
const F = { ex: { q: "", st: "", tr: "" }, qx: { q: "", st: "" }, wq: "", cl: { q: "", st: "", tr: "" }, an: { q: "", au: "" }, rs: { q: "", ex: "", o: "", tr: "" }, lb: { q: "" } };
const GROUP_OPTS = (all) => [["", all], ...Object.entries(TRACKS).map(([k, t]) => [k, t.label])];
document.title = "Admin · " + APP_NAME; $("bn").textContent = APP_NAME;

const ITEMS = [{ label: "Overview" }, { k: "dash", t: "Overview", icon: "home" }, { label: "Manage" }, { k: "exams", t: "Exams", icon: "exam" }, { k: "tutorials", t: "Tutorials", icon: "gradcap" }, { k: "questions", t: "Questions", icon: "help" }, { k: "students", t: "Students", icon: "users" },
  { k: "classes", t: "Classes", icon: "school" }, { k: "subjects", t: "Subjects", icon: "book" }, { k: "hall", t: "Hall of Fame", icon: "crown" }, { k: "ann", t: "Announcements", icon: "bell" }, { k: "official", t: "PrepHub official", icon: "chat" }, { k: "reports", t: "Reports", icon: "flag" }, { label: "Insights" }, { k: "results", t: "Results", icon: "chart" }, { k: "lb", t: "Leaderboard", icon: "trophy" }, { label: "Account" }, { k: "settings", t: "Settings", icon: "gear" }];
const TITLES = { dash: "Overview", exams: "Exams", tutorials: "Tutorials", questions: "Questions", students: "Students", classes: "Classes", subjects: "Subjects", hall: "Hall of Fame", ann: "Announcements", official: "PrepHub official", reports: "Reports", results: "Results", lb: "Leaderboard", settings: "Settings" };

/* ---------- helpers ---------- */
const trackName = (t) => (!t || t === "all" ? "All classes" : t === "auto" ? "By subject" : TRACKS[t] ? TRACKS[t].label : t);
// Which groups (Science / Arts / Commercial) receive this exam, from the subject lists.
const reachKeys = (e) => Object.keys(TRACKS).filter((k) => examFits(e, k, subj));
const reachLabel = (e) => (e.track === "all" ? "All classes" : reachKeys(e).map((k) => TRACKS[k].label).join(" + ") || "No class");
const subjNames = (e) => (e.grouped ? (e.subjects || []).map((s) => s.name) : [e.subject]);
const totalOf = (e) => Number(e.totalMarks) || e.qCount || 0;
const ts = (x) => (x && x.toDate ? x.toDate() : null);
const safe = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { console.warn(e); toast(e.message || "Something went wrong", true); } };
const markOf = (e, name) => { if (!e.grouped) return totalOf(e); const s = (e.subjects || []).find((x) => x.name === name); return s ? Number(s.marks) || 0 : 0; };
const countOf = (e, name) => (e.subjCounts && e.subjCounts[name]) || 0;
const eachMark = (e, name) => { const n = takeFor(e, name) || (e.grouped ? countOf(e, name) : e.qCount || 0); return n ? fmtMarks(markOf(e, name) / n) : "–"; };
const examReady = (e) => (e.grouped ? (e.subjects || []).length > 0 && e.subjects.every((s) => countOf(e, s.name) > 0) : (e.qCount || 0) > 0) && !poolShort(e);
const hasTake = (e) => (e.grouped ? subjNames(e).some((n) => takeFor(e, n)) : !!takeFor(e, e.subject));
// "40 questions", or "100 in pool · 40 per attempt" when the exam gives students a random pick
const qLine = (e) => (hasTake(e) ? `${e.qCount || 0} in pool \u00b7 ${examQCount(e)} per attempt` : `${e.qCount || 0} questions`);
const statusTag = (e) => `<span class="tag ${e.published ? "ok" : "gray"}">${e.published ? "Published" : "Draft"}</span>`;
const examMeta = (e) => `${e.grouped ? subjNames(e).map(esc).join(" · ") : esc(e.subject)} · ${reachLabel(e)} · ${e.duration} min · ${qLine(e)} · ${fmtMarks(totalOf(e))} marks${e.maxAttempts ? " · " + e.maxAttempts + " attempt" + (e.maxAttempts > 1 ? "s" : "") : ""}`;
const empty = (t) => `<p class="empty">${t}</p>`;
const ready = hideSplash;

/* ---------- sign in + load ---------- */
onAuthStateChanged(auth, async (u) => {
  if (!u) { try { localStorage.removeItem("jp_admin_in"); } catch (e) {} return location.replace("admin-login"); }
  let ok = false; try { ok = (await getDoc(doc(db, "admins", u.uid))).exists(); } catch (e) {}
  if (!ok) { ready(); $("deny").classList.remove("hide"); $("uid").value = u.uid; return; }
  try { localStorage.setItem("jp_admin_in", "1"); } catch (e) {}
  $("shell").classList.remove("hide"); $("un").textContent = u.email; closeSb = wireSidebar(); buildNav($("nav"), ITEMS, (k) => go(k)); ready();
  await loadAll(true); reportBadge(); officialBadge(); hallBadge(); const p = new URLSearchParams(location.search); go(p.get("tab") || "dash", "init");
});
$("back").onclick = $("out").onclick = () => askSignOut(() => signOut(auth));
$("reload").onclick = safe(async () => { await loadAll(true); go(curTab, "pop", cur && cur.id); toast("Reloaded"); });
window.addEventListener("popstate", (e) => { if ($("shell").classList.contains("hide")) return; const st = e.state || {}; go(st.tab || "dash", "pop", st.ex); });

function go(k, mode, ex) {
  if (!TITLES[k]) k = "dash"; const prev = curTab, prevEx = prev === "questions" && cur ? cur.id : null; curTab = k;
  if (k === "questions") { cur = ex ? exams.find((e) => e.id === ex) || null : null; if (!cur || cur.id !== prevEx) { pv = null; pfiles = []; qs = []; tgt = ""; } }
  document.querySelectorAll(".section").forEach((s) => s.classList.toggle("active", s.id === "s-" + k));
  stopOfficial(); $("tt").textContent = TITLES[k]; $("ts").textContent = ""; markActive($("nav"), k); closeSb && closeSb();
  const st = { tab: k, ex: k === "questions" && cur ? cur.id : null };
  if (mode === "init") history.replaceState(st, "", "?tab=" + k);
  else if (!mode) { const rep = consumeDrop(); if (k !== prev || rep || st.ex !== prevEx) history[rep ? "replaceState" : "pushState"](st, "", "?tab=" + k); }
  ({ dash: renderDash, exams: renderExams, tutorials: () => renderTutorials($("s-tutorials"), { subj: () => subj }), questions: renderQuestions, students: renderStudents, classes: renderClasses, subjects: renderSubjects, hall: () => renderHall($("s-hall"), HALL), ann: renderAnns, official: () => renderOfficial($("s-official"), { db, users }), reports: () => renderReports($("s-reports"), { db, onChange: reportBadge }), results: renderResults, lb: renderLb, settings: renderSettings })[k]();
  $("content").scrollTop = 0;
}
const openQuestions = (id) => { F.wq = ""; go("questions", null, id); };

function officialBadge() { watchOfficialUnread(db, (n) => { const el = $("nav").querySelector('[data-k="official"]'); if (!el) return; let b = el.querySelector(".dm-n"); if (!b) { el.insertAdjacentHTML("beforeend", '<i class="dm-n hide"></i>'); b = el.querySelector(".dm-n"); } b.textContent = n > 99 ? "99+" : String(n); b.classList.toggle("hide", !n); }); }
async function reportBadge() { const n = await openReportCount(db), el = $("nav").querySelector('[data-k="reports"]'); if (!el) return; let b = el.querySelector(".dm-n"); if (!b) { el.insertAdjacentHTML("beforeend", '<i class="dm-n hide"></i>'); b = el.querySelector(".dm-n"); } b.textContent = n > 99 ? "99+" : String(n); b.classList.toggle("hide", !n); }
/* Announcements live 30 days. Students and the admin only ever read the last 30 days; old ones are deleted here (and by the Firestore TTL policy on expireAt). */
const ANN_DAYS = 30, annCut = () => Timestamp.fromMillis(Date.now() - ANN_DAYS * 864e5);
const annQuery = () => query(collection(db, "announcements"), where("createdAt", ">", annCut()), orderBy("createdAt", "desc"));
let annPurged = false;
async function purgeOldAnns() { if (annPurged) return; annPurged = true;
  try { const s = await getDocs(query(collection(db, "announcements"), where("createdAt", "<=", annCut()), limit(300))); if (s.empty) return; const bt = writeBatch(db); s.docs.forEach((d) => bt.delete(d.ref)); await bt.commit(); } catch (e) { console.warn("purge", e); } }
async function refreshAnns() { try { anns = (await getDocs(annQuery())).docs.map((d) => ({ id: d.id, ...d.data() })); } catch (e) { console.warn(e); } }
/* Context for Admin > Hall of Fame */
const HALL = { db, exams: () => exams, users: () => users, editExam: (e) => e && editExam(e), onChange: async () => { hallBadge(); await refreshAnns(); } };
function hallBadge() { const n = reviewCount(exams), el = $("nav").querySelector('[data-k="hall"]'); if (!el) return; let b = el.querySelector(".dm-n"); if (!b) { el.insertAdjacentHTML("beforeend", '<i class="dm-n hide"></i>'); b = el.querySelector(".dm-n"); } b.textContent = n > 99 ? "99+" : String(n); b.classList.toggle("hide", !n); }
async function loadAll(show) {
  const L = show ? loader("Loading", ["Students and classes", "Exams", "Results and settings"]) : null; let n = 0;
  const g = async (q) => { try { return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() })); } catch (e) { console.warn(e); return []; } };
  const step = (v) => { if (L) L.step(++n); return v; };
  try {
    [users, classes] = await Promise.all([g(collection(db, "users")), g(collection(db, "classes"))]); step();
    exams = await g(query(collection(db, "exams"), orderBy("createdAt", "desc"))); step();
    [results, anns, subj] = await Promise.all([g(query(collection(db, "results"), orderBy("createdAt", "desc"), limit(500))), g(annQuery()), loadSubjects()]); step();
    counts = {}; users.forEach((u) => { if (u.classId) counts[u.classId] = (counts[u.classId] || 0) + 1; });
  } finally { if (L) L.done(); }
  purgeOldAnns(); hallBadge();
}

/* ---------- overview ---------- */
function renderDash() {
  const today = dayKey(), at = (r) => ts(r.createdAt), todayN = results.filter((r) => at(r) && dayKey(at(r)) === today).length;
  const avg = results.length ? Math.round(results.reduce((a, r) => a + (r.pct || 0), 0) / results.length) : 0;
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d; });
  const per = days.map((d) => results.filter((r) => at(r) && dayKey(at(r)) === dayKey(d)).length), mx = Math.max(1, ...per);
  const qTotal = exams.reduce((a, e) => a + (e.qCount || 0), 0);
  $("s-dash").innerHTML = `<div class="hero"><h2>Hello, admin</h2><p>${users.length} student${users.length === 1 ? "" : "s"} · ${exams.length} exam${exams.length === 1 ? "" : "s"} · ${qTotal} question${qTotal === 1 ? "" : "s"}</p></div>
    <div class="panel" style="padding:12px 12px 2px">${searchBar("gs", "Search students, exams, classes, announcements", "")}<div class="gsr" id="gsr"></div></div>
    <div class="qa"><button data-go="exams"><span class="ic">${ic("plus2")}</span>New exam</button><button data-go="tutorials"><span class="ic">${ic("gradcap")}</span>Tutorials</button><button data-go="questions"><span class="ic">${ic("help")}</span>Add questions</button><button data-go="students"><span class="ic">${ic("users")}</span>Students</button><button data-go="results"><span class="ic">${ic("chart")}</span>Results</button></div>
    <div class="stats"><div class="stat"><div class="stat-ic">${ic("users")}</div><div class="stat-num">${users.length}</div><div class="stat-label">Students</div></div>
      <div class="stat"><div class="stat-ic">${ic("exam")}</div><div class="stat-num">${exams.filter((e) => e.published).length}<small style="font-size:.9rem;color:var(--muted)"> / ${exams.length}</small></div><div class="stat-label">Published</div></div>
      <div class="stat"><div class="stat-ic">${ic("bolt")}</div><div class="stat-num">${todayN}</div><div class="stat-label">Attempts today</div></div>
      <div class="stat"><div class="stat-ic">${ic("target")}</div><div class="stat-num">${avg}%</div><div class="stat-label">Average score</div></div></div>
    <div class="panel"><div class="panel-h"><h3>${ic("chart")}Attempts, last 7 days</h3></div><div class="bars">${days.map((d, i) => `<div class="${i === 6 ? "today" : ""}"><em>${per[i] || ""}</em><i style="height:${Math.round((per[i] / mx) * 78)}px"></i><small>${d.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 3)}</small></div>`).join("")}</div></div>
    <div class="cols"><div class="panel"><div class="panel-h"><h3>${ic("trophy")}Top today</h3></div><div id="dLb">${skel(3)}</div></div>
      <div class="panel"><div class="panel-h"><h3>Latest results</h3></div>${results.slice(0, 5).map((r) => `<div class="item"><div class="row sp"><b>${esc(r.username ? "@" + r.username : r.name || r.email)}</b><span class="tag ${r.pct >= 50 ? "ok" : "err"}">${r.pct}%</span></div><small>${esc(r.title)} · ${fmtMarks(r.score)}/${fmtMarks(r.total)} · ${fmtDate(r.createdAt)}</small></div>`).join("") || empty("No results yet.")}</div></div>`;
  $("s-dash").querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));
  $("gs").oninput = () => { const q = $("gs").value; if (!q.trim()) { $("gsr").innerHTML = ""; return; }
    const st = users.filter((u) => hit(q, u.name, u.username, u.email, u.className)).slice(0, 5), ex = exams.filter((e) => hit(q, e.title, e.subject, subjNames(e).join(" "))).slice(0, 5),
      cl = classes.filter((c) => hit(q, c.name, trackName(c.track))).slice(0, 5), an = anns.filter((a) => hit(q, a.title, a.body)).slice(0, 3);
    const grp = (t, arr, row) => (arr.length ? `<div class="grp">${t}</div>` + arr.map(row).join("") : "");
    $("gsr").innerHTML = grp("Students", st, (u) => `<button class="hitrow" data-hu="${u.id}">${avatar(u.photoURL, u.name || u.username)}<span class="grow"><b>${esc(u.name || "@" + u.username)}</b><small>${u.username ? "@" + esc(u.username) + " · " : ""}${esc(u.className || "No class")}</small></span></button>`)
      + grp("Exams", ex, (e) => `<button class="hitrow" data-he="${e.id}"><span class="grow"><b>${esc(e.title)}</b><small>${e.grouped ? subjNames(e).map(esc).join(" · ") : esc(e.subject)} · ${e.published ? "Published" : "Draft"}</small></span></button>`)
      + grp("Classes", cl, (c) => `<button class="hitrow" data-hc="${c.id}"><span class="grow"><b>${esc(c.name)}</b><small>${trackName(c.track)} · ${counts[c.id] || 0} students</small></span></button>`)
      + grp("Announcements", an, (a) => `<button class="hitrow" data-ha="${a.id}"><span class="grow"><b>${esc(a.title)}</b><small>${fmtDate(a.createdAt)}</small></span></button>`) || empty("Nothing found.");
    const g = (sel, fn) => $("gsr").querySelectorAll(sel).forEach((b) => (b.onclick = () => fn(b)));
    g("[data-hu]", (b) => openStudent(b.dataset.hu)); g("[data-he]", (b) => { F.ex.q = exams.find((e) => e.id === b.dataset.he).title; go("exams"); });
    g("[data-hc]", (b) => { F.cl.q = classes.find((c) => c.id === b.dataset.hc).name; go("classes"); }); g("[data-ha]", (b) => { F.an.q = anns.find((a) => a.id === b.dataset.ha).title; go("ann"); }); };
  getBoard("day").then((b) => { if ($("dLb")) $("dLb").innerHTML = boardHTML(b, "", 5); }).catch(() => { if ($("dLb")) $("dLb").innerHTML = empty("Could not load."); });
}

/* ---------- exams ---------- */
const splitMarks = (t, n) => { const base = Math.floor((t / n) * 100) / 100, a = Array(n).fill(base); a[0] = Math.round((t - base * (n - 1)) * 100) / 100; return a; };
const sumMarks = (subs) => Math.round(subs.reduce((a, s) => a + (Number(s.marks) || 0), 0) * 100) / 100;

// One form for both "create" and "edit". onSave(data) gets the finished exam fields.
function mountExamForm(box, ex, onSave, label) {
  const edit = !!ex, isComp = !!(edit && ex.comp && ex.comp.on), localDT = (ms) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); }; let kind = isComp ? 1 : edit && ex.pq && ex.pq.on ? 2 : 0; let grouped = edit ? !!ex.grouped : false, total = edit ? Number(ex.totalMarks) || ex.qCount || 100 : 100;
  let subs = edit && ex.grouped ? (ex.subjects || []).map((s) => ({ name: s.name, marks: Number(s.marks) || 0, take: (ex.takes && ex.takes[s.name]) || "" })) : [];
  const locked = (edit && ex.subjCounts) || {}, dl = "dl" + Math.random().toString(36).slice(2, 7);
  box.innerHTML = `<label class="l">Title</label><input data-f="title" value="${esc(edit ? ex.title : "")}" maxlength="80">
    ${edit ? "" : `<div class="seg3" data-f="mode"><button type="button" data-m="single" class="on">One subject</button><button type="button" data-m="group">Grouped (JAMB style)</button></div>`}
    <div data-f="single"><label class="l">Subject</label><select data-f="subject"></select></div><datalist id="${dl}"></datalist>
    <div data-f="group" class="hide"><label class="l">Subjects, their marks, and questions per attempt (empty = all)</label><div data-f="subs"></div>
      <div class="row" style="gap:8px"><input data-f="newsub" list="${dl}" placeholder="Add subject" style="margin:0" maxlength="60"><button type="button" class="btn ghost sm" data-f="addsub">Add</button></div><div class="drop" data-f="sugg" style="margin-top:10px"></div></div>
    <div class="panel" data-f="reach" style="margin:4px 0 12px;padding:10px 12px;font-size:.82rem"></div>
    <div class="cols"><div><label class="l">Total marks</label><input data-f="total" type="number" min="1" max="10000" step="any" value="${total}"></div></div>
    <div class="cols"><div><label class="l">Minutes</label><input data-f="dur" type="number" min="1" max="360" value="${edit ? ex.duration : 30}"></div>
      <div><label class="l">Attempts (0 = unlimited)</label><input data-f="att" type="number" min="0" max="99" value="${edit ? ex.maxAttempts || 0 : 0}"></div></div>
    <div data-f="takebox"><label class="l">Questions per attempt</label><input data-f="take" type="number" min="1" max="500" placeholder="All questions" value="${edit && !ex.grouped && ex.take ? ex.take : ""}"><p style="font-size:.78rem;margin:2px 0 12px">Empty gives every student all the questions. Add a bigger pool and set a number here: each student gets that many, picked at random, and the marks are shared across them. For grouped exams set it per subject above.</p></div>
    <label class="l">Type</label><div class="seg3" data-f="ctype"><button type="button" data-c="0" class="${kind === 0 ? "on" : ""}">Normal</button><button type="button" data-c="2" class="${kind === 2 ? "on" : ""}">Past question</button><button type="button" data-c="1" class="${kind === 1 ? "on" : ""}">Competition</button></div>
    <div data-f="pbox" class="${kind === 2 ? "" : "hide"}"><div class="cols"><div><label class="l">Year</label><input data-f="pyear" type="number" min="1980" max="2100" placeholder="2019" value="${edit && ex.pq && ex.pq.year ? ex.pq.year : ""}"></div><div><label class="l">Exam body</label><select data-f="pbody">${["JAMB", "WAEC", "NECO", "Post-UTME", "Other"].map((b) => `<option ${edit && ex.pq && ex.pq.body === b ? "selected" : ""}>${b}</option>`).join("")}</select></div></div><p style="font-size:.78rem;margin:2px 0 12px">Appears under Exams > Past questions for the classes that get this exam, grouped by subject, newest year first.</p></div>
    <div data-f="cbox" class="${kind === 1 ? "" : "hide"}"><label class="l">Closes at</label><input data-f="cend" type="datetime-local" value="${isComp ? localDT(ex.comp.endsAt) : ""}"><p style="font-size:.78rem;margin:2px 0 12px">Pinned on every student's Home and Exams page, with a live scoreboard for the classes that get this exam. Each student can write it once, only before this time.</p>
      <div class="cols"><div><label class="l">Number of winners</label><input data-f="cwin" type="number" min="1" max="10" value="${isComp && ex.comp.winners ? ex.comp.winners : 1}"></div></div>
      <label class="l">Prizes (one per line, 1st place first)</label><textarea data-f="cprz" rows="3" maxlength="400" placeholder="₦5,000 cash&#10;₦2,000 airtime">${esc(isComp && Array.isArray(ex.comp.prizes) ? ex.comp.prizes.join("\n") : "")}</textarea>
      <p style="font-size:.78rem;margin:2px 0 12px">One line is the same prize for every winner. Leave empty for no prize. When it closes, open <b>Hall of Fame</b> in this panel to review the scoreboard, verify and publish the winners, then announce them and message them.</p></div>
    <button type="button" class="btn full" data-f="save">${label}</button>`;
  const q = (n) => box.querySelector('[data-f="' + n + '"]');
  const pool = () => [...new Set(Object.values(subj).flat())];
  const draft = () => (grouped ? { grouped: true, subjects: subs, track: "auto" } : { grouped: false, subject: q("subject").value, track: "auto" });
  const paintReach = () => { const have = grouped ? subs.length : q("subject").value, ks = have ? reachKeys(draft()) : [];
    q("reach").innerHTML = !have ? "Choose the subject to see which classes get this exam."
      : ks.length ? `<b>Goes to:</b> ${ks.map((k) => esc(TRACKS[k].label)).join(", ")}${grouped ? "<br><small>A grouped exam goes only to a class that offers all its subjects.</small>" : ""}`
      : `<b style="color:var(--err)">No class gets this.</b> ${grouped ? "No class lists all of these subjects (check the Subjects tab)." : "No class lists this subject."}`; };
  const paint = () => {
    q("single").classList.toggle("hide", grouped); q("group").classList.toggle("hide", !grouped);
    box.querySelector("#" + dl).innerHTML = pool().map((s) => `<option value="${esc(s)}">`).join("");
    { const cur = q("subject").value || (edit && !ex.grouped ? ex.subject : ""), opts = pool(); if (cur && !opts.includes(cur)) opts.unshift(cur);
      q("subject").innerHTML = `<option value="">Choose subject</option>` + opts.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join(""); q("subject").value = cur; }
    q("subs").innerHTML = subs.length ? subs.map((s, i) => `<div class="subrow"><b>${esc(s.name)}</b><input type="number" min="0.01" step="any" data-sm="${i}" value="${s.marks}" aria-label="Marks for ${esc(s.name)}">${kind === 0 ? `<input type="number" min="1" step="1" data-st="${i}" value="${s.take || ""}" placeholder="All" title="Questions per attempt" aria-label="Questions per attempt for ${esc(s.name)}" style="width:76px">` : ""}${locked[s.name] ? "" : `<button type="button" class="btn red sm" data-rm="${i}" aria-label="Remove">${ic("x")}</button>`}</div>`).join("") : empty("No subject yet.");
    q("sugg").innerHTML = pool().filter((s) => !subs.some((x) => x.name === s)).map((s) => `<button type="button" class="fchip" data-sg="${esc(s)}">${ic("plus")}<span>${esc(s)}</span></button>`).join("");
    q("total").value = total;
    q("subs").querySelectorAll("[data-sm]").forEach((x) => (x.oninput = () => { subs[+x.dataset.sm].marks = Number(x.value) || 0; total = sumMarks(subs); q("total").value = total; }));
    q("subs").querySelectorAll("[data-st]").forEach((x) => (x.oninput = () => { subs[+x.dataset.st].take = x.value; }));
    q("takebox").classList.toggle("hide", grouped || kind !== 0);
    q("subs").querySelectorAll("[data-rm]").forEach((x) => (x.onclick = () => { subs.splice(+x.dataset.rm, 1); total = sumMarks(subs); paint(); }));
    q("sugg").querySelectorAll("[data-sg]").forEach((x) => (x.onclick = () => addSub(x.dataset.sg)));
    paintReach();
  };
  q("subject").onchange = paintReach;
  q("ctype").querySelectorAll("button").forEach((b) => (b.onclick = () => { kind = +b.dataset.c; q("ctype").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); q("cbox").classList.toggle("hide", kind !== 1); q("pbox").classList.toggle("hide", kind !== 2); paint(); }));
  const addSub = (name) => { name = String(name || "").trim(); if (!name) return; if (subs.some((s) => s.name.toLowerCase() === name.toLowerCase())) return toast("Already added", true);
    subs.push({ name, marks: subs.length ? subs[0].marks : 100, take: "" }); total = sumMarks(subs); q("newsub").value = ""; paint(); };
  q("addsub").onclick = () => addSub(q("newsub").value); q("newsub").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addSub(q("newsub").value); } };
  q("total").oninput = () => { total = Number(q("total").value) || 0; if (grouped && subs.length && total > 0) { splitMarks(total, subs.length).forEach((m, i) => (subs[i].marks = m)); q("subs").querySelectorAll("[data-sm]").forEach((x, i) => (x.value = subs[i].marks)); } };
  if (q("mode")) q("mode").querySelectorAll("button").forEach((b) => (b.onclick = () => { grouped = b.dataset.m === "group"; q("mode").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    if (grouped && !subs.length) { const first = (subj.all || [])[0]; if (first) { subs.push({ name: first, marks: 100 }); total = 100; } } paint(); }));
  if (edit && ex.grouped) grouped = true;
  q("save").onclick = safe(async () => {
    const title = q("title").value.trim(), duration = parseInt(q("dur").value, 10), maxAttempts = Math.max(0, parseInt(q("att").value, 10) || 0), tm = grouped ? sumMarks(subs) : Number(q("total").value);
    if (!title) return toast("Add a title", true);
    if (!(duration >= 1 && duration <= 360)) return toast("Minutes must be 1 to 360", true);
    if (!(tm > 0 && tm <= 10000)) return toast("Total marks must be more than 0", true);
    let data = { title, track: edit && ex.track ? ex.track : "auto", duration, maxAttempts, totalMarks: tm, grouped };
    if (kind === 2) { const year = parseInt(q("pyear").value, 10); if (!(year >= 1980 && year <= 2100)) return toast("Enter the year, for example 2019", true); data.pq = { on: true, year, body: q("pbody").value }; } else data.pq = { on: false };
    if (kind === 1) { const end = new Date(q("cend").value).getTime(); if (!end) return toast("Choose when the competition closes", true); if (isComp && ex.comp.verified) return toast("Its winners are already in the Hall of Fame. Tap Review again in Hall of Fame before changing the setup.", true); if (end <= Date.now() && !(isComp && ex.comp.endsAt === end)) return toast("The closing time must be in the future", true); data.comp = { ...(isComp ? ex.comp : {}), on: true, endsAt: end, winners: Math.max(1, Math.min(10, parseInt(q("cwin").value, 10) || 1)), prizes: q("cprz").value.split("\n").map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 10) }; data.maxAttempts = 1; } else data.comp = { on: false };
    data.take = 0; data.takes = {};
    if (kind === 0) { if (grouped) { for (const s of subs) { const raw = String(s.take || "").trim(), t = parseInt(raw, 10); if (raw && !(t >= 1)) return toast("Questions per attempt for " + s.name + " must be 1 or more", true); if (t >= 1) data.takes[s.name] = t; } }
      else { const raw = q("take").value.trim(), t = parseInt(raw, 10); if (raw && !(t >= 1)) return toast("Questions per attempt must be 1 or more", true); data.take = t >= 1 ? t : 0; } }
    if (grouped) { if (subs.length < 2) return toast("Add at least 2 subjects", true); if (subs.some((s) => !(s.marks > 0))) return toast("Every subject needs marks", true); data.subjects = subs.map((s) => ({ name: s.name, marks: Number(s.marks) })); data.subject = subs.map((s) => s.name).join(" · "); }
    else { const s = q("subject").value.trim(); if (!s) return toast("Choose a subject", true); data.subject = s; data.subjects = []; }
    q("save").disabled = true; try { await onSave(data); } finally { q("save").disabled = false; }
  });
  paint();
}

function renderExams() {
  $("s-exams").innerHTML = fold("New exam", '<div id="exForm"></div>', { icon: "plus2", open: !exams.length }) + fold("Create many exams", '<div id="bxForm"></div>', { icon: "copy", sub: "One batch, one prefix" }) + searchBar("exq", "Search exams by title or subject", F.ex.q, [{ id: "exst", value: F.ex.st, options: [["", "All status"], ["pub", "Published"], ["draft", "Draft"]] }, { id: "extr", value: F.ex.tr, options: GROUP_OPTS("All classes") }])
    + `<div class="panel-h" style="margin:4px 2px 10px"><h3>All exams</h3><span class="tag gray" id="excnt">${exams.length}</span></div><div id="elist"></div>`;
  mountExamForm($("exForm"), null, async (data) => {
    const L = loader("Creating exam"); try { await addDoc(collection(db, "exams"), { ...data, published: false, qCount: 0, subjCounts: {}, createdAt: serverTimestamp() }); await loadAll(); L.done(); }
    catch (e) { L.fail(); throw e; }
    toast("Exam created"); renderExams();
  }, "Create exam");
  const paintEx = () => {
  const list = exams.filter((e) => hit(F.ex.q, e.title, e.subject, subjNames(e).join(" ")) && (!F.ex.st || (F.ex.st === "pub") === !!e.published) && (!F.ex.tr || e.track === "all" || reachKeys(e).includes(F.ex.tr)));
  $("excnt").textContent = list.length === exams.length ? exams.length : list.length + " of " + exams.length;
  $("elist").innerHTML = list.length ? list.map((e) => `<div class="item"><div class="row sp"><b>${esc(e.title)}</b><span>${e.comp && e.comp.on ? '<span class="tag warn">Competition</span> ' : ""}${e.pq && e.pq.on ? `<span class="tag">${esc(e.pq.body || "PQ")} ${esc(e.pq.year)}</span> ` : ""}${statusTag(e)}</span></div><small>${examMeta(e)}</small>
    <div class="wrapb"><button class="btn sm" data-m="${e.id}">${ic("plus")}Questions</button><button class="btn ghost sm" data-e="${e.id}">${ic("edit")}Edit</button><button class="btn ghost sm" data-p="${e.id}">${e.published ? "Unpublish" : "Publish"}</button><button class="btn red sm" data-x="${e.id}">${ic("trash")}</button></div></div>`).join("") : empty(exams.length ? "No exams match." : "No exams yet.");
  $("elist").querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => openQuestions(b.dataset.m)));
  $("elist").querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => editExam(exams.find((x) => x.id === b.dataset.e))));
  $("elist").querySelectorAll("[data-p]").forEach((b) => (b.onclick = safe(async () => { const e = exams.find((x) => x.id === b.dataset.p);
    if (!e.published && !examReady(e)) return toast(poolShort(e) || (e.grouped ? "Every subject needs at least one question" : "Add questions first"), true);
    await updateDoc(doc(db, "exams", e.id), { published: !e.published }); e.published = !e.published; toast(e.published ? "Published" : "Unpublished"); renderExams(); })));
  $("elist").querySelectorAll("[data-x]").forEach((b) => (b.onclick = safe(async () => { const e = exams.find((x) => x.id === b.dataset.x);
    if (!(await confirmBox({ title: "Delete this exam?", message: e.title + " and its questions.", confirmText: "Delete", danger: true }))) return;
    const L = loader("Deleting exam", ["Questions", "Exam"]); try { const s = await getDocs(collection(db, "exams", e.id, "questions")); L.step(1);
      for (let i = 0; i < s.docs.length; i += 400) { const bt = writeBatch(db); s.docs.slice(i, i + 400).forEach((d) => bt.delete(d.ref)); await bt.commit(); }
      await deleteDoc(doc(db, "exams", e.id)); await loadAll(); L.done(); } catch (er) { L.fail(); throw er; } renderExams(); })));
  };
  $("exq").oninput = () => { F.ex.q = $("exq").value; paintEx(); }; $("exst").onchange = () => { F.ex.st = $("exst").value; paintEx(); }; $("extr").onchange = () => { F.ex.tr = $("extr").value; paintEx(); };
  paintEx();
  mountBulkExams($("bxForm"), paintEx);
}
function editExam(e) {
  $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:12px"><h3>Edit exam</h3><button class="btn ghost sm" id="mx">Close</button></div><div id="edForm"></div>`;
  openModal();
  mountExamForm($("edForm"), e, async (data) => { await updateDoc(doc(db, "exams", e.id), data); Object.assign(e, data); if (cur && cur.id === e.id) cur = e; closeLayer(); toast("Saved"); go(curTab, "pop", cur && cur.id); }, "Save changes");
}

/* ---------- questions ---------- */
const okSvg = (s) => typeof s === "string" && /^<svg[\s>]/i.test(s.trim()) && !/<\s*(script|style|foreignObject|image|use|a|iframe)\b|\son\w+\s*=|javascript:|href\s*=|xlink/i.test(s);
const ordKey = (q) => q.ord || (q.createdAt && q.createdAt.seconds ? q.createdAt.seconds * 1000 : 9e15);
const LET = ["a", "b", "c", "d"];

function renderQuestions() {
  if (cur) return renderWs();
  if (!exams.length) { $("s-questions").innerHTML = `<div class="panel"><p class="empty">No exams yet.</p><button class="btn" id="goNew">${ic("plus")}Create an exam</button></div>`; $("goNew").onclick = () => go("exams"); return; }
  $("s-questions").innerHTML = fold("Bulk import: prompt and one CSV", '<div id="bqBox"></div>', { icon: "sparkles", sub: "Many exams at once" }) + searchBar("qxq", "Search exams to add questions", F.qx.q, [{ id: "qxs", value: F.qx.st, options: [["", "All status"], ["pub", "Published"], ["draft", "Draft"], ["empty", "No questions yet"]] }]) + '<div id="xg"></div>';
  const paint = () => { const list = exams.filter((e) => hit(F.qx.q, e.title, e.subject, subjNames(e).join(" ")) && (!F.qx.st || (F.qx.st === "empty" ? !(e.qCount > 0) : (F.qx.st === "pub") === !!e.published)));
    $("xg").innerHTML = list.length ? `<div class="xgrid">${list.map((e) => `<button class="xcard" data-x="${e.id}"><div class="row sp"><b>${esc(e.title)}</b>${statusTag(e)}</div><small>${e.grouped ? subjNames(e).map(esc).join(" · ") : esc(e.subject)}</small>
      <div class="row sp"><small>${e.qCount || 0} questions · ${fmtMarks(totalOf(e))} marks</small><span style="color:var(--primary)">${ic("arrow")}</span></div></button>`).join("")}</div>` : empty("No exams match.");
    $("xg").querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => openQuestions(b.dataset.x))); };
  $("qxq").oninput = () => { F.qx.q = $("qxq").value; paint(); }; $("qxs").onchange = () => { F.qx.st = $("qxs").value; paint(); }; paint();
  mountBulkQ($("bqBox"), paint);
}

async function renderWs() {
  const e = cur, g = e.grouped; tgt = g ? (subjNames(e).includes(tgt) ? tgt : subjNames(e)[0]) : e.subject;
  $("s-questions").innerHTML = `<button class="btn ghost sm" id="qback" style="margin-bottom:12px">${ic("back")}Exams</button><div class="panel" id="wsSum"></div>${g ? '<div class="tabs sub" id="wsTabs"></div>' : ""}<div id="wsPv"></div>
    ${fold("Add one question", toolAdd(), { icon: "plus2" })}
    ${fold("Generate with AI", toolAI(), { icon: "sparkles", sub: "From a topic" })}
    ${fold("Pictures or PDF", toolFile(), { icon: "camera", sub: "Snap or upload, AI makes the questions" })}
    ${fold("Bulk import", toolBulk(), { icon: "upload", sub: "Paste text, CSV or Excel" })}
    ${searchBar("wsq", "Search questions in this exam", F.wq)}<div id="wsList">${skel(4)}</div>`;
  $("wsq").oninput = () => { F.wq = $("wsq").value; paintList(); };
  $("qback").onclick = () => (history.state && history.state.ex ? history.back() : go("questions"));
  wireAdd(); wireAI(); wireFile(); wireBulk(); paintSum(); paintTabs(); paintPv();
  try { await reloadQs(true); } catch (er) { $("wsList").innerHTML = empty("Could not load questions."); return; }
  if (cur !== e) return; paintSum(); paintTabs(); paintList();
}
async function reloadQs(sync) {
  const s = await getDocs(collection(db, "exams", cur.id, "questions"));
  qs = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => ordKey(a) - ordKey(b));
  const sc = {}; qs.forEach((q) => { const k = cur.grouped ? q.subject : cur.subject; if (k) sc[k] = (sc[k] || 0) + 1; });
  if (sync && (cur.qCount !== qs.length || JSON.stringify(cur.subjCounts || {}) !== JSON.stringify(sc))) { await updateDoc(doc(db, "exams", cur.id), { qCount: qs.length, subjCounts: sc }); cur.qCount = qs.length; cur.subjCounts = sc; }
}
function paintSum() {
  const e = cur, g = e.grouped; if (!$("wsSum")) return;
  $("wsSum").innerHTML = `<div class="row sp"><h3 style="font-size:1.02rem">${esc(e.title)}</h3>${statusTag(e)}</div><p style="font-size:.82rem;margin-top:4px">${hasTake(e) ? qLine(e) : (e.qCount || 0) + " question" + (e.qCount === 1 ? "" : "s")} · ${fmtMarks(totalOf(e))} marks${g ? "" : " · " + eachMark(e, e.subject) + " each"} · ${e.duration} min</p>${poolShort(e) ? `<p style="font-size:.8rem;margin-top:6px;color:var(--warn)">${esc(poolShort(e))}. Add more questions before publishing.</p>` : ""}
    ${g ? `<div class="bk">${subjNames(e).map((n) => `<div><span>${esc(n)}</span><span>${countOf(e, n)} q${takeFor(e, n) ? " · " + takeFor(e, n) + " per attempt" : ""} · ${fmtMarks(markOf(e, n))} marks · ${eachMark(e, n)} each</span></div>`).join("")}</div>` : ""}`;
}
function paintTabs() {
  const box = $("wsTabs"); if (!box) return;
  box.innerHTML = subjNames(cur).map((n) => `<button data-s="${esc(n)}" class="${n === tgt ? "on" : ""}">${esc(n)} <span style="opacity:.7">${countOf(cur, n)}</span></button>`).join("");
  box.querySelectorAll("button").forEach((b) => (b.onclick = () => { tgt = b.dataset.s; paintTabs(); paintList(); }));
}
function paintList() {
  const box = $("wsList"); if (!box) return; const g = cur.grouped, base = g ? qs.filter((q) => q.subject === tgt) : qs, list = base.filter((q) => hit(F.wq, q.text, q.explanation, LET.map((k) => (q.options || {})[k]).join(" ")));
  box.innerHTML = `<div class="panel-h" style="margin:14px 2px 10px"><h3>${g ? esc(tgt) : "Questions"}</h3><span class="tag gray">${list.length === base.length ? list.length : list.length + " of " + base.length}</span></div>` + (list.length ? list.map((q) => `<div class="qrow" data-q="${q.id}"><div class="qrow-h"><span class="n">${base.indexOf(q) + 1}</span><span class="t"${dirAttr(q.text)}>${rich(q.text, { math: isMathSubject(q.subject || cur.subject) })}</span><span class="tag ok">${String(q.correct).toUpperCase()}</span></div>
    <div class="qrow-b">${okSvg(q.diagramSvg) ? q.diagramSvg.replace("<svg", '<svg class="dg"') : ""}${LET.map((k) => `<div class="o ${k === q.correct ? "c" : ""}"${dirAttr(q.options[k])}>${k.toUpperCase()}. ${rich(q.options[k], { math: isMathSubject(q.subject || cur.subject) })}</div>`).join("")}${q.explanation ? `<div class="o inl"${dirAttr(q.explanation)}>${ic("bulb")} ${rich(q.explanation, { math: isMathSubject(q.subject || cur.subject) })}</div>` : ""}
      <div class="wrapb"><button class="btn ghost sm" data-ed="${q.id}">${ic("edit")}Edit</button><button class="btn red sm" data-dl="${q.id}">${ic("trash")}</button></div></div></div>`).join("") : empty(base.length ? "No questions match." : "Nothing here yet."));
  box.querySelectorAll(".qrow-h").forEach((h) => (h.onclick = () => h.parentElement.classList.toggle("open")));
  box.querySelectorAll("[data-ed]").forEach((b) => (b.onclick = () => editQ(qs.find((x) => x.id === b.dataset.ed))));
  box.querySelectorAll("[data-dl]").forEach((b) => (b.onclick = safe(async () => { if (!(await confirmBox({ title: "Delete question?", confirmText: "Delete", danger: true }))) return;
    const L = loader("Deleting"); try { await deleteDoc(doc(db, "exams", cur.id, "questions", b.dataset.dl)); await reloadQs(true); L.done(); } catch (e) { L.fail(); throw e; } paintSum(); paintTabs(); paintList(); })));
}
function editQ(q) {
  const g = cur.grouped;
  $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:12px"><h3>Edit question</h3><button class="btn ghost sm" id="mx">Close</button></div>
    <textarea id="eq" rows="3">${esc(q.text)}</textarea>${LET.map((k) => `<input id="eo-${k}" value="${esc(q.options[k])}" aria-label="Option ${k.toUpperCase()}">`).join("")}
    <div class="cols"><select id="ec">${LET.map((k) => `<option value="${k}" ${q.correct === k ? "selected" : ""}>Answer: ${k.toUpperCase()}</option>`).join("")}</select>
    ${g ? `<select id="es">${subjNames(cur).map((n) => `<option ${q.subject === n ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>` : "<span></span>"}</div>
    <input id="ee" value="${esc(q.explanation || "")}" placeholder="Explanation"><button class="btn full" id="esv">Save</button>`;
  openModal();
  $("esv").onclick = safe(async () => {
    const text = $("eq").value.trim(), o = {}; LET.forEach((k) => (o[k] = $("eo-" + k).value.trim()));
    if (!text || Object.values(o).some((v) => !v)) return toast("Fill the question and four options", true);
    const L = loader("Saving"); try { await updateDoc(doc(db, "exams", cur.id, "questions", q.id), { text, options: o, correct: $("ec").value, explanation: $("ee").value.trim(), subject: g ? $("es").value : cur.subject }); await reloadQs(true); L.done(); } catch (e) { L.fail(); throw e; }
    closeLayer(); toast("Saved"); paintSum(); paintTabs(); paintList();
  });
}

/* ----- preview (review before anything is saved) ----- */
function setPreview(items, source, errors = [], notes = []) {
  const seen = new Set(qs.map((q) => norm(q.text))), out = []; let dups = 0;
  items.forEach((it) => { const k = norm(it.text); if (!k || seen.has(k)) { dups++; return; } seen.add(k); out.push({ ...it, subject: cur.grouped ? it.subject || tgt : cur.subject }); });
  pv = out.length ? { source, items: out, errors, dups, notes } : null; paintPv();
  if (!out.length) toast(dups ? "Already in this exam" : "No questions found", true); else $("wsPv").scrollIntoView({ behavior: "smooth", block: "start" });
}
function paintPv() {
  const box = $("wsPv"); if (!box) return; if (!pv) { box.innerHTML = ""; return; }
  const g = cur.grouped, names = subjNames(cur), guess = pv.items.filter((i) => i.guess).length, n = pv.items.length;
  box.innerHTML = `<div class="panel"><div class="panel-h"><h3>${ic("checkc")}Review ${n} question${n === 1 ? "" : "s"}</h3><button class="btn ghost sm" id="pvX">Discard</button></div>
    ${guess ? `<p style="font-size:.8rem;margin-bottom:10px;color:var(--warn)">${guess} answer${guess > 1 ? "s" : ""} picked by AI. Check the marked ones.</p>` : ""}${pv.dups ? `<p style="font-size:.78rem;margin-bottom:10px">${pv.dups} already in this exam, skipped.</p>` : ""}
    ${(pv.notes || []).length ? `<p style="font-size:.78rem;margin-bottom:10px;color:var(--warn);line-height:1.5">${pv.notes.map(esc).join("<br>")}</p>` : ""}
    ${pv.errors.length ? fold(pv.errors.length + " skipped", `<div style="font-size:.8rem;color:var(--muted);line-height:1.6">${pv.errors.map(esc).join("<br>")}</div>`, { icon: "warn" }) : ""}
    ${pv.items.map((it, i) => `<div class="pv ${it.guess ? "guess" : ""}"><div class="row"><div class="t"${dirAttr(it.text)}><b>${i + 1}.</b> ${rich(it.text, { math: isMathSubject(it.subject || cur.subject) })}</div><button class="btn ghost sm" data-r="${i}" aria-label="Remove">${ic("x")}</button></div>
      ${okSvg(it.diagramSvg) ? `<div class="qfig">${it.diagramSvg}</div>` : ""}${LET.map((k) => `<div class="o ${k === it.correct ? "c" : ""}"${dirAttr(it.options[k])}>${k.toUpperCase()}. ${rich(it.options[k], { math: isMathSubject(it.subject || cur.subject) })}</div>`).join("")}
      <div><select data-pc="${i}">${LET.map((k) => `<option value="${k}" ${it.correct === k ? "selected" : ""}>Answer ${k.toUpperCase()}</option>`).join("")}</select>${g ? `<select data-ps="${i}">${names.map((s) => `<option ${it.subject === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>` : ""}${it.guess ? '<span class="tag">AI picked</span>' : ""}</div></div>`).join("")}
    <button class="btn full" id="pvAdd">Add ${n} question${n === 1 ? "" : "s"}</button></div>`;
  $("pvX").onclick = () => { pv = null; paintPv(); };
  box.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { pv.items.splice(+b.dataset.r, 1); if (!pv.items.length) pv = null; paintPv(); }));
  box.querySelectorAll("[data-pc]").forEach((s) => (s.onchange = () => { const it = pv.items[+s.dataset.pc]; it.correct = s.value; it.guess = false; paintPv(); }));
  box.querySelectorAll("[data-ps]").forEach((s) => (s.onchange = () => { pv.items[+s.dataset.ps].subject = s.value; }));
  $("pvAdd").onclick = safe(async () => { const items = pv.items; await saveItems(items); pv = null; paintPv(); toast(items.length + " question" + (items.length === 1 ? "" : "s") + " added"); });
}
async function saveItems(items) {
  const L = loader("Saving", ["Preparing", "Saving questions", "Updating exam"]);
  try {
    L.step(0); const base = Date.now(), col = collection(db, "exams", cur.id, "questions"); L.step(1, items.length + " question" + (items.length === 1 ? "" : "s"));
    for (let i = 0; i < items.length; i += 400) {
      const bt = writeBatch(db);
      items.slice(i, i + 400).forEach((it, j) => { const d = { text: String(it.text).slice(0, 2000), options: it.options, correct: it.correct, explanation: String(it.explanation || "").slice(0, 600), subject: cur.grouped ? it.subject || tgt : cur.subject, ord: base + i + j, createdAt: serverTimestamp() };
        if (okSvg(it.diagramSvg)) d.diagramSvg = it.diagramSvg; bt.set(doc(col), d); });
      await bt.commit(); L.pct(30 + Math.round((Math.min(items.length, i + 400) / items.length) * 50));
    }
    L.step(2); await reloadQs(true); L.done();
  } catch (e) { L.fail(); throw e; }
  paintSum(); paintTabs(); paintList();
}
const mapAI = (q) => ({ text: q.questionText, options: q.options, correct: q.correctAnswer, explanation: q.explanation || "", subject: q.subject || "", diagramSvg: q.diagramSvg, guess: q.fromSource === false });

/* ----- tool 1: add one ----- */
const toolAdd = () => `<textarea id="qx" rows="2" placeholder="Question"></textarea>${LET.map((k) => `<input id="o${k}" placeholder="Option ${k.toUpperCase()}">`).join("")}
  <div class="cols"><select id="qc">${LET.map((k) => `<option value="${k}">Answer: ${k.toUpperCase()}</option>`).join("")}</select><input id="qe" placeholder="Explanation (optional)"></div><button class="btn full" id="qadd">Add question</button>`;
function wireAdd() {
  $("qadd").onclick = safe(async () => {
    const text = $("qx").value.trim(), o = {}; LET.forEach((k) => (o[k] = $("o" + k).value.trim()));
    if (!text || Object.values(o).some((v) => !v)) return toast("Fill the question and four options", true);
    if (qs.some((q) => norm(q.text) === norm(text))) return toast("That question is already in this exam", true);
    await saveItems([{ text, options: o, correct: $("qc").value, explanation: $("qe").value.trim(), subject: tgt }]);
    $("qx").value = $("qe").value = ""; LET.forEach((k) => ($("o" + k).value = "")); toast("Question added"); $("qx").focus();
  });
}

/* ----- tool 2: AI from a topic ----- */
const toolAI = () => `<input id="gt" placeholder="Topic"><div class="cols"><select id="gd"><option value="medium">Medium</option><option value="easy">Easy</option><option value="hard">Hard</option><option value="mixed">Mixed</option></select><input id="gc" type="number" min="1" max="12" value="5" aria-label="How many"></div><button class="btn full" id="gen">${ic("sparkles")}Generate</button>`;
async function callAI(payload) {
  const r = await fetch(API_URL + "/api/ai-generate", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (await auth.currentUser.getIdToken()) }, body: JSON.stringify(payload) });
  let j; try { j = await r.json(); } catch (e) { throw new Error(r.status === 413 ? "Files are too big. Send fewer pages at a time." : "The server did not answer. Check the deployment and OPENROUTER_API_KEY."); }
  if (!j.ok) throw new Error(j.message || "AI failed"); return j;
}
function wireAI() {
  $("gen").onclick = safe(async () => {
    const topic = $("gt").value.trim(); if (!topic) return toast("Type a topic", true);
    const L = loader("Writing questions", ["Sending request", "Writing questions", "Checking answers"]);
    try { L.step(0); const mine = cur.grouped ? qs.filter((q) => q.subject === tgt) : qs; L.step(1, "This can take a moment");
      const j = await callAI({ subject: tgt, topic, className: TRACKS[cur.track] ? TRACKS[cur.track].label : "", difficulty: $("gd").value, count: Math.max(1, Math.min(12, parseInt($("gc").value, 10) || 5)), style: "JAMB UTME style", avoid: mine.slice(-40).map((q) => q.text.slice(0, 70)) });
      L.step(2); L.done(); setPreview(j.questions.map(mapAI), "AI");
    } catch (e) { L.fail(); throw e; }
  });
}

/* ----- tool 3: pictures or PDF ----- */
const toolFile = () => `<div class="wrapb" style="margin:0 0 12px"><label class="btn ghost" for="pf-img">${ic("camera")}Pictures</label><label class="btn ghost" for="pf-pdf">${ic("file")}PDF</label></div>
  <input type="file" id="pf-img" class="hide" accept="image/*" multiple><input type="file" id="pf-pdf" class="hide" accept="application/pdf" multiple>
  <div class="drop" id="fl"></div><label class="chk2"><input type="checkbox" id="fdg">Redraw diagrams</label><button class="btn full" id="fgo" disabled>${ic("sparkles")}Make questions</button>`;
const fileB64 = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = () => rej(new Error("Could not read " + f.name)); r.readAsDataURL(f); });
function toJPEG(file, max = 1800) {
  return new Promise((res, rej) => { const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k), c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.82).split(",")[1]); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Could not read " + (file.name || "that picture") + ". Try a JPG or PNG.")); }; img.src = url; });
}
function makeBatches(files) {
  const out = []; let b = [], sz = 0;
  for (const f of files) { if (f.kind === "pdf") { if (b.length) out.push(b); b = []; sz = 0; out.push([f]); continue; }
    if (b.length >= 6 || sz + f.b64.length > 3400000) { out.push(b); b = []; sz = 0; } b.push(f); sz += f.b64.length; }
  if (b.length) out.push(b); return out;
}
function pfPaint() {
  if (!$("fl")) return;
  $("fl").innerHTML = pfiles.map((f, i) => `<span class="fchip">${ic(f.kind === "pdf" ? "file" : "image")}<span>${esc(f.name)}</span><button type="button" data-fr="${i}" aria-label="Remove">${ic("x")}</button></span>`).join("");
  $("fl").querySelectorAll("[data-fr]").forEach((b) => (b.onclick = () => { pfiles.splice(+b.dataset.fr, 1); pfPaint(); })); $("fgo").disabled = !pfiles.length;
}
function wireFile() {
  pfPaint();
  $("pf-img").onchange = safe(async (ev) => {
    const list = [...ev.target.files].filter((f) => f.type.startsWith("image/")); ev.target.value = ""; if (!list.length) return;
    if (pfiles.length + list.length > 24) return toast("Up to 24 files at a time", true);
    const L = loader("Preparing pictures"); try { for (let i = 0; i < list.length; i++) { pfiles.push({ kind: "img", mime: "image/jpeg", name: list[i].name || "picture " + (pfiles.length + 1), b64: await toJPEG(list[i]) }); L.pct(Math.round(((i + 1) / list.length) * 95)); } L.done(); } catch (e) { L.fail(); pfPaint(); throw e; }
    pfPaint();
  });
  $("pf-pdf").onchange = safe(async (ev) => {
    const list = [...ev.target.files]; ev.target.value = ""; if (!list.length) return;
    const L = loader("Preparing PDF"); try { for (const f of list) { if (f.size > 3.2 * 1024 * 1024) { toast(f.name + " is over 3 MB. Split it or snap its pages.", true); continue; } pfiles.push({ kind: "pdf", mime: "application/pdf", name: f.name, b64: await fileB64(f) }); } L.done(); } catch (e) { L.fail(); throw e; }
    pfPaint();
  });
  $("fgo").onclick = safe(async () => {
    if (!pfiles.length) return; const batches = makeBatches(pfiles), all = [], errs = [];
    const L = loader("Reading your files", ["Preparing", "Reading questions", "Checking answers", "Building the list"]);
    try {
      L.step(0, pfiles.length + " file" + (pfiles.length === 1 ? "" : "s")); L.step(1, "This can take up to a minute");
      for (let i = 0; i < batches.length; i++) {
        if (batches.length > 1) L.msg("Part " + (i + 1) + " of " + batches.length);
        try { const j = await callAI({ mode: "import", subject: cur.grouped ? tgt : cur.subject, subjects: cur.grouped ? subjNames(cur) : [], diagrams: $("fdg").checked, files: batches[i].map((f) => ({ mime: f.mime, data: f.b64 })) }); all.push(...j.questions); }
        catch (e) { errs.push((batches.length > 1 ? "Part " + (i + 1) + ": " : "") + window.friendly(e)); }
        L.pct(Math.round(((i + 1) / batches.length) * 80));
      }
      if (!all.length) throw new Error(errs[0] || "No questions found. Try a clearer picture.");
      L.step(2); L.step(3); L.done(); pfiles = []; pfPaint(); setPreview(all.map(mapAI), "Pictures", errs);
    } catch (e) { L.fail(); throw e; }
  });
}

/* ----- tool 4: bulk import ----- */
const BULK_GUIDE = `<div class="guide"><ul><li>Number each question, then put A to D on their own lines.</li><li>Add <b>Answer: B</b>. An <b>Explanation:</b> line is optional.</li><li>Leave a blank line between questions.</li><li>Grouped exam: put <b>Subject: Physics</b> on its own line before that subject's questions.</li><li>Excel or CSV columns: <b>Question, A, B, C, D, Answer, Explanation, Subject</b>. Answer is a letter A to D. Subject is optional. Save CSV as <b>UTF-8</b> (Excel: CSV UTF-8) so Arabic, Yoruba, Hausa and symbols such as ₂ ⁻¹ stay intact.</li><li>Formatting works in questions, options and explanations: <b>&lt;u&gt;</b>underline<b>&lt;/u&gt;</b>, <b>&lt;b&gt;</b>, <b>&lt;i&gt;</b>, <b>&lt;sub&gt;</b>, <b>&lt;sup&gt;</b> and <b>&lt;br&gt;</b>. Any other tag is shown as plain text.</li></ul>
<pre>1. What is the SI unit of force?
A. Joule
B. Newton
C. Watt
D. Pascal
Answer: B
Explanation: Force is measured in newtons.</pre></div>`;
const toolBulk = () => fold("Import guide", BULK_GUIDE, { icon: "info" }) + `<textarea id="bk" rows="7" placeholder="Paste questions"></textarea>
  <div class="wrapb" style="margin:0 0 10px"><label class="btn ghost" for="bkfile">${ic("sheet")}CSV or Excel</label><button class="btn ghost" id="bktpl">${ic("download")}Template</button></div><input type="file" id="bkfile" class="hide" accept=".csv,.xlsx,.xls"><button class="btn full" id="bkgo">Preview</button>`;
const TEMPLATE = [["Question", "A", "B", "C", "D", "Answer", "Explanation", "Subject"], ["What is the SI unit of force?", "Joule", "Newton", "Watt", "Pascal", "B", "Force is measured in newtons.", "Physics"], ["Which gas do plants take in for photosynthesis?", "Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen", "C", "", "Biology"]];
const pickSubject = (name) => { if (!cur.grouped) return cur.subject; const n = String(name || "").trim().toLowerCase(); return canonSubject(name, subjNames(cur)) || subjNames(cur).find((s) => s.toLowerCase() === n) || (n && subjNames(cur).find((s) => s.toLowerCase().includes(n) || n.includes(s.toLowerCase()))) || tgt; };
// Tells the admin when a file's Subject column does not match the exam it is being added to (e.g. the Physics file into an English exam).
const subjectNotes = (counts) => { const notes = []; for (const [name, n] of counts) notes.push("\u201c" + name + "\u201d (" + n + " row" + (n === 1 ? "" : "s") + ") is not a subject of this exam, so " + (n === 1 ? "it was" : "they were") + " added to \u201c" + (cur.grouped ? tgt : cur.subject) + "\u201d."); return notes; };
function parseBulk(text) {
  const lines = String(text).replace(/\r/g, "").split("\n"), items = [], errors = []; let c = null, mode = "", subjectNow = "", n = 0;
  const optRe = /^\s*\(?([A-Da-d])[.):]\s*(.*)$/, ansRe = /^\s*(?:answer|ans|correct(?:\s+answer)?)\s*[:=\-]?\s*\(?([A-Da-d])\)?(?:[.\s]|$)/i, expRe = /^\s*(?:explanation|exp|reason|solution)\s*[:=\-]\s*(.*)$/i, subRe = /^\s*subject\s*[:=]\s*(.+)$/i, numRe = /^\s*(?:q(?:uestion)?\s*)?(\d{1,3})\s*[.):\-]\s*(.+)$/i;
  const flush = () => { if (!c) return; n++; const miss = LET.filter((k) => !c.options[k]);
    if (!c.text) errors.push("Question " + n + ": no question text"); else if (miss.length) errors.push("Question " + n + ": missing option " + miss.join(", ").toUpperCase()); else if (!c.correct) errors.push("Question " + n + ": no Answer line");
    else items.push({ text: c.text, options: c.options, correct: c.correct, explanation: c.explanation, subject: pickSubject(c.subject), guess: false }); c = null; mode = ""; };
  for (const raw of lines) {
    const line = raw.trim(); if (!line) { mode = ""; continue; } let m;
    if ((m = subRe.exec(line))) { flush(); subjectNow = m[1].trim(); continue; }
    if (c && (m = expRe.exec(line))) { c.explanation = m[1].trim(); mode = "exp"; continue; }
    if (c && (m = ansRe.exec(line))) { c.correct = m[1].toLowerCase(); mode = ""; continue; }
    if (c && (m = optRe.exec(line))) { c.options[m[1].toLowerCase()] = m[2].trim(); mode = "opt:" + m[1].toLowerCase(); continue; }
    const nm = numRe.exec(line), started = c && (c.correct || Object.keys(c.options).length);
    if (c && mode === "exp" && !nm) { c.explanation += " " + line; continue; }
    if (c && mode.startsWith("opt:") && !nm) { c.options[mode.slice(4)] += " " + line; continue; }
    if (c && !started) { c.text += " " + line; continue; }
    flush(); c = { text: nm ? nm[2].trim() : line, options: {}, correct: "", explanation: "", subject: subjectNow }; mode = "";
  }
  flush(); return { items, errors };
}
function rowsToItems(rows) {
  if (!rows.length) return { items: [], errors: ["The file is empty."] };
  const head = rows[0].map((x) => String(x).trim().toLowerCase()), at = (...n) => { for (const k of n) { const i = head.indexOf(k); if (i >= 0) return i; } return -1; };
  let ix = { q: at("question", "questions"), a: at("a"), b: at("b"), c: at("c"), d: at("d"), ans: at("answer", "ans", "correct"), exp: at("explanation", "exp"), s: at("subject") }, body = rows;
  if (ix.q >= 0 && ix.a >= 0 && ix.d >= 0 && ix.ans >= 0) body = rows.slice(1); else ix = { q: 0, a: 1, b: 2, c: 3, d: 4, ans: 5, exp: 6, s: 7 };
  const items = [], errors = [], odd = new Map();
  body.forEach((r, i) => { const v = (k) => (ix[k] >= 0 && r[ix[k]] != null ? String(r[ix[k]]).trim() : ""), row = i + 1 + (body === rows ? 0 : 1); if (!r.some((x) => String(x).trim())) return;
    const o = { a: v("a"), b: v("b"), c: v("c"), d: v("d") }, text = v("q"), raw = v("ans"); let correct = /^[a-d]$/i.test(raw) ? raw.toLowerCase() : /^[1-4]$/.test(raw) ? LET[+raw - 1] : LET.find((k) => o[k] && norm(o[k]) === norm(raw)) || "";
    if (!text) return errors.push("Row " + row + ": no question"); if (LET.some((k) => !o[k])) return errors.push("Row " + row + ": needs options A to D"); if (!correct) return errors.push("Row " + row + ": Answer must be A, B, C or D");
    const sn = v("s"); if (sn && !(cur.grouped ? canonSubject(sn, subjNames(cur)) : sameSubject(sn, cur.subject))) odd.set(sn, (odd.get(sn) || 0) + 1);
    items.push({ text, options: o, correct, explanation: v("exp"), subject: pickSubject(sn), guess: false }); });
  return { items, errors, notes: subjectNotes(odd) };
}
function wireBulk() {
  $("bkgo").onclick = safe(() => { const t = $("bk").value.trim(); if (!t) return toast("Paste questions or choose a file", true); const L = loader("Checking questions"); let r; try { r = parseBulk(t); L.done(); } catch (e) { L.fail(); throw e; } setPreview(r.items, "Bulk", r.errors); });
  $("bkfile").onchange = safe(async (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
    const L = loader("Reading file", ["Opening", "Checking questions"]); let r; try { L.step(0); const buf = await f.arrayBuffer();
      if (/\.(csv|tsv|txt)$/i.test(f.name) || /^text\//.test(f.type)) r = rowsToItems(parseCSV(decodeText(buf).text)); // UTF-8 first, so Arabic, Yoruba, Hausa and ₂ ⁻¹ survive
      else { const X = await loadXLSX(); L.step(1); const wb = X.read(buf, { type: "array", codepage: 65001 }); r = rowsToItems(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", blankrows: false, raw: false })); }
      L.done(); } catch (e) { L.fail(); throw e; }
    setPreview(r.items, "File", r.errors, r.notes); });
  $("bktpl").onclick = safe(async () => { const L = loader("Preparing template"); try { await saveXLSX("prephub-questions-template.xlsx", [["Questions", TEMPLATE]]); L.done(); } catch (e) { L.fail(); throw e; } });
}

/* ---------- bulk exams: one batch, many single-subject exams ---------- */
const lsGet = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const poolSubjects = () => [...new Set(Object.values(subj).flat())];
function mountBulkExams(box, repaint) {
  let kind = 0, picked = [], manual = {}, removed = new Set(), rows = [];
  const val = (n) => box.querySelector('[data-b="' + n + '"]');
  const init = () => {
    kind = 0; picked = []; manual = {}; removed = new Set(); rows = [];
    box.innerHTML = `<p style="font-size:.82rem;margin-bottom:12px">One draft exam per subject, all single-subject. Competitions are made one at a time.</p>
      <label class="l">Subjects (one exam each)</label><div class="drop" data-b="chips"></div>
      <div class="row" style="gap:8px"><input data-b="newsub" placeholder="Other subject" maxlength="60" style="margin:0"><button type="button" class="btn ghost sm" data-b="addsub">Add</button></div>
      <label class="l" style="margin-top:14px">Title prefix (optional)</label><input data-b="prefix" maxlength="50" placeholder="Mock 1" value="${esc(lsGet("jp_bx_prefix"))}">
      <div class="cols"><div><label class="l">Order</label><select data-b="order"><option value="prefix">Prefix first</option><option value="subject">Subject first</option></select></div>
        <div><label class="l">Separator</label><select data-b="sep"><option value="dash">Dash ( – )</option><option value="hyphen">Hyphen ( - )</option><option value="colon">Colon ( : )</option><option value="space">Space</option></select></div></div>
      <div class="cols"><div><label class="l">Numbered copies per subject</label><input data-b="copies" type="number" min="1" max="30" value="1"></div><div><label class="l">Start at number</label><input data-b="start" type="number" min="1" max="999" value="1"></div></div>
      <p style="font-size:.78rem;margin:2px 0 12px">1 means no number. 3 gives Mock 1, Mock 2, Mock 3 for every subject.</p>
      <label class="l">Or paste lines: Title | Subject | minutes | marks</label><textarea data-b="paste" rows="3" placeholder="Week 1 Test | Physics&#10;Week 1 Test | Chemistry | 20 | 20"></textarea>
      <label class="chk2"><input type="checkbox" data-b="pfx">Add the prefix to pasted titles too</label>
      <div class="cols"><div><label class="l">Minutes</label><input data-b="dur" type="number" min="1" max="360" value="30"></div><div><label class="l">Total marks</label><input data-b="tm" type="number" min="1" max="10000" step="any" value="100"></div></div>
      <div class="cols"><div><label class="l">Attempts (0 = unlimited)</label><input data-b="att" type="number" min="0" max="99" value="0"></div><div data-b="takew"><label class="l">Questions per attempt</label><input data-b="take" type="number" min="1" max="500" placeholder="All"></div></div>
      <label class="l">Type</label><div class="seg3" data-b="kind"><button type="button" data-k="0" class="on">Normal</button><button type="button" data-k="2">Past question</button></div>
      <div data-b="pbox" class="hide"><div class="cols"><div><label class="l">Year</label><input data-b="pyear" type="number" min="1980" max="2100" placeholder="2019"></div><div><label class="l">Exam body</label><select data-b="pbody">${["JAMB", "WAEC", "NECO", "Post-UTME", "Other"].map((b) => `<option>${b}</option>`).join("")}</select></div></div></div>
      <div class="panel-h" style="margin:8px 2px 10px"><h3>Review</h3><span class="tag gray" data-b="cnt">0</span></div><div data-b="tbl"></div>
      <button type="button" class="btn full" data-b="go" disabled>Create exams</button>`;
    wire(); paintChips();
  };
  const titleOf = (t, order, sep, prefix) => (!prefix ? t : order === "subject" ? t + sep + prefix : prefix + sep + t);
  const rebuild = () => {
    const prefix = val("prefix").value.trim(), order = val("order").value, sep = SEPS[val("sep").value], pq = kind === 2 ? { body: val("pbody").value, year: val("pyear").value } : null;
    const gen = buildTitles({ subjects: picked, prefix, order, sep, copies: val("copies").value, start: val("start").value, pq });
    const pasted = parseExamLines(val("paste").value, poolSubjects()).filter((r) => r.title || r.subject).map((r) => {
      let t = r.title; if (!t) t = buildTitles({ subjects: [r.subject], prefix, order, sep, pq })[0].title; else if (val("pfx").checked && prefix) t = titleOf(t, order, sep, prefix).slice(0, 80);
      return { ...r, title: t }; });
    rows = [...gen, ...pasted].filter((r) => !removed.has(r.key)).map((r) => ({ ...r, title: manual[r.key] != null ? manual[r.key] : r.title }));
    paintTbl();
  };
  const paintTbl = () => {
    const have = new Set(exams.map((e) => norm(e.title))), seen = new Set();
    rows.forEach((r) => { const k = norm(r.title); r.dup = have.has(k) ? "exists" : seen.has(k) ? "twice" : ""; seen.add(k); r.reach = r.subject ? reachKeys({ grouped: false, subject: r.subject }).length : 0; });
    val("cnt").textContent = rows.length;
    val("tbl").innerHTML = rows.length ? rows.map((r, i) => `<div class="item"><div class="row" style="gap:8px"><input data-bt="${i}" value="${esc(r.title)}" maxlength="80" aria-label="Exam title" style="margin:0;flex:1"><button type="button" class="btn red sm" data-bx="${i}" aria-label="Remove">${ic("x")}</button></div>
      <small style="display:block;margin-top:6px">${r.subject ? esc(r.subject) : '<span class="tag err">No subject</span>'}${r.minutes ? " · " + r.minutes + " min" : ""}${r.marks ? " · " + r.marks + " marks" : ""} ${r.dup === "exists" ? '<span class="tag warn">Title already used</span>' : r.dup === "twice" ? '<span class="tag warn">Repeated here</span>' : ""}${r.subject && !r.reach ? ' <span class="tag err">No class gets this</span>' : ""}</small></div>`).join("") : empty("Pick subjects or paste lines to see the exams here.");
    val("tbl").querySelectorAll("[data-bt]").forEach((x) => (x.onchange = () => { const r = rows[+x.dataset.bt]; manual[r.key] = x.value.trim(); r.title = manual[r.key]; paintTbl(); }));
    val("tbl").querySelectorAll("[data-bx]").forEach((x) => (x.onclick = () => { removed.add(rows[+x.dataset.bx].key); rebuild(); }));
    val("go").disabled = !rows.length; val("go").textContent = rows.length ? "Create " + rows.length + " exam" + (rows.length === 1 ? "" : "s") : "Create exams";
  };
  const paintChips = () => {
    const all = [...new Set([...poolSubjects(), ...picked])];
    val("chips").innerHTML = all.length ? all.map((s) => `<button type="button" class="btn sm ${picked.includes(s) ? "" : "ghost"}" data-sg="${esc(s)}">${esc(s)}</button>`).join("") : "<small>No subjects yet. Add them in the Subjects tab, or type one below.</small>";
    val("chips").querySelectorAll("[data-sg]").forEach((b) => (b.onclick = () => { const s = b.dataset.sg; picked = picked.includes(s) ? picked.filter((x) => x !== s) : [...picked, s]; paintChips(); }));
    rebuild();
  };
  const wire = () => {
    const reset = () => { manual = {}; rebuild(); };
    ["prefix", "order", "sep", "copies", "start", "pyear", "pbody"].forEach((n) => { val(n).oninput = reset; val(n).onchange = reset; });
    val("paste").oninput = rebuild; val("pfx").onchange = rebuild;
    const add = () => { const s = val("newsub").value.trim(); if (!s) return; if (!picked.some((x) => x.toLowerCase() === s.toLowerCase())) picked.push(canonSubject(s, poolSubjects()) || s); val("newsub").value = ""; paintChips(); };
    val("addsub").onclick = add; val("newsub").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } };
    val("kind").querySelectorAll("button").forEach((b) => (b.onclick = () => { kind = +b.dataset.k; val("kind").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); val("pbox").classList.toggle("hide", kind !== 2); val("takew").classList.toggle("hide", kind !== 0); manual = {}; rebuild(); }));
    val("go").onclick = safe(create);
  };
  const create = async () => {
    const dur = parseInt(val("dur").value, 10), tm = Number(val("tm").value), att = Math.max(0, parseInt(val("att").value, 10) || 0);
    if (!(dur >= 1 && dur <= 360)) return toast("Minutes must be 1 to 360", true);
    if (!(tm > 0 && tm <= 10000)) return toast("Total marks must be more than 0", true);
    let take = 0, pq = { on: false };
    if (kind === 2) { const year = parseInt(val("pyear").value, 10); if (!(year >= 1980 && year <= 2100)) return toast("Enter the year, for example 2019", true); pq = { on: true, year, body: val("pbody").value }; }
    else { const raw = val("take").value.trim(); take = parseInt(raw, 10) || 0; if (raw && !(take >= 1)) return toast("Questions per attempt must be 1 or more", true); }
    if (!rows.length) return;
    if (rows.some((r) => !r.title.trim())) return toast("Every exam needs a title", true);
    if (rows.some((r) => !r.subject)) return toast("Every exam needs a subject. Check your pasted lines.", true);
    const dups = rows.filter((r) => r.dup).length;
    if (dups && !(await confirmBox({ title: dups + " title" + (dups > 1 ? "s" : "") + " already used", message: "Create them anyway?", confirmText: "Create" }))) return;
    const L = loader("Creating exams", ["Saving"]), made = [];
    try {
      for (let i = 0; i < rows.length; i += 400) {
        const bt = writeBatch(db);
        rows.slice(i, i + 400).forEach((r) => { const ref = doc(collection(db, "exams")); made.push({ id: ref.id, title: r.title, subject: r.subject });
          bt.set(ref, { title: r.title, track: "auto", duration: r.minutes || dur, maxAttempts: att, totalMarks: r.marks || tm, grouped: false, subject: r.subject, subjects: [], pq, comp: { on: false }, take, takes: {}, published: false, qCount: 0, subjCounts: {}, createdAt: serverTimestamp() }); });
        await bt.commit();
      }
      await loadAll(); L.done();
    } catch (e) { L.fail(); throw e; }
    lsSet("jp_bx_prefix", val("prefix").value.trim()); if (repaint) repaint(); done(made);
  };
  const done = (made) => {
    box.innerHTML = `<div class="panel-h"><h3>${ic("checkc")}Created ${made.length} exam${made.length === 1 ? "" : "s"}</h3></div><p style="font-size:.82rem;margin-bottom:10px">They are drafts. Add questions, then publish.</p>
      ${made.map((m) => `<div class="item"><div class="row sp"><b>${esc(m.title)}</b><button type="button" class="btn sm" data-m="${m.id}">${ic("plus")}Questions</button></div><small>${esc(m.subject)}</small></div>`).join("")}
      <button type="button" class="btn ghost full" data-b="more">Make more</button>`;
    box.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => openQuestions(b.dataset.m))); val("more").onclick = init;
  };
  init();
}

/* ---------- prompt builder + one CSV for many exams ---------- */
let lastImport = null;   // [{ examId, ids }] so the last import can be undone
async function syncCounts(e) {
  const s = await getDocs(collection(db, "exams", e.id, "questions")), sc = {};
  s.docs.forEach((d) => { const k = e.grouped ? d.data().subject : e.subject; if (k) sc[k] = (sc[k] || 0) + 1; });
  await updateDoc(doc(db, "exams", e.id), { qCount: s.size, subjCounts: sc }); e.qCount = s.size; e.subjCounts = sc;
}
async function writeQuestions(e, items) {
  const col = collection(db, "exams", e.id, "questions"), base = Date.now(), ids = [];
  for (let i = 0; i < items.length; i += 400) {
    const bt = writeBatch(db);
    items.slice(i, i + 400).forEach((it, j) => { const ref = doc(col); ids.push(ref.id);
      bt.set(ref, { text: String(it.text).slice(0, 2000), options: it.options, correct: it.correct, explanation: String(it.explanation || "").slice(0, 600), subject: e.grouped ? it.subject : e.subject, ord: base + i + j, createdAt: serverTimestamp() }); });
    await bt.commit();
  }
  return ids;
}
const copyText = async (t) => { try { await navigator.clipboard.writeText(t); } catch (e) { const ta = document.createElement("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (_) {} ta.remove(); } toast("Copied"); };
function mountBulkQ(box, repaint) {
  let tick = new Set(), cfg = {}, asked = new Map(), codes = new Map(), loaded = [], assign = {}, existing = new Map(), editing = null, seq = 0, srch = "", mode = "each";
  const fid = "bqf" + Math.random().toString(36).slice(2, 7), v = (n) => box.querySelector('[data-q="' + n + '"]');
  const exCount = (e, n) => (e.grouped ? countOf(e, n) : e.qCount || 0);
  const conf = (e, n) => { const k = e.id + "|" + n; return cfg[k] || (cfg[k] = { count: suggestCount(e, n, exCount(e, n)), diff: "medium", topic: "" }); };
  box.innerHTML = `<div data-q="undo"></div>
    <div class="panel-h" style="margin:0 2px 10px"><h3>1. Make the prompt</h3></div>
    <p style="font-size:.82rem;margin-bottom:10px">Tick the exams, set the numbers, copy the prompt into ChatGPT or Gemini, then import the CSV it gives you.</p>
    ${searchBar("bqs", "Search your exams", "")}<div data-q="elist" style="max-height:240px;overflow:auto;margin-bottom:10px"></div><div data-q="nums"></div>
    <div class="cols"><div><label class="l">Exam style</label><select data-q="style">${["JAMB UTME", "WAEC", "NECO", "Post-UTME", "General"].map((s) => `<option>${s}</option>`).join("")}</select></div><div><label class="l">Class level</label><input data-q="level" value="SS3 / UTME candidates" maxlength="60"></div></div>
    <label class="l">Extra instructions (optional)</label><textarea data-q="notes" rows="2" placeholder="For example: use Nigerian names and places in word problems"></textarea>
    <div class="seg3" data-q="mode"><button type="button" data-m="each" class="on">One prompt per subject</button><button type="button" data-m="all">One combined prompt</button></div>
    <button type="button" class="btn full" data-q="build">${ic("sparkles")}Build prompt</button><div data-q="prompts" style="margin-top:12px"></div>
    <div class="panel-h" style="margin:18px 2px 10px"><h3>2. Import the CSV</h3></div>
    <div class="wrapb" style="margin:0 0 10px"><label class="btn ghost" for="${fid}">${ic("sheet")}CSV or Excel</label></div><input type="file" id="${fid}" class="hide" accept=".csv,.tsv,.txt,.xlsx,.xls" multiple>
    <textarea data-q="paste" rows="5" placeholder="Or paste the CSV here"></textarea>
    <div class="wrapb" style="margin:0 0 10px"><button type="button" class="btn ghost" data-q="addp">Add pasted CSV</button><button type="button" class="btn ghost" data-q="clear">Clear</button></div><div data-q="rev"></div>`;
  hydrate(box);

  const paintList = () => {
    const list = exams.filter((e) => hit(srch, e.title, e.subject, subjNames(e).join(" ")));
    v("elist").innerHTML = list.length ? list.map((e) => `<label class="chk2" style="display:flex;align-items:flex-start;gap:8px;margin:0 0 8px"><input type="checkbox" data-te="${e.id}" ${tick.has(e.id) ? "checked" : ""}><span><b style="font-size:.86rem">${esc(e.title)}</b><small style="display:block">${subjNames(e).map(esc).join(" · ")} · ${e.qCount || 0} q${e.published ? "" : " · draft"}</small></span></label>`).join("") : empty("No exams match.");
    v("elist").querySelectorAll("[data-te]").forEach((c) => (c.onchange = () => { c.checked ? tick.add(c.dataset.te) : tick.delete(c.dataset.te); paintNums(); }));
  };
  const diffOpts = (cur) => [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"], ["mixed", "Mixed"]].map(([k, t]) => `<option value="${k}" ${cur === k ? "selected" : ""}>${t}</option>`).join("");
  const tickedRows = () => exams.filter((e) => tick.has(e.id)).flatMap((e) => subjNames(e).map((n) => ({ e, n, c: conf(e, n) })));
  const paintNums = () => {
    const rs = tickedRows();
    v("nums").innerHTML = rs.length ? rs.map(({ e, n, c }, i) => `<div class="item"><b style="font-size:.86rem">${esc(e.title)}${e.grouped ? " · " + esc(n) : ""}</b><small style="display:block;margin-bottom:6px">Has ${exCount(e, n)} question${exCount(e, n) === 1 ? "" : "s"}${takeFor(e, n) ? " · " + takeFor(e, n) + " per attempt" : ""}. Questions to write:</small>
      <div class="cols"><input type="number" min="0" max="300" data-nc="${i}" value="${c.count}" aria-label="How many questions"><select data-nd="${i}" aria-label="Difficulty">${diffOpts(c.diff)}</select></div><input data-nt="${i}" value="${esc(c.topic)}" maxlength="120" placeholder="Focus topic (optional)" style="margin-bottom:0"></div>`).join("") : "";
    v("nums").querySelectorAll("[data-nc]").forEach((x) => (x.oninput = () => { rs[+x.dataset.nc].c.count = Math.max(0, Math.min(300, parseInt(x.value, 10) || 0)); }));
    v("nums").querySelectorAll("[data-nd]").forEach((x) => (x.onchange = () => { rs[+x.dataset.nd].c.diff = x.value; }));
    v("nums").querySelectorAll("[data-nt]").forEach((x) => (x.oninput = () => { rs[+x.dataset.nt].c.topic = x.value.trim(); }));
  };
  box.querySelector("#bqs").oninput = (ev) => { srch = ev.target.value; paintList(); };
  v("mode").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.m; v("mode").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }));
  v("build").onclick = safe(async () => {
    const rs = tickedRows(); if (!rs.length) return toast("Tick at least one exam", true);
    const codeOf = new Map(); exams.filter((e) => tick.has(e.id)).forEach((e, i) => codeOf.set(e.id, "E" + (i + 1)));
    const bySubj = new Map(); rs.forEach(({ e, n }) => { const k = subjKey(n); (bySubj.get(k) || bySubj.set(k, new Set()).get(k)).add(e.id); });
    const withExam = [...bySubj.values()].some((s) => s.size > 1);
    codes = new Map(); asked = new Map(); rs.forEach(({ e, n, c }) => { codes.set(codeOf.get(e.id), e.id); if (c.count > 0) asked.set(e.id + "|" + n, c.count); });
    const built = buildPrompts({ rows: rs.map(({ e, n, c }) => ({ code: codeOf.get(e.id), examTitle: e.title, subject: n, count: c.count, difficulty: c.diff, topic: c.topic })), style: v("style").value, level: v("level").value.trim(), notes: v("notes").value, mode, withExam });
    if (!built.length) return toast("Every count is 0. Type how many questions you want.", true);
    v("prompts").innerHTML = (built.some((b) => b.total > 40) ? '<p style="font-size:.78rem;margin-bottom:10px">Replies of more than about 40 rows often get cut off. When that happens, send the continue prompt.</p>' : "")
      + built.map((b, i) => `<div class="item"><div class="row sp"><b style="font-size:.88rem">${esc(b.label)}</b><span class="tag gray">${b.total} q</span></div><textarea readonly rows="5" style="margin:8px 0">${esc(b.text)}</textarea><div class="wrapb"><button type="button" class="btn sm" data-pc="${i}">${ic("copy")}Copy prompt</button><button type="button" class="btn ghost sm" data-pk="${i}">Copy continue prompt</button></div></div>`).join("");
    v("prompts").querySelectorAll("[data-pc]").forEach((b) => (b.onclick = () => copyText(built[+b.dataset.pc].text)));
    v("prompts").querySelectorAll("[data-pk]").forEach((b) => (b.onclick = () => copyText(continuePrompt())));
    hydrate(v("prompts"));
  });

  /* ----- import ----- */
  const addRows = (items) => { items.forEach((it) => loaded.push({ ...it, id: ++seq })); };
  const splitT = (t) => { const i = t.indexOf("|"); return [t.slice(0, i), t.slice(i + 1)]; };
  const gkey = (it) => String(it.exam || "").toUpperCase() + "¦" + subjKey(it.subject);
  const autoTarget = (it) => {
    if (it.exam) { const id = codes.get(String(it.exam).toUpperCase()); const e = (id && exams.find((x) => x.id === id)) || exams.find((x) => norm(x.title) === norm(it.exam));
      if (e) { const n = canonSubject(it.subject, subjNames(e)) || (!e.grouped ? e.subject : ""); return n ? e.id + "|" + n : ""; } }
    const hits = exams.filter((e) => canonSubject(it.subject, subjNames(e))), tk = hits.filter((e) => tick.has(e.id)), pick = tk.length === 1 ? tk : hits.length === 1 ? hits : [];
    return pick.length ? pick[0].id + "|" + canonSubject(it.subject, subjNames(pick[0])) : "";
  };
  const groupsNow = () => {
    const map = new Map(); loaded.forEach((it) => { const k = gkey(it); (map.get(k) || map.set(k, { k, items: [] }).get(k)).items.push(it); });
    const gs = [...map.values()].map((g) => ({ ...g, target: g.k in assign ? assign[g.k] : autoTarget(g.items[0]) })), seen = new Map();
    gs.forEach((g) => g.items.forEach((it) => { it.dup = false; if (it.error || !g.target) return; const eid = splitT(g.target)[0]; if (!seen.has(eid)) seen.set(eid, new Set(existing.get(eid) || []));
      const s = seen.get(eid), k = norm(it.text); if (s.has(k)) it.dup = true; else s.add(k); }));
    return gs;
  };
  const refresh = async () => {
    const need = [...new Set(groupsNow().map((g) => g.target && splitT(g.target)[0]).filter(Boolean))].filter((id) => !existing.has(id));
    if (need.length) await Promise.all(need.map(async (id) => { const s = await getDocs(collection(db, "exams", id, "questions")); existing.set(id, new Set(s.docs.map((d) => norm(d.data().text)))); }));
    paintRev();
  };
  const itemHTML = (it, sn) => {
    const math = { math: isMathSubject(sn || it.subject) };
    if (editing === it.id) return `<div class="pv"><textarea data-ex="t" rows="3">${esc(it.text)}</textarea>${LET.map((k) => `<input data-ex="${k}" value="${esc(it.options[k] || "")}" placeholder="Option ${k.toUpperCase()}">`).join("")}
      <div class="cols"><select data-ex="c">${it.correct ? "" : '<option value="">Answer?</option>'}${LET.map((k) => `<option value="${k}" ${it.correct === k ? "selected" : ""}>Answer: ${k.toUpperCase()}</option>`).join("")}</select><input data-ex="e" value="${esc(it.explanation || "")}" placeholder="Explanation"></div>
      <div class="wrapb"><button type="button" class="btn sm" data-es="${it.id}">Save</button><button type="button" class="btn ghost sm" data-ec="1">Cancel</button></div></div>`;
    return `<div class="pv ${it.error ? "guess" : ""}" style="${it.dup ? "opacity:.55" : ""}"><div class="row"><div class="t"${dirAttr(it.text)}><b>${it.rowNo}.</b> ${rich(it.text || "(empty)", math)}</div><button type="button" class="btn ghost sm" data-ie="${it.id}" aria-label="Edit">${ic("edit")}</button><button type="button" class="btn ghost sm" data-ir="${it.id}" aria-label="Remove">${ic("x")}</button></div>
      ${it.error ? `<small style="color:var(--err)">${esc(it.error)}</small>` : LET.map((k) => `<div class="o ${k === it.correct ? "c" : ""}"${dirAttr(it.options[k])}>${k.toUpperCase()}. ${rich(it.options[k] || "", math)}</div>`).join("")}${it.dup ? "<small>Already in this exam, skipped.</small>" : ""}</div>`;
  };
  const targetOpts = (cur) => exams.flatMap((e) => subjNames(e).map((n) => ({ id: e.id + "|" + n, label: e.title + (e.grouped ? " · " + n : "") })))
    .map((t) => `<option value="${esc(t.id)}" ${t.id === cur ? "selected" : ""}>${esc(t.label)}</option>`).join("");
  const paintRev = () => {
    const rev = v("rev"); if (!loaded.length) { rev.innerHTML = ""; return; }
    const gs = groupsNow(), good = gs.reduce((a, g) => a + (g.target ? g.items.filter((it) => !it.error && !it.dup).length : 0), 0), bad = loaded.filter((it) => it.error).length, dups = loaded.filter((it) => it.dup).length, lost = gs.filter((g) => !g.target).length;
    rev.innerHTML = `<div class="panel"><div class="panel-h"><h3>${ic("checkc")}Review ${loaded.length} row${loaded.length === 1 ? "" : "s"}</h3><button type="button" class="btn ghost sm" data-q="discard">Discard</button></div>
      ${bad ? `<p style="font-size:.8rem;margin-bottom:10px;color:var(--warn)">${bad} row${bad === 1 ? "" : "s"} need fixing. Tap edit on a red row, or they are skipped.</p>` : ""}${dups ? `<p style="font-size:.78rem;margin-bottom:10px">${dups} already in their exam, skipped.</p>` : ""}${lost ? `<p style="font-size:.8rem;margin-bottom:10px;color:var(--warn)">Choose an exam for ${lost} group${lost === 1 ? "" : "s"} below.</p>` : ""}
      ${gs.map((g, gi) => { const [eid, sn] = g.target ? splitT(g.target) : ["", ""], e = eid && exams.find((x) => x.id === eid), ok = g.items.filter((it) => !it.error && !it.dup), ask = asked.get(g.target), first = g.items[0];
        const pool = e ? exCount(e, sn) + ok.length : 0, tk = e ? takeFor(e, sn) : 0, errs = g.items.filter((it) => it.error), goodItems = g.items.filter((it) => !it.error);
        return `<div class="panel" style="margin-bottom:10px"><div class="row sp"><b style="font-size:.9rem">${esc(first.subject || "No subject")}${first.exam ? " (" + esc(first.exam) + ")" : ""}</b><span class="tag ${ask && ok.length < ask ? "warn" : "gray"}">${ok.length}${ask ? " of " + ask + " asked" : " ready"}</span></div>
          <select data-ga="${gi}" style="margin:8px 0"><option value="">Choose where these go</option>${targetOpts(g.target)}</select>
          ${e ? `<small style="display:block;margin-bottom:8px">Pool after import: ${pool}${tk ? " · " + tk + " per attempt" + (pool < tk ? " (too few)" : "") : ""}</small>` : ""}
          ${errs.map((it) => itemHTML(it, sn)).join("")}
          ${goodItems.length ? `<details ${goodItems.some((it) => it.id === editing) ? "open" : ""}><summary style="cursor:pointer;font-size:.84rem;margin:4px 0 8px">Show ${goodItems.length} question${goodItems.length === 1 ? "" : "s"}</summary>${goodItems.map((it) => itemHTML(it, sn)).join("")}</details>` : ""}</div>`; }).join("")}
      <button type="button" class="btn full" data-q="imp" ${good ? "" : "disabled"}>Add ${good} question${good === 1 ? "" : "s"}</button></div>`;
    hydrate(rev);
    rev.querySelector('[data-q="discard"]').onclick = () => { loaded = []; assign = {}; editing = null; paintRev(); };
    rev.querySelectorAll("[data-ga]").forEach((s) => (s.onchange = () => { assign[gs[+s.dataset.ga].k] = s.value; refresh(); }));
    rev.querySelectorAll("[data-ir]").forEach((b) => (b.onclick = () => { loaded = loaded.filter((it) => it.id !== +b.dataset.ir); refresh(); }));
    rev.querySelectorAll("[data-ie]").forEach((b) => (b.onclick = () => { editing = +b.dataset.ie; paintRev(); }));
    rev.querySelectorAll("[data-ec]").forEach((b) => (b.onclick = () => { editing = null; paintRev(); }));
    rev.querySelectorAll("[data-es]").forEach((b) => (b.onclick = () => {
      const it = loaded.find((x) => x.id === +b.dataset.es), pv = b.closest(".pv"), g = (n) => pv.querySelector('[data-ex="' + n + '"]').value.trim(), o = {}; LET.forEach((k) => (o[k] = g(k)));
      if (!g("t") || LET.some((k) => !o[k]) || !g("c")) return toast("Fill the question, four options and the answer", true);
      Object.assign(it, { text: g("t"), options: o, correct: g("c"), explanation: g("e"), error: "" }); editing = null; refresh(); }));
    rev.querySelector('[data-q="imp"]').onclick = safe(() => doImport(gs));
  };
  const doImport = async (gs) => {
    const byEx = new Map(), used = new Set();
    gs.forEach((g) => { if (!g.target) return; const [eid, sn] = splitT(g.target); g.items.forEach((it) => { if (it.error || it.dup) return; used.add(it.id); (byEx.get(eid) || byEx.set(eid, []).get(eid)).push({ ...it, subject: sn }); }); });
    if (!byEx.size) return toast("Nothing to add yet", true);
    const L = loader("Adding questions", ["Saving questions", "Updating exams"]), done = []; let n = 0;
    try {
      for (const [eid, items] of byEx) { const e = exams.find((x) => x.id === eid); done.push({ examId: eid, ids: await writeQuestions(e, items) }); n += items.length; }
      L.step(1); for (const d of done) await syncCounts(exams.find((x) => x.id === d.examId)); L.done();
    } catch (e) { L.fail(); if (done.length) { lastImport = done; drawUndo(); if (repaint) repaint(); } throw e; }
    lastImport = done; done.forEach((d) => existing.delete(d.examId)); loaded = loaded.filter((it) => !used.has(it.id)); editing = null;
    toast(n + " question" + (n === 1 ? "" : "s") + " added to " + done.length + " exam" + (done.length === 1 ? "" : "s")); drawUndo(); if (repaint) repaint(); refresh();
  };
  const drawUndo = () => {
    const u = v("undo"), n = lastImport ? lastImport.reduce((a, d) => a + d.ids.length, 0) : 0;
    u.innerHTML = n ? `<div class="panel" style="margin-bottom:12px"><div class="row sp"><span style="font-size:.84rem">${n} question${n === 1 ? "" : "s"} added in the last import</span><button type="button" class="btn red sm" data-q="undob">Undo</button></div></div>` : "";
    if (n) u.querySelector('[data-q="undob"]').onclick = safe(async () => {
      if (!(await confirmBox({ title: "Undo the last import?", message: "The " + n + " questions it added will be deleted.", confirmText: "Undo", danger: true }))) return;
      const L = loader("Removing questions", ["Deleting", "Updating exams"]);
      try { for (const d of lastImport) { for (let i = 0; i < d.ids.length; i += 400) { const bt = writeBatch(db); d.ids.slice(i, i + 400).forEach((id) => bt.delete(doc(db, "exams", d.examId, "questions", id))); await bt.commit(); } }
        L.step(1); for (const d of lastImport) { const e = exams.find((x) => x.id === d.examId); if (e) await syncCounts(e); } L.done();
      } catch (e) { L.fail(); throw e; }
      lastImport = null; existing.clear(); toast("Import undone"); drawUndo(); if (repaint) repaint(); refresh();
    });
  };
  box.querySelector("#" + fid).onchange = safe(async (ev) => {
    const files = [...ev.target.files]; ev.target.value = ""; if (!files.length) return;
    const L = loader("Reading files", ["Opening", "Checking questions"]);
    try { for (const f of files) { const buf = await f.arrayBuffer(); let rows;
        if (/\.(csv|tsv|txt)$/i.test(f.name) || /^text\//.test(f.type)) rows = parseCSV(stripFences(decodeText(buf).text));
        else { const X = await loadXLSX(); L.step(1); const wb = X.read(buf, { type: "array", codepage: 65001 }); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", blankrows: false, raw: false }); }
        addRows(parseMulti(rows, f.name)); }
      L.done(); } catch (e) { L.fail(); throw e; }
    if (!loaded.length) toast("No questions found in that file", true); await refresh();
  });
  v("addp").onclick = safe(async () => { const t = v("paste").value.trim(); if (!t) return toast("Paste the CSV first", true); const n = loaded.length; addRows(parseMulti(parseCSV(stripFences(t)), "pasted")); v("paste").value = ""; if (loaded.length === n) toast("No questions found in that text", true); await refresh(); });
  v("clear").onclick = () => { loaded = []; assign = {}; editing = null; v("paste").value = ""; paintRev(); };
  paintList(); paintNums(); drawUndo();
}

/* ---------- students ---------- */
const avgOf = (u) => (u.totalExams ? Math.round((u.sumPct || 0) / u.totalExams) : 0);
const studentRows = (u) => [u.name || "", u.username || "", u.email || "", u.className || "", trackName(u.track), u.totalExams || 0, u.totalExams ? avgOf(u) : "", liveStreak(u), u.bestStreak || 0, ts(u.createdAt) ? ts(u.createdAt).toISOString().slice(0, 10) : ""];
const STUDENT_HEAD = ["Name", "Username", "Email", "Class", "Category", "Exams taken", "Average %", "Current streak", "Best streak", "Joined"];
const SORTS = { name: (a, b) => String(a.name || a.username).localeCompare(String(b.name || b.username)), avg: (a, b) => (b.totalExams ? avgOf(b) : -1) - (a.totalExams ? avgOf(a) : -1), exams: (a, b) => (b.totalExams || 0) - (a.totalExams || 0), new: (a, b) => ((ts(b.createdAt) || 0) - (ts(a.createdAt) || 0)), streak: (a, b) => liveStreak(b) - liveStreak(a) };
const filteredUsers = () => { const t = sQuery.trim().toLowerCase(); return users.filter((u) => (!sClass || (sClass === "none" ? !u.classId : u.classId === sClass)) && (!t || ((u.name || "") + " " + (u.username || "") + " " + (u.email || "")).toLowerCase().includes(t))).sort(SORTS[sSort] || SORTS.name); };
function renderStudents() {
  $("s-students").innerHTML = `<div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap"><input id="ssearch" type="search" placeholder="Search name, username or email" value="${esc(sQuery)}" style="margin:0;flex:1;min-width:150px"><select id="sclass" style="margin:0;width:auto;max-width:190px"><option value="">All classes</option>${classes.map((c) => `<option value="${c.id}" ${sClass === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}<option value="none" ${sClass === "none" ? "selected" : ""}>No class</option></select><select id="ssort" style="margin:0;width:auto;max-width:150px">${[["name", "A to Z"], ["avg", "Top average"], ["exams", "Most exams"], ["streak", "Best streak"], ["new", "Newest"]].map(([v, l]) => `<option value="${v}" ${sSort === v ? "selected" : ""}>${l}</option>`).join("")}</select><button class="btn" id="sx">${ic("sheet")}XLSX</button></div>
    <div class="panel-h" style="margin:0 2px 10px"><h3>Students</h3><span class="tag gray" id="scnt"></span></div><div id="slist"></div>`;
  $("ssearch").oninput = () => { sQuery = $("ssearch").value; paintStudents(); }; $("sclass").onchange = () => { sClass = $("sclass").value; paintStudents(); }; $("ssort").onchange = () => { sSort = $("ssort").value; paintStudents(); };
  $("sx").onclick = safe(async () => { const list = filteredUsers(); if (!list.length) return toast("No students to export", true);
    const L = loader("Preparing file"); try { await saveXLSX("students.xlsx", [["Students", [STUDENT_HEAD, ...list.map(studentRows)]]]); L.done(); } catch (e) { L.fail(); throw e; } toast("Exported " + list.length + " student" + (list.length === 1 ? "" : "s")); });
  paintStudents();
}
function paintStudents() {
  const list = filteredUsers(); $("scnt").textContent = list.length;
  $("slist").innerHTML = list.length ? list.map((u) => `<button class="sprow" data-u="${u.id}">${avatar(u.photoURL, u.name || u.username)}<span class="grow"><b>${esc(u.name || "@" + u.username)}</b><small>${u.username ? "@" + esc(u.username) + " · " : ""}${esc(u.className || "No class")}</small></span><span class="num"><b>${u.totalExams ? avgOf(u) + "%" : "–"}</b><small>${u.totalExams || 0} exam${u.totalExams === 1 ? "" : "s"}</small></span></button>`).join("") : empty("No students found.");
  $("slist").querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => openStudent(b.dataset.u)));
}
async function moveStudent(u, classId) {
  const c = classes.find((y) => y.id === classId), bt = writeBatch(db), patch = c ? { classId: c.id, className: c.name, track: c.track } : { classId: null, className: "", track: null };
  if (u.classId) bt.delete(doc(db, "classes", u.classId, "members", u.id));
  bt.update(doc(db, "users", u.id), patch);
  if (c) bt.set(doc(db, "classes", c.id, "members", u.id), { username: u.username || "", name: u.name || "", joinedAt: serverTimestamp() });
  await bt.commit(); Object.assign(u, patch); counts = {}; users.forEach((v) => { if (v.classId) counts[v.classId] = (counts[v.classId] || 0) + 1; });
}
function openStudent(id) {
  const u = users.find((x) => x.id === id); if (!u) return; let rs = [];
  const have = new Set(u.badges || []), ra = (r) => `<div class="item"><div class="row sp"><b>${esc(r.title)}</b><span class="tag ${r.pct >= 50 ? "ok" : "err"}">${r.pct}%</span></div><small>${fmtMarks(r.score)}/${fmtMarks(r.total)} · ${fmtDate(r.createdAt)}</small></div>`;
  $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:12px"><h3>Student</h3><button class="btn ghost sm" id="mx">Close</button></div>
    <div class="pbig">${avatar(u.photoURL, u.name || u.username)}<div class="grow"><h3 style="font-size:1.1rem">${esc(u.name || "@" + u.username)}</h3><p style="font-size:.84rem">${u.username ? "@" + esc(u.username) : ""}</p><p style="font-size:.78rem;word-break:break-all">${esc(u.email || "")}</p></div></div>
    <div class="chipsrow"><span class="tag">${esc(u.className || "No class")}</span>${u.track ? `<span class="tag gray">${esc(trackName(u.track))}</span>` : ""}${ts(u.createdAt) ? `<span class="tag gray">Joined ${fmtDate(u.createdAt)}</span>` : ""}</div>
    <div class="kv"><div><b>${u.totalExams || 0}</b><small>Exams</small></div><div><b>${u.totalExams ? avgOf(u) + "%" : "–"}</b><small>Average</small></div><div><b>${liveStreak(u)}</b><small>Streak</small></div><div><b>${u.bestStreak || 0}</b><small>Best streak</small></div></div>
    ${have.size ? `<div class="scrollrow" style="margin-bottom:12px">${[...have].filter((k) => BADGES[k]).map((k) => `<span class="mb" title="${esc(BADGES[k][1])}">${badgeSVG(k, "mini")}</span>`).join("")}</div>` : ""}
    <button class="btn full" id="pcm" style="margin-bottom:12px">${ic("chat")}Message as PrepHub</button>
    <label class="l">Class</label><div class="row" style="gap:8px"><select id="pcl" style="margin:0"><option value="">No class</option>${classes.map((c) => `<option value="${c.id}" ${u.classId === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select><button class="btn sm" id="pcs">Save</button></div>
    <div class="panel-h" style="margin:16px 0 8px"><h3>Results</h3><button class="btn ghost sm" id="pcx">${ic("sheet")}XLSX</button></div><div id="pcr">${skel(2)}</div>`;
  openModal();
  $("pcm").onclick = () => compose($("mbox"), { db, users }, u, () => openStudent(id));
  $("pcs").onclick = safe(async () => { const L = loader("Saving"); try { await moveStudent(u, $("pcl").value); L.done(); } catch (e) { L.fail(); throw e; } toast("Class updated"); if (curTab === "students") paintStudents(); else if (curTab === "classes") renderClasses(); });
  getDocs(query(collection(db, "results"), where("uid", "==", id))).then((s) => { rs = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    if ($("pcr")) $("pcr").innerHTML = rs.length ? rs.slice(0, 6).map(ra).join("") + (rs.length > 6 ? `<p class="empty">+ ${rs.length - 6} more in the export</p>` : "") : empty("No exams taken yet."); })
    .catch(() => { if ($("pcr")) $("pcr").innerHTML = empty("Could not load results."); });
  $("pcx").onclick = safe(async () => { const L = loader("Preparing file"); try { await saveXLSX((u.username || "student") + ".xlsx", [["Profile", [["Field", "Value"], ...STUDENT_HEAD.map((h, i) => [h, studentRows(u)[i]])]], ["Results", [RESULT_HEAD, ...rs.map(resultRow)]]]); L.done(); } catch (e) { L.fail(); throw e; } toast("Exported"); });
}

/* ---------- classes ---------- */
function renderClasses() {
  $("s-classes").innerHTML = fold("New class", `<input id="cn" placeholder="Class name" maxlength="40"><select id="ck">${Object.entries(TRACKS).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")}</select><button class="btn full" id="cmk">Create class</button>`, { icon: "plus2", open: !classes.length })
    + searchBar("clq", "Search classes", F.cl.q, [{ id: "cls", value: F.cl.st, options: [["", "Open and full"], ["open", "Open"], ["full", "Full"]] }, { id: "clt", value: F.cl.tr, options: GROUP_OPTS("All groups") }])
    + `<div class="panel-h" style="margin:4px 2px 10px"><h3>All classes</h3><span class="tag gray" id="clcnt">${classes.length}</span></div><div id="clist"></div>`;
  const paintCl = () => {
  const list = classes.filter((c) => hit(F.cl.q, c.name, trackName(c.track)) && (!F.cl.st || (F.cl.st === "full") === !!c.full) && (!F.cl.tr || c.track === F.cl.tr));
  $("clcnt").textContent = list.length === classes.length ? classes.length : list.length + " of " + classes.length;
  $("clist").innerHTML = list.length ? list.map((c) => `<div class="item"><div class="row sp"><b>${esc(c.name)}</b><span class="tag ${c.full ? "err" : "ok"}">${c.full ? "Full" : "Open"}</span></div>
    <small>${trackName(c.track)} · ${counts[c.id] || 0} student${(counts[c.id] || 0) === 1 ? "" : "s"}</small>
    <div class="wrapb"><button class="btn ghost sm" data-v="${c.id}">${ic("users")}Students</button><button class="btn ghost sm" data-f="${c.id}">${c.full ? "Reopen" : "Mark full"}</button><button class="btn red sm" data-x="${c.id}">${ic("trash")}</button></div></div>`).join("") : empty(classes.length ? "No classes match." : "No classes yet.");
  $("clist").querySelectorAll("[data-f]").forEach((b) => (b.onclick = safe(async () => { const c = classes.find((x) => x.id === b.dataset.f); await updateDoc(doc(db, "classes", c.id), { full: !c.full }); c.full = !c.full; toast(c.full ? "Marked full" : "Reopened"); renderClasses(); })));
  $("clist").querySelectorAll("[data-x]").forEach((b) => (b.onclick = safe(async () => { const id = b.dataset.x; if (counts[id]) return toast("Move the students out first", true);
    if (!(await confirmBox({ title: "Delete class?", confirmText: "Delete", danger: true }))) return; await deleteDoc(doc(db, "classes", id)); classes = classes.filter((c) => c.id !== id); toast("Deleted"); renderClasses(); })));
  $("clist").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { const c = classes.find((x) => x.id === b.dataset.v), m = users.filter((u) => u.classId === c.id);
    $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:10px"><h3>${esc(c.name)}</h3><button class="btn ghost sm" id="mx">Close</button></div>` + (m.map((u) => `<button class="sprow" data-u="${u.id}">${avatar(u.photoURL, u.name || u.username)}<span class="grow"><b>${esc(u.name || "@" + u.username)}</b><small>${u.username ? "@" + esc(u.username) : ""}</small></span></button>`).join("") || empty("Nobody yet."));
    openModal(); $("mbox").querySelectorAll("[data-u]").forEach((r) => (r.onclick = () => openStudent(r.dataset.u))); }));
  };
  $("clq").oninput = () => { F.cl.q = $("clq").value; paintCl(); }; $("cls").onchange = () => { F.cl.st = $("cls").value; paintCl(); }; $("clt").onchange = () => { F.cl.tr = $("clt").value; paintCl(); }; paintCl();
  $("cmk").onclick = safe(async () => { const name = $("cn").value.trim(); if (!name) return toast("Type a class name", true);
    const L = loader("Creating class"); try { await addDoc(collection(db, "classes"), { name, track: $("ck").value, full: false, createdAt: serverTimestamp() }); await loadAll(); L.done(); } catch (e) { L.fail(); throw e; } toast("Class created"); renderClasses(); });
}

/* ---------- subjects ---------- */
const GROUPS = [["all", "Common (every class)", "bulb"], ["science", "Science", "flask"], ["arts", "Arts", "book"], ["commercial", "Commercial", "trend"]];
function renderSubjects() {
  $("s-subjects").innerHTML = GROUPS.map(([k, t, gi]) => fold(t, `<div class="drop" id="ch-${k}"></div><div class="row" style="gap:8px"><input id="sn-${k}" placeholder="Add subject" style="margin:0" maxlength="60"><button class="btn ghost sm" data-add="${k}">Add</button></div>`, { icon: gi, badge: `<span id="bd-${k}"></span>` })).join("") + `<button class="btn full" id="saveSubj">Save subjects</button>`;
  GROUPS.forEach(([k]) => paintChips(k));
  const add = (k) => { const v = $("sn-" + k).value.trim(); if (!v) return; subj[k] = subj[k] || []; if (!subj[k].includes(v)) subj[k].push(v); $("sn-" + k).value = ""; paintChips(k); };
  $("s-subjects").querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => add(b.dataset.add)));
  GROUPS.forEach(([k]) => ($("sn-" + k).onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); add(k); } }));
  $("saveSubj").onclick = safe(async () => { const L = loader("Saving subjects"); try { await setDoc(doc(db, "settings", "subjects"), { ...subj, updatedAt: serverTimestamp() }); L.done(); } catch (e) { L.fail(); throw e; } toast("Saved"); });
}
function paintChips(k) {
  $("bd-" + k).textContent = (subj[k] || []).length;
  $("ch-" + k).innerHTML = (subj[k] || []).map((s, i) => `<span class="fchip"><span>${esc(s)}</span><button type="button" data-i="${i}" aria-label="Remove ${esc(s)}">${ic("x")}</button></span>`).join("") || empty("None");
  $("ch-" + k).querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { subj[k].splice(+b.dataset.i, 1); paintChips(k); }));
}

/* ---------- announcements ---------- */
// Plain notices only. Winner announcements are posted from Admin > Hall of Fame (after the competition is verified) and never change the Hall of Fame.
// Every announcement is kept 30 days (expireAt), then removed.
function renderAnns() {
  const left = (a) => { const t = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0; if (!t) return ""; const d = Math.ceil((t + ANN_DAYS * 864e5 - Date.now()) / 864e5); return d <= 0 ? "going away today" : "goes away in " + d + " day" + (d === 1 ? "" : "s"); };
  $("s-ann").innerHTML = fold("New announcement", `<input id="at" placeholder="Title" maxlength="80"><textarea id="ab" rows="3" placeholder="Message"></textarea>
    <select id="aa"><option value="all">Everyone</option>${Object.entries(TRACKS).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")}</select><p style="font-size:.78rem;margin:0 0 10px">Announcements stay up for ${ANN_DAYS} days, then go away by themselves. To announce competition winners, use Hall of Fame.</p><button class="btn full" id="post">Post</button>`, { icon: "megaphone", open: !anns.length })
    + (anns.length > 1 ? searchBar("anq", "Search announcements", F.an.q, [{ id: "anu", value: F.an.au, options: [["", "All audiences"], ["all", "Everyone"], ...Object.entries(TRACKS).map(([k, t]) => [k, t.label])] }]) : "")
    + `<div class="panel-h" style="margin:4px 2px 10px"><h3>Posted</h3><span class="tag gray" id="ancnt">${anns.length}</span></div><div id="alist"></div>`;
  const paintAn = () => {
  const list = anns.filter((a) => hit(F.an.q, a.title, a.body) && (!F.an.au || a.audience === F.an.au)); $("ancnt").textContent = list.length === anns.length ? anns.length : list.length + " of " + anns.length;
  $("alist").innerHTML = list.length ? list.map((a) => `<div class="item gold"><div class="row sp"><b>${esc(a.title)}</b><span class="tag">${a.audience === "all" ? "Everyone" : trackName(a.audience)}</span></div>${a.type === "winner" ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin:4px 0"><span class="tag">${ic("trophy")} Winners</span>${a.comp ? `<span class="tag gray">${esc(a.comp)}</span>` : ""}</div>` : ""}<p style="margin:4px 0;color:var(--text);font-size:.88rem">${esc(a.body).replace(/\n/g, "<br>")}</p>
    <div class="row sp"><small>${fmtDate(a.createdAt)}${left(a) ? " · " + left(a) : ""}</small><button class="btn red sm" data-d="${a.id}">${ic("trash")}</button></div></div>`).join("") : empty(anns.length ? "No announcements match." : "None yet.");
  $("alist").querySelectorAll("[data-d]").forEach((b) => (b.onclick = safe(async () => { if (!(await confirmBox({ title: "Delete announcement?", message: "Students will no longer see it. The Hall of Fame is not affected.", confirmText: "Delete", danger: true }))) return; await deleteDoc(doc(db, "announcements", b.dataset.d)); anns = anns.filter((a) => a.id !== b.dataset.d); renderAnns(); })));
  };
  if ($("anq")) { $("anq").oninput = () => { F.an.q = $("anq").value; paintAn(); }; $("anu").onchange = () => { F.an.au = $("anu").value; paintAn(); }; } paintAn();
  $("post").onclick = safe(async () => {
    const title = $("at").value.trim(), body = $("ab").value.trim(); if (!title || !body) return toast("Add a title and message", true);
    const L = loader("Posting"); try { await addDoc(collection(db, "announcements"), { title, body, audience: $("aa").value, createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + ANN_DAYS * 864e5) }); await refreshAnns(); L.done(); } catch (e) { L.fail(); throw e; } toast("Posted"); renderAnns(); });
}

/* ---------- results ---------- */
const RESULT_HEAD = ["Name", "Username", "Email", "Category", "Exam", "Subject", "Marks", "Out of", "Percent", "By subject", "Date"];
const resultRow = (r) => [r.name || "", r.username || "", r.email || "", r.track || "", r.title || "", r.subject || "", Math.round((r.score || 0) * 100) / 100, Math.round((r.total || 0) * 100) / 100, r.pct, (r.breakdown || []).map((b) => b.subject + " " + fmtMarks(b.got) + "/" + fmtMarks(b.out)).join(" · "), ts(r.createdAt) ? ts(r.createdAt).toISOString().slice(0, 10) : ""];
const shownResults = () => results.filter((r) => hit(F.rs.q, r.name, r.username, r.email, r.title, r.subject) && (!F.rs.ex || r.examId === F.rs.ex) && (!F.rs.o || (F.rs.o === "pass") === (r.pct >= 50)) && (!F.rs.tr || r.track === F.rs.tr));
function renderResults() {
  $("s-results").innerHTML = searchBar("rq", "Search student, username, email or exam", F.rs.q, [{ id: "rfilter", value: F.rs.ex, options: [["", "All exams"], ...exams.map((e) => [e.id, e.title])] }, { id: "ro", value: F.rs.o, options: [["", "Pass and fail"], ["pass", "Pass (50%+)"], ["fail", "Fail"]] }, { id: "rt", value: F.rs.tr, options: GROUP_OPTS("All groups") }])
    + `<div class="row" style="gap:8px;margin-bottom:12px;flex-wrap:wrap"><button class="btn" id="rxl">${ic("sheet")}XLSX</button><button class="btn ghost" id="csv">${ic("download")}CSV</button></div>
    <div class="panel"><div class="panel-h"><h3>Results</h3><span class="tag gray" id="rcnt"></span></div><div class="scroll"><table><thead><tr><th>Student</th><th>Exam</th><th>Marks</th><th>%</th><th>Date</th></tr></thead><tbody id="rlist"></tbody></table></div></div>`;
  const paint = () => { const l = shownResults(); $("rcnt").textContent = l.length;
    $("rlist").innerHTML = l.map((r) => `<tr><td>${esc(r.name || r.email)}${r.username ? `<br><small style="color:var(--muted)">@${esc(r.username)}</small>` : ""}</td><td>${esc(r.title)}</td><td>${fmtMarks(r.score)}/${fmtMarks(r.total)}</td><td><span class="tag ${r.pct >= 50 ? "ok" : "err"}">${r.pct}%</span></td><td>${fmtDate(r.createdAt)}</td></tr>`).join("") || "<tr><td colspan='5'>No results yet.</td></tr>"; };
  $("rq").oninput = () => { F.rs.q = $("rq").value; paint(); }; $("rfilter").onchange = () => { F.rs.ex = $("rfilter").value; paint(); }; $("ro").onchange = () => { F.rs.o = $("ro").value; paint(); }; $("rt").onchange = () => { F.rs.tr = $("rt").value; paint(); }; paint();
  $("rxl").onclick = safe(async () => { const l = shownResults(); if (!l.length) return toast("Nothing to export", true); const L = loader("Preparing file"); try { await saveXLSX("results.xlsx", [["Results", [RESULT_HEAD, ...l.map(resultRow)]]]); L.done(); } catch (e) { L.fail(); throw e; } toast("Exported"); });
  $("csv").onclick = () => { const l = shownResults(); if (!l.length) return toast("Nothing to export", true);
    const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"'; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([[RESULT_HEAD, ...l.map(resultRow)].map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv" })); a.download = "results.csv"; a.click(); };
}

/* ---------- leaderboard ---------- */
function renderLb() {
  $("s-lb").innerHTML = `<div class="tabs" id="lbScope"><button data-v="day" class="${lbScope === "day" ? "on" : ""}">Today</button><button data-v="week" class="${lbScope === "week" ? "on" : ""}">This week</button></div>
    ${searchBar("lbq", "Search a student", F.lb.q, [{ id: "lbClass", value: "", options: GROUP_OPTS("Everyone") }])}<div class="panel"><div id="lbList">${skel(5)}</div></div>`;
  let board = [];
  const show = () => { const q = $("lbq").value.trim(), l = board.map((e, i) => ({ ...e, _r: i })).filter((e) => hit(q, e.name, e.username, e.className)); F.lb.q = $("lbq").value;
    $("lbList").innerHTML = l.length ? boardHTML(l, "", q ? 100 : 30) : empty(q ? "No student matches." : "No scores yet."); };
  const paint = async () => { $("lbList").innerHTML = skel(5); try { board = await getBoard(lbScope, { track: $("lbClass").value || null }); show(); } catch (e) { $("lbList").innerHTML = empty("Could not load."); } };
  $("lbq").oninput = show;
  document.querySelectorAll("#lbScope button").forEach((b) => (b.onclick = () => { lbScope = b.dataset.v; document.querySelectorAll("#lbScope button").forEach((x) => x.classList.toggle("on", x === b)); paint(); }));
  $("lbClass").onchange = paint; paint();
}

/* ---------- settings ---------- */
function renderSettings() {
  $("s-settings").innerHTML = appearanceHTML() + `<div class="panel"><div class="panel-h"><h3>${ic("shield")}Account</h3></div><p style="font-size:.86rem;margin-bottom:12px">${esc(auth.currentUser?.email || "")}</p><button class="btn ghost full" id="out3">${ic("logout")}Sign out</button></div>`;
  hydrate($("s-settings")); $("out3").onclick = () => askSignOut(() => signOut(auth));
}
