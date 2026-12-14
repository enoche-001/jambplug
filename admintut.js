/* Admin "Tutorials" tab. One tutorial = one topic of one subject, with lesson notes (sections) and flashcards (cards).
   It reaches students exactly like an exam does: by subject, through the class subject lists (examFits). Nothing is tracked for the admin.
   1. Add topics: subject + topic, many at once       2. Lesson notes: prompt for the AI, then import the CSV
   3. Flashcards: prompt for the AI, then import the CSV    4. The list: open, edit, publish, delete */
import { auth, db, API_URL, TRACKS, toast, confirmBox, esc, rich, ic, openModal, closeLayer, fold, loader, loadXLSX, examFits, hit, searchBar, decodeText, parseCSV, canonSubject, subjKey, norm, skel } from "./app.js";
import { stripFences } from "./examtools.js";
import { buildTopics, parseTopicLines, notesPrompts, cardsPrompts, continuePrompt, parseNotes, parseCards, matchTutorial, groupKey, dedupeCards, codeOf, notesHTML, tutorialReady } from "./tutools.js";
import { collection, doc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const $ = (i) => document.getElementById(i);
let tuts = [], syls = [], sylDenied = "", F = { q: "", st: "", tr: "" }, C = null, deniedMsg = "", listPaint = () => {}, madeHooks = [], ideasPaint = () => {};
const rnd = () => Math.random().toString(36).slice(2, 7);
const pool = () => [...new Set(Object.values(C.subj()).flat())];
const reachKeys = (t) => Object.keys(TRACKS).filter((k) => examFits({ grouped: false, subject: t.subject, track: t.track || "auto" }, k, C.subj()));
const reachLabel = (t) => (t.track === "all" ? "All classes" : reachKeys(t).map((k) => TRACKS[k].label).join(" + ") || "No class");
const byName = (a, b) => String(a.subject).localeCompare(String(b.subject)) || String(a.title).localeCompare(String(b.title));
const statusTag = (t) => `<span class="tag ${t.published ? "ok" : "gray"}">${t.published ? "Published" : "Draft"}</span>`;
const empty = (t) => `<p class="empty">${t}</p>`;
const safe = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { console.warn(e); toast(e && e.code === "permission-denied" ? "Not allowed. Publish the new firestore.rules first." : (e && e.message) || "Something went wrong", true); } };
const copyText = async (t) => { try { await navigator.clipboard.writeText(t); } catch (e) { const ta = document.createElement("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (_) {} ta.remove(); } toast("Copied"); };
const chunks = (arr, n = 400) => { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; };

async function load() {
  deniedMsg = "";
  try { tuts = (await getDocs(query(collection(db, "tutorials"), orderBy("createdAt", "desc")))).docs.map((d) => ({ id: d.id, ...d.data() })); }
  catch (e) { console.warn(e); tuts = []; deniedMsg = e && e.code === "permission-denied" ? "The database says no. Publish the new firestore.rules (Firebase console > Firestore > Rules), then press Reload." : "Could not load tutorials. Check your connection and press Reload."; }
}

async function loadSyl() {
  sylDenied = "";
  try { syls = (await getDocs(collection(db, "syllabi"))).docs.map((d) => ({ id: d.id, ...d.data(), topics: Array.isArray(d.data().topics) ? d.data().topics : [] })); }
  catch (e) { console.warn(e); syls = []; sylDenied = e && e.code === "permission-denied" ? "Syllabus storage is not allowed yet. Publish the new firestore.rules (Firebase console > Firestore > Rules), then reload." : "Could not load saved syllabi. Check your connection."; }
}

export async function renderTutorials(el, ctx) {
  C = ctx; madeHooks = [];
  el.innerHTML = skel(3); await load(); await loadSyl();
  const groupOpts = [["", "All classes"], ...Object.entries(TRACKS).map(([k, t]) => [k, t.label])];
  el.innerHTML = (deniedMsg ? `<div class="panel"><p style="color:var(--err)">${esc(deniedMsg)}</p></div>` : "")
    + fold("AI topic ideas", '<div id="tpIdeas"></div>', { icon: "sparkles", sub: "AI suggests what to teach next" })
    + fold("Add topics", '<div id="tpAdd"></div>', { icon: "plus2", sub: "Subject and topic, by hand", open: !tuts.length })
    + fold("Lesson notes: prompt and CSV", '<div id="tpNotes"></div>', { icon: "book", sub: "AI writes the long notes" })
    + fold("Flashcards: prompt and CSV", '<div id="tpCards"></div>', { icon: "layers", sub: "AI writes the cards" })
    + fold("Syllabus", '<div id="tpSyl"></div>', { icon: "file", sub: "Upload once, the AI uses it as reference", badge: syls.length || "" })
    + searchBar("tpq", "Search tutorials by topic or subject", F.q, [{ id: "tpst", value: F.st, options: [["", "All status"], ["pub", "Published"], ["draft", "Draft"], ["empty", "Nothing added yet"]] }, { id: "tptr", value: F.tr, options: groupOpts }])
    + `<div class="panel-h" style="margin:4px 2px 10px"><h3>All tutorials</h3><span class="tag gray" id="tpcnt">${tuts.length}</span></div><div id="tplist"></div>`;
  listPaint = () => paintList(el);
  $("tpq").oninput = () => { F.q = $("tpq").value; listPaint(); }; $("tpst").onchange = () => { F.st = $("tpst").value; listPaint(); }; $("tptr").onchange = () => { F.tr = $("tptr").value; listPaint(); };
  mountIdeas($("tpIdeas")); mountSyllabus($("tpSyl")); mountAdd($("tpAdd")); mountBulk($("tpNotes"), "notes"); mountBulk($("tpCards"), "cards"); listPaint();
}

/* ---------- 0. helpers shared by the AI topic ideas and the syllabus ---------- */
const sylOf = (subject) => syls.find((x) => subjKey(x.subject) === subjKey(subject));
const allSubjects = () => { const m = new Map(); [...pool(), ...tuts.map((t) => t.subject), ...syls.map((x) => x.subject)].forEach((x) => { const k = subjKey(x); if (k && !m.has(k)) m.set(k, x); }); return [...m.values()].sort((a, b) => String(a).localeCompare(String(b))); };
async function callAI(payload) {
  const r = await fetch(API_URL + "/api/ai-generate", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + (await auth.currentUser.getIdToken()) }, body: JSON.stringify(payload) });
  let j; try { j = await r.json(); } catch (e) { throw new Error(r.status === 413 ? "Files are too big. Send fewer pages at a time." : "The server did not answer. Check the deployment and OPENROUTER_API_KEY."); }
  if (!j.ok && payload.mode && /^Subject is required/i.test(j.message || "")) throw new Error("The server on Vercel is still the old version. Upload the new api folder, wait for Vercel to redeploy, then try again.");
  if (!j.ok) throw new Error(j.message || "AI failed"); return j;
}
async function createDrafts(rows) {
  const rs = buildTopics(rows, tuts).filter((r) => !r.dup); if (!rs.length) throw new Error("Those topics already exist.");
  const L = loader("Creating tutorials", ["Saving"]), ids = [];
  try { for (const part of chunks(rs)) { const bt = writeBatch(db);
      part.forEach((r) => { const ref = doc(collection(db, "tutorials")); ids.push(ref.id); bt.set(ref, { title: r.title, subject: r.subject, track: "auto", published: false, sectionCount: 0, cardCount: 0, createdAt: serverTimestamp() }); }); await bt.commit(); }
    await load(); L.done(); } catch (e) { L.fail(); throw e; }
  listPaint(); madeHooks.forEach((f) => f(ids)); return ids;
}
const openFold = (el) => { const f = el && el.closest(".fold"); if (!f) return; f.classList.add("open"); const h = f.querySelector(".fold-h"); if (h) h.setAttribute("aria-expanded", "true"); setTimeout(() => f.scrollIntoView({ behavior: "smooth", block: "start" }), 60); };

/* ---------- 0b. AI topic ideas: tick subjects, the AI lists topics you have not made yet ---------- */
function mountIdeas(box) {
  const pick = new Set(); let res = null;
  const v = (n) => box.querySelector('[data-i="' + n + '"]');
  box.innerHTML = `<p style="font-size:.82rem;margin-bottom:10px">Tick the subjects, then tap <b>Suggest topics</b>. The AI lists topics you have not made yet. It follows your uploaded syllabus for a subject; with no syllabus it uses its own knowledge of the JAMB syllabus.</p>
    <div class="wrapb" style="margin:0 0 10px"><button type="button" class="btn ghost sm" data-i="all">Select all subjects</button><button type="button" class="btn ghost sm" data-i="none">Clear</button></div>
    <div data-i="subs"></div>
    <label class="l">Topics per subject</label><input data-i="count" type="number" min="1" max="20" value="8">
    <button type="button" class="btn full" data-i="go">${ic("sparkles")}Suggest topics</button><div data-i="res" class="tsg" style="margin-top:12px"></div>`;
  const paintSubs = () => {
    const all = allSubjects();
    v("subs").innerHTML = all.length ? all.map((x) => { const k = subjKey(x), n = tuts.filter((t) => subjKey(t.subject) === k).length, y = sylOf(x);
      return `<label class="chk2" style="display:flex;align-items:flex-start;gap:8px;margin:0 0 8px"><input type="checkbox" data-ik="${esc(k)}" ${pick.has(k) ? "checked" : ""}><span><b style="font-size:.86rem">${esc(x)}</b><small style="display:block">${n} tutorial${n === 1 ? "" : "s"} · ${y ? "Syllabus: " + esc(y.label || "saved") + " (" + y.topics.length + " topics)" : "No syllabus, AI uses its own knowledge"}</small></span></label>`; }).join("")
      : empty("No subjects yet. Set up the classes in the Subjects tab, or add a topic first.");
    v("subs").querySelectorAll("[data-ik]").forEach((c) => (c.onchange = () => { c.checked ? pick.add(c.dataset.ik) : pick.delete(c.dataset.ik); }));
  };
  ideasPaint = paintSubs;
  v("all").onclick = () => { allSubjects().forEach((x) => pick.add(subjKey(x))); paintSubs(); };
  v("none").onclick = () => { pick.clear(); paintSubs(); };
  const total = () => (res || []).reduce((a, g) => a + g.items.filter((x) => x.on).length, 0);
  const upd = () => { const b = v("mk"); if (!b) return; const n = total(); b.disabled = !n; b.textContent = n ? "Create " + n + " tutorial" + (n === 1 ? "" : "s") : "Tick at least one topic"; };
  const paintRes = () => {
    if (!res) { v("res").innerHTML = ""; return; }
    const any = res.some((g) => g.items.length);
    v("res").innerHTML = (any ? `<div class="panel-h" style="margin:0 2px 6px"><h3>Review the ideas</h3></div><small style="display:block;margin:0 2px 10px">Untick any you do not want. They are created as drafts.</small>` : "")
      + res.map((g, gi) => g.items.length ? fold(esc(g.subject), g.items.map((x, i) => `<label class="chk2" style="display:flex;align-items:flex-start;gap:8px;margin:0 0 8px"><input type="checkbox" data-rc="${gi}.${i}" ${x.on ? "checked" : ""}><span style="font-size:.86rem">${esc(x.t)}</span></label>`).join(""), { open: res.length <= 3, sub: g.source === "syllabus" ? "From your syllabus" : "AI suggestion", badge: g.items.length })
        : `<div class="item"><b style="font-size:.86rem">${esc(g.subject)}</b><small style="display:block">Nothing new to suggest. Everything seems covered.</small></div>`).join("")
      + (any ? `<button type="button" class="btn full" data-i="mk"></button>` : `<button type="button" class="btn ghost full" data-i="clr">Close</button>`);
    v("res").querySelectorAll("[data-rc]").forEach((c) => (c.onchange = () => { const [a, b] = c.dataset.rc.split(".").map(Number); res[a].items[b].on = c.checked; upd(); }));
    if (v("clr")) v("clr").onclick = () => { res = null; paintRes(); };
    if (v("mk")) { upd(); v("mk").onclick = safe(async () => {
      const rows = res.flatMap((g) => g.items.filter((x) => x.on).map((x) => ({ subject: g.subject, topic: x.t }))); if (!rows.length) return;
      const ids = await createDrafts(rows); res = null; paintSubs();
      v("res").innerHTML = `<div class="item"><div class="panel-h" style="margin:0 0 6px"><h3>${ic("checkc")}Created ${ids.length} tutorial${ids.length === 1 ? "" : "s"}</h3></div><p style="font-size:.82rem;margin-bottom:10px">They are now in your tutorial list as drafts and already ticked in Lesson notes and Flashcards. Next: open one of them, build the prompt, paste it into Gemini or ChatGPT, then import the CSV. Tap Suggest topics again for the next batch.</p><div class="wrapb"><button type="button" class="btn" data-i="next">Go to Lesson notes</button><button type="button" class="btn ghost" data-i="next2">Go to Flashcards</button></div></div>`;
      v("next").onclick = () => openFold($("tpNotes")); v("next2").onclick = () => openFold($("tpCards")); }); }
  };
  v("go").onclick = safe(async () => {
    const subs = allSubjects().filter((x) => pick.has(subjKey(x))); if (!subs.length) return toast("Tick at least one subject", true);
    const count = Math.max(1, Math.min(20, parseInt(v("count").value, 10) || 8));
    const L = loader("Finding topics", ["Checking what you have", "Asking the AI", "Preparing the list"]), got = [], errs = [];
    try {
      L.step(0, subs.length + " subject" + (subs.length === 1 ? "" : "s")); L.step(1, "This can take a moment");
      for (let i = 0; i < subs.length; i += 8) {
        const part = subs.slice(i, i + 8);
        try { const j = await callAI({ mode: "topics", count, level: "SS1 to SS3 and UTME candidates", subjects: part.map((x) => ({ name: x, have: tuts.filter((t) => subjKey(t.subject) === subjKey(x)).map((t) => t.title), syllabus: (sylOf(x) || {}).topics || [] })) }); got.push(...j.subjects); }
        catch (e) { errs.push(e.message); }
        L.pct(Math.round(((i + part.length) / subs.length) * 85));
      }
      if (!got.length) throw new Error(errs[0] || "The AI gave nothing. Try again.");
      L.step(2); L.done();
    } catch (e) { L.fail(); throw e; }
    if (errs.length) toast("Some subjects failed: " + errs[0], true);
    res = got.map((g) => ({ subject: g.subject, source: g.source, items: g.topics.map((t) => ({ t, on: true })) })); paintRes();
  });
  paintSubs();
}

/* ---------- 0c. syllabus: upload once, saved per subject, the AI uses it as the reference ---------- */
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
function mountSyllabus(box) {
  let draft = null, pfiles = [];
  const fid = "sy" + rnd(), v = (n) => box.querySelector('[data-y="' + n + '"]');
  box.innerHTML = `<p style="font-size:.82rem;margin-bottom:10px">Upload a syllabus (for example the JAMB syllabus for the coming year) and it is saved here, one per subject. The AI then suggests topics from it. A subject with no syllabus still works: the AI uses its own knowledge.</p>
    ${sylDenied ? `<p style="color:var(--err);font-size:.82rem;margin-bottom:10px">${esc(sylDenied)}</p>` : ""}
    <div data-y="list" class="tsg"></div>
    <div class="panel-h" style="margin:14px 2px 10px"><h3>Add or replace a syllabus</h3></div>
    <label class="l">Subject</label><select data-y="subj"></select>
    <label class="l">Name (optional)</label><input data-y="label" maxlength="40" placeholder="JAMB 2027">
    <div class="wrapb" style="margin:0 0 10px"><label class="btn ghost" for="${fid}i">${ic("camera")}Pictures</label><label class="btn ghost" for="${fid}p">${ic("file")}PDF</label><label class="btn ghost" for="${fid}t">${ic("sheet")}Text file</label></div>
    <input type="file" id="${fid}i" class="hide" accept="image/*" multiple><input type="file" id="${fid}p" class="hide" accept="application/pdf" multiple><input type="file" id="${fid}t" class="hide" accept=".txt,.csv,text/plain">
    <div class="drop" data-y="fl"></div>
    <textarea data-y="text" rows="4" placeholder="Or paste the syllabus text here"></textarea>
    <div class="wrapb" style="margin:0 0 10px"><button type="button" class="btn" data-y="read" disabled>${ic("sparkles")}Read syllabus</button><button type="button" class="btn ghost" data-y="hand">Type it by hand</button></div>
    <div data-y="draft" class="tsg"></div>`;
  const when = (y) => { const d = y.updatedAt && y.updatedAt.toDate ? y.updatedAt.toDate() : y._d; return d ? d.toLocaleDateString() : ""; };
  const paintSubj = () => { const cur = v("subj").value; v("subj").innerHTML = '<option value="">Detect the subject from the file</option>' + allSubjects().map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join(""); if (cur) v("subj").value = cur; };
  const paintList = () => {
    v("list").innerHTML = syls.length ? syls.slice().sort((a, b) => String(a.subject).localeCompare(String(b.subject))).map((y) => `<div class="item"><div class="row sp"><b style="font-size:.88rem">${esc(y.subject)}</b>${y.label ? `<span class="tag gray">${esc(y.label)}</span>` : ""}</div><small style="display:block">${y.topics.length} topic${y.topics.length === 1 ? "" : "s"}${when(y) ? " · saved " + esc(when(y)) : ""}</small>
      <div class="wrapb"><button type="button" class="btn ghost sm" data-ye="${y.id}">${ic("edit")}View or edit</button><button type="button" class="btn red sm" data-yx="${y.id}" aria-label="Delete">${ic("trash")}</button></div></div>`).join("")
      : empty("No syllabus saved yet. Until you add one, the AI suggests topics from its own knowledge of the JAMB syllabus.");
    v("list").querySelectorAll("[data-ye]").forEach((b) => (b.onclick = () => { const y = syls.find((x) => x.id === b.dataset.ye); draft = [{ subject: y.subject, label: y.label || "", topics: y.topics.slice() }]; paintDraft(); openFold(v("draft")); }));
    v("list").querySelectorAll("[data-yx]").forEach((b) => (b.onclick = safe(async () => { const y = syls.find((x) => x.id === b.dataset.yx);
      if (!(await confirmBox({ title: "Delete this syllabus?", message: y.subject + (y.label ? " (" + y.label + ")" : "") + ". Tutorials you already made stay.", confirmText: "Delete", danger: true }))) return;
      await deleteDoc(doc(db, "syllabi", y.id)); syls = syls.filter((x) => x.id !== y.id); paintList(); ideasPaint(); toast("Deleted"); })));
  };
  const pfPaint = () => {
    v("fl").innerHTML = pfiles.map((f, i) => `<span class="fchip">${ic(f.kind === "pdf" ? "file" : "image")}<span>${esc(f.name)}</span><button type="button" data-fr="${i}" aria-label="Remove">${ic("x")}</button></span>`).join("");
    v("fl").querySelectorAll("[data-fr]").forEach((b) => (b.onclick = () => { pfiles.splice(+b.dataset.fr, 1); pfPaint(); })); upRead();
  };
  const upRead = () => { v("read").disabled = !(pfiles.length || v("text").value.trim()); };
  v("text").oninput = upRead;
  box.querySelector("#" + fid + "i").onchange = safe(async (ev) => {
    const list = [...ev.target.files].filter((f) => f.type.startsWith("image/")); ev.target.value = ""; if (!list.length) return;
    if (pfiles.length + list.length > 24) return toast("Up to 24 files at a time", true);
    const L = loader("Preparing pictures"); try { for (let i = 0; i < list.length; i++) { pfiles.push({ kind: "img", mime: "image/jpeg", name: list[i].name || "picture " + (pfiles.length + 1), b64: await toJPEG(list[i]) }); L.pct(Math.round(((i + 1) / list.length) * 95)); } L.done(); } catch (e) { L.fail(); pfPaint(); throw e; }
    pfPaint(); });
  box.querySelector("#" + fid + "p").onchange = safe(async (ev) => {
    const list = [...ev.target.files]; ev.target.value = ""; if (!list.length) return;
    const L = loader("Preparing PDF"); try { for (const f of list) { if (f.size > 3.2 * 1024 * 1024) { toast(f.name + " is over 3 MB. Split it or snap its pages.", true); continue; } pfiles.push({ kind: "pdf", mime: "application/pdf", name: f.name, b64: await fileB64(f) }); } L.done(); } catch (e) { L.fail(); throw e; }
    pfPaint(); });
  box.querySelector("#" + fid + "t").onchange = safe(async (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (!f) return; const t = await f.text(); v("text").value = (v("text").value ? v("text").value + "\n" : "") + t; upRead(); });

  v("read").onclick = safe(async () => {
    const text = v("text").value.trim(), subject = v("subj").value; if (!pfiles.length && !text) return toast("Add a picture, a PDF or some text first", true);
    const L = loader("Reading the syllabus", ["Preparing", "Reading topics", "Building the list"]), by = new Map(), errs = [];
    const add = (list) => list.forEach((x) => { const name = canonSubject(x.subject, allSubjects()) || x.subject, k = subjKey(name), e = by.get(k) || by.set(k, { subject: name, topics: [] }).get(k); x.topics.forEach((t) => { if (!e.topics.some((y) => norm(y) === norm(t))) e.topics.push(t); }); });
    try {
      L.step(0); L.step(1, "This can take up to a minute");
      const jobs = makeBatches(pfiles).map((b) => ({ files: b.map((f) => ({ mime: f.mime, data: f.b64 })) })); if (text) jobs.push({ text });
      for (let i = 0; i < jobs.length; i++) { if (jobs.length > 1) L.msg("Part " + (i + 1) + " of " + jobs.length);
        try { add((await callAI({ mode: "syllabus", subject, ...jobs[i] })).subjects); } catch (e) { errs.push((jobs.length > 1 ? "Part " + (i + 1) + ": " : "") + e.message); }
        L.pct(Math.round(((i + 1) / jobs.length) * 85)); }
      if (!by.size) throw new Error(errs[0] || "No topics found. Try a clearer picture or paste the text.");
      L.step(2); L.done();
    } catch (e) { L.fail(); throw e; }
    const label = v("label").value.trim(); draft = [...by.values()].map((e) => ({ subject: e.subject, label, topics: e.topics }));
    pfiles = []; v("text").value = ""; pfPaint(); if (errs.length) toast(errs.length + " part" + (errs.length === 1 ? "" : "s") + " failed: " + errs[0], true); paintDraft(); openFold(v("draft"));
  });
  v("hand").onclick = () => { draft = [{ subject: v("subj").value, label: v("label").value.trim(), topics: [] }]; paintDraft(); openFold(v("draft")); };

  const paintDraft = () => {
    if (!draft) { v("draft").innerHTML = ""; return; }
    v("draft").innerHTML = `<div class="panel-h" style="margin:8px 2px 6px"><h3>Check the topics</h3></div><small style="display:block;margin:0 2px 10px">One topic per line. Fix, delete or add lines, then save.</small>`
      + draft.map((d, i) => { const old = sylOf(d.subject);
        return fold(esc(d.subject || "New syllabus"), `<label class="l">Subject</label><input data-ds="${i}" value="${esc(d.subject)}" maxlength="60" list="${fid}dl" placeholder="Physics"><label class="l">Name (optional)</label><input data-dl="${i}" value="${esc(d.label)}" maxlength="40" placeholder="JAMB 2027"><label class="l">Topics (one per line)</label><textarea data-dt="${i}" rows="10">${esc(d.topics.join("\n"))}</textarea>${old ? `<small style="display:block;color:var(--warn)">Replaces the saved syllabus for this subject (${old.topics.length} topics).</small>` : ""}`, { open: draft.length <= 2, badge: d.topics.length }); }).join("")
      + `<datalist id="${fid}dl">${allSubjects().map((x) => `<option value="${esc(x)}">`).join("")}</datalist><div class="wrapb"><button type="button" class="btn" data-y="save">Save syllabus</button><button type="button" class="btn ghost" data-y="drop">Discard</button></div>`;
    v("draft").querySelectorAll("[data-ds]").forEach((x) => (x.oninput = () => { draft[+x.dataset.ds].subject = x.value; }));
    v("draft").querySelectorAll("[data-dl]").forEach((x) => (x.oninput = () => { draft[+x.dataset.dl].label = x.value; }));
    v("draft").querySelectorAll("[data-dt]").forEach((x) => (x.oninput = () => { draft[+x.dataset.dt].topics = x.value.split("\n"); }));
    v("drop").onclick = () => { draft = null; paintDraft(); };
    v("save").onclick = safe(async () => {
      const items = draft.map((d) => ({ subject: canonSubject(d.subject, allSubjects()) || String(d.subject).trim().slice(0, 60), label: String(d.label).trim().slice(0, 40), topics: [...new Set(d.topics.map((x) => String(x).trim().slice(0, 140)).filter(Boolean))].slice(0, 600) }));
      if (items.some((d) => !d.subject)) return toast("Every syllabus needs a subject", true);
      if (items.some((d) => !d.topics.length)) return toast("Add at least one topic", true);
      const repl = items.filter((d) => sylOf(d.subject)).length;
      if (repl && !(await confirmBox({ title: "Replace the saved syllabus?", message: repl + " subject" + (repl === 1 ? " already has" : "s already have") + " a syllabus. It will be replaced.", confirmText: "Replace" }))) return;
      const L = loader("Saving syllabus", ["Saving"]);
      try { for (const d of items) { const id = subjKey(d.subject).replace(/\s+/g, "-").slice(0, 80) || "subject";
          await setDoc(doc(db, "syllabi", id), { subject: d.subject, label: d.label, topics: d.topics, updatedAt: serverTimestamp() });
          syls = syls.filter((x) => subjKey(x.subject) !== subjKey(d.subject)); syls.push({ id, ...d, _d: new Date() }); }
        L.done(); } catch (e) { L.fail(); throw e; }
      draft = null; paintDraft(); paintList(); paintSubj(); ideasPaint(); toast("Syllabus saved");
    });
  };
  paintSubj(); paintList(); pfPaint();
}

/* ---------- 1. add topics ---------- */
function mountAdd(box) {
  let added = [], last = "";
  const v = (n) => box.querySelector('[data-a="' + n + '"]');
  const init = () => {
    added = [];
    box.innerHTML = `<p style="font-size:.82rem;margin-bottom:12px">Each topic becomes a draft tutorial. Students only see it when it is published, and only if their class offers that subject.</p>
      <label class="l">Subject</label><select data-a="subject"></select><input data-a="other" class="hide" maxlength="60" placeholder="Type the subject">
      <label class="l">Topic (use ; to add several)</label><div class="row" style="gap:8px"><input data-a="topic" maxlength="200" placeholder="Newton's laws of motion" style="margin:0"><button type="button" class="btn ghost sm" data-a="add">Add</button></div>
      <label class="l" style="margin-top:14px">Or paste lines: Subject | Topic; Topic; Topic</label><textarea data-a="paste" rows="3" placeholder="Physics | Motion; Force; Energy&#10;Chemistry | Acids and bases"></textarea>
      <div class="wrapb" style="margin:0 0 10px"><button type="button" class="btn ghost sm" data-a="addp">Add lines</button></div>
      <div class="panel-h" style="margin:8px 2px 10px"><h3>Review</h3><span class="tag gray" data-a="cnt">0</span></div><div data-a="tbl"></div>
      <button type="button" class="btn full" data-a="go" disabled>Create tutorials</button>`;
    paintSel(); paintTbl(); wire();
  };
  const paintSel = () => {
    const opts = pool(); v("subject").innerHTML = opts.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("") + '<option value="__other">Other subject…</option>';
    if (last && (opts.includes(last))) v("subject").value = last;
  };
  const subjectNow = () => (v("subject").value === "__other" ? canonSubject(v("other").value, pool()) || v("other").value.trim() : v("subject").value);
  const rows = () => buildTopics(added, tuts).map((r, i) => ({ ...r, i }));
  const paintTbl = () => {
    const rs = rows(); v("cnt").textContent = rs.length;
    v("tbl").innerHTML = rs.length ? rs.map((r) => { const reach = reachKeys({ subject: r.subject, track: "auto" }).length;
      return `<div class="item"><div class="row" style="gap:8px"><b style="flex:1;font-size:.88rem">${esc(r.title)}</b><button type="button" class="btn red sm" data-rm="${r.i}" aria-label="Remove">${ic("x")}</button></div><small style="display:block;margin-top:4px">${esc(r.subject)} ${r.dup === "exists" ? '<span class="tag warn">Already a tutorial</span>' : r.dup === "twice" ? '<span class="tag warn">Repeated here</span>' : ""}${reach ? "" : ' <span class="tag err">No class gets this</span>'}</small></div>`; }).join("") : empty("Add a subject and topic to see them here.");
    v("tbl").querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { added.splice(+b.dataset.rm, 1); paintTbl(); }));
    v("go").disabled = !rs.length; v("go").textContent = rs.length ? "Create " + rs.length + " tutorial" + (rs.length === 1 ? "" : "s") : "Create tutorials";
  };
  const addOne = () => {
    const s = subjectNow(), t = v("topic").value; if (!s) return toast("Choose the subject", true);
    const list = t.split(/\s*;\s*/).map((x) => x.trim()).filter(Boolean); if (!list.length) return toast("Type the topic", true);
    last = v("subject").value; list.forEach((x) => added.push({ subject: s, topic: x })); v("topic").value = ""; v("topic").focus(); paintTbl();
  };
  const wire = () => {
    v("subject").onchange = () => { v("other").classList.toggle("hide", v("subject").value !== "__other"); if (v("subject").value === "__other") v("other").focus(); };
    v("add").onclick = addOne; v("topic").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addOne(); } };
    v("addp").onclick = () => { const r = parseTopicLines(v("paste").value, pool()); if (!r.length) return toast("Use the form: Subject | Topic", true); added.push(...r); v("paste").value = ""; paintTbl(); };
    v("go").onclick = safe(async () => {
      const rs = rows(); if (!rs.length) return;
      const dups = rs.filter((r) => r.dup).length;
      if (dups && !(await confirmBox({ title: dups + " topic" + (dups > 1 ? "s" : "") + " already added", message: "Create them anyway?", confirmText: "Create" }))) return;
      const L = loader("Creating tutorials", ["Saving"]), ids = [];
      try { for (const part of chunks(rs)) { const bt = writeBatch(db);
          part.forEach((r) => { const ref = doc(collection(db, "tutorials")); ids.push(ref.id); bt.set(ref, { title: r.title, subject: r.subject, track: "auto", published: false, sectionCount: 0, cardCount: 0, createdAt: serverTimestamp() }); }); await bt.commit(); }
        await load(); L.done(); } catch (e) { L.fail(); throw e; }
      listPaint(); madeHooks.forEach((f) => f(ids));
      box.innerHTML = `<div class="panel-h"><h3>${ic("checkc")}Created ${ids.length} tutorial${ids.length === 1 ? "" : "s"}</h3></div><p style="font-size:.82rem;margin-bottom:10px">They are drafts and already ticked in the two prompt builders below. Make the notes and the flashcards, then publish.</p><button type="button" class="btn ghost full" data-a="more">Add more topics</button>`;
      v("more").onclick = init;
    });
  };
  init();
}

/* ---------- 2 + 3. prompt builder and one CSV (notes or flashcards) ---------- */
async function fileRows(f) {
  const buf = await f.arrayBuffer();
  if (/\.(csv|tsv|txt)$/i.test(f.name) || /^text\//.test(f.type)) return parseCSV(stripFences(decodeText(buf).text));
  const X = await loadXLSX(), wb = X.read(buf, { type: "array", codepage: 65001 });
  return X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", blankrows: false, raw: false });
}
function mountBulk(box, kind) {
  const isN = kind === "notes", fid = "tb" + kind + rnd(), tick = new Set(), openS = new Set(); let srch = "", codes = new Map(), loaded = [], assign = {}, seq = 0, lastDone = "";
  const v = (n) => box.querySelector('[data-t="' + n + '"]');
  const sorted = () => tuts.slice().sort(byName);
  box.innerHTML = `<div class="panel-h" style="margin:0 2px 10px"><h3>1. Make the prompt</h3></div>
    <p style="font-size:.82rem;margin-bottom:10px">Tick the topics you want. You get <b>one prompt</b> for all of them. Copy it into your AI, then import the CSV it gives you.</p>
    ${searchBar(fid, "Search your topics", "")}
    <div class="wrapb" style="margin:0 0 10px"><button type="button" class="btn ghost sm" data-t="all">Tick all shown</button><button type="button" class="btn ghost sm" data-t="todo">Tick those without ${isN ? "notes" : "cards"}</button><button type="button" class="btn ghost sm" data-t="none">Clear</button></div>
    <div data-t="list" class="tsg"></div>
    <small data-t="sum" style="display:block;margin:0 2px 12px;color:var(--muted)"></small>
    ${isN ? "" : `<label class="l">Cards per topic</label><input data-t="count" type="number" min="5" max="60" value="20">`}
    ${fold("More options", `<label class="l">Class level</label><input data-t="level" value="SS1 to SS3 and UTME candidates" maxlength="80"><label class="l">Extra instructions (optional)</label><textarea data-t="notes" rows="2" placeholder="For example: use simple English, add more worked examples"></textarea>`, { icon: "edit", sub: "Class level, extra instructions" })}
    <button type="button" class="btn full" data-t="build">${ic("sparkles")}Build prompt</button><div data-t="prompts" style="margin-top:12px"></div>
    <div class="panel-h" style="margin:18px 2px 10px"><h3>2. Import the CSV</h3></div>
    <div class="wrapb" style="margin:0 0 10px"><label class="btn ghost" for="${fid}f">${ic("sheet")}CSV or Excel</label></div><input type="file" id="${fid}f" class="hide" accept=".csv,.tsv,.txt,.xlsx,.xls" multiple>
    <textarea data-t="paste" rows="5" placeholder="Or paste the CSV here"></textarea>
    <div class="wrapb" style="margin:0 0 10px"><button type="button" class="btn ghost" data-t="addp">Add pasted CSV</button><button type="button" class="btn ghost" data-t="clear">Clear</button></div><div data-t="rev"></div>`;

  const shown = () => sorted().filter((t) => hit(srch, t.title, t.subject));
  const has = (t) => (isN ? t.sectionCount : t.cardCount) > 0;
  // topics grouped by subject; every subject is a collapsed panel until you open it (or search)
  const bySubject = () => { const m = new Map(); shown().forEach((t) => { const k = subjKey(t.subject); (m.get(k) || m.set(k, { k, name: t.subject, list: [] }).get(k)).list.push(t); }); return [...m.values()]; };
  const paintList = () => {
    const wraps = v("list").querySelectorAll("[data-sk]");
    if (wraps.length) { openS.clear(); wraps.forEach((w) => { if (w.querySelector(".fold.open")) openS.add(w.dataset.sk); }); }
    const gs = bySubject(), q = srch.trim();
    v("list").innerHTML = gs.length ? gs.map((g) => {
      const n = g.list.filter((t) => tick.has(t.id)).length;
      const body = `<div class="wrapb" style="margin:0 0 8px"><button type="button" class="btn ghost sm" data-sa="${esc(g.k)}">Tick all</button><button type="button" class="btn ghost sm" data-sc="${esc(g.k)}">Clear</button></div>`
        + g.list.map((t) => `<label class="chk2" style="display:flex;align-items:flex-start;gap:8px;margin:0 0 8px"><input type="checkbox" data-tk="${t.id}" ${tick.has(t.id) ? "checked" : ""}><span><b style="font-size:.86rem">${esc(t.title)}</b><small style="display:block">${t.sectionCount || 0} section${t.sectionCount === 1 ? "" : "s"} · ${t.cardCount || 0} card${t.cardCount === 1 ? "" : "s"}${t.published ? "" : " · draft"}</small></span></label>`).join("");
      return `<div data-sk="${esc(g.k)}">${fold(esc(g.name), body, { open: !!q || openS.has(g.k), badge: n + "/" + g.list.length })}</div>`;
    }).join("") : empty(tuts.length ? "No topics match." : "Add topics first.");
    v("list").querySelectorAll("[data-tk]").forEach((c) => (c.onchange = () => { c.checked ? tick.add(c.dataset.tk) : tick.delete(c.dataset.tk); paintList(); }));
    const grp = (k) => gs.find((g) => g.k === k);
    v("list").querySelectorAll("[data-sa]").forEach((b) => (b.onclick = () => { grp(b.dataset.sa).list.forEach((t) => tick.add(t.id)); paintList(); }));
    v("list").querySelectorAll("[data-sc]").forEach((b) => (b.onclick = () => { grp(b.dataset.sc).list.forEach((t) => tick.delete(t.id)); paintList(); }));
    const subs = new Set(tuts.filter((t) => tick.has(t.id)).map((t) => subjKey(t.subject))).size;
    v("sum").textContent = tick.size ? tick.size + " topic" + (tick.size === 1 ? "" : "s") + " ticked in " + subs + " subject" + (subs === 1 ? "" : "s") : "Nothing ticked yet. Open a subject to pick topics.";
  };
  box.querySelector("#" + fid).oninput = (e) => { srch = e.target.value; paintList(); };
  v("all").onclick = () => { shown().forEach((t) => tick.add(t.id)); paintList(); };
  v("todo").onclick = () => { tick.clear(); shown().filter((t) => !has(t)).forEach((t) => tick.add(t.id)); paintList(); };
  v("none").onclick = () => { tick.clear(); paintList(); };
  madeHooks.push((ids) => { ids.forEach((i) => tick.add(i)); srch = ""; box.querySelector("#" + fid).value = ""; tuts.filter((t) => ids.includes(t.id)).forEach((t) => openS.add(subjKey(t.subject))); paintList(); });
  paintList();

  v("build").onclick = safe(async () => {
    const picked = sorted().filter((t) => tick.has(t.id)); if (!picked.length) return toast("Tick at least one topic", true);
    codes = new Map(); picked.forEach((t, i) => codes.set(codeOf(i), t.id));
    const rows = picked.map((t) => ({ title: t.title, subject: t.subject })), level = v("level").value.trim(), notes = v("notes").value;
    const b = (isN ? notesPrompts({ rows, level, notes }) : cardsPrompts({ rows, count: v("count").value, level, notes }))[0];
    v("prompts").innerHTML = `<div class="item"><div class="row sp"><b style="font-size:.88rem">${esc(b.label)}</b><span class="tag gray">${b.total} ${isN ? "topic" + (b.total === 1 ? "" : "s") : "cards"}</span></div>
      <small style="display:block;margin:6px 0 10px">One prompt for everything you ticked. If the reply stops half way, send the continue prompt, then paste all the CSV parts together below.</small>
      <div class="wrapb" style="margin:0 0 10px"><button type="button" class="btn sm" data-pc>${ic("copy")}Copy prompt</button><button type="button" class="btn ghost sm" data-pk>Copy continue prompt</button></div>
      ${fold("Preview the prompt", `<textarea readonly rows="8">${esc(b.text)}</textarea>`, { icon: "file" })}</div>`;
    v("prompts").querySelector("[data-pc]").onclick = () => copyText(b.text);
    v("prompts").querySelector("[data-pk]").onclick = () => copyText(continuePrompt());
  });

  /* ----- import ----- */
  const addRows = (items) => items.forEach((it) => loaded.push({ ...it, id: ++seq }));
  const parse = (rows) => (isN ? parseNotes(rows) : parseCards(rows));
  box.querySelector("#" + fid + "f").onchange = safe(async (e) => {
    const files = [...e.target.files]; e.target.value = ""; if (!files.length) return;
    const L = loader("Reading file", ["Opening", "Checking rows"]);
    try { for (const f of files) addRows(parse(await fileRows(f))); L.done(); } catch (er) { L.fail(); throw er; }
    lastDone = ""; review();
  });
  v("addp").onclick = safe(async () => { const t = v("paste").value; if (!t.trim()) return toast("Paste the CSV first", true); addRows(parse(parseCSV(stripFences(t)))); v("paste").value = ""; lastDone = ""; review(); });
  v("clear").onclick = () => { loaded = []; assign = {}; lastDone = ""; review(); };

  const groups = () => { const m = new Map(); loaded.forEach((r) => { const k = groupKey(r); (m.get(k) || m.set(k, []).get(k)).push(r); }); return [...m].map(([k, rows]) => ({ k, rows, ok: rows.filter((r) => !r.error), bad: rows.filter((r) => r.error), first: rows[0] })); };
  const targetOf = (g) => (assign[g.k] !== undefined ? assign[g.k] : matchTutorial(g.first, tuts, codes));
  const unit = (n) => (isN ? n + " section" + (n === 1 ? "" : "s") : n + " card" + (n === 1 ? "" : "s"));
  const review = () => {
    const gs = groups();
    if (!gs.length) { v("rev").innerHTML = lastDone || ""; return; }
    const opts = (sel) => '<option value="">Choose where it goes…</option>' + sorted().map((t) => `<option value="${t.id}" ${sel === t.id ? "selected" : ""}>${esc(t.subject)} · ${esc(t.title)}</option>`).join("") + `<option value="__new" ${sel === "__new" ? "selected" : ""}>+ Create a new tutorial for this</option>`;
    const ready = gs.filter((g) => targetOf(g) && g.ok.length);
    v("rev").innerHTML = `<div class="panel-h" style="margin:8px 2px 10px"><h3>Review</h3><span class="tag gray">${loaded.length} row${loaded.length === 1 ? "" : "s"}</span></div>`
      + gs.map((g, i) => { const t = targetOf(g), tt = t && t !== "__new" ? tuts.find((x) => x.id === t) : null, exist = tt ? (isN ? tt.sectionCount : tt.cardCount) || 0 : 0;
        return `<div class="item"><div class="row sp"><b style="font-size:.88rem">${esc(g.first.subject || "?")} · ${esc(g.first.topic || "?")}</b><span class="tag ${g.ok.length ? "ok" : "err"}">${unit(g.ok.length)}</span></div>
          <select data-ag="${i}" aria-label="Where this goes" style="margin:8px 0 6px">${opts(t)}</select>
          <small style="display:block">${!t ? '<span class="tag err">Not matched</span> Choose the tutorial it belongs to.' : exist ? (isN ? `This tutorial already has ${unit(exist)}. They will be replaced.` : `Already has ${unit(exist)}. Repeated fronts are skipped.`) : "Empty so far."}${g.bad.length ? ` <span class="tag warn">${g.bad.length} row${g.bad.length === 1 ? "" : "s"} skipped</span>` : ""}</small>
          ${g.bad.length ? `<details style="margin-top:6px"><summary style="font-size:.78rem;cursor:pointer">See skipped rows</summary>${g.bad.slice(0, 20).map((r) => `<small style="display:block;margin-top:4px">Row ${r.rowNo}: ${esc(r.error)}${r.heading ? " · " + esc(r.heading) : r.front ? " · " + esc(r.front.slice(0, 60)) : ""}</small>`).join("")}</details>` : ""}</div>`; }).join("")
      + `<button type="button" class="btn full" data-t="go" ${ready.length ? "" : "disabled"}>${ready.length ? "Import " + unit(ready.reduce((a, g) => a + g.ok.length, 0)) + " into " + ready.length + " tutorial" + (ready.length === 1 ? "" : "s") : "Nothing ready to import"}</button>`;
    v("rev").querySelectorAll("[data-ag]").forEach((s) => (s.onchange = () => { assign[gs[+s.dataset.ag].k] = s.value; review(); }));
    if (v("go")) v("go").onclick = safe(() => doImport(gs.filter((g) => targetOf(g) && g.ok.length)));
  };

  const doImport = async (gs) => {
    const replaced = isN ? gs.filter((g) => { const t = tuts.find((x) => x.id === targetOf(g)); return t && t.sectionCount > 0; }).length : 0;
    if (replaced && !(await confirmBox({ title: "Replace notes?", message: replaced + " tutorial" + (replaced === 1 ? " has" : "s have") + " notes already. They will be replaced with the new ones.", confirmText: "Replace", danger: true }))) return;
    const L = loader("Importing", ["Saving " + (isN ? "sections" : "cards")]); let total = 0, skipped = 0, made = 0; const touched = new Set();
    try {
      for (const g of gs) {
        let tid = targetOf(g), t = tuts.find((x) => x.id === tid);
        if (tid === "__new") { const ref = doc(collection(db, "tutorials")), data = { title: String(g.first.topic || "Untitled").slice(0, 100), subject: canonSubject(g.first.subject, pool()) || String(g.first.subject || "").slice(0, 60), track: "auto", published: false, sectionCount: 0, cardCount: 0 };
          await setDoc(ref, { ...data, createdAt: serverTimestamp() }); tid = ref.id; t = { id: tid, ...data }; tuts.unshift(t); made++; }
        touched.add(tid); const col = collection(db, "tutorials", tid, isN ? "sections" : "cards"), base = Date.now();
        if (isN) {
          const old = await getDocs(col); for (const part of chunks(old.docs)) { const bt = writeBatch(db); part.forEach((d) => bt.delete(d.ref)); await bt.commit(); }
          for (const part of chunks(g.ok.map((r, i) => ({ r, i })))) { const bt = writeBatch(db); part.forEach(({ r, i }) => bt.set(doc(col), { heading: r.heading.slice(0, 120), body: r.body.slice(0, 8000), ord: base + i, createdAt: serverTimestamp() })); await bt.commit(); }
          await updateDoc(doc(db, "tutorials", tid), { sectionCount: g.ok.length }); t.sectionCount = g.ok.length; total += g.ok.length;
        } else {
          const old = await getDocs(col), { out, skipped: sk } = dedupeCards(g.ok, old.docs.map((d) => d.data()));
          for (const part of chunks(out.map((r, i) => ({ r, i })))) { const bt = writeBatch(db); part.forEach(({ r, i }) => bt.set(doc(col), { front: r.front.slice(0, 600), back: r.back.slice(0, 1500), hint: r.hint.slice(0, 120), ord: base + i, createdAt: serverTimestamp() })); await bt.commit(); }
          const n = old.size + out.length; await updateDoc(doc(db, "tutorials", tid), { cardCount: n }); t.cardCount = n; total += out.length; skipped += sk.length;
        }
      }
      L.done();
    } catch (e) { L.fail(); throw e; }
    loaded = []; assign = {};
    lastDone = `<div class="panel-h" style="margin:8px 2px 10px"><h3>${ic("checkc")}Imported ${unit(total)}</h3></div><p style="font-size:.82rem">${touched.size} tutorial${touched.size === 1 ? "" : "s"} updated${made ? ", " + made + " created" : ""}${skipped ? ". " + skipped + " repeated card" + (skipped === 1 ? "" : "s") + " skipped" : ""}. Open a tutorial in the list below to check it, then publish.</p>`;
    toast("Imported " + unit(total)); listPaint(); paintList(); review();
  };
}

/* ---------- 4. the list ---------- */
const listOpen = new Set();
function paintList(root) {
  const box = $("tplist"); if (!box) return;
  const wraps = box.querySelectorAll("[data-sk]");
  if (wraps.length) { listOpen.clear(); wraps.forEach((w) => { if (w.querySelector(".fold.open")) listOpen.add(w.dataset.sk); }); }
  const l = tuts.filter((t) => hit(F.q, t.title, t.subject) && (!F.st || (F.st === "empty" ? !tutorialReady(t) : (F.st === "pub") === !!t.published)) && (!F.tr || t.track === "all" || reachKeys(t).includes(F.tr)));
  $("tpcnt").textContent = l.length === tuts.length ? tuts.length : l.length + " of " + tuts.length;
  const filtering = !!(F.q.trim() || F.st || F.tr), m = new Map();
  l.sort(byName).forEach((t) => { const k = subjKey(t.subject); (m.get(k) || m.set(k, { k, name: t.subject, list: [] }).get(k)).list.push(t); });
  const card = (t) => `<div class="item"><div class="row sp"><b>${esc(t.title)}</b>${statusTag(t)}</div><small>${esc(reachLabel(t))} · ${t.sectionCount || 0} section${t.sectionCount === 1 ? "" : "s"} · ${t.cardCount || 0} card${t.cardCount === 1 ? "" : "s"}</small>
    <div class="wrapb"><button class="btn sm" data-o="${t.id}">${ic("edit")}Open</button><button class="btn ghost sm" data-p="${t.id}">${t.published ? "Unpublish" : "Publish"}</button><button class="btn red sm" data-x="${t.id}" aria-label="Delete">${ic("trash")}</button></div></div>`;
  box.innerHTML = m.size ? [...m.values()].map((g) => { const pub = g.list.filter((t) => t.published).length;
    return `<div data-sk="${esc(g.k)}">${fold(esc(g.name), g.list.map(card).join(""), { open: filtering || listOpen.has(g.k), sub: pub + " published", badge: g.list.length })}</div>`; }).join("")
    : empty(tuts.length ? "No tutorials match." : "No tutorials yet. Add topics above.");
  box.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => openTutorial(tuts.find((x) => x.id === b.dataset.o))));
  box.querySelectorAll("[data-p]").forEach((b) => (b.onclick = safe(async () => { const t = tuts.find((x) => x.id === b.dataset.p);
    if (!t.published) { if (!tutorialReady(t)) return toast("Add lesson notes or flashcards first", true); if (!reachKeys(t).length && t.track !== "all") return toast("No class gets this subject. Check the Subjects tab.", true); }
    await updateDoc(doc(db, "tutorials", t.id), { published: !t.published }); t.published = !t.published; toast(t.published ? "Published" : "Unpublished"); paintList(root); })));
  box.querySelectorAll("[data-x]").forEach((b) => (b.onclick = safe(async () => { const t = tuts.find((x) => x.id === b.dataset.x);
    if (!(await confirmBox({ title: "Delete this tutorial?", message: t.title + " with its notes and flashcards.", confirmText: "Delete", danger: true }))) return;
    const L = loader("Deleting tutorial", ["Notes and cards", "Tutorial"]);
    try { for (const sub of ["sections", "cards"]) { const s = await getDocs(collection(db, "tutorials", t.id, sub)); for (const part of chunks(s.docs)) { const bt = writeBatch(db); part.forEach((d) => bt.delete(d.ref)); await bt.commit(); } }
      L.step(1); await deleteDoc(doc(db, "tutorials", t.id)); tuts = tuts.filter((x) => x.id !== t.id); L.done(); } catch (e) { L.fail(); throw e; }
    paintList(root); })));
}

/* ---------- open one tutorial: fix text, add or remove a section or card ---------- */
async function openTutorial(t) {
  let secs = [], cards = [], tab = "notes";
  $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:12px"><h3>Tutorial</h3><button class="btn ghost sm" id="mx">Close</button></div>${skel(3)}`; openModal();
  try { const [a, b] = await Promise.all([getDocs(collection(db, "tutorials", t.id, "sections")), getDocs(collection(db, "tutorials", t.id, "cards"))]);
    secs = a.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => (x.ord || 0) - (y.ord || 0)); cards = b.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => (x.ord || 0) - (y.ord || 0)); }
  catch (e) { $("mbox").innerHTML = `<div class="row sp"><h3>Tutorial</h3><button class="btn ghost sm" id="mx">Close</button></div>${empty("Could not load. Check your connection.")}`; return; }
  const m = (n) => $("mbox").querySelector('[data-m="' + n + '"]');
  const sync = async () => { await updateDoc(doc(db, "tutorials", t.id), { sectionCount: secs.length, cardCount: cards.length }); t.sectionCount = secs.length; t.cardCount = cards.length; if (t.published && !tutorialReady(t)) { await updateDoc(doc(db, "tutorials", t.id), { published: false }); t.published = false; } listPaint(); };
  const draw = () => {
    $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:12px"><h3>${esc(t.title)}</h3><button class="btn ghost sm" id="mx">Close</button></div>
      <label class="l">Topic</label><input data-m="title" maxlength="100" value="${esc(t.title)}"><label class="l">Subject</label><select data-m="subject">${[...new Set([...pool(), t.subject])].map((s) => `<option ${s === t.subject ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>
      <button type="button" class="btn ghost sm" data-m="save" style="margin-bottom:14px">Save topic and subject</button>
      <div class="tabs"><button type="button" data-v="notes" class="${tab === "notes" ? "on" : ""}">Lesson notes ${secs.length}</button><button type="button" data-v="cards" class="${tab === "cards" ? "on" : ""}">Flashcards ${cards.length}</button></div><div data-m="body"></div>`;
    m("save").onclick = safe(async () => { const title = m("title").value.trim(), subject = m("subject").value; if (!title) return toast("Add a topic", true);
      await updateDoc(doc(db, "tutorials", t.id), { title, subject }); t.title = title; t.subject = subject; toast("Saved"); listPaint(); });
    $("mbox").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { tab = b.dataset.v; draw(); }));
    body();
  };
  const body = () => {
    const isN = tab === "notes", list = isN ? secs : cards, box = m("body");
    box.innerHTML = `<button type="button" class="btn sm" data-m="new" style="margin-bottom:10px">${ic("plus")}${isN ? "Add a section" : "Add a card"}</button><div data-m="form"></div>`
      + (list.length ? list.map((x, i) => `<div class="item"><div class="row sp"><b style="font-size:.88rem">${i + 1}. ${rich(String(isN ? x.heading : x.front).slice(0, 140))}</b></div>
        <div class="tp-pv" style="font-size:.8rem;margin:6px 0;color:var(--muted);max-height:72px;overflow:hidden">${isN ? notesHTML(String(x.body || "").slice(0, 300)) : rich(String(x.back || "").slice(0, 200))}</div>
        <div class="wrapb"><button class="btn ghost sm" data-e="${i}">${ic("edit")}Edit</button><button class="btn ghost sm" data-u="${i}" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button class="btn ghost sm" data-d="${i}" aria-label="Move down" ${i < list.length - 1 ? "" : "disabled"}>↓</button><button class="btn red sm" data-r="${i}" aria-label="Delete">${ic("trash")}</button></div></div>`).join("") : empty(isN ? "No lesson notes yet. Use the prompt builder, or add a section." : "No flashcards yet. Use the prompt builder, or add a card."));
    const form = (x, idx) => {
      m("form").innerHTML = `<div class="item">${isN ? `<label class="l">Heading</label><input data-m="f1" maxlength="120" value="${esc(x.heading || "")}"><label class="l">Text (blank line between paragraphs, "- " for bullets)</label><textarea data-m="f2" rows="9" maxlength="8000">${esc(String(x.body || "").replace(/<br\s*\/?>/gi, "\n"))}</textarea>`
        : `<label class="l">Front (question)</label><textarea data-m="f1" rows="2" maxlength="600">${esc(x.front || "")}</textarea><label class="l">Back (answer)</label><textarea data-m="f2" rows="3" maxlength="1500">${esc(x.back || "")}</textarea><label class="l">Hint (optional)</label><input data-m="f3" maxlength="120" value="${esc(x.hint || "")}">`}
        <div class="wrapb"><button class="btn sm" data-m="fs">Save</button><button class="btn ghost sm" data-m="fc">Cancel</button></div></div>`;
      m("fc").onclick = () => (m("form").innerHTML = "");
      m("fs").onclick = safe(async () => {
        const a = m("f1").value.trim(), b = m("f2").value.trim(), c = m("f3") ? m("f3").value.trim() : ""; if (!a || !b) return toast(isN ? "Add a heading and the text" : "Add the front and the back", true);
        const data = isN ? { heading: a, body: b } : { front: a, back: b, hint: c }, col = collection(db, "tutorials", t.id, isN ? "sections" : "cards");
        if (idx == null) { const ref = doc(col); await setDoc(ref, { ...data, ord: Date.now(), createdAt: serverTimestamp() }); list.push({ id: ref.id, ...data, ord: Date.now() }); }
        else { await updateDoc(doc(col, list[idx].id), data); Object.assign(list[idx], data); }
        await sync(); toast("Saved"); draw();
      });
      m("form").scrollIntoView({ block: "nearest" });
    };
    m("new").onclick = () => form({}, null);
    box.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => form(list[+b.dataset.e], +b.dataset.e)));
    const move = (i, d) => safe(async () => { const j = i + d; if (j < 0 || j >= list.length) return; const col = collection(db, "tutorials", t.id, isN ? "sections" : "cards"), a = list[i], b = list[j], oa = a.ord, ob = b.ord;
      const bt = writeBatch(db); bt.update(doc(col, a.id), { ord: ob }); bt.update(doc(col, b.id), { ord: oa }); await bt.commit(); a.ord = ob; b.ord = oa; list.sort((x, y) => (x.ord || 0) - (y.ord || 0)); draw(); });
    box.querySelectorAll("[data-u]").forEach((b) => (b.onclick = move(+b.dataset.u, -1))); box.querySelectorAll("[data-d]").forEach((b) => (b.onclick = move(+b.dataset.d, 1)));
    box.querySelectorAll("[data-r]").forEach((b) => (b.onclick = safe(async () => { const i = +b.dataset.r;
      if (!(await confirmBox({ title: isN ? "Delete this section?" : "Delete this card?", confirmText: "Delete", danger: true }))) return;
      await deleteDoc(doc(collection(db, "tutorials", t.id, isN ? "sections" : "cards"), list[i].id)); list.splice(i, 1); await sync(); draw(); })));
  };
  draw();
}
