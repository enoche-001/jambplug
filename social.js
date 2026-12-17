/* Student profiles + direct messages.
   - profiles/{uid}: the public copy of a student's profile (name, picture, class, level, exams, streak, badges). Written by its owner only.
   - dms/{uidA_uidB}: one private conversation between two students; messages live in dms/{id}/messages and vanish after 7 days.
   - users/{me}/blocked/{uid}: people I blocked (they can no longer message me, and I cannot message them).
   Tap any name or picture marked data-uid (ranks, class chat, competition) to open that student's profile. */
import { doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, query, where, onSnapshot, serverTimestamp, getDocs } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { foul } from "./guard.js";
import { esc, ic, avatar, toast, confirmBox, alertBox, openModal, closeLayer, badgeSVG, ACH_BADGES, STREAK_TIERS, liveStreak, TRACKS } from "./app.js";
import { levelInfo } from "./engage.js";
import { mountChat } from "./chat.js";
import { OFFICIAL_UID, OFFICIAL_NAME, OFFICIAL_KEEP, TICK, officialAvatar } from "./official.js";

let C = null, inbox = [], inboxUn = null; const subs = new Set();
export const pidOf = (a, b) => (a < b ? a + "_" + b : b + "_" + a);
const $ = (id) => document.getElementById(id);
const ms = (t) => (t && t.toMillis ? t.toMillis() : 0);
const ago = (t) => { const m = ms(t); if (!m) return ""; const d = new Date(m), n = new Date(), s = (n - d) / 1000;
  if (s < 60) return "now"; if (s < 3600) return Math.floor(s / 60) + "m"; if (d.toDateString() === n.toDateString()) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const y = new Date(); y.setDate(n.getDate() - 1); return d.toDateString() === y.toDateString() ? "Yesterday" : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };

export function initSocial(o) {   // o: { db, user, getMe, openThread, goMe }
  C = o; syncProfile(); watchInbox(); setTimeout(checkWarning, 1500);
  document.addEventListener("click", (e) => { const t = e.target.closest && e.target.closest("[data-uid]"); if (!t || !t.dataset.uid) return;
    e.stopPropagation(); e.preventDefault(); openProfile(t.dataset.uid, { name: t.dataset.name || "", photoURL: t.dataset.photo || "" }); }, true);
}

/* ---------- my public profile ---------- */
function pubOf(me) {
  const L = levelInfo(me.xp || 0), st = liveStreak(me);
  return { username: me.username || "", name: me.name || "", photoURL: me.photoURL || "", className: me.className || "", classId: me.classId || "", track: me.track || "",
    bio: String(me.bio || "").slice(0, 80), course: (me.target && me.target.course) || "", level: L.level, title: L.title, totalExams: me.totalExams || 0,
    avg: me.totalExams ? Math.round((me.sumPct || 0) / me.totalExams) : 0, streak: st, bestStreak: Math.max(me.bestStreak || 0, st), wins: (me.compWon || []).length, badges: (me.badges || []).slice(0, 80) };
}
export function syncProfile() {
  if (!C) return; const me = C.getMe(); if (!me || !me.username) return; const p = pubOf(me), sig = JSON.stringify(p), k = "jp_pf_" + C.user.uid;
  try { if (localStorage.getItem(k) === sig) return; } catch (e) {}
  setDoc(doc(C.db, "profiles", C.user.uid), { ...p, updatedAt: serverTimestamp() }, { merge: true }).then(() => { try { localStorage.setItem(k, sig); } catch (e) {} }).catch(() => {});
}
export async function setMessagesOn(on) { await setDoc(doc(C.db, "profiles", C.user.uid), { dmOff: !on }, { merge: true }); }
export async function messagesOn() { try { const s = await getDoc(doc(C.db, "profiles", C.user.uid)); return !(s.exists() && s.data().dmOff === true); } catch (e) { return true; } }

/* ---------- moderation: foul language, admin warnings and chat blocks ---------- */
let ban = { at: 0, v: false };
export async function isBanned() { if (Date.now() - ban.at < 60000) return ban.v; try { ban = { at: Date.now(), v: (await getDoc(doc(C.db, "modBans", C.user.uid))).exists() }; } catch (e) { ban = { at: Date.now(), v: false }; } return ban.v; }
// Called before every chat message is sent. Returns false when the message must not be sent.
export async function moderate(text, where, peer) {
  if (await isBanned()) { await alertBox({ title: "Chat is switched off", message: "The admin has blocked messaging on your account. Please speak to the admin or your teacher.", icon: "shield" }); return false; }
  if (!foul(text)) return true;
  const me = C.getMe(), uid = C.user.uid; let n = 1;
  try { const r = doc(C.db, "modStats", uid), s = await getDoc(r); n = (s.exists() ? s.data().fouls || 0 : 0) + 1; await setDoc(r, { fouls: n, lastAt: serverTimestamp() }); } catch (e) {}
  try { await addDoc(collection(C.db, "dmReports"), { type: "foul", by: uid, byName: me.name || me.username || "", username: me.username || "", reason: "Foul language", note: "", text: String(text).slice(0, 200), where: where || "class", peer: peer || "", fouls: n, status: "open", createdAt: serverTimestamp() }); } catch (e) {}
  await alertBox({ title: "Watch your language", message: n <= 1 ? "Foul language is not allowed on PrepHub. Your message was not sent and the admin has been told." : `Foul language is not allowed on PrepHub. This is offence ${n}. The admin has been told and can block your chat.`, icon: "shield" });
  return false;
}
async function checkWarning() {
  try { const r = doc(C.db, "modWarnings", C.user.uid), s = await getDoc(r); if (!s.exists() || s.data().seenAt) return;
    await alertBox({ title: "Warning from the admin", message: s.data().message || "Your behaviour broke the PrepHub chat rules. This is your one warning. If it happens again your chat will be blocked.", icon: "flag" });
    await updateDoc(r, { seenAt: serverTimestamp() }); } catch (e) {}
}

/* ---------- blocked ---------- */
const blockRef = (uid) => doc(C.db, "users", C.user.uid, "blocked", uid);
export async function isBlocked(uid) { try { return (await getDoc(blockRef(uid))).exists(); } catch (e) { return false; } }
export async function blockedList() { try { return (await getDocs(collection(C.db, "users", C.user.uid, "blocked"))).docs.map((d) => ({ uid: d.id, ...d.data() })); } catch (e) { return []; } }
export async function unblock(uid) { await deleteDoc(blockRef(uid)); }

/* ---------- profile sheet ---------- */
export async function openProfile(uid, hint = {}) {
  if (uid === C.user.uid) return C.goMe();
  if (uid === OFFICIAL_UID) {   // the official account has no student profile: show what it is, and how to spot a fake
    $("mbox").innerHTML = `<div class="row sp" style="margin-bottom:6px"><h3>Official account</h3><button class="btn ghost sm" id="mx">Close</button></div>
      <div class="pv"><div class="pv-top"><span class="pf-img offpf">${officialAvatar("av")}</span><h2>${OFFICIAL_NAME}${TICK}</h2><p>@prephub</p>
      <p class="pf-bio">This is the official PrepHub account. Messages from it carry the blue tick. PrepHub will never ask for your password or login code.</p></div></div>`;
    openModal(); $("mx").onclick = () => closeLayer(); return; }
  const box = $("mbox"); box.innerHTML = `<div class="row sp" style="margin-bottom:12px"><h3>Profile</h3><button class="btn ghost sm" id="mx">Close</button></div><div class="sk"></div><div class="sk"></div>`; openModal();
  let p = null, blocked = false;
  try { const [s, b] = await Promise.all([getDoc(doc(C.db, "profiles", uid)), isBlocked(uid)]); p = s.exists() ? s.data() : null; blocked = b; } catch (e) {}
  const name = (p && p.name) || hint.name || "Student", photo = (p && p.photoURL) || hint.photoURL || "", un = p && p.username ? "@" + p.username : "";
  const have = new Set((p && p.badges) || []), earned = [...STREAK_TIERS.filter((t) => have.has(t[3])).map((t) => [t[3], t[2]]), ...Object.entries(ACH_BADGES).filter(([k]) => have.has(k)).map(([k, v]) => [k, v[1]])];
  const off = p && p.dmOff === true, mine = C.getMe(), same = !!(p && p.classId && p.classId === mine.classId);
  box.innerHTML = `<div class="row sp" style="margin-bottom:6px"><h3>Profile</h3><button class="btn ghost sm" id="mx">Close</button></div>
    <div class="pv"><div class="pv-top">${avatar(photo, name, "pf-img", false, uid)}<h2>${esc(name)}</h2>${un ? `<p>${esc(un)}</p>` : ""}
      <div class="pf-chips">${p && p.className ? `<span>${ic("school")}${esc(p.className)}</span>` : ""}${p && p.course ? `<span>${ic("target")}${esc(p.course)}</span>` : ""}${p && p.wins ? `<span>${ic("trophy")}${p.wins} win${p.wins === 1 ? "" : "s"}</span>` : ""}</div>
      ${p && p.bio ? `<p class="pf-bio">${esc(p.bio)}</p>` : ""}
    ${p ? `<div class="gstats"><div><b>${p.level || 1}</b><small>Level</small></div><div><b>${p.totalExams || 0}</b><small>Exams</small></div><div><b>${p.avg || 0}%</b><small>Average</small></div><div><b>${p.bestStreak || 0}</b><small>Best streak</small></div></div>`
      : `<p class="pf-bio">No stats yet. This student has not opened the updated app.</p>`}
      <div class="pv-msg">${blocked ? `<p class="empty">You blocked this student.</p><button class="btn full ghost" id="pvUn">Unblock</button>`
        : !same ? `<p class="empty">You can only message students in your own class.</p>` : off ? `<p class="empty">This student is not taking messages right now.</p>` : `<button class="btn full" id="pvMsg">${ic("chat")}Message</button>`}</div></div>
    ${earned.length ? `<div class="mg-t">Badges</div><div class="badges pv-b">${earned.slice(0, 12).map(([k, t]) => `<div class="bdg">${badgeSVG(k)}<small>${esc(t)}</small></div>`).join("")}</div>` : ""}
    <div class="pv-act">
      <div class="row" style="gap:8px">${blocked ? "" : `<button class="btn ghost sm grow" id="pvBl">Block</button>`}<button class="btn ghost sm grow" id="pvRp">Report</button></div></div></div>`;
  $("mx").onclick = () => closeLayer();
  const info = { uid, name, photoURL: photo, username: (p && p.username) || "" };
  if ($("pvMsg")) $("pvMsg").onclick = () => { closeLayer(); setTimeout(() => C.openThread(info), 80); };
  if ($("pvUn")) $("pvUn").onclick = async () => { try { await unblock(uid); toast("Unblocked"); openProfile(uid, hint); } catch (e) { toast("Could not unblock", true); } };
  if ($("pvBl")) $("pvBl").onclick = async () => { if (!(await confirmBox({ title: "Block " + name + "?", message: "You will stop getting messages from each other.", confirmText: "Block", danger: true, icon: "shield" }))) return;
    try { await setDoc(blockRef(uid), { name, at: serverTimestamp() }); toast("Blocked"); closeLayer(); } catch (e) { toast("Could not block", true); } };
  $("pvRp").onclick = () => reportForm(uid, name, () => openProfile(uid, hint));
}
const REASONS = ["Foul language", "Harassment or bullying", "Spam", "Inappropriate content", "Pretending to be someone", "Other"];
function reportForm(target, name, back) {
  const box = $("mbox"); let pick = "";
  box.innerHTML = `<div class="row sp" style="margin-bottom:10px"><h3>Report ${esc(name)}</h3><button class="btn ghost sm" id="mx">Close</button></div>
    <p class="rp-t">Why are you reporting this student? <b>Pick a reason</b> so the admin knows what to do.</p>
    <div class="rp-list">${REASONS.map((r) => `<button type="button" class="rp-o" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>
    <textarea id="rpn" rows="3" maxlength="300" placeholder="What happened? (required for Other)"></textarea>
    <button class="btn full" id="rpGo" disabled>Send report</button><button class="btn ghost full" id="rpBack" style="margin-top:8px">Back</button>`;
  $("mx").onclick = () => closeLayer(); $("rpBack").onclick = back;
  const ok = () => { $("rpGo").disabled = !pick || (pick === "Other" && $("rpn").value.trim().length < 5); };
  box.querySelectorAll(".rp-o").forEach((b) => (b.onclick = () => { pick = b.dataset.r; box.querySelectorAll(".rp-o").forEach((x) => x.classList.toggle("on", x === b)); ok(); })); $("rpn").oninput = ok;
  $("rpGo").onclick = async () => { const me = C.getMe(); $("rpGo").disabled = true;
    try { await setDoc(doc(C.db, "dmReports", C.user.uid + "_" + target), { type: "user", by: C.user.uid, byName: me.name || me.username || "", username: me.username || "", target, targetName: name, reason: pick, note: $("rpn").value.trim().slice(0, 300), status: "open", createdAt: serverTimestamp() });
      toast("Report sent. Thank you."); closeLayer(); }
    catch (e) { toast(String(e.code || "").includes("permission") ? "You already reported this student." : "Could not send the report", true); $("rpGo").disabled = false; } };
}

/* ---------- inbox (live) ---------- */
const otherOf = (d) => d.users.find((u) => u !== C.user.uid);
const unread = (d) => d.lastFrom && d.lastFrom !== C.user.uid && ms(d.lastAt) > ms((d.seen || {})[C.user.uid]);
export const unreadCount = () => inbox.filter(unread).length;
export const pokeInbox = () => subs.forEach((f) => f());
function paintDot() { const n = unreadCount(); if (C.onUnread) C.onUnread(); document.querySelectorAll(".dm-n").forEach((d) => { d.textContent = n > 9 ? "9+" : String(n); d.classList.toggle("hide", !n); }); }
function watchInbox() {
  if (inboxUn) inboxUn();
  inboxUn = onSnapshot(query(collection(C.db, "dms"), where("users", "array-contains", C.user.uid)), (s) => {
    inbox = s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).filter((d) => d.lastAt).sort((a, b) => ms(b.lastAt) - ms(a.lastAt)); paintDot(); subs.forEach((f) => f());
  }, () => {});
}
export function renderInbox(el, { onOpen, onClass }) {
  const draw = async () => { const blocked = new Set((await blockedList()).map((b) => b.uid));
    const list = inbox.filter((d) => otherOf(d) === OFFICIAL_UID || !blocked.has(otherOf(d))).sort((a, b) => (otherOf(b) === OFFICIAL_UID) - (otherOf(a) === OFFICIAL_UID));   // PrepHub official stays on top
    const cls = onClass && C.getMe().classId ? `<button type="button" class="dmrow grp" id="dmCls"><span class="grp-av">${ic("users")}</span><div class="grow"><b>${esc(C.getMe().className || "Class chat")}</b><small>Class chat · everyone in your class</small></div>${C.chatUnread && C.chatUnread() ? `<i class="nb in">${C.chatUnread() > 9 ? "9+" : C.chatUnread()}</i>` : ""}<span class="kpill grp">${ic("users")}Class</span></button>` : "";
    el.innerHTML = cls + (list.length ? `<div class="mg-t dm-lbl">Private messages</div><div class="dmlist">${list.map((d) => { const o = otherOf(d), nm = (d.names && d.names[o]) || {}, u = unread(d), of = o === OFFICIAL_UID;
      return `<button type="button" class="dmrow${u ? " un" : ""}${of ? " off" : ""}" data-o="${esc(o)}">${of ? officialAvatar("av") : avatar(nm.photoURL, nm.name || nm.username, "av", false, o)}<div class="grow"><b>${of ? OFFICIAL_NAME + TICK : esc(nm.name || nm.username || "Student")}</b><small>${d.lastFrom === C.user.uid ? "You: " : ""}${esc(d.lastText || "")}</small></div><div class="dmr"><em>${ago(d.lastAt)}</em>${u ? "<i></i>" : ""}</div></button>`; }).join("")}</div>`
      : `<div class="rempty">${ic("chat")}<b>No messages yet</b><small>Tap a student's name or picture on Ranks or Class chat, then Message.</small></div>`);
    if ($("dmCls")) $("dmCls").onclick = onClass;
    el.querySelectorAll(".dmrow[data-o]").forEach((b) => (b.onclick = () => { const d = list.find((x) => otherOf(x) === b.dataset.o), nm = (d.names && d.names[b.dataset.o]) || {}; onOpen({ uid: b.dataset.o, name: b.dataset.o === OFFICIAL_UID ? OFFICIAL_NAME : nm.name || nm.username || "Student", photoURL: nm.photoURL || "", username: nm.username || "" }); })); };
  draw(); subs.add(draw); return () => subs.delete(draw);
}

/* ---------- one conversation ---------- */
export async function mountThread(el, { other, onBack, full }) {
  const me = C.getMe(), uid = C.user.uid, pid = pidOf(uid, other.uid), ref = doc(C.db, "dms", pid);
  const mine = { name: me.name || "", username: me.username || "", photoURL: me.photoURL || "" };
  const names = { [uid]: mine, [other.uid]: { name: other.name || "", username: other.username || "", photoURL: other.photoURL || "" } };
  const of = other.uid === OFFICIAL_UID; if (of) { other.name = OFFICIAL_NAME; other.username = "prephub"; other.photoURL = ""; }
  let blocked = false; if (!of) { try { blocked = (await isBlocked(other.uid)); } catch (e) {} }
  if (blocked) { el.innerHTML = `<div class="rempty">${ic("shield")}<b>You blocked ${esc(other.name)}</b><small>Unblock them from their profile to chat again.</small></div>`; return () => {}; }
  try { const s = await getDoc(ref); if (!s.exists()) await setDoc(ref, { users: [uid, other.uid].sort(), names, createdAt: serverTimestamp() }); }
  catch (e) { el.innerHTML = `<div class="rempty">${ic("chat")}<b>Can't message ${esc(other.name)}</b><small>They may have turned messages off, or blocked you.</small></div>`; return () => {}; }
  const seen = () => updateDoc(ref, { ["seen." + uid]: serverTimestamp() }).catch(() => {});
  seen();
  const stop = mountChat(el, { db: C.db, className: other.name || other.username || "Student", uid, username: me.username, role: "student", canMod: false, photoURL: me.photoURL || "", full,
    base: ["dms", pid, "messages"], seed: { photos: { [other.uid]: other.photoURL || "", [uid]: me.photoURL || "" }, names: { [other.uid]: other.username || other.name, [uid]: me.username } },
    delMsg: "This removes it for both of you.", moderate: (t) => moderate(t, "dm", other.uid), kind: "dm", peer: other, keep: of ? OFFICIAL_KEEP : 0, onBack, onHead: () => openProfile(other.uid, other),
    onSent: (text) => updateDoc(ref, { lastText: text.slice(0, 120), lastAt: serverTimestamp(), lastFrom: uid, names, ["seen." + uid]: serverTimestamp() }).catch(() => {}) });
  const t = setInterval(() => { if (document.visibilityState === "visible") seen(); }, 20000);
  return () => { stop(); clearInterval(t); seen(); };
}
