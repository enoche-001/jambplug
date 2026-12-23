/* Admin > Hall of Fame: the whole life of a competition in one place.
     1. Set up    Admin > Exams > Competition: closing time, number of winners, prizes.
     2. Live      students write once; the scoreboard is live.
     3. Review    after it closes: check the scoreboard, remove anyone who cheated, confirm the winners and prizes.
     4. Publish   "Verify & publish" puts the winners in the Hall of Fame (hallOfFame/{examId}) and gives them the winner badge. Nothing else does.
   After publishing, the only two follow-ups are: post an announcement, and message each winner as the official PrepHub account.
   An announcement never adds, moves or removes anyone in the Hall of Fame, and it disappears by itself after 30 days; the Hall of Fame stays. */
import { doc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, collection, query, where, orderBy, limit, writeBatch, serverTimestamp, Timestamp, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, ic, avatar, toast, confirmBox, openModal, closeLayer, fmtDate, loader, fold, TRACKS } from "./app.js";
import { compStage, ranked, prizeOf, placeText, closesText, leftText } from "./comp.js";
import { compose } from "./adminofficial.js";
import { winnerBody, winnerTemplate, winnerFormHTML, wireWinnerForm } from "./adminwinners.js";

const $ = (i) => document.getElementById(i);
const empty = (t) => `<p class="empty">${t}</p>`;
const ANN_DAYS = 30;
const mmss = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const parsePrizes = (t) => String(t || "").split("\n").map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 10);
const clampN = (v) => Math.max(1, Math.min(10, parseInt(v, 10) || 1));
const STEPS = ["Set up", "Live", "Review", "Published"];

let el = null, ctx = null, halls = {}, specials = [];

export async function renderHall(box, c) {
  el = box; ctx = c;
  if (!el.innerHTML.trim()) el.innerHTML = empty("Loading…");
  try {
    const [hs, sp] = await Promise.all([getDocs(collection(ctx.db, "hallOfFame")), getDocs(query(collection(ctx.db, "hallWinners"), orderBy("createdAt", "desc"), limit(100)))]);
    halls = {}; hs.docs.forEach((d) => (halls[d.id] = { id: d.id, ...d.data() })); specials = sp.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { console.warn(e); el.innerHTML = `<div class="panel">${empty("Could not load the Hall of Fame. Check your internet, and that the new firestore.rules are published.")}</div>`; return; }
  paint();
}

/* number of competitions waiting for the admin to verify (for the red dot on the menu) */
export const reviewCount = (exams) => exams.filter((e) => compStage(e) === "review").length;

const setupText = (e) => { const c = e.comp, n = c.winners || 1, p = (c.prizes || []).filter(Boolean); return `${n} winner${n === 1 ? "" : "s"} · ${p.length ? esc(p.join(" · ")) : "no prize set"}`; };
const stageIdx = (s) => (s === "live" || s === "closing" ? 1 : s === "review" ? 2 : 3);
const stepper = (s) => { const at = stageIdx(s); return `<div class="hst">${STEPS.map((t, i) => `<span class="tag ${i < at || at === 3 ? "ok" : i === at ? "warn" : "gray"}">${i < at || at === 3 ? ic("check") : ""}${t}</span>`).join("<i>›</i>")}</div>`; };

function winnersHTML(e, h) {
  if (!h) return `<p class="empty" style="margin:6px 0">The Hall of Fame record is missing. Tap Review again to publish it again.</p>`;
  return `<div class="wl">${(h.winners || []).map((w) => `<div class="wl-r">${avatar(w.photoURL, w.name || w.username)}<span class="grow"><b>${esc(w.name || "@" + w.username)}</b><small>${placeText(w.rank)} · ${w.pct}%${w.prize ? " · " + esc(w.prize) : ""}</small>${h.messaged && h.messaged[w.uid] ? '<small style="color:var(--ok);display:block">Messaged as PrepHub</small>' : ""}</span><button class="btn sm" data-wm="${esc(e.id)}|${esc(w.uid)}">${ic("chat")}${h.messaged && h.messaged[w.uid] ? "Again" : "Message"}</button></div>`).join("")}</div>`;
}

function cardHTML(e) {
  const s = compStage(e), c = e.comp, h = halls[e.id];
  const status = s === "live" ? `Closes ${closesText(c.endsAt)} · ${leftText(c.endsAt)}` : s === "closing" ? "Closed. The last attempts are still finishing." : s === "review" ? `Closed ${closesText(c.endsAt)}. Waiting for you to review.` : `Verified ${h && h.verifiedAt ? fmtDate(h.verifiedAt) : c.verifiedAt ? fmtDate({ toDate: () => new Date(c.verifiedAt) }) : ""}`;
  const tag = s === "published" ? '<span class="tag ok">In the Hall of Fame</span>' : s === "review" ? '<span class="tag warn">Needs review</span>' : s === "live" ? '<span class="tag">Live</span>' : '<span class="tag gray">Closing</span>';
  const act = s === "live" || s === "closing" ? `<button class="btn ghost sm" data-ed="${esc(e.id)}">${ic("edit")}Edit setup</button>`
    : s === "review" ? `<button class="btn gold sm" data-rv="${esc(e.id)}">${ic("shield")}Review &amp; verify</button><button class="btn ghost sm" data-ed="${esc(e.id)}">${ic("edit")}Edit setup</button>`
    : `<button class="btn sm" data-an="${esc(e.id)}">${ic("megaphone")}${h && h.annId ? "Announce again" : "Announce"}</button><button class="btn ghost sm" data-up="${esc(e.id)}">${ic("refresh")}Review again</button>`;
  return `<div class="item gold"><div class="row sp"><b>${esc(e.title)}</b>${tag}</div><small>${esc(e.subject || "")}${e.subject ? " · " : ""}${status}</small>${stepper(s)}<small style="display:block;margin-bottom:6px">${setupText(e)}</small>
    ${s === "published" ? winnersHTML(e, h) + (h && h.annId ? `<small style="display:block;margin:4px 0">Announced${h.announcedAt ? " " + fmtDate(h.announcedAt) : ""}. Announcements go away after ${ANN_DAYS} days; the Hall of Fame stays.</small>` : "") : ""}
    <div class="wrapb">${act}</div></div>`;
}

function paint() {
  const comps = ctx.exams().filter((e) => e.comp && e.comp.on && e.comp.endsAt).sort((a, b) => b.comp.endsAt - a.comp.endsAt);
  const orphans = Object.values(halls).filter((h) => !comps.some((e) => e.id === h.id)).sort((a, b) => (b.endsAt || 0) - (a.endsAt || 0));
  const need = reviewCount(comps);
  el.innerHTML = `<div class="panel"><div class="panel-h"><h3>${ic("crown")}How a competition runs</h3></div>
      <ol class="hflow"><li><b>Set up.</b> Exams &gt; Competition: closing time, number of winners and prizes.</li><li><b>Live.</b> Students write once and watch the scoreboard.</li><li><b>Review.</b> After it closes, check the scoreboard, remove anyone who cheated, confirm winners and prizes.</li><li><b>Publish.</b> Verifying puts the winners in the Hall of Fame by itself. Then announce it and message the winners here.</li></ol></div>
    <div class="panel-h" style="margin:4px 2px 10px"><h3>Competitions</h3><span class="tag ${need ? "warn" : "gray"}">${need ? need + " to review" : comps.length}</span></div>
    ${comps.length ? comps.map(cardHTML).join("") : empty("No competition yet. Create an exam in Exams and choose the Competition type.")}
    ${orphans.length ? `<div class="panel-h" style="margin:14px 2px 10px"><h3>Hall of Fame records</h3><span class="tag gray">${orphans.length}</span></div>${orphans.map((h) => `<div class="item"><div class="row sp"><b>${esc(h.title || "Competition")}</b><button class="btn red sm" data-hx="${esc(h.id)}" aria-label="Remove">${ic("trash")}</button></div><small>${(h.winners || []).map((w) => esc(w.name || "@" + w.username)).join(", ")}</small></div>`).join("")}` : ""}
    <div style="margin-top:14px">${fold("Special award", `<p style="font-size:.84rem;margin-bottom:8px">For a winner who is not from a competition in the app (for example an offline quiz). It goes straight into the Hall of Fame under Special awards.</p>${winnerFormHTML().replace('id="wbox" class="hide"', 'id="wbox"')}<button class="btn full" id="spGo">${ic("award")}Add to Hall of Fame</button>`, { icon: "award" })}</div>
    ${specials.length ? `<div class="panel-h" style="margin:14px 2px 10px"><h3>Special awards</h3><span class="tag gray">${specials.length}</span></div>${specials.map((w) => `<div class="item"><div class="row sp"><span class="row" style="gap:10px;min-width:0">${avatar(w.photoURL, w.name || w.username)}<span class="grow"><b>${esc(w.name || "@" + w.username)}</b><small style="display:block">${esc(w.comp || "")}${w.prize ? " · " + esc(w.prize) : ""}</small></span></span><button class="btn red sm" data-spx="${esc(w.id)}" aria-label="Remove">${ic("trash")}</button></div></div>`).join("")}` : ""}`;
  wire();
}

function wire() {
  const SF = wireWinnerForm(ctx.users());
  if ($("spGo")) $("spGo").onclick = guard(async () => {
    const w = SF && SF.get(); if (!w || !w.comp || !w.winners.length) return toast("Add the award name and at least one winner", true);
    const bt = writeBatch(ctx.db), id = "sp" + Date.now().toString(36);
    w.winners.forEach((x) => bt.set(doc(ctx.db, "hallWinners", id + "_" + x.uid), { ...x, comp: w.comp, prize: w.prize, annId: "special", createdAt: serverTimestamp() }));
    await bt.commit(); toast("Added to the Hall of Fame"); renderHall(el, ctx);
  });
  el.onclick = guard(async (ev) => {
    const t = (a) => ev.target.closest("[" + a + "]"), ex = (id) => ctx.exams().find((x) => x.id === id);
    let b;
    if ((b = t("data-rv"))) return openReview(ex(b.dataset.rv));
    if ((b = t("data-ed"))) return ctx.editExam(ex(b.dataset.ed));
    if ((b = t("data-an"))) return openAnnounce(ex(b.dataset.an));
    if ((b = t("data-up"))) return unpublish(ex(b.dataset.up));
    if ((b = t("data-wm"))) return messageWinner(...b.dataset.wm.split("|"));
    if ((b = t("data-hx"))) { const h = halls[b.dataset.hx]; if (!(await confirmBox({ title: "Remove from the Hall of Fame?", message: (h && h.title) || "", confirmText: "Remove", danger: true }))) return; await deleteDoc(doc(ctx.db, "hallOfFame", b.dataset.hx)); delete halls[b.dataset.hx]; return paint(); }
    if ((b = t("data-spx"))) { if (!(await confirmBox({ title: "Remove this award?", confirmText: "Remove", danger: true }))) return; await deleteDoc(doc(ctx.db, "hallWinners", b.dataset.spx)); specials = specials.filter((x) => x.id !== b.dataset.spx); return paint(); }
  });
}
const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { console.warn(e); toast(String(e.code || "").includes("permission") ? "Not allowed. Publish the new firestore.rules first." : e.message || "Something went wrong", true); } };

/* ---------- review & verify ---------- */
async function openReview(e) {
  if (!e) return;
  $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:10px"><h3>Review</h3><button class="btn ghost sm" id="mx">Close</button></div>${empty("Loading the scoreboard…")}`; openModal(); $("mx").onclick = () => closeLayer();
  let entries; try { entries = (await getDocs(query(collection(ctx.db, "compEntries"), where("examId", "==", e.id)))).docs.map((d) => ({ ...d.data() })); } catch (er) { console.warn(er); $("mbox").innerHTML = `<div class="row sp"><h3>Review</h3><button class="btn ghost sm" id="mx">Close</button></div>${empty("Could not load the entries.")}`; $("mx").onclick = () => closeLayer(); return; }
  const all = ranked(entries.map((x) => ({ ...x, dq: false }))), orig = new Set(entries.filter((x) => x.dq).map((x) => x.uid)), dq = new Set(orig), c = e.comp;
  const same = (a, b) => a && b && a.pct === b.pct && (a.score || 0) === (b.score || 0) && (a.seconds || 0) === (b.seconds || 0);
  $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:6px"><h3>Review: ${esc(e.title)}</h3><button class="btn ghost sm" id="mx">Close</button></div>
    <small style="color:var(--muted)">${esc(e.subject || "")} · closed ${closesText(c.endsAt)} · <span id="rvCt"></span></small>
    <div class="cols" style="margin-top:10px"><div><label class="l">Number of winners</label><input id="rvN" type="number" min="1" max="10" value="${c.winners || 1}"></div></div>
    <label class="l">Prizes (one per line, 1st place first. One line = the same prize for everyone)</label><textarea id="rvP" rows="3" maxlength="400" placeholder="₦5,000 cash&#10;₦2,000 airtime">${esc((c.prizes || []).join("\n"))}</textarea>
    <div class="panel" style="margin-top:10px"><div class="panel-h"><h3>${ic("trophy")}Winners</h3></div><div id="rvWin"></div></div>
    <div class="panel"><div class="panel-h"><h3>${ic("chart")}Scoreboard</h3></div><p style="font-size:.78rem;margin-bottom:6px">Remove an entry that should not count (for example cheating). It is left out of every ranking.</p><div id="rvList"></div></div>
    <label class="chk2" style="display:flex;align-items:flex-start;gap:8px;margin:10px 0 8px"><input type="checkbox" id="rvC1"><span>I checked the scoreboard and removed anyone who should not win.</span></label>
    <label class="chk2" style="display:flex;align-items:flex-start;gap:8px;margin:0 0 12px"><input type="checkbox" id="rvC2"><span>The winners and prizes above are correct.</span></label>
    <button class="btn gold full" id="rvGo" disabled>${ic("shield")}Verify &amp; publish to the Hall of Fame</button>`;
  $("mx").onclick = () => closeLayer();
  const live = () => all.filter((x) => !dq.has(x.uid)), prizes = () => parsePrizes($("rvP").value), n = () => clampN($("rvN").value);
  const ready = () => { $("rvGo").disabled = !($("rvC1").checked && $("rvC2").checked && live().length); };
  const paintAll = () => {
    const lv = live(), N = n(), pz = prizes(), wins = lv.slice(0, N); $("rvCt").textContent = lv.length + " entr" + (lv.length === 1 ? "y" : "ies") + (dq.size ? ", " + dq.size + " removed" : "");
    const ties = []; for (let i = 0; i < Math.min(N, lv.length - 1); i++) if (same(lv[i], lv[i + 1])) ties.push(placeText(i + 1));
    $("rvWin").innerHTML = wins.length ? wins.map((x, i) => `<div class="cb-row"><span class="cb-r"><b>${i + 1}</b></span>${avatar(x.photoURL, x.name)}<div class="grow"><b>${esc(x.name || "student")}</b><small>${esc(x.className || "")}${prizeOf({ prizes: pz }, i) ? " · " + esc(prizeOf({ prizes: pz }, i)) : ""}</small></div><span class="cb-p">${x.pct}%</span></div>`).join("") + (ties.length ? `<p class="hwarn">Same score and time at ${ties.join(", ")}. Remove one entry or change the number of winners if you want to break the tie.</p>` : "") : empty("Nobody has an entry that counts.");
    let k = 0; const rows = all.slice(0, 60).map((x) => { const off = dq.has(x.uid), r = off ? "–" : ++k;
      return `<div class="cb-row ${off ? "dqrow" : ""}"><span class="cb-r"><b>${r}</b></span>${avatar(x.photoURL, x.name)}<div class="grow"><b>${esc(x.name || "student")}</b><small>${esc(x.className || "")}${x.total ? " · " + (Math.round((x.score || 0) * 100) / 100) + "/" + (Math.round(x.total * 100) / 100) : ""}${x.seconds ? " · " + mmss(x.seconds) : ""}</small></div><span class="cb-p">${x.pct}%</span><button class="btn ghost sm" data-dq="${esc(x.uid)}">${off ? "Restore" : "Remove"}</button></div>`; });
    $("rvList").innerHTML = (rows.join("") || empty("Nobody entered this competition.")) + (all.length > 60 ? `<small style="display:block;margin-top:6px;color:var(--muted)">Showing the first 60 of ${all.length}.</small>` : "");
    $("rvList").querySelectorAll("[data-dq]").forEach((b) => (b.onclick = () => { const u = b.dataset.dq; dq.has(u) ? dq.delete(u) : dq.add(u); $("rvC1").checked = $("rvC2").checked = false; paintAll(); }));
    ready();
  };
  $("rvN").oninput = () => { $("rvC2").checked = false; paintAll(); }; $("rvP").oninput = () => { $("rvC2").checked = false; paintAll(); }; $("rvC1").onchange = $("rvC2").onchange = ready; paintAll();
  $("rvGo").onclick = guard(async () => {
    const N = n(), pz = prizes(), wins = live().slice(0, N); if (!wins.length) return toast("Nobody is left to win", true);
    if (!(await confirmBox({ title: "Verify and publish?", message: wins.map((x, i) => placeText(i + 1) + ": " + (x.name || "student")).join(", ") + ". They go into the Hall of Fame for every student and get the winner badge.", confirmText: "Verify & publish" }))) return;
    const L = loader("Publishing", ["Saving the winners", "Updating badges"]);
    try {
      const users = ctx.users(), comp = { ...c, verified: true, verifiedAt: Date.now(), winners: N, prizes: pz };
      const ws = wins.map((x, i) => { const u = users.find((q) => q.id === x.uid) || {}; return { rank: i + 1, uid: x.uid, name: u.name || x.name || "", username: u.username || "", photoURL: u.photoURL || x.photoURL || "", className: u.className || x.className || "", pct: x.pct, score: x.score || 0, total: x.total || 0, seconds: x.seconds || 0, prize: prizeOf({ prizes: pz }, i) }; });
      const hall = { examId: e.id, title: e.title, subject: e.subject || "", endsAt: c.endsAt, entries: live().length, winners: ws, removed: all.filter((x) => dq.has(x.uid)).map((x) => ({ uid: x.uid, name: x.name || "" })), messaged: {}, annId: "", verifiedAt: serverTimestamp() };
      const ops = [(bt) => bt.set(doc(ctx.db, "hallOfFame", e.id), hall), (bt) => bt.update(doc(ctx.db, "exams", e.id), { comp })];
      all.forEach((x) => { if (dq.has(x.uid) !== orig.has(x.uid)) ops.push((bt) => bt.update(doc(ctx.db, "compEntries", e.id + "_" + x.uid), { dq: dq.has(x.uid) })); });
      ws.forEach((w) => { if (users.some((q) => q.id === w.uid)) ops.push((bt) => bt.update(doc(ctx.db, "users", w.uid), { compWon: arrayUnion(e.id), badges: arrayUnion("comp_winner") })); });
      L.step(1);
      for (let i = 0; i < ops.length; i += 400) { const bt = writeBatch(ctx.db); ops.slice(i, i + 400).forEach((f) => f(bt)); await bt.commit(); }
      L.step(2);
      e.comp = comp; ws.forEach((w) => { const u = users.find((q) => q.id === w.uid); if (u) { u.compWon = [...new Set([...(u.compWon || []), e.id])]; u.badges = [...new Set([...(u.badges || []), "comp_winner"])]; } });
      halls[e.id] = { id: e.id, ...hall, verifiedAt: Timestamp.now() }; L.done();
    } catch (er) { L.fail(); throw er; }
    closeLayer(); toast("Published. The winners are in the Hall of Fame."); paint(); ctx.onChange();
  });
}

/* ---------- take a competition back to review ---------- */
async function unpublish(e) {
  if (!e) return;
  if (!(await confirmBox({ title: "Review again?", message: "This takes the winners out of the Hall of Fame until you verify again. Messages already sent to the winners stay sent.", confirmText: "Review again", danger: true }))) return;
  const h = halls[e.id], users = ctx.users(), L = loader("Updating", ["Hall of Fame"]);
  try {
    const bt = writeBatch(ctx.db); bt.delete(doc(ctx.db, "hallOfFame", e.id)); bt.update(doc(ctx.db, "exams", e.id), { comp: { ...e.comp, verified: false } });
    ((h && h.winners) || []).forEach((w) => { const u = users.find((q) => q.id === w.uid); if (!u) return; const left = (u.compWon || []).filter((x) => x !== e.id), upd = { compWon: arrayRemove(e.id) }; if (!left.length) upd.badges = arrayRemove("comp_winner"); bt.update(doc(ctx.db, "users", w.uid), upd); u.compWon = left; if (!left.length) u.badges = (u.badges || []).filter((x) => x !== "comp_winner"); });
    await bt.commit(); e.comp = { ...e.comp, verified: false }; delete halls[e.id]; L.done();
  } catch (er) { L.fail(); throw er; }
  toast("Back in review"); paint(); ctx.onChange();
}

/* ---------- follow-up 1: announcement (30 days) ---------- */
function openAnnounce(e) {
  const h = e && halls[e.id]; if (!h) return toast("Publish the winners first", true);
  const ws = h.winners || [];
  $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:10px"><h3>Announce the winners</h3><button class="btn ghost sm" id="mx">Close</button></div>
    <label class="l">Title</label><input id="anT" maxlength="80" value="${esc(e.title + (ws.length > 1 ? " winners" : " winner"))}">
    <label class="l">Message</label><textarea id="anB" rows="8" maxlength="900">${esc(winnerBody({ comp: e.title, winners: ws }))}</textarea>
    <label class="l">Who sees it</label><select id="anA"><option value="all">Everyone</option>${Object.entries(TRACKS).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")}</select>
    <p style="font-size:.78rem;margin:6px 0 12px">The winners always see it. It goes away by itself after ${ANN_DAYS} days. The Hall of Fame is not touched.</p>
    <button class="btn full" id="anGo">${ic("megaphone")}Post announcement</button>`;
  openModal(); $("mx").onclick = () => closeLayer();
  $("anGo").onclick = guard(async () => {
    const title = $("anT").value.trim(), body = $("anB").value.trim(); if (!title || !body) return toast("Add a title and a message", true);
    $("anGo").disabled = true;
    try {
      const prize = [...new Set(ws.map((w) => w.prize).filter(Boolean))].join(" · ");
      const ref = await addDoc(collection(ctx.db, "announcements"), { title, body, audience: $("anA").value, type: "winner", comp: e.title, prize, hallId: e.id, winners: ws.map((w) => ({ uid: w.uid, name: w.name, username: w.username, photoURL: w.photoURL, className: w.className, rank: w.rank, prize: w.prize || "" })), createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + ANN_DAYS * 864e5) });
      await updateDoc(doc(ctx.db, "hallOfFame", e.id), { annId: ref.id, announcedAt: serverTimestamp() }); h.annId = ref.id; h.announcedAt = Timestamp.now();
    } catch (er) { $("anGo").disabled = false; throw er; }
    closeLayer(); toast("Announcement posted"); ctx.onChange(); paint();
  });
}

/* ---------- follow-up 2: message a winner as PrepHub ---------- */
function messageWinner(examId, uid) {
  const h = halls[examId], w = h && (h.winners || []).find((x) => x.uid === uid); if (!w) return;
  const u = ctx.users().find((x) => x.id === uid) || { id: uid, name: w.name, username: w.username, photoURL: w.photoURL, className: w.className };
  $("mbox").innerHTML = "";
  compose($("mbox"), { db: ctx.db, users: ctx.users() }, u, null, { text: winnerTemplate(u, { comp: h.title, prize: w.prize }), onSent: async () => { try { await updateDoc(doc(ctx.db, "hallOfFame", examId), { ["messaged." + uid]: true }); h.messaged = { ...(h.messaged || {}), [uid]: true }; paint(); } catch (er) { console.warn(er); } } });
  openModal();
}
