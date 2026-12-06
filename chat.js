import { collection, query, orderBy, limit, onSnapshot, getDocs, addDoc, deleteDoc, doc, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, ic, avatar, toast, confirmBox } from "./app.js";
const WEEK = 7 * 86400000, GAP = 5 * 60000;
const hue = (s) => { let h = 0; for (const c of String(s || "")) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const dayLabel = (d) => { const t = new Date(), y = new Date(); y.setDate(t.getDate() - 1); return d.toDateString() === t.toDateString() ? "Today" : d.toDateString() === y.toDateString() ? "Yesterday" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); };

// Class chat, WhatsApp style: profile pictures, grouped bubbles, swipe (or tap, then Reply) to answer a message.
// Messages vanish after 7 days (hidden here at once, deleted for good by the Firestore TTL policy on "expireAt").
export function mountChat(el, { db, classId, className, uid, username, role, canMod, photoURL, full, onBack }) {
  el.innerHTML = `<div class="chat${full ? " full" : ""}"><div class="chat-h">${full ? `<button class="tbtn sm" id="cbk" aria-label="Back">${ic("back")}</button>` : ""}<b>${full ? "" : ic("chat")}<span>${esc(className || "Class chat")}</span></b><small>Disappears after 7 days</small></div>
    <div class="chat-body" id="cb"><p class="empty">Loading…</p></div><div class="rbar hide" id="rb"></div>
    <div class="chat-in"><input id="ci" maxlength="500" placeholder="Message" autocomplete="off" enterkeyhint="send"><button class="btn" id="cs" aria-label="Send">${ic("send")}</button></div></div>`;
  const box = el.querySelector(".chat"), photos = {}, body = el.querySelector("#cb"), inp = el.querySelector("#ci"), rb = el.querySelector("#rb"); let last = 0, msgs = [], sel = null, replyTo = null, firstLoad = true, pending = false;
  const ms = (m) => (m.createdAt ? m.createdAt.toMillis() : Date.now());

  function render() {
    const atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 90; let html = "", prev = "";
    msgs.forEach((m, i) => {
      const d = new Date(ms(m)), dk = d.toDateString(), p = msgs[i - 1], n = msgs[i + 1], mine = m.uid === uid;
      if (dk !== prev) { html += `<div class="day">${dayLabel(d)}</div>`; prev = dk; }
      const sameP = p && p.uid === m.uid && new Date(ms(p)).toDateString() === dk && ms(m) - ms(p) < GAP, sameN = n && n.uid === m.uid && new Date(ms(n)).toDateString() === dk && ms(n) - ms(m) < GAP;
      const t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const q = m.reply ? `<div class="quote" data-q="${esc(m.reply.id)}" style="--h:${hue(m.reply.username)}"><b>${m.reply.uid === uid ? "You" : esc(m.reply.username || "student")}</b><span>${esc(m.reply.text)}</span></div>` : "";
      const who = !mine && !sameP ? `<div class="who" style="--h:${hue(m.username)}">${esc(m.username || "student")}</div>` : "";
      const acts = sel === m.id ? `<div class="acts"><button data-a="reply">${ic("reply")}Reply</button>${mine || canMod ? `<button class="d" data-a="del">${ic("trash")}Delete</button>` : ""}</div>` : "";
      const av = mine ? "" : `<div class="mav">${sameN ? "" : avatar(photos[m.uid] || m.photoURL, m.username, "av")}</div>`;
      html += `<div class="msg ${mine ? "mine" : "theirs"} ${sameP ? "" : "first"} ${sameN ? "" : "last"}" data-id="${m.id}"><span class="rp">${ic("reply")}</span>${av}<div class="bub">${who}${q}${esc(m.text)}<span class="mt">${t}</span>${acts}</div></div>`;
    });
    body.innerHTML = html || '<p class="empty" style="text-align:center;margin-top:30px">No messages yet. Say hello.</p>';
    if (firstLoad || atEnd || pending) { body.scrollTop = body.scrollHeight; firstLoad = false; pending = false; }
  }
  const unsub = onSnapshot(query(collection(db, "classes", classId, "messages"), orderBy("createdAt", "desc"), limit(100)), (snap) => {
    const cut = Date.now() - WEEK; msgs = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).filter((m) => !m.createdAt || m.createdAt.toMillis() > cut).reverse();
    if (snap.metadata.hasPendingWrites) pending = true; render();
  }, () => { body.innerHTML = '<p class="empty">Could not load the chat.</p>'; });

  getDocs(collection(db, "classes", classId, "members")).then((s) => { s.docs.forEach((d) => (photos[d.id] = d.data().photoURL || "")); render(); }).catch(() => {});
  // full-screen like WhatsApp; keeps the input above the keyboard
  const vv = window.visualViewport; let fit = null;
  if (full) {
    const bk = el.querySelector("#cbk"); if (bk) bk.onclick = () => onBack && onBack();
    fit = () => { box.style.height = vv.height + "px"; box.style.top = vv.offsetTop + "px"; if (document.activeElement === inp) body.scrollTop = body.scrollHeight; };
    if (vv) { vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); fit(); }
    inp.addEventListener("focus", () => setTimeout(() => { body.scrollTop = body.scrollHeight; }, 300));
  }
  function setReply(id) {
    const m = msgs.find((x) => x.id === id); if (!m) return; sel = null;
    replyTo = { id: m.id, uid: m.uid, username: m.username || "student", text: String(m.text || "").slice(0, 100) };
    rb.innerHTML = `<div class="quote" style="--h:${hue(replyTo.username)}"><b>Replying to ${replyTo.uid === uid ? "yourself" : esc(replyTo.username)}</b><span>${esc(replyTo.text)}</span></div><button class="tbtn" id="rx" aria-label="Cancel reply">${ic("x")}</button>`;
    rb.classList.remove("hide"); rb.querySelector("#rx").onclick = clearReply; render(); inp.focus();
  }
  function clearReply() { replyTo = null; rb.classList.add("hide"); rb.innerHTML = ""; }

  let hold = false;
  body.addEventListener("click", async (e) => {
    if (hold) return;
    const qt = e.target.closest(".quote"), a = e.target.closest("[data-a]"), b = e.target.closest(".bub"), id = b && b.parentNode.dataset.id;
    if (qt && qt.dataset.q) { const t = body.querySelector(`[data-id="${CSS.escape(qt.dataset.q)}"]`); if (t) { t.scrollIntoView({ block: "center", behavior: "smooth" }); t.classList.remove("flash"); void t.offsetWidth; t.classList.add("flash"); } return; }
    if (a) { if (a.dataset.a === "reply") setReply(id); else { sel = null; render(); if (!(await confirmBox({ title: "Delete message?", message: "This removes it for everyone in the class.", confirmText: "Delete", danger: true }))) return; try { await deleteDoc(doc(db, "classes", classId, "messages", id)); } catch (x) {} } return; }
    sel = b && sel !== id ? id : null; render();
  });
  body.addEventListener("dblclick", (e) => { const b = e.target.closest(".bub"); if (b) setReply(b.parentNode.dataset.id); });
  // swipe right on a message to reply
  let sx = 0, sy = 0, sb = null, drag = false;
  body.addEventListener("pointerdown", (e) => { const b = e.target.closest(".bub"); if (!b || e.target.closest("[data-a]")) return; sb = b; sx = e.clientX; sy = e.clientY; drag = false; });
  body.addEventListener("pointermove", (e) => { if (!sb) return; const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!drag && dx > 8 && dx > Math.abs(dy) * 1.5) { drag = true; sb.style.transition = "none"; }
    if (drag) { const x = Math.max(0, Math.min(dx, 72)), rp = sb.parentNode.querySelector(".rp"); sb.style.transform = `translateX(${x}px)`; rp.style.opacity = Math.min(1, x / 56); rp.style.transform = `translateY(-50%) scale(${0.6 + Math.min(1, x / 56) * 0.4})`; } });
  const end = (e) => { if (!sb) return; const b = sb, dx = e.clientX - sx; sb = null;
    if (drag) { b.style.transition = ""; b.style.transform = ""; const rp = b.parentNode.querySelector(".rp"); if (rp) { rp.style.opacity = 0; } hold = true; setTimeout(() => (hold = false), 80); if (dx > 56) setReply(b.parentNode.dataset.id); } };
  body.addEventListener("pointerup", end); body.addEventListener("pointercancel", end);

  async function send() {
    const text = inp.value.trim(); if (!text || Date.now() - last < 800) return; last = Date.now(); inp.value = ""; const r = replyTo; clearReply();
    const data = { uid, username, role, text, photoURL: photoURL || "", createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + WEEK) }; if (r) data.reply = r;
    try { pending = true; await addDoc(collection(db, "classes", classId, "messages"), data); }
    catch (e) { inp.value = text; toast("Could not send: " + e.message, true); }
  }
  el.querySelector("#cs").onclick = send; inp.onkeydown = (e) => { if (e.key === "Enter") send(); };
  return () => { unsub(); if (fit && vv) { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); } };
}
