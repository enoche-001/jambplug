/* Competitions: an admin marks an exam as a competition (end time, one attempt).
   Every finished attempt writes one entry to compEntries/{examId}_{uid}; this file only draws them.
   An entry the admin disqualified carries dq:true and never counts in any ranking. */
import { esc, ic, avatar } from "./app.js";
export const compInfo = (e) => { const c = e && e.comp; if (!c || !c.on || !c.endsAt) return null; const now = Date.now(); return { end: c.endsAt, active: now < c.endsAt, recent: now < c.endsAt + 3 * 864e5 }; };
/* true once nobody can enter any more (closing time + exam length + the 3 minutes the rules allow) */
export const compOver = (e) => { const c = e && e.comp; return !!(c && c.on && c.endsAt && Date.now() > c.endsAt + (Number(e.duration) || 0) * 60000 + 180000); };
export const ranked = (list) => [...(list || [])].filter((x) => !x.dq).sort((a, b) => (b.pct || 0) - (a.pct || 0) || (b.score || 0) - (a.score || 0) || (a.seconds || 0) - (b.seconds || 0));
/* Where a competition is in its life: "live" (open) > "closing" (closed, last attempts finishing) > "review" (closed, waiting for the admin to verify)
   > "published" (verified: winners are in the Hall of Fame). Set up in Admin > Exams, finished in Admin > Hall of Fame. */
export const compStage = (e) => { const c = e && e.comp; if (!c || !c.on || !c.endsAt) return ""; if (c.verified) return "published"; if (Date.now() < c.endsAt) return "live"; return compOver(e) ? "review" : "closing"; };
/* Prize for place i (0 = 1st). One prize line is shared by every winner; otherwise one line per place. */
export const prizeOf = (c, i) => { const p = (c && Array.isArray(c.prizes) ? c.prizes : []).filter(Boolean); return p.length === 1 ? p[0] : p[i] || ""; };
export const placeText = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10]);
const t12 = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export function closesText(ms) {
  const d = new Date(ms), t = new Date(), tm = new Date(); tm.setDate(t.getDate() + 1);
  const day = d.toDateString() === t.toDateString() ? "today" : d.toDateString() === tm.toDateString() ? "tomorrow" : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return day + " " + t12(d);
}
export function leftText(ms) { const m = Math.floor((ms - Date.now()) / 60000); if (m < 1) return "less than a minute left"; if (m < 60) return m + " min left"; const h = Math.floor(m / 60); return h < 48 ? h + "h " + (m % 60) + "m left" : Math.floor(h / 24) + " days left"; }
const who = (n) => n + (n === 1 ? " person has" : " people have") + " written";
export function compCardHTML(e, entries, uid) {
  const i = compInfo(e); if (!i) return ""; const list = ranked(entries), at = list.findIndex((x) => x.uid === uid), mine = at >= 0 ? list[at] : null, n = list.length;
  return `<div class="comp ${i.active ? "" : "ended"}"><div class="comp-top"><span class="comp-tag">${ic("trophy")}Competition</span>${i.active ? '<span class="live"><i></i>Live</span>' : '<span class="live off">Ended</span>'}</div>
    <b class="comp-t">${esc(e.title)}</b><small class="comp-s">${esc(e.subject)}</small>
    <div class="comp-m"><span>${ic("users")}${n ? who(n) : "Be the first to write"}</span><span>${ic("clock")}${i.active ? "Closes " + closesText(i.end) + " · " + leftText(i.end) : "Closed " + closesText(i.end)}</span></div>
    ${mine ? `<div class="comp-me">You scored <b>${mine.pct}%</b> · Rank <b>#${at + 1}</b> of ${n}</div>` : i.active ? '<small class="comp-s">One attempt only. Once you start, it counts.</small>' : ""}
    <div class="comp-b">${i.active && !mine ? `<button class="btn gold" data-cstart="${esc(e.id)}">Write now</button>` : ""}<button class="btn ${i.active && !mine ? "ghost" : "gold"}" data-cview="${esc(e.id)}">Live scoreboard</button></div></div>`;
}
const mmss = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
export function scoreboardHTML(e, entries, uid) {
  const i = compInfo(e), list = ranked(entries), at = list.findIndex((x) => x.uid === uid);
  const rows = list.map((x, k) => `<div class="cb-row ${x.uid === uid ? "me" : ""} ${k < 3 ? "top" + (k + 1) : ""}" data-uid="${esc(x.uid)}" data-name="${esc(x.name || "")}" data-photo="${esc(x.photoURL || "")}"><span class="cb-r">${k < 3 ? ic("trophy") : ""}<b>${k + 1}</b></span>${avatar(x.photoURL, x.name, "av", false, x.uid)}<div class="grow"><b>${esc(x.name || "student")}${x.uid === uid ? " (you)" : ""}</b><small>${esc(x.className || "")}${x.seconds ? " · " + mmss(x.seconds) : ""}</small></div><span class="cb-p">${x.pct}%</span></div>`).join("");
  return `<div class="comp ${i && i.active ? "" : "ended"}"><div class="comp-top"><span class="comp-tag">${ic("trophy")}Competition</span>${i && i.active ? '<span class="live"><i></i>Live</span>' : '<span class="live off">Ended</span>'}</div>
    <b class="comp-t">${esc(e.title)}</b><small class="comp-s">${esc(e.subject)}</small>
    <div class="comp-m"><span>${ic("users")}${list.length ? who(list.length) : "Nobody yet"}</span>${i ? `<span>${ic("clock")}${i.active ? "Closes " + closesText(i.end) + " · " + leftText(i.end) : "Closed " + closesText(i.end)}</span>` : ""}</div>
    ${at >= 0 ? `<div class="comp-me">You scored <b>${list[at].pct}%</b> · Rank <b>#${at + 1}</b> of ${list.length}</div>` : ""}
    ${i && i.active && at < 0 ? `<div class="comp-b"><button class="btn gold" data-cstart="${esc(e.id)}">Write now</button></div>` : ""}</div>
    <div class="panel"><div class="panel-h"><h3>${ic("chart")}Scoreboard</h3>${i && i.active ? '<span class="live"><i></i>Live</span>' : ""}</div>${rows || '<p class="empty">No scores yet.</p>'}</div>`;
}
