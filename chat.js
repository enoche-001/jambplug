import { collection, query, orderBy, limit, onSnapshot, getDocs, addDoc, deleteDoc, updateDoc, deleteField, doc, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { esc, ic, avatar, toast, confirmBox } from "./app.js";
import { OFFICIAL_UID, TICK, officialAvatar } from "./official.js";
import { emojify, emojiOnly, emojiSVG, QUICK, mountPicker } from "./emoji.js";
const WEEK = 7 * 86400000, GAP = 5 * 60000;
const hue = (s) => { let h = 0; for (const c of String(s || "")) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const dayLabel = (d) => { const t = new Date(), y = new Date(); y.setDate(t.getDate() - 1); return d.toDateString() === t.toDateString() ? "Today" : d.toDateString() === y.toDateString() ? "Yesterday" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); };
const eh = (t) => emojify(esc(t));                                     // escaped text with our own emoji pictures
const pic = (e) => emojiSVG(e) || esc(e);
// reactions are stored on the message as { <uid>: "emoji" }: one reaction per person, like WhatsApp
const grouped = (m) => { const r = m.reactions || {}, by = new Map(); Object.keys(r).forEach((u) => { const e = r[u]; if (typeof e === "string" && e) by.set(e, [...(by.get(e) || []), u]); }); return [...by.entries()].sort((a, b) => b[1].length - a[1].length); };

// Class chat, WhatsApp style: profile pictures, grouped bubbles, swipe (or tap, then Reply) to answer a message, tap a message to react.
// Messages vanish after 7 days (hidden here at once, deleted for good by the Firestore TTL policy on "expireAt").
export function mountChat(el, { db, classId, className, uid, username, role, canMod, photoURL, full, onBack, base, seed, onSent, delMsg, onHead, moderate, kind, peer, keep }) {
  const dm = kind === "dm", off = dm && !!peer && peer.uid === OFFICIAL_UID, KEEP = keep || WEEK;   // the official PrepHub account: blue tick, messages kept longer
  const nameTick = (n, u) => esc(n) + (u === OFFICIAL_UID ? TICK : "");
  const path = base || ["classes", classId, "messages"];   // class chat by default; direct messages pass their own path
  const sub = off ? "Official account · kept 30 days" : dm ? "Private chat · clears after " + Math.round(KEEP / 86400000) + " days" : "Class chat · clears after 7 days";
  const lead = off ? `<span class="chh-av">${officialAvatar("av")}</span>` : dm ? `<span class="chh-av">${avatar((peer && peer.photoURL) || "", className, "av", false, peer && peer.uid)}</span>` : `<span class="chh-av grp">${ic("users")}</span>`;
  el.innerHTML = `<div class="chat ${dm ? "dm" : "grp"}${full ? " full" : ""}"><div class="chat-h">${full ? `<button class="tbtn sm" id="cbk" aria-label="Back">${ic("back")}</button>` : ""}<b class="chh">${lead}<span class="chh-t"><span class="chh-n">${off ? esc(className) + TICK : esc(className || "Class chat")}</span><small>${sub}</small></span></b><span class="kpill ${off ? "off" : dm ? "dm" : "grp"}">${off ? TICK : ic(dm ? "lock" : "users")}${off ? "Official" : dm ? "Private" : "Class"}</span></div>
    <div class="chat-body" id="cb"><p class="empty">Loading…</p></div><div class="rbar hide" id="rb"></div><div class="epanel hide" id="ep"></div>
    <div class="chat-in"><button class="tbtn emo-btn" id="eb" type="button" aria-label="Emoji">${ic("smile")}</button><input id="ci" maxlength="500" placeholder="Message" autocomplete="off" enterkeyhint="send"><button class="btn" id="cs" aria-label="Send">${ic("send")}</button></div>
    <div class="rxsheet hide" id="rs"></div></div>`;
  const box = el.querySelector(".chat"), photos = { ...((seed && seed.photos) || {}) }, names = { ...((seed && seed.names) || {}) }, body = el.querySelector("#cb"), inp = el.querySelector("#ci"), rb = el.querySelector("#rb"), ep = el.querySelector("#ep"), eb = el.querySelector("#eb"), rs = el.querySelector("#rs");
  let last = 0, msgs = [], sel = null, replyTo = null, firstLoad = true, pending = false, epOn = false, pk = null;
  const ms = (m) => (m.createdAt ? m.createdAt.toMillis() : Date.now());
  const nameOf = (u) => (u === uid ? "You" : names[u] || (msgs.find((x) => x.uid === u) || {}).username || "student");

  function render() {
    const atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 90; let html = "", prev = "";
    msgs.forEach((m, i) => {
      const d = new Date(ms(m)), dk = d.toDateString(), p = msgs[i - 1], n = msgs[i + 1], mine = m.uid === uid;
      if (dk !== prev) { html += `<div class="day">${dayLabel(d)}</div>`; prev = dk; }
      const sameP = p && p.uid === m.uid && new Date(ms(p)).toDateString() === dk && ms(m) - ms(p) < GAP, sameN = n && n.uid === m.uid && new Date(ms(n)).toDateString() === dk && ms(n) - ms(m) < GAP;
      const t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const q = m.reply ? `<div class="quote" data-q="${esc(m.reply.id)}" style="--h:${hue(m.reply.username)}"><b>${m.reply.uid === uid ? "You" : esc(m.reply.username || "student")}</b><span>${eh(m.reply.text)}</span></div>` : "";
      const who = !mine && !sameP ? `<div class="who" data-uid="${esc(m.uid)}" data-name="${esc(m.username || "")}" data-photo="${esc(photos[m.uid] || m.photoURL || "")}" style="--h:${hue(m.username)}">${nameTick(m.username || "student", m.uid)}</div>` : "";
      const acts = sel === m.id ? `<div class="acts"><button data-a="reply">${ic("reply")}Reply</button>${mine || canMod ? `<button class="d" data-a="del">${ic("trash")}Delete</button>` : ""}</div>` : "";
      const av = mine ? "" : `<div class="mav"${sameN ? "" : ` data-uid="${esc(m.uid)}" data-name="${esc(m.username || "")}" data-photo="${esc(photos[m.uid] || m.photoURL || "")}"`}>${sameN ? "" : m.uid === OFFICIAL_UID ? officialAvatar("av") : avatar(photos[m.uid] || m.photoURL, m.username, "av", false, m.uid)}</div>`;
      const my = (m.reactions || {})[uid], g = grouped(m), total = g.reduce((a, x) => a + x[1].length, 0);
      const pick = sel === m.id ? `<div class="rxpick" role="group" aria-label="React">${QUICK.map((e) => `<button type="button" class="${my === e ? "on" : ""}" data-em="${esc(e)}" aria-label="React ${esc(e)}">${pic(e)}</button>`).join("")}<button type="button" class="more" data-more aria-label="More emoji">${ic("plus")}</button></div>` : "";
      const chips = g.length ? `<div class="rxs">${g.map(([e, us]) => `<button type="button" class="rx ${us.includes(uid) ? "me" : ""}" data-rx aria-label="${esc(e)} ${us.length}">${pic(e)}${us.length > 1 ? `<i>${us.length}</i>` : ""}</button>`).join("")}${g.length > 1 ? `<span class="rxn">${total}</span>` : ""}</div>` : "";
      const big = !m.reply && emojiOnly(m.text);
      html += `<div class="msg ${mine ? "mine" : "theirs"} ${sameP ? "" : "first"} ${sameN ? "" : "last"} ${g.length ? "hasrx" : ""} ${sel === m.id ? "sel" : ""}" data-id="${esc(m.id)}"><span class="rp">${ic("reply")}</span>${av}<div class="bcol">${pick}<div class="bub${big ? " big" : ""}">${who}${q}${eh(m.text)}<span class="mt">${t}</span>${acts}</div>${chips}</div></div>`;
    });
    body.innerHTML = html || '<p class="empty" style="text-align:center;margin-top:30px">No messages yet. Say hello.</p>';
    if (firstLoad || atEnd || pending) { body.scrollTop = body.scrollHeight; firstLoad = false; pending = false; }
  }
  const unsub = onSnapshot(query(collection(db, ...path), orderBy("createdAt", "desc"), limit(100)), (snap) => {
    const cut = Date.now() - KEEP; msgs = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).filter((m) => !m.createdAt || m.createdAt.toMillis() > cut).reverse();
    if (snap.metadata.hasPendingWrites) pending = true; render();
  }, () => { body.innerHTML = '<p class="empty">Could not load the chat.</p>'; });

  (seed ? Promise.resolve({ docs: [] }) : getDocs(collection(db, "classes", classId, "members"))).then((s) => { s.docs.forEach((d) => { photos[d.id] = d.data().photoURL || ""; names[d.id] = d.data().username || d.data().name || ""; }); render(); }).catch(() => {});
  // Docked like WhatsApp: the chat fills the screen above the bottom tab bar, so the typing box is always visible and people can still switch tabs.
  // While typing (keyboard or emoji panel open) the tab bar steps aside and the chat fills the space the keyboard leaves, so messages stay on screen.
  const vv = window.visualViewport; let fit = null;
  const typing = () => document.activeElement === inp || epOn;
  const setTyping = () => { document.body.classList.toggle("chat-typing", !!full && typing()); if (fit) fit(); };
  if (full) {
    const bk = el.querySelector("#cbk"); if (bk) bk.onclick = () => onBack && onBack(); const hd = el.querySelector(".chat-h .chh"); if (hd && onHead) { hd.style.cursor = "pointer"; hd.onclick = onHead; }
    const dockTop = () => { const bn = document.getElementById("bnav"); let t = window.innerHeight; if (!bn || bn.classList.contains("hide") || getComputedStyle(bn).display === "none") return t;
      [...bn.children].forEach((c) => { const r = c.getBoundingClientRect(); if (r.height) t = Math.min(t, r.top); }); return Math.max(0, t - 10); };   // 10px clears the round button's ring
    fit = () => { const vh = vv ? vv.height : window.innerHeight, ot = vv ? vv.offsetTop : 0, bottom = document.body.classList.contains("chat-typing") ? ot + vh : Math.min(dockTop(), ot + vh);
      box.style.top = ot + "px"; box.style.height = Math.max(240, bottom - ot) + "px"; if (typing()) body.scrollTop = body.scrollHeight; };
    if (vv) { vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); } window.addEventListener("resize", fit); fit();
    inp.addEventListener("focus", () => { setTyping(); setTimeout(() => { fit(); body.scrollTop = body.scrollHeight; }, 300); });
    inp.addEventListener("blur", () => setTimeout(setTyping, 60));
  }

  /* ----- emoji keyboard ----- */
  function insert(ch) { if (inp.value.length + ch.length > 500) return; const s = inp.selectionStart == null ? inp.value.length : inp.selectionStart, e = inp.selectionEnd == null ? s : inp.selectionEnd; inp.setRangeText(ch, s, e, "end"); }
  function backspace() { const v = inp.value, s = inp.selectionStart == null ? v.length : inp.selectionStart, e = inp.selectionEnd == null ? s : inp.selectionEnd; if (e > s) return inp.setRangeText("", s, e, "end");
    const arr = window.Intl && Intl.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(v.slice(0, s))].map((x) => x.segment) : [...v.slice(0, s)]; const cut = arr.length ? arr[arr.length - 1].length : 0; if (cut) inp.setRangeText("", s - cut, s, "end"); }
  function setEp(on) { epOn = on; ep.classList.toggle("hide", !on); eb.classList.toggle("on", on); eb.innerHTML = ic(on ? "keyboard" : "smile"); eb.setAttribute("aria-label", on ? "Keyboard" : "Emoji");
    if (on) { if (document.activeElement === inp) inp.blur(); if (!pk) pk = mountPicker(ep, { onPick: insert, onBack: backspace }); setTimeout(() => { body.scrollTop = body.scrollHeight; }, 60); }
    setTyping(); }
  eb.onclick = () => { if (epOn) { setEp(false); inp.focus(); } else setEp(true); };
  inp.addEventListener("focus", () => { if (epOn) setEp(false); });

  /* ----- bottom sheet: who reacted, or pick any emoji ----- */
  const closeSheet = () => { rs.classList.add("hide"); rs.innerHTML = ""; };
  const openSheet = (inner) => { rs.innerHTML = `<div class="rxs-bg" data-close></div><div class="rxs-card">${inner}</div>`; rs.classList.remove("hide"); rs.querySelectorAll("[data-close]").forEach((b) => (b.onclick = closeSheet)); };
  function showReactions(id) {
    const m = msgs.find((x) => x.id === id); if (!m) return; const g = grouped(m), rows = Object.keys(m.reactions || {}).filter((u) => m.reactions[u]).map((u) => ({ u, e: m.reactions[u] })); if (!rows.length) return;
    const paint = (f) => { const list = rows.filter((r) => f === "all" || r.e === f);
      openSheet(`<div class="rxs-h"><b>${rows.length} reaction${rows.length === 1 ? "" : "s"}</b><button type="button" class="tbtn sm" data-close aria-label="Close">${ic("x")}</button></div>
        <div class="rxs-tabs"><button type="button" class="${f === "all" ? "on" : ""}" data-f="all">All ${rows.length}</button>${g.map(([e, us]) => `<button type="button" class="${f === e ? "on" : ""}" data-f="${esc(e)}">${pic(e)}<span>${us.length}</span></button>`).join("")}</div>
        <div class="rxs-list">${list.map((r) => `<div class="rxs-row ${r.u === uid ? "me" : ""}" ${r.u === uid ? `data-own="${esc(r.e)}"` : ""}><span class="av-w">${avatar(photos[r.u], nameOf(r.u), "av", false, r.u)}</span><div class="grow"><b>${esc(nameOf(r.u))}</b>${r.u === uid ? "<small>Tap to remove</small>" : ""}</div><span class="rxe">${pic(r.e)}</span></div>`).join("")}</div>`);
      rs.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => paint(b.dataset.f)));
      rs.querySelectorAll("[data-own]").forEach((b) => (b.onclick = () => { closeSheet(); react(id, b.dataset.own); })); };
    paint("all");
  }
  function pickMore(id) { openSheet(`<div class="rxs-h"><b>React</b><button type="button" class="tbtn sm" data-close aria-label="Close">${ic("x")}</button></div><div id="rxp" class="rxs-pick"></div>`); mountPicker(rs.querySelector("#rxp"), { onPick: (ch) => { closeSheet(); react(id, ch); } }); }
  async function react(id, emoji) {
    const m = msgs.find((x) => x.id === id); if (!m) return; const same = (m.reactions || {})[uid] === emoji; sel = null;
    try { await updateDoc(doc(db, ...path, id), { ["reactions." + uid]: same ? deleteField() : emoji }); }
    catch (x) { toast("Could not react. " + window.friendly(x), true); }
  }

  function setReply(id) {
    const m = msgs.find((x) => x.id === id); if (!m) return; sel = null;
    replyTo = { id: m.id, uid: m.uid, username: m.username || "student", text: String(m.text || "").slice(0, 100) };
    rb.innerHTML = `<div class="quote" style="--h:${hue(replyTo.username)}"><b>Replying to ${replyTo.uid === uid ? "yourself" : esc(replyTo.username)}</b><span>${eh(replyTo.text)}</span></div><button class="tbtn" id="rx" aria-label="Cancel reply">${ic("x")}</button>`;
    rb.classList.remove("hide"); rb.querySelector("#rx").onclick = clearReply; render(); inp.focus();
  }
  function clearReply() { replyTo = null; rb.classList.add("hide"); rb.innerHTML = ""; }

  let hold = false;
  body.addEventListener("click", async (e) => {
    if (hold) return;
    const row = e.target.closest(".msg"), id = row && row.dataset.id;
    const qk = e.target.closest("[data-em]"), more = e.target.closest("[data-more]"), chip = e.target.closest("[data-rx]");
    if (qk) { react(id, qk.dataset.em); render(); return; }
    if (more) { sel = null; render(); pickMore(id); return; }
    if (chip) { showReactions(id); return; }
    const qt = e.target.closest(".quote"), a = e.target.closest("[data-a]"), b = e.target.closest(".bub");
    if (qt && qt.dataset.q) { const t = body.querySelector(`[data-id="${CSS.escape(qt.dataset.q)}"]`); if (t) { t.scrollIntoView({ block: "center", behavior: "smooth" }); t.classList.remove("flash"); void t.offsetWidth; t.classList.add("flash"); } return; }
    if (a) { if (a.dataset.a === "reply") setReply(id); else { sel = null; render(); if (!(await confirmBox({ title: "Delete message?", message: delMsg || "This removes it for everyone in the class.", confirmText: "Delete", danger: true }))) return; try { await deleteDoc(doc(db, ...path, id)); } catch (x) {} } return; }
    sel = b && sel !== id ? id : null; render();
    if (sel) { const t = body.querySelector(`[data-id="${CSS.escape(sel)}"]`); if (t) t.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  });
  body.addEventListener("dblclick", (e) => { const b = e.target.closest(".bub"); if (b) setReply(b.closest(".msg").dataset.id); });
  // swipe right on a message to reply
  let sx = 0, sy = 0, sb = null, drag = false;
  body.addEventListener("pointerdown", (e) => { const b = e.target.closest(".bub"); if (!b || e.target.closest("[data-a]")) return; sb = b; sx = e.clientX; sy = e.clientY; drag = false; });
  body.addEventListener("pointermove", (e) => { if (!sb) return; const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!drag && dx > 8 && dx > Math.abs(dy) * 1.5) { drag = true; sb.style.transition = "none"; }
    if (drag) { const x = Math.max(0, Math.min(dx, 72)), rp = sb.closest(".msg").querySelector(".rp"); sb.style.transform = `translateX(${x}px)`; rp.style.opacity = Math.min(1, x / 56); rp.style.transform = `translateY(-50%) scale(${0.6 + Math.min(1, x / 56) * 0.4})`; } });
  const end = (e) => { if (!sb) return; const b = sb, dx = e.clientX - sx; sb = null;
    if (drag) { b.style.transition = ""; b.style.transform = ""; const rp = b.closest(".msg").querySelector(".rp"); if (rp) { rp.style.opacity = 0; } hold = true; setTimeout(() => (hold = false), 80); if (dx > 56) setReply(b.closest(".msg").dataset.id); } };
  body.addEventListener("pointerup", end); body.addEventListener("pointercancel", end);

  async function send() {
    const text = inp.value.trim(); if (!text || Date.now() - last < 800) return; last = Date.now(); inp.value = ""; const r = replyTo; clearReply();
    const data = { uid, username, role, text, photoURL: photoURL || "", createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + KEEP) }; if (r) data.reply = r;
    try { if (moderate && !(await moderate(text))) { inp.value = text; return; } pending = true; await addDoc(collection(db, ...path), data); if (onSent) onSent(text); }
    catch (e) { inp.value = text; toast("Could not send: " + e.message, true); }
  }
  const sendBtn = el.querySelector("#cs"); sendBtn.addEventListener("pointerdown", (e) => e.preventDefault()); sendBtn.addEventListener("mousedown", (e) => e.preventDefault());   // tapping Send must not close the keyboard
  sendBtn.onclick = () => { send(); if (full && !epOn) inp.focus(); }; inp.onkeydown = (e) => { if (e.key === "Enter") send(); };
  return () => { unsub(); document.body.classList.remove("chat-typing"); if (fit) { window.removeEventListener("resize", fit); if (vv) { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); } } };
}
