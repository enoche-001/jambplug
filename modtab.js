/* Admin "Reports" tab: every student report, every automatic foul-language report, and the question reports from the exam screen.
   Actions on a student: first "Send warning" (one time), and once they have been warned the button becomes "Block student"
   (switches their class chat and direct messages off). "Unblock student" brings them back. */
import { collection, getDocs, getDoc, setDoc, updateDoc, deleteDoc, doc, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, ic, toast, confirmBox, fmtDate } from "./app.js";

const ms = (t) => (t && t.toMillis ? t.toMillis() : t && t.seconds ? t.seconds * 1000 : 0);
let seg = "students", flt = "open";

export async function openReportCount(db) {
  try { const [a, b] = await Promise.all([getDocs(query(collection(db, "dmReports"), where("status", "==", "open"))), getDocs(query(collection(db, "reports"), where("status", "==", "open")))]); return a.size + b.size; } catch (e) { return 0; }
}

export async function renderReports(el, { db, onChange }) {
  el.innerHTML = `<div class="seg3" id="rpSeg"><button data-s="students" class="${seg === "students" ? "on" : ""}">Students</button><button data-s="questions" class="${seg === "questions" ? "on" : ""}">Questions</button></div>
    <div class="seg3" id="rpFlt" style="margin-top:8px"><button data-f="open" class="${flt === "open" ? "on" : ""}">Open</button><button data-f="handled" class="${flt === "handled" ? "on" : ""}">Handled</button><button data-f="all" class="${flt === "all" ? "on" : ""}">All</button></div><div id="rpList" style="margin-top:12px"><div class="sk"></div><div class="sk"></div></div>`;
  el.querySelectorAll("#rpSeg button").forEach((b) => (b.onclick = () => { seg = b.dataset.s; renderReports(el, { db, onChange }); }));
  el.querySelectorAll("#rpFlt button").forEach((b) => (b.onclick = () => { flt = b.dataset.f; renderReports(el, { db, onChange }); }));
  const box = el.querySelector("#rpList"), keep = (r) => flt === "all" || (flt === "open" ? r.status === "open" : r.status !== "open");
  const done = () => { onChange && onChange(); renderReports(el, { db, onChange }); };
  try {
    if (seg === "questions") {
      const list = (await getDocs(collection(db, "reports"))).docs.map((d) => ({ id: d.id, ...d.data() })).filter(keep).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      box.innerHTML = list.length ? list.map((r) => `<div class="item rp"><div class="row sp"><b>${esc(r.reason || "Problem")}</b><span class="tag ${r.status === "open" ? "" : "gray"}">${r.status === "open" ? "Open" : "Handled"}</span></div>
        <p class="rp-who">${esc(r.examTitle || "")}${r.subject ? " · " + esc(r.subject) : ""} · from ${esc(r.name || "student")}</p><blockquote class="rp-q">${esc(String(r.text || "").slice(0, 400))}</blockquote>
        ${r.note ? `<p>${esc(r.note)}</p>` : ""}<small>Correct: ${esc(r.correct || "?")} · They chose: ${esc(r.yours || "none")} · ${fmtDate(r.createdAt)}</small>
        <div class="row" style="gap:8px;margin-top:8px">${r.status === "open" ? `<button class="btn sm" data-h="${esc(r.id)}">Mark handled</button>` : ""}<button class="btn red sm" data-x="${esc(r.id)}" aria-label="Delete">${ic("trash")}</button></div></div>`).join("") : `<p class="empty">No question reports here.</p>`;
      box.querySelectorAll("[data-h]").forEach((b) => (b.onclick = async () => { try { await updateDoc(doc(db, "reports", b.dataset.h), { status: "handled", handledAt: serverTimestamp() }); done(); } catch (e) { toast(e.message, true); } }));
      box.querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => { if (!(await confirmBox({ title: "Delete report?", confirmText: "Delete", danger: true }))) return; try { await deleteDoc(doc(db, "reports", b.dataset.x)); done(); } catch (e) { toast(e.message, true); } }));
      return;
    }
    const list = (await getDocs(collection(db, "dmReports"))).docs.map((d) => ({ id: d.id, ...d.data() })).filter(keep).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
    const who = (r) => (r.type === "foul" ? r.by : r.target), uids = [...new Set(list.map(who))], st = {};
    await Promise.all(uids.map(async (u) => { const [a, b, c] = await Promise.all(["modStats", "modWarnings", "modBans"].map((k) => getDoc(doc(db, k, u)).catch(() => null))); st[u] = { fouls: a && a.exists() ? a.data().fouls || 0 : 0, warned: !!(b && b.exists()), banned: !!(c && c.exists()) }; }));
    box.innerHTML = list.length ? list.map((r) => { const u = who(r), s = st[u] || {}, foulR = r.type === "foul", name = foulR ? r.byName || r.username : r.targetName;
      const act = s.banned ? `<button class="btn ghost sm" data-a="unban" data-u="${esc(u)}" data-r="${esc(r.id)}">Unblock student</button>` : s.warned ? `<button class="btn red sm" data-a="ban" data-u="${esc(u)}" data-r="${esc(r.id)}" data-w="${esc(r.reason)}">Block student</button>` : `<button class="btn sm" data-a="warn" data-u="${esc(u)}" data-r="${esc(r.id)}" data-w="${esc(r.reason)}">Send warning</button>`;
      return `<div class="item rp ${foulR ? "foul" : ""}"><div class="row sp"><b>${foulR ? "Foul language (automatic)" : esc(r.reason)}</b><span class="tag ${r.status === "open" ? "" : "gray"}">${r.status === "open" ? "Open" : "Handled"}</span></div>
        <p class="rp-who">${foulR ? `<b>${esc(name)}</b> ${r.username ? "@" + esc(r.username) : ""} tried to send foul language in ${r.where === "dm" ? "a direct message" : "class chat"}` : `<b>${esc(r.byName)}</b> reported <b>${esc(name)}</b>`}</p>
        ${r.text ? `<blockquote class="rp-q">${esc(r.text)}</blockquote>` : ""}${r.note ? `<p>${esc(r.note)}</p>` : ""}
        <small>${fmtDate(r.createdAt)} · ${s.fouls} foul offence${s.fouls === 1 ? "" : "s"} · ${s.banned ? "Chat blocked" : s.warned ? "Warned already" : "Not warned yet"}${r.action ? " · Action: " + esc(r.action) : ""}</small>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">${act}${r.status === "open" ? `<button class="btn ghost sm" data-a="dismiss" data-r="${esc(r.id)}">Dismiss</button>` : ""}<button class="btn red sm" data-x="${esc(r.id)}" aria-label="Delete">${ic("trash")}</button></div></div>`; }).join("") : `<p class="empty">No student reports here.</p>`;
    const mark = (id, action) => updateDoc(doc(db, "dmReports", id), { status: "handled", action, handledAt: serverTimestamp() });
    box.querySelectorAll("[data-a]").forEach((b) => (b.onclick = async () => { const a = b.dataset.a, u = b.dataset.u, id = b.dataset.r, why = b.dataset.w || "breaking the chat rules"; b.disabled = true;
      try {
        if (a === "warn") { if (!(await confirmBox({ title: "Send a warning?", message: "The student sees it the next time they open the app. It is their one warning; after this you can block them.", confirmText: "Send warning", icon: "flag" }))) { b.disabled = false; return; }
          await setDoc(doc(db, "modWarnings", u), { message: `The admin has warned you for: ${why}. This is your one warning. If it happens again your chat will be blocked.`, reason: why, at: serverTimestamp() }); await mark(id, "Warned"); toast("Warning sent"); }
        else if (a === "ban") { if (!(await confirmBox({ title: "Block this student?", message: "Class chat and direct messages are switched off for them. You can unblock them any time.", confirmText: "Block student", danger: true, icon: "shield" }))) { b.disabled = false; return; }
          await setDoc(doc(db, "modBans", u), { reason: why, at: serverTimestamp() }); await mark(id, "Blocked"); toast("Student blocked"); }
        else if (a === "unban") { await deleteDoc(doc(db, "modBans", u)); await deleteDoc(doc(db, "modWarnings", u)).catch(() => {}); toast("Student unblocked"); }
        else await mark(id, "Dismissed");
        done();
      } catch (e) { toast(e.message || "Could not save", true); b.disabled = false; } }));
    box.querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => { if (!(await confirmBox({ title: "Delete report?", confirmText: "Delete", danger: true }))) return; try { await deleteDoc(doc(db, "dmReports", b.dataset.x)); done(); } catch (e) { toast(e.message, true); } }));
  } catch (e) { box.innerHTML = `<p class="empty">Could not load reports. Publish the new firestore.rules and try again.</p>`; }
}
