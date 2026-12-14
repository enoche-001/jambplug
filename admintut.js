/* Admin "Tutorials" tab. One tutorial = one topic of one subject, with lesson notes (sections) and flashcards (cards).
   It reaches students exactly like an exam does: by subject, through the class subject lists (examFits). Nothing is tracked for the admin.
   1. Add topics: subject + topic, many at once       2. Lesson notes: prompt for the AI, then import the CSV
   3. Flashcards: prompt for the AI, then import the CSV    4. The list: open, edit, publish, delete */
import { db, TRACKS, toast, confirmBox, esc, rich, ic, openModal, closeLayer, fold, loader, loadXLSX, examFits, hit, searchBar, decodeText, parseCSV, canonSubject, subjKey, norm, skel } from "./app.js";
import { stripFences } from "./examtools.js";
import { buildTopics, parseTopicLines, notesPrompts, cardsPrompts, continuePrompt, parseNotes, parseCards, matchTutorial, groupKey, dedupeCards, codeOf, notesHTML, tutorialReady } from "./tutools.js";
import { collection, doc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, query, orderBy, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const $ = (i) => document.getElementById(i);
let tuts = [], F = { q: "", st: "", tr: "" }, C = null, deniedMsg = "", listPaint = () => {}, madeHooks = [];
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

export async function renderTutorials(el, ctx) {
  C = ctx; madeHooks = [];
  el.innerHTML = skel(3); await load();
  const groupOpts = [["", "All classes"], ...Object.entries(TRACKS).map(([k, t]) => [k, t.label])];
  el.innerHTML = (deniedMsg ? `<div class="panel"><p style="color:var(--err)">${esc(deniedMsg)}</p></div>` : "")
    + fold("Add topics", '<div id="tpAdd"></div>', { icon: "plus2", sub: "Subject and topic, many at once", open: !tuts.length })
    + fold("Lesson notes: prompt and CSV", '<div id="tpNotes"></div>', { icon: "book", sub: "AI writes the long notes" })
    + fold("Flashcards: prompt and CSV", '<div id="tpCards"></div>', { icon: "layers", sub: "AI writes the cards" })
    + searchBar("tpq", "Search tutorials by topic or subject", F.q, [{ id: "tpst", value: F.st, options: [["", "All status"], ["pub", "Published"], ["draft", "Draft"], ["empty", "Nothing added yet"]] }, { id: "tptr", value: F.tr, options: groupOpts }])
    + `<div class="panel-h" style="margin:4px 2px 10px"><h3>All tutorials</h3><span class="tag gray" id="tpcnt">${tuts.length}</span></div><div id="tplist"></div>`;
  listPaint = () => paintList(el);
  $("tpq").oninput = () => { F.q = $("tpq").value; listPaint(); }; $("tpst").onchange = () => { F.st = $("tpst").value; listPaint(); }; $("tptr").onchange = () => { F.tr = $("tptr").value; listPaint(); };
  mountAdd($("tpAdd")); mountBulk($("tpNotes"), "notes"); mountBulk($("tpCards"), "cards"); listPaint();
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
  const isN = kind === "notes", fid = "tb" + kind + rnd(), tick = new Set(); let srch = "", mode = "each", codes = new Map(), loaded = [], assign = {}, seq = 0, lastDone = "";
  const v = (n) => box.querySelector('[data-t="' + n + '"]');
  const sorted = () => tuts.slice().sort(byName);
  box.innerHTML = `<div class="panel-h" style="margin:0 2px 10px"><h3>1. Make the prompt</h3></div>
    <p style="font-size:.82rem;margin-bottom:10px">Tick the topics, copy the prompt into ChatGPT or Gemini, then import the CSV it gives you.</p>
    ${searchBar(fid, "Search your topics", "")}
    <div class="wrapb" style="margin:0 0 10px"><button type="button" class="btn ghost sm" data-t="all">Tick all shown</button><button type="button" class="btn ghost sm" data-t="todo">Tick those without ${isN ? "notes" : "cards"}</button><button type="button" class="btn ghost sm" data-t="none">Clear</button></div>
    <div data-t="list" style="max-height:260px;overflow:auto;margin-bottom:10px"></div>
    ${isN ? "" : `<label class="l">Cards per topic</label><input data-t="count" type="number" min="5" max="60" value="20">`}
    <label class="l">Class level</label><input data-t="level" value="SS1 to SS3 and UTME candidates" maxlength="80">
    <label class="l">Extra instructions (optional)</label><textarea data-t="notes" rows="2" placeholder="For example: use simple English, add more worked examples"></textarea>
    <div class="seg3" data-t="mode"><button type="button" data-m="each" class="on">One prompt per topic</button><button type="button" data-m="all">A few topics per prompt</button></div>
    <button type="button" class="btn full" data-t="build">${ic("sparkles")}Build prompt</button><div data-t="prompts" style="margin-top:12px"></div>
    <div class="panel-h" style="margin:18px 2px 10px"><h3>2. Import the CSV</h3></div>
    <div class="wrapb" style="margin:0 0 10px"><label class="btn ghost" for="${fid}f">${ic("sheet")}CSV or Excel</label></div><input type="file" id="${fid}f" class="hide" accept=".csv,.tsv,.txt,.xlsx,.xls" multiple>
    <textarea data-t="paste" rows="5" placeholder="Or paste the CSV here"></textarea>
    <div class="wrapb" style="margin:0 0 10px"><button type="button" class="btn ghost" data-t="addp">Add pasted CSV</button><button type="button" class="btn ghost" data-t="clear">Clear</button></div><div data-t="rev"></div>`;

  const shown = () => sorted().filter((t) => hit(srch, t.title, t.subject));
  const has = (t) => (isN ? t.sectionCount : t.cardCount) > 0;
  const paintList = () => {
    const l = shown();
    v("list").innerHTML = l.length ? l.map((t) => `<label class="chk2" style="display:flex;align-items:flex-start;gap:8px;margin:0 0 8px"><input type="checkbox" data-tk="${t.id}" ${tick.has(t.id) ? "checked" : ""}><span><b style="font-size:.86rem">${esc(t.title)}</b><small style="display:block">${esc(t.subject)} · ${t.sectionCount || 0} section${t.sectionCount === 1 ? "" : "s"} · ${t.cardCount || 0} card${t.cardCount === 1 ? "" : "s"}${t.published ? "" : " · draft"}</small></span></label>`).join("") : empty(tuts.length ? "No topics match." : "Add topics first.");
    v("list").querySelectorAll("[data-tk]").forEach((c) => (c.onchange = () => { c.checked ? tick.add(c.dataset.tk) : tick.delete(c.dataset.tk); }));
  };
  box.querySelector("#" + fid).oninput = (e) => { srch = e.target.value; paintList(); };
  v("all").onclick = () => { shown().forEach((t) => tick.add(t.id)); paintList(); };
  v("todo").onclick = () => { tick.clear(); shown().filter((t) => !has(t)).forEach((t) => tick.add(t.id)); paintList(); };
  v("none").onclick = () => { tick.clear(); paintList(); };
  madeHooks.push((ids) => { ids.forEach((i) => tick.add(i)); srch = ""; box.querySelector("#" + fid).value = ""; paintList(); });
  v("mode").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.m; v("mode").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }));
  paintList();

  v("build").onclick = safe(async () => {
    const picked = sorted().filter((t) => tick.has(t.id)); if (!picked.length) return toast("Tick at least one topic", true);
    codes = new Map(); picked.forEach((t, i) => codes.set(codeOf(i), t.id));
    const rows = picked.map((t) => ({ title: t.title, subject: t.subject })), level = v("level").value.trim(), notes = v("notes").value;
    const built = isN ? notesPrompts({ rows, level, notes, mode }) : cardsPrompts({ rows, count: v("count").value, level, notes, mode });
    v("prompts").innerHTML = '<p style="font-size:.78rem;margin-bottom:10px">If the reply stops half way, send the continue prompt. Then paste all the CSV parts together below.</p>'
      + built.map((b, i) => `<div class="item"><div class="row sp"><b style="font-size:.88rem">${esc(b.label)}</b><span class="tag gray">${b.total} ${isN ? "topic" + (b.total === 1 ? "" : "s") : "cards"}</span></div><textarea readonly rows="5" style="margin:8px 0">${esc(b.text)}</textarea><div class="wrapb"><button type="button" class="btn sm" data-pc="${i}">${ic("copy")}Copy prompt</button><button type="button" class="btn ghost sm" data-pk="${i}">Copy continue prompt</button></div></div>`).join("");
    v("prompts").querySelectorAll("[data-pc]").forEach((b) => (b.onclick = () => copyText(built[+b.dataset.pc].text)));
    v("prompts").querySelectorAll("[data-pk]").forEach((b) => (b.onclick = () => copyText(continuePrompt())));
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
function paintList(root) {
  const box = $("tplist"); if (!box) return;
  const l = tuts.filter((t) => hit(F.q, t.title, t.subject) && (!F.st || (F.st === "empty" ? !tutorialReady(t) : (F.st === "pub") === !!t.published)) && (!F.tr || t.track === "all" || reachKeys(t).includes(F.tr)));
  $("tpcnt").textContent = l.length === tuts.length ? tuts.length : l.length + " of " + tuts.length;
  box.innerHTML = l.length ? l.sort(byName).map((t) => `<div class="item"><div class="row sp"><b>${esc(t.title)}</b>${statusTag(t)}</div><small>${esc(t.subject)} · ${esc(reachLabel(t))} · ${t.sectionCount || 0} section${t.sectionCount === 1 ? "" : "s"} · ${t.cardCount || 0} card${t.cardCount === 1 ? "" : "s"}</small>
    <div class="wrapb"><button class="btn sm" data-o="${t.id}">${ic("edit")}Open</button><button class="btn ghost sm" data-p="${t.id}">${t.published ? "Unpublish" : "Publish"}</button><button class="btn red sm" data-x="${t.id}" aria-label="Delete">${ic("trash")}</button></div></div>`).join("") : empty(tuts.length ? "No tutorials match." : "No tutorials yet. Add topics above.");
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
