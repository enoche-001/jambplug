import { collection, query, orderBy, limit, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, ic } from "./app.js";
const WEEK = 7 * 86400000;
// Class chat. Messages vanish after 7 days (hidden here at once, deleted for good by the Firestore TTL policy on "expireAt").
export function mountChat(el, { db, classId, className, uid, username, role, canMod }) {
  el.innerHTML = `<div class="chat"><div class="chat-h"><b>${ic("chat")} ${esc(className || "Class chat")}</b><small>Messages disappear after 7 days</small></div>
    <div class="chat-body" id="cb"><p class="empty">Loading…</p></div>
    <div class="chat-in"><input id="ci" maxlength="500" placeholder="Message your class…" autocomplete="off"><button class="btn gold" id="cs">Send</button></div></div>`;
  const body = el.querySelector("#cb"), inp = el.querySelector("#ci"); let last = 0;
  const q = query(collection(db, "classes", classId, "messages"), orderBy("createdAt", "desc"), limit(100));
  const unsub = onSnapshot(q, (snap) => {
    const cut = Date.now() - WEEK, msgs = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).filter((m) => !m.createdAt || m.createdAt.toMillis() > cut).reverse();
    const atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 80;
    body.innerHTML = msgs.length ? msgs.map((m) => { const mine = m.uid === uid, t = m.createdAt ? m.createdAt.toDate().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
      return `<div class="msg ${mine ? "mine" : ""}"><div class="bub"><div class="who">${mine ? "You" : esc(m.username || "student")}${m.role === "teacher" ? ' <span class="tag">Teacher</span>' : ""}</div>${esc(m.text)}<div class="mt">${t}${mine || canMod ? ` <a href="#" data-x="${m.id}">delete</a>` : ""}</div></div></div>`; }).join("") : '<p class="empty" style="text-align:center;margin-top:30px">No messages yet. Say hello.</p>';
    if (atEnd || snap.metadata.hasPendingWrites) body.scrollTop = body.scrollHeight;
    body.querySelectorAll("[data-x]").forEach((a) => (a.onclick = async (e) => { e.preventDefault(); try { await deleteDoc(doc(db, "classes", classId, "messages", a.dataset.x)); } catch (x) {} }));
  }, () => { body.innerHTML = '<p class="empty">Could not load the chat.</p>'; });
  async function send() {
    const text = inp.value.trim(); if (!text || Date.now() - last < 1200) return; last = Date.now(); inp.value = "";
    try { await addDoc(collection(db, "classes", classId, "messages"), { uid, username, role, text, createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + WEEK) }); }
    catch (e) { inp.value = text; alert("Could not send: " + e.message); }
  }
  el.querySelector("#cs").onclick = send; inp.onkeydown = (e) => { if (e.key === "Enter") send(); };
  return unsub;
}
