/* JambPlug engagement: XP + levels, daily challenges, weekly goal, streak shields.
   Plain functions only (no Firebase), so exam.html applies them inside its transaction and home.html uses the same code to draw them. */
export const WEEK_GOAL = 5;                 // practise on 5 of 7 days
export const WEEKLY_XP = 100, ALL_DAILY_XP = 30, TIER_XP = 50, MAX_SHIELDS = 2;
export const STREAK_DAYS = [3, 7, 14, 30, 60, 100, 180, 365, 500, 730];
export const LEVEL_TITLES = ["Rookie", "Learner", "Achiever", "Scholar", "Ace", "Brainiac", "Champion", "Master", "Legend", "Genius"];

/* ---- days (local time, "YYYY-MM-DD") ---- */
export const dk = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const parts = (k) => String(k).split("-").map(Number);
export const addDays = (k, n) => { const [y, m, d] = parts(k); return dk(new Date(y, m - 1, d + n)); };
export const gapDays = (a, b) => { const [y1, m1, d1] = parts(a), [y2, m2, d2] = parts(b); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5); };
export const weekStart = (k) => { const [y, m, d] = parts(k), dt = new Date(y, m - 1, d); return addDays(k, -((dt.getDay() + 6) % 7)); };

/* ---- levels: level L starts at 25*L*(L-1) XP (50, 150, 300, 500, 750 ...) ---- */
export const xpFor = (L) => 25 * L * (L - 1);
export const levelOf = (xp) => Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, Number(xp) || 0)) / 25)) / 2);
export function levelInfo(xp) {
  xp = Math.max(0, Number(xp) || 0); const L = levelOf(xp), a = xpFor(L), b = xpFor(L + 1);
  return { level: L, title: LEVEL_TITLES[Math.min(L - 1, LEVEL_TITLES.length - 1)], xp, into: xp - a, need: b - a, pct: Math.round(((xp - a) / (b - a)) * 100), toNext: b - xp };
}

/* ---- daily challenges: everyone gets the same three on the same day (one easy, one medium, one hard) ---- */
const POOL = {
  easy: [{ id: "e1", t: "Finish 1 exam", goal: 1, xp: 15, v: (s) => s.exams }, { id: "e2", t: "Answer 20 questions", goal: 20, xp: 15, v: (s) => s.qs }, { id: "e3", t: "Get 8 answers right", goal: 8, xp: 15, v: (s) => s.correct }],
  mid: [{ id: "m1", t: "Score 60% or more", goal: 60, xp: 25, unit: "%", v: (s) => s.best }, { id: "m2", t: "Finish 2 exams", goal: 2, xp: 25, v: (s) => s.exams }, { id: "m3", t: "Answer 40 questions", goal: 40, xp: 25, v: (s) => s.qs }, { id: "m4", t: "Practise 2 different subjects", goal: 2, xp: 25, v: (s) => s.subs.length }],
  hard: [{ id: "h1", t: "Score 80% or more", goal: 80, xp: 40, unit: "%", v: (s) => s.best }, { id: "h2", t: "Finish 3 exams", goal: 3, xp: 40, v: (s) => s.exams }, { id: "h3", t: "Answer 80 questions", goal: 80, xp: 40, v: (s) => s.qs }, { id: "h4", t: "Get 25 answers right", goal: 25, xp: 40, v: (s) => s.correct }, { id: "h5", t: "Score 90% or more", goal: 90, xp: 40, unit: "%", v: (s) => s.best }]
};
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export function dailyChallenges(day) { const h = hash(day); return [{ ...POOL.easy[h % POOL.easy.length], tier: "Easy" }, { ...POOL.mid[(h >> 3) % POOL.mid.length], tier: "Medium" }, { ...POOL.hard[(h >> 6) % POOL.hard.length], tier: "Hard" }]; }
export const emptyToday = (day) => ({ day, exams: 0, qs: 0, correct: 0, best: 0, subs: [], claimed: [], bonus: false });
export const todayOf = (u, day) => (u && u.td && u.td.day === day ? { ...emptyToday(day), ...u.td } : emptyToday(day));
/* progress of each challenge today: [{...challenge, now, done, pct}] */
export function challengeState(u, day) {
  const td = todayOf(u, day);
  return dailyChallenges(day).map((c) => { const now = Math.min(c.goal, Math.round(c.v(td))); return { ...c, now, done: now >= c.goal, pct: Math.round((now / c.goal) * 100) }; });
}

/* ---- streak that survives one missed day when a shield is in stock ---- */
export function streakLive(u, day) {
  if (!u || !u.lastDay || !(u.streak > 0)) return 0; const g = gapDays(u.lastDay, day);
  return g <= 1 || (g === 2 && (u.shields || 0) > 0) ? u.streak : 0;
}
export const atRisk = (u, day) => streakLive(u, day) > 0 && u.lastDay !== day;
export const weekDays = (u, day) => { const w = weekStart(day); return u && u.wk && u.wk.week === w ? u.wk.days || [] : []; };

/* ---- one finished exam: returns what to write on the user document plus a summary to show the student ----
   ctx = { day, pct, correct, answered, subjects: [names], badges: Set (already owned) } */
export function applyExam(u, ctx) {
  u = u || {}; const { day, pct, correct, answered } = ctx, subjects = (ctx.subjects || []).filter(Boolean);
  // streak, with shield
  const last = u.lastDay || "", g = last ? gapDays(last, day) : 99; let streak = u.streak || 0, shields = Math.min(MAX_SHIELDS, u.shields || 0), shieldUsed = false, shieldGained = false;
  if (g <= 0) streak = streak || 1; else if (g === 1) streak += 1; else if (g === 2 && shields > 0) { streak += 1; shields -= 1; shieldUsed = true; } else streak = 1;
  if (g > 0 && streak > (u.streak || 0) && streak % 7 === 0 && shields < MAX_SHIELDS) { shields += 1; shieldGained = true; }
  // today's numbers
  const td0 = todayOf(u, day), td = { ...td0, exams: td0.exams + 1, qs: td0.qs + answered, correct: td0.correct + correct, best: Math.max(td0.best, pct), claimed: [...td0.claimed], subs: [...td0.subs] };
  subjects.forEach((s) => { if (!td.subs.includes(s) && td.subs.length < 12) td.subs.push(s); });
  // XP
  const items = []; const add = (label, n) => { items.push([label, n]); };
  add("Exam finished", 10 + 2 * correct); if (pct === 100) add("Perfect score", 25); else if (pct >= 90) add("Score 90%+", 15); else if (pct >= 70) add("Score 70%+", 10);
  const done = []; dailyChallenges(day).forEach((c) => { if (!td.claimed.includes(c.id) && c.v(td) >= c.goal) { td.claimed.push(c.id); done.push(c); add("Challenge: " + c.t, c.xp); } });
  const allDaily = !td.bonus && dailyChallenges(day).every((c) => td.claimed.includes(c.id)); if (allDaily) { td.bonus = true; add("All 3 daily challenges", ALL_DAILY_XP); }
  // weekly goal
  const wkKey = weekStart(day), wk = u.wk && u.wk.week === wkKey ? { week: wkKey, days: [...(u.wk.days || [])], claimed: !!u.wk.claimed } : { week: wkKey, days: [], claimed: false };
  if (!wk.days.includes(day)) wk.days.push(day);
  let weeklyDone = false; if (!wk.claimed && wk.days.length >= WEEK_GOAL) { wk.claimed = true; weeklyDone = true; add("Weekly goal reached", WEEKLY_XP); }
  // streak badges earned now are worth XP too
  const have = ctx.badges || new Set(); const tiers = STREAK_DAYS.filter((n) => streak >= n && !have.has("streak" + n)); tiers.forEach((n) => add(n + "-day streak", TIER_XP));
  const gain = items.reduce((a, b) => a + b[1], 0), xp = (u.xp || 0) + gain, before = levelOf(u.xp || 0), after = levelOf(xp);
  return {
    patch: { streak, bestStreak: Math.max(u.bestStreak || 0, streak), lastDay: day, shields, td, wk, xp, chDone: (u.chDone || 0) + done.length + (allDaily ? 1 : 0) },
    gain, items, done, allDaily, weeklyDone, shieldUsed, shieldGained, streak, level: after, levelUp: after > before ? { from: before, to: after, title: levelInfo(xp).title } : null,
    extra: { level: after, allDaily: td.bonus, weekly: wk.claimed }
  };
}
