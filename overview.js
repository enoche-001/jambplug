// AI progress overview for the student dashboard.
// One card with one button. Tap it and the AI writes a short overview of the student's whole progress.
// It is not a chat: the student never types anything to the AI.
import { callApi, esc, ic, openModal, closeLayer, SPINNER } from "./app.js";

const CSS = `
.aiov{display:flex;align-items:center;gap:12px;padding:14px 16px;margin:0 0 14px;border-radius:18px;border:1px solid var(--border);background:var(--surface);box-shadow:var(--shadow-s)}
.aiov-i{flex:none;width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:var(--btn);color:#fff}.aiov-i .i{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.aiov-t{flex:1;min-width:0}.aiov-t b{display:block;font-size:.95rem}.aiov-t small{display:block;color:var(--muted);line-height:1.4}
.aiov .btn{flex:none}
.aio-h{font-size:1.05rem;font-weight:800;line-height:1.35;margin:4px 0 8px}
.aio-s{line-height:1.55;margin:0 0 12px}
.aio-b{border-radius:14px;padding:12px 14px;margin:0 0 10px;border:1px solid var(--border)}
.aio-b h4{margin:0 0 6px;font-size:.82rem;text-transform:uppercase;letter-spacing:.04em}
.aio-b ul,.aio-b ol{margin:0;padding-left:1.15rem}.aio-b li{margin:0 0 5px;line-height:1.45}
.aio-b.ok{background:var(--ok-bg);border-color:var(--ok-b)}.aio-b.ok h4{color:var(--ok)}
.aio-b.err{background:var(--err-bg);border-color:var(--err-b)}.aio-b.err h4{color:var(--err)}
.aio-n{color:var(--muted);font-size:.86rem;line-height:1.45;margin:10px 0 0}
.aio-load{display:flex;flex-direction:column;align-items:center;gap:10px;padding:28px 8px;text-align:center;color:var(--muted)}.aio-load .spin{width:30px;height:30px}
.aio-err{padding:10px 0;line-height:1.5}
@media(max-width:480px){.aiov{flex-wrap:wrap}.aiov-t{flex:1 1 60%}.aiov .btn{width:100%}}`;
let styled = false;
function addStyle() { if (styled) return; styled = true; const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); }

const secs = (t) => (t && t.toMillis ? t.toMillis() : t && t.seconds ? t.seconds * 1000 : 0);
const dayOf = (t) => { const ms = secs(t); return ms ? new Date(ms).toISOString().slice(0, 10) : ""; };
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

// Turns the student's profile and results into the small summary the server needs.
function summary(me, results) {
  const list = (results || []).filter((r) => r && typeof r.pct === "number").slice().sort((a, b) => secs(b.createdAt) - secs(a.createdAt));
  const by = new Map();
  list.slice().reverse().forEach((r) => {            // oldest first so "last" ends as the newest score
    const k = String(r.subject || "General").trim() || "General";
    const e = by.get(k) || by.set(k, { subject: k, n: 0, sum: 0, last: 0, best: 0 }).get(k);
    e.n++; e.sum += r.pct; e.last = r.pct; e.best = Math.max(e.best, r.pct);
  });
  const n = me.totalExams || list.length, avg = me.totalExams ? Math.round((me.sumPct || 0) / me.totalExams) : (list.length ? Math.round(list.reduce((a, r) => a + r.pct, 0) / list.length) : 0);
  return {
    name: (me.name || me.username || "").split(" ")[0], track: me.track || "", className: me.className || "", target: me.target || "",
    totalExams: n, avg, streak: me.streak || 0, bestStreak: me.bestStreak || 0, xp: me.xp || 0,
    subjects: [...by.values()].map((e) => ({ subject: e.subject, n: e.n, avg: Math.round(e.sum / e.n), last: e.last, best: e.best })).sort((a, b) => b.n - a.n).slice(0, 25),
    recent: list.slice(0, 15).map((r) => ({ title: r.title || "Exam", subject: r.subject || "", pct: r.pct, day: dayOf(r.createdAt) }))
  };
}

const bullets = (title, cls, items, ordered) => items && items.length ? `<div class="aio-b ${cls}"><h4>${title}</h4><${ordered ? "ol" : "ul"}>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</${ordered ? "ol" : "ul"}></div>` : "";
function overviewHTML(o) {
  return `<div class="aio-h">${esc(o.headline || "Your progress so far")}</div><p class="aio-s">${esc(o.summary)}</p>
    ${bullets("Doing well", "ok", o.strengths)}${bullets("Needs work", "err", o.focus)}${bullets("Your plan this week", "", o.plan, true)}
    ${o.note ? `<p class="aio-n">${esc(o.note)}</p>` : ""}`;
}

export function overviewCardHTML() {
  addStyle();
  return `<div class="aiov"><span class="aiov-i">${ic("sparkles")}</span><div class="aiov-t"><b>AI progress overview</b><small>See how you are doing across all your exams.</small></div><button type="button" class="btn sm" data-aiov>Get overview</button></div>`;
}

export function bindOverview(root, ctx) {
  const b = root.querySelector("[data-aiov]"); if (b) b.onclick = () => openOverview(ctx());
}

async function openOverview({ user, me, results }) {
  addStyle();
  const sum = summary(me, results), key = "jp_aiov_" + user.uid, sig = sum.totalExams + ":" + (sum.recent[0] ? sum.recent[0].day + sum.recent[0].pct : "");
  const head = '<div class="row sp"><h3>Your progress</h3><button class="btn ghost sm" id="mx">Close</button></div>';
  const box = document.getElementById("mbox"), body = (h) => { box.innerHTML = head + h; const x = document.getElementById("mx"); if (x) x.onclick = () => closeLayer(); };
  body(""); openModal();
  let saved = null; try { saved = JSON.parse(lsGet(key)); } catch (e) {}
  const show = (o, when) => { body(overviewHTML(o) + `<div class="dlg-btns"><button class="btn ghost" id="aioRe">Refresh</button></div>` + (when ? `<p class="aio-n">Updated ${esc(when)}</p>` : ""));
    document.getElementById("aioRe").onclick = () => load(true); };
  async function load(force) {
    if (!force && saved && saved.sig === sig && saved.o) return show(saved.o, new Date(saved.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
    body(`<div class="aio-load">${SPINNER}<span>Reading your results...</span></div>`);
    const r = await callApi("/api/ai-overview", user, sum);
    if (!r.ok || !r.overview) {
      body(`<p class="aio-err">${esc(r.message || "Could not get your overview. Please try again.")}</p><div class="dlg-btns"><button class="btn" id="aioRe">Try again</button></div>`);
      document.getElementById("aioRe").onclick = () => load(true); return;
    }
    saved = { sig, at: Date.now(), o: r.overview }; lsSet(key, JSON.stringify(saved)); show(r.overview, "just now");
  }
  load(false);
}
