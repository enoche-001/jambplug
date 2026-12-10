/* Draws the engagement features: level, daily challenges, weekly goal, streak shield, activity calendar, quick 10.
   The rules live in engage.js; this file only makes HTML. */
import { esc, ic, badgeSVG, STREAK_TIERS } from "./app.js";
import { dk, addDays, weekStart, WEEK_GOAL, WEEKLY_XP, ALL_DAILY_XP, MAX_SHIELDS, levelInfo, challengeState, atRisk, streakLive } from "./engage.js";

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
/* { "2026-12-09": number of exams } from the results list */
export function dayCounts(results) { const m = {}; (results || []).forEach((r) => { const s = r.createdAt && r.createdAt.seconds; if (!s) return; const k = dk(new Date(s * 1000)); m[k] = (m[k] || 0) + 1; }); return m; }
export function practised(me, results, day) { const c = dayCounts(results), set = new Set(Object.keys(c)); const w = me && me.wk && me.wk.week === weekStart(day) ? me.wk.days || [] : []; w.forEach((d) => set.add(d)); return set; }

export const levelHTML = (xp, cls = "") => { const l = levelInfo(xp); return `<div class="lvl ${cls}"><span class="lvl-b">${ic("zap")}Level ${l.level} · ${l.title}</span><span class="lvl-x">${l.into} / ${l.need} XP</span></div><div class="xpbar"><i style="width:${Math.max(3, l.pct)}%"></i></div>`; };

export function riskHTML(me, day) {
  const st = streakLive(me, day); if (!st || !atRisk(me, day)) return "";
  const left = Math.max(1, Math.ceil((new Date().setHours(24, 0, 0, 0) - Date.now()) / 3600000)), g = me.lastDay && dk(new Date(Date.now() - 2 * 864e5)) === me.lastDay;
  return `<div class="risk"><span class="risk-ic">${ic("flame")}</span><div class="grow"><b>Your ${st}-day streak ends in about ${left} hour${left === 1 ? "" : "s"}</b><small>${g ? "You missed yesterday. A shield is covering you, but only if you practise today." : "Finish any exam today to keep it going."}</small></div><button class="btn light sm" data-quick>Quick 10</button></div>`;
}

export function challengeRows(me, day) {
  return challengeState(me, day).map((c) => `<div class="ch ${c.done ? "done" : ""}"><span class="ch-ic">${c.done ? ic("check") : ic(c.tier === "Easy" ? "bolt" : c.tier === "Medium" ? "target" : "trophy")}</span>
    <div class="ch-b"><div class="ch-t"><b>${esc(c.t)}</b><span class="tag ${c.done ? "ok" : ""}">+${c.xp} XP</span></div><div class="mini"><i style="width:${c.pct}%"></i></div><small>${c.now}${c.unit || ""} / ${c.goal}${c.unit || ""} · ${c.tier}</small></div></div>`).join("");
}
export function dailyPanel(me, day, { all } = {}) {
  const cs = challengeState(me, day), n = cs.filter((c) => c.done).length;
  return `<div class="panel"><div class="panel-h"><h3>${ic("target")}Today's challenges</h3><span class="tag ${n === 3 ? "ok" : "gray"}">${n}/3</span></div>${challengeRows(me, day)}
    <p class="ch-bonus ${n === 3 ? "on" : ""}">${n === 3 ? "All done today. Bonus earned." : `Finish all 3 for a bonus of +${ALL_DAILY_XP} XP and the Daily hero badge.`}</p>${all ? "" : `<div class="wrapb"><button class="btn ghost sm" data-go="ch">All challenges ${ic("arrow")}</button></div>`}</div>`;
}

export function weekPanel(me, results, day) {
  const ws = weekStart(day), set = practised(me, results, day), days = Array.from({ length: 7 }, (_, i) => addDays(ws, i)), n = days.filter((d) => set.has(d)).length, claimed = me && me.wk && me.wk.week === ws && me.wk.claimed;
  return `<div class="panel"><div class="panel-h"><h3>${ic("calendar")}Weekly goal</h3><span class="tag ${n >= WEEK_GOAL ? "ok" : "gray"}">${Math.min(n, WEEK_GOAL)}/${WEEK_GOAL} days</span></div>
    <div class="wk">${days.map((d, i) => `<div class="wk-d ${set.has(d) ? "on" : ""} ${d === day ? "today" : ""} ${d > day ? "future" : ""}"><i>${set.has(d) ? ic("check") : ""}</i><small>${LETTERS[i]}</small></div>`).join("")}</div>
    <p class="wk-t">${claimed || n >= WEEK_GOAL ? `Goal reached. You earned +${WEEKLY_XP} XP and the Weekly warrior badge.` : `Practise on ${WEEK_GOAL - n} more day${WEEK_GOAL - n === 1 ? "" : "s"} this week for +${WEEKLY_XP} XP.`}</p></div>`;
}

export function shieldPanel(me, day) {
  const s = Math.min(MAX_SHIELDS, (me && me.shields) || 0);
  return `<div class="panel shieldp"><div class="row"><span class="sh-ic">${ic("shield")}</span><div class="grow"><b>Streak shields: ${s} of ${MAX_SHIELDS}</b><small>A shield saves your streak when you miss one day. You earn one every 7 days of streak.</small></div></div>
    <div class="sh-row">${Array.from({ length: MAX_SHIELDS }, (_, i) => `<span class="sh ${i < s ? "on" : ""}">${ic("shield")}</span>`).join("")}</div></div>`;
}

export function streakPanel(me, day) {
  const st = streakLive(me, day), next = STREAK_TIERS.find((t) => t[0] > st), prev = [...STREAK_TIERS].reverse().find((t) => t[0] <= st), pct = next ? Math.round(((st - (prev ? prev[0] : 0)) / (next[0] - (prev ? prev[0] : 0))) * 100) : 100;
  return `<div class="panel"><div class="panel-h"><h3>${ic("flame")}${st} day streak</h3><span class="tag gray">Best ${Math.max(me.bestStreak || 0, st)}</span></div><div class="prog"><i style="width:${pct}%"></i></div>
    <p style="margin:8px 0 10px;font-size:.84rem">${next ? (st ? `${next[0] - st} more day${next[0] - st === 1 ? "" : "s"} to the <b>${next[2]}</b> badge` : "Finish an exam to start a streak") : "Top badge reached"}</p>
    <div class="scrollrow">${STREAK_TIERS.map((t) => `<span class="mb ${(me.badges || []).includes(t[3]) ? "" : "off"}" title="${t[2]} streak">${badgeSVG(t[3], "mini")}</span>`).join("")}</div></div>`;
}

export function heatPanel(results, day) {
  const c = dayCounts(results), ws = weekStart(day), start = addDays(ws, -28); let total = 0, rows = "";
  for (let w = 0; w < 5; w++) { let cells = ""; for (let i = 0; i < 7; i++) { const d = addDays(start, w * 7 + i), n = c[d] || 0; total += n; cells += d > day ? '<i class="hm fut"></i>' : `<i class="hm l${Math.min(n, 3)} ${d === day ? "today" : ""}" title="${d}: ${n} exam${n === 1 ? "" : "s"}"></i>`; } rows += `<div class="heat-r">${cells}</div>`; }
  return `<div class="panel"><div class="panel-h"><h3>${ic("chart")}Last 5 weeks</h3><span class="tag gray">${total} exam${total === 1 ? "" : "s"}</span></div><div class="heat-l">${LETTERS.map((l) => `<small>${l}</small>`).join("")}</div><div class="heat">${rows}</div></div>`;
}

export function levelPanel(me) {
  const l = levelInfo(me.xp || 0);
  return `<div class="panel lvlp"><div class="row"><span class="lvl-big">${l.level}</span><div class="grow"><b>${l.title}</b><small>${l.xp} XP in total · ${l.toNext} XP to level ${l.level + 1}</small></div></div><div class="xpbar sm"><i style="width:${Math.max(3, l.pct)}%"></i></div>
    <div class="kv" style="margin-bottom:0"><div><b>${me.chDone || 0}</b><small>Challenges done</small></div><div><b>${me.totalExams || 0}</b><small>Exams taken</small></div></div></div>`;
}

export function quickPanel(subjects) {
  if (!subjects.length) return "";
  return `<div class="panel q10"><div class="q10-t"><span class="sh-ic">${ic("zap")}</span><div class="grow"><b>Quick 10</b><small>10 questions, 10 minutes. Keeps your streak alive. Afterwards you can challenge a friend with the same questions.</small></div></div>
    <div class="q10-r"><select id="q10s" aria-label="Subject">${subjects.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}</select><button class="btn gold" id="q10go">Start</button><button class="btn ghost" id="q10any">Surprise me</button></div></div>`;
}
