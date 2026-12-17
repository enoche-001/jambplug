/* Admin side of the OFFICIAL PrepHub account: send a direct message to any student as "PrepHub" (blue tick),
   see every conversation, read the replies and answer them. Student chats between students are never shown here:
   the Firestore rules only let the admin read conversations that include the official account. */
import { doc, getDoc, setDoc, addDoc, updateDoc, collection, query, where, onSnapshot, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, ic, avatar, toast, openModal, closeLayer, hit } from "./app.js";
import { mountChat } from "./chat.js";
import { OFFICIAL_UID, OFFICIAL_NAME, OFFICIAL_KEEP, TICK, officialAvatar } from "./official.js";

const $ = (i) => document.getElementById(i);
const empty = (t) => `<p class="empty">${t}</p>`;
const ms = (t) => (t && t.toMillis ? t.toMillis() : 0);
const pidOf = (a, b) => (a < b ? a + "_" + b : b + "_" + a);
const first = (u) => String(u.name || u.username || "there").trim().split(/\s+/)[0];
const unreadOf = (d) => d.lastFrom && d.lastFrom !== OFFICIAL_UID && ms(d.lastAt) > ms((d.seen || {})[OFFICIAL_UID]);
const ago = (t) => { const m = ms(t); if (!m) return ""; const d = new Date(m), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
const TEMPLATES = [
  ["Competition prize", (u) => `Congratulations ${first(u)}! You won the PrepHub competition and you've been added to the Hall of Fame. Please reply with your account number (cash prize) or phone number (airtime).`],
  ["Welcome", (u) => `Hi ${first(u)}, this is the official PrepHub account. If you ever need help, just reply here.`],
  ["Well done", (u) => `Well done ${first(u)}! Your PrepHub scores are looking great. Keep practising!`]
];
let un = null, stopChat = null, badgeUn = null;

// The official account document is what makes the tick real. Only an admin can write it (firestore.rules).
export async function ensureOfficial(db) {
  const r = doc(db, "officialAccounts", OFFICIAL_UID), s = await getDoc(r);
  if (!s.exists()) await setDoc(r, { name: OFFICIAL_NAME, handle: "prephub", verified: true, createdAt: serverTimestamp() });
}

export async function sendOfficial(db, student, text) {
  text = String(text || "").trim(); if (!text) throw new Error("Type a message first"); if (text.length > 500) throw new Error("Messages can be 500 characters at most");
  await ensureOfficial(db);
  const pid = pidOf(student.id, OFFICIAL_UID), ref = doc(db, "dms", pid);
  const names = { [student.id]: { name: student.name || "", username: student.username || "", photoURL: student.photoURL || "" }, [OFFICIAL_UID]: { name: OFFICIAL_NAME, username: "prephub", photoURL: "" } };
  const s = await getDoc(ref);
  if (!s.exists()) await setDoc(ref, { users: [student.id, OFFICIAL_UID].sort(), names, createdAt: serverTimestamp() });
  await addDoc(collection(db, "dms", pid, "messages"), { uid: OFFICIAL_UID, username: OFFICIAL_NAME, role: "official", text, photoURL: "", createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + OFFICIAL_KEEP) });
  await updateDoc(ref, { lastText: text.slice(0, 120), lastAt: serverTimestamp(), lastFrom: OFFICIAL_UID, names, ["seen." + OFFICIAL_UID]: serverTimestamp() });
}

// Live count of students' replies the admin has not opened yet (for the red badge on the PrepHub tab).
export function watchOfficialUnread(db, cb) {
  if (badgeUn) badgeUn();
  badgeUn = onSnapshot(query(collection(db, "dms"), where("users", "array-contains", OFFICIAL_UID)), (s) => cb(s.docs.filter((d) => unreadOf(d.data())).length), () => cb(0));
}
export function stopOfficial() { if (un) { un(); un = null; } if (stopChat) { stopChat(); stopChat = null; } }

/* ---------- the PrepHub tab ---------- */
export function renderOfficial(el, ctx) {
  stopOfficial(); const { db, users } = ctx;
  el.innerHTML = `<div class="panel ofp"><div class="ofp-h">${officialAvatar("av")}<div class="grow"><b>${OFFICIAL_NAME}${TICK}</b><small>Official account · students see the blue tick</small></div></div>
    <p class="ofp-t">Pick any student and send them a message as PrepHub. It lands in their Chats with the blue tick and an unread badge, and they can reply here.</p>
    <button class="btn full" id="ofNew">${ic("send")}New message</button></div>
    <div class="panel-h" style="margin:4px 2px 10px"><h3>Conversations</h3><span class="tag gray" id="ofCnt">0</span></div><div id="ofList"><div class="sk"></div><div class="sk"></div></div>`;
  $("ofNew").onclick = () => { $("mbox").innerHTML = ""; compose($("mbox"), ctx, null, null); openModal(); };
  un = onSnapshot(query(collection(db, "dms"), where("users", "array-contains", OFFICIAL_UID)), (s) => {
    const list = s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).filter((d) => d.lastAt).sort((a, b) => ms(b.lastAt) - ms(a.lastAt));
    if (!$("ofList")) return; $("ofCnt").textContent = list.length;
    $("ofList").innerHTML = list.length ? list.map((d) => { const sid = d.users.find((x) => x !== OFFICIAL_UID), u = users.find((x) => x.id === sid) || {}, nm = (d.names && d.names[sid]) || {}, name = u.name || nm.name || ("@" + (u.username || nm.username || "student")), un_ = unreadOf(d);
      return `<button type="button" class="sprow ofrow${un_ ? " un" : ""}" data-s="${esc(sid)}">${avatar(u.photoURL || nm.photoURL, name)}<span class="grow"><b>${esc(name)}</b><small>${d.lastFrom === OFFICIAL_UID ? "PrepHub: " : ""}${esc(d.lastText || "")}</small></span><span class="num"><small>${ago(d.lastAt)}</small>${un_ ? '<i class="ofdot" aria-label="New reply"></i>' : ""}</span></button>`; }).join("")
      : empty("No conversations yet. Tap New message to start one.");
    $("ofList").querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => openThread(el, ctx, b.dataset.s)));
  }, (e) => { if ($("ofList")) $("ofList").innerHTML = empty("Could not load conversations. Publish the new firestore.rules, then reload."); console.warn(e); });
}

function openThread(el, ctx, sid) {
  stopOfficial(); const { db, users } = ctx, u = users.find((x) => x.id === sid) || { id: sid }, name = u.name || ("@" + (u.username || "student"));
  const pid = pidOf(sid, OFFICIAL_UID), ref = doc(db, "dms", pid), seen = () => updateDoc(ref, { ["seen." + OFFICIAL_UID]: serverTimestamp() }).catch(() => {});
  el.innerHTML = `<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn ghost sm" id="ofBk">${ic("back")}All conversations</button></div><div id="ofChat"></div>`;
  $("ofBk").onclick = () => renderOfficial(el, ctx); seen();
  const stop = mountChat($("ofChat"), { db, className: name, uid: OFFICIAL_UID, username: OFFICIAL_NAME, role: "official", canMod: true, photoURL: "", full: false, base: ["dms", pid, "messages"],
    seed: { photos: { [sid]: u.photoURL || "", [OFFICIAL_UID]: "" }, names: { [sid]: u.username || u.name || "student", [OFFICIAL_UID]: OFFICIAL_NAME } },
    delMsg: "This removes it for the student too.", kind: "dm", peer: { uid: sid, name, photoURL: u.photoURL || "" }, keep: OFFICIAL_KEEP,
    onSent: (text) => updateDoc(ref, { lastText: text.slice(0, 120), lastAt: serverTimestamp(), lastFrom: OFFICIAL_UID, ["seen." + OFFICIAL_UID]: serverTimestamp() }).catch(() => {}) });
  const t = setInterval(() => { if (document.visibilityState === "visible") seen(); }, 20000);
  stopChat = () => { stop(); clearInterval(t); seen(); };
}

/* ---------- write a message (from the PrepHub tab or from a student's page) ---------- */
export function compose(box, ctx, student, back, opts = {}) {   // opts.text = ready-made message to edit; opts.onSent(student) runs after a successful send
  const { db, users } = ctx; let st = student || null, q = "";
  const to = () => st
    ? `<div class="sprow ofto">${avatar(st.photoURL, st.name || st.username)}<span class="grow"><b>${esc(st.name || "@" + st.username)}</b><small>${st.username ? "@" + esc(st.username) + " · " : ""}${esc(st.className || "No class")}</small></span><button type="button" class="btn ghost sm" id="ofCh">Change</button></div>`
    : `<input id="ofQ" type="search" placeholder="Search name, username or class" value="${esc(q)}" autocomplete="off"><div id="ofRes" class="ofres"></div>`;
  box.innerHTML = `<div class="row sp" style="margin-bottom:12px"><h3>Message as ${OFFICIAL_NAME}${TICK}</h3><button class="btn ghost sm" id="mx">Close</button></div>
    <label class="l">To</label><div id="ofTo">${to()}</div>
    <label class="l">Message</label><div class="ofchips" id="ofTpl">${TEMPLATES.map(([t], i) => `<button type="button" class="fchip" data-t="${i}"><span>${esc(t)}</span></button>`).join("")}</div>
    <textarea id="ofTx" rows="6" maxlength="500" placeholder="Write the message…"></textarea>
    <div class="row sp" style="margin-bottom:10px"><small id="ofCt" style="color:var(--muted)">0/500</small><small style="color:var(--muted)">Sent as ${OFFICIAL_NAME}, with the blue tick</small></div>
    <button class="btn full" id="ofSend" disabled>${ic("send")}Send as ${OFFICIAL_NAME}</button>${back ? `<button class="btn ghost full" id="ofBack" style="margin-top:8px">Back</button>` : ""}`;
  $("mx").onclick = () => closeLayer(); if (back) $("ofBack").onclick = back;
  const ok = () => { const n = $("ofTx").value.trim().length; $("ofCt").textContent = $("ofTx").value.length + "/500"; $("ofSend").disabled = !st || !n; };
  const paintRes = () => { const r = $("ofRes"); if (!r) return; const l = users.filter((u) => hit(q, u.name, u.username, u.className, u.email)).slice(0, 25);
    r.innerHTML = l.length ? l.map((u) => `<button type="button" class="sprow" data-p="${esc(u.id)}">${avatar(u.photoURL, u.name || u.username)}<span class="grow"><b>${esc(u.name || "@" + u.username)}</b><small>${u.username ? "@" + esc(u.username) + " · " : ""}${esc(u.className || "No class")}</small></span></button>`).join("") : empty("No student found.");
    r.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { st = users.find((u) => u.id === b.dataset.p); $("ofTo").innerHTML = to(); wireTo(); ok(); })); };
  const wireTo = () => { if ($("ofCh")) $("ofCh").onclick = () => { st = null; $("ofTo").innerHTML = to(); wireTo(); ok(); }; if ($("ofQ")) { $("ofQ").oninput = () => { q = $("ofQ").value; paintRes(); }; paintRes(); } };
  wireTo(); if (opts.text && st) $("ofTx").value = opts.text.slice(0, 500); ok(); $("ofTx").oninput = ok;
  $("ofTpl").querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { if (!st) return toast("Pick a student first", true); $("ofTx").value = TEMPLATES[+b.dataset.t][1](st); ok(); $("ofTx").focus(); }));
  $("ofSend").onclick = async () => { if (!st) return; $("ofSend").disabled = true;
    try { await sendOfficial(db, st, $("ofTx").value); toast("Sent to " + (st.name || "@" + st.username) + " as " + OFFICIAL_NAME); if (opts.onSent) opts.onSent(st); closeLayer(); }
    catch (e) { console.warn(e); toast(String(e.code || "").includes("permission") ? "Not allowed. Publish the new firestore.rules first." : (e.message || "Could not send"), true); ok(); } };
}
