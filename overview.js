// Progress overview (student dashboard).
// Built in: reads the student's own data already in the app (results, profile, tutorials), calculates everything on the phone
// and shows it as a clear summary. No server, no AI service, no internet needed.
import { esc, ic, openModal, closeLayer } from "./app.js";
import { levelInfo } from "./engage.js";

const CSS = `
.tile[data-tile=progress] .tile-i{width:66px;height:66px;border-radius:22px;background:linear-gradient(135deg,#2f6bed,#4a56d6);color:#fff;box-shadow:0 8px 18px rgba(47,107,237,.32)}
.tile[data-tile=progress] .tile-i svg{width:30px;height:30px}
.tile[data-tile=progress] .tile-t{font-weight:700;color:var(--text)}
.pg-top{display:flex;align-items:center;gap:14px;margin:2px 0 14px}
.pg-ring{position:relative;width:84px;height:84px;flex:none}.pg-ring svg{width:100%;height:100%}.pg-ring .rb{fill:none;stroke:var(--border);stroke-width:8}.pg-ring .rf{fill:none;stroke:var(--btn);stroke-width:8;stroke-linecap:round}
.pg-ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:1.15rem;font-weight:800}
.pg-top h4{margin:0 0 3px;font-size:1.05rem;line-height:1.3}.pg-top p{margin:0;color:var(--muted);font-size:.86rem;line-height:1.45}
.pg-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 14px}
.pg-grid div{border:1px solid var(--border);border-radius:14px;padding:10px 6px;text-align:center;background:var(--surface)}
.pg-grid b{display:block;font-size:1.05rem;font-weight:800}.pg-grid small{color:var(--muted);font-size:.7rem}
.pg-h{font-size:.78rem;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin:16px 0 8px}
.pg-tr{display:flex;align-items:center;gap:12px;border-radius:14px;padding:12px 14px;border:1px solid var(--border)}
.pg-tr.up{background:var(--ok-bg);border-color:var(--ok-b)}.pg-tr.down{background:var(--err-bg);border-color:var(--err-b)}
.pg-tr svg.sp{flex:none;width:96px;height:34px}.pg-tr .t{flex:1;min-width:0;font-size:.88rem;line-height:1.4}.pg-tr .t b{display:block}
.pg-sub{margin:0 0 9px}.pg-sub .r{display:flex;justify-content:space-between;gap:8px;font-size:.88rem;margin-bottom:4px}.pg-sub .r span:first-child{font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pg-sub .r small{color:var(--muted)}
.pg-bar{height:9px;border-radius:9px;background:var(--border);overflow:hidden}.pg-bar i{display:block;height:100%;border-radius:9px}
.pg-bx{border-radius:14px;padding:12px 14px;margin:0 0 9px;border:1px solid var(--border);font-size:.9rem;line-height:1.45}
.pg-bx.ok{background:var(--ok-bg);border-color:var(--ok-b)}.pg-bx.err{background:var(--err-bg);border-color:var(--err-b)}.pg-bx b{display:block;margin-bottom:2px}
.pg-st{margin:0;padding-left:1.15rem}.pg-st li{margin:0 0 7px;line-height:1.45;font-size:.92rem}
.pg-empty{text-align:center;padding:26px 8px;color:var(--muted);line-height:1.5}
@media(max-width:350px){.pg-tr svg.sp{display:none}}`;
(function () { const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); })();

const secs = (t) => (t && t.toMillis ? t.toMillis() : t && t.seconds ? t.seconds * 1000 : 0);
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const colour = (p) => (p >= 70 ? "var(--ok)" : p >= 50 ? "var(--btn)" : "var(--err)");

// Everything is worked out here from the data the app already holds.
function analyse({ me, results, tuts, tutProg }) {
  const list = (results || []).filter((r) => r && typeof r.pct === "number").slice().sort((a, b) => secs(a.createdAt) - secs(b.createdAt));   // oldest first
  const n = list.length, pcts = list.map((r) => r.pct);
  const a = { n, avg: Math.round(avg(pcts)), best: n ? Math.max(...pcts) : 0, pass: n ? Math.round((pcts.filter((p) => p >= 50).length / n) * 100) : 0, streak: me.streak || 0, bestStreak: me.bestStreak || 0, lvl: levelInfo(me.xp || 0), xp: me.xp || 0 };
  const day = 86400000, now = Date.now();
  a.week = list.filter((r) => now - secs(r.createdAt) < 7 * day).length;
  a.lastAgo = n ? Math.floor((now - secs(list[n - 1].createdAt)) / day) : null;
  // trend: last 5 attempts against the 5 before them
  const rec = pcts.slice(-5), prev = pcts.slice(-10, -5);
  a.spark = pcts.slice(-10);
  a.trend = prev.length ? Math.round(avg(rec) - avg(prev)) : null;
  // subjects
  const by = new Map();
  list.forEach((r) => { const k = String(r.subject || "General").trim() || "General"; const e = by.get(k) || by.set(k, { subject: k, v: [] }).get(k); e.v.push(r.pct); });
  a.subjects = [...by.values()].map((e) => ({ subject: e.subject, n: e.v.length, avg: Math.round(avg(e.v)), best: Math.max(...e.v), last: e.v[e.v.length - 1] })).sort((x, y) => y.avg - x.avg);
  // lessons
  let started = 0, read = 0, known = 0, cards = 0;
  (tuts || []).forEach((t) => { const p = tutProg(t); if (p) { started++; if (p.r) read++; known += p.k || 0; cards += p.n || 0; } });
  a.learn = { total: (tuts || []).length, started, read, known, cards };
  return a;
}

function verdict(a) {
  if (!a.n) return ["Let's get you started", "Take your first exam and your progress will show here."];
  if (a.avg >= 70) return ["You are doing very well", "Your average is strong. Keep this up and aim higher."];
  if (a.avg >= 50) return ["You are on the right track", "You are passing. A little more practice will push you up."];
  return ["You have room to grow", "Your average is below the 50% pass mark. Regular practice will turn this around."];
}

function steps(a) {
  const out = [], weak = a.subjects.filter((s) => s.avg < 50), mid = a.subjects.filter((s) => s.avg >= 50 && s.avg < 70);
  if (!a.n) return ["Take a Quick 10 in any subject to get your first score.", "Open Learn and read one lesson before your next exam.", "Come back here to see your progress."];
  if (a.lastAgo >= 3) out.push("You last practised " + a.lastAgo + " days ago. Do a Quick 10 today to get back in rhythm.");
  if (weak.length) out.push("Focus on " + weak.slice(-2).reverse().map((s) => s.subject).join(" and ") + ". Read the lesson first, then take a Quick 10 and review your mistakes.");
  else if (mid.length) out.push("Push " + mid[mid.length - 1].subject + " above 70% with two more Quick 10 rounds this week.");
  if (a.week < 3) out.push("Aim for at least 3 exams this week. You did " + a.week + " in the last 7 days.");
  if (a.learn.total && a.learn.started < a.learn.total) out.push("Read more lessons. You have started " + a.learn.started + " of " + a.learn.total + ".");
  if (a.streak < 3) out.push("Practise a little every day to build your streak.");
  else out.push("Protect your " + a.streak + "-day streak by practising before midnight.");
  return out.slice(0, 4);
}

const ringSvg = (p) => { const r = 36, c = 2 * Math.PI * r; return `<svg viewBox="0 0 84 84" aria-hidden="true"><circle class="rb" cx="42" cy="42" r="${r}"/><circle class="rf" cx="42" cy="42" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - Math.min(100, p) / 100)).toFixed(1)}" transform="rotate(-90 42 42)"/></svg>`; };
const sparkSvg = (v, col) => { if (v.length < 2) return ""; const w = 96, h = 34, pts = v.map((p, i) => (i * (w - 6) / (v.length - 1) + 3).toFixed(1) + "," + (h - 3 - (p / 100) * (h - 6)).toFixed(1)).join(" ");
  return `<svg class="sp" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };

function html(a) {
  const [vh, vt] = verdict(a);
  if (!a.n) return `<div class="pg-top"><div class="pg-ring">${ringSvg(0)}<b>0%</b></div><div><h4>${vh}</h4><p>${vt}</p></div></div><div class="pg-empty">No exams yet.</div><div class="pg-h">Next steps</div><ol class="pg-st">${steps(a).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;
  const t = a.trend, tcls = t == null ? "" : t >= 3 ? "up" : t <= -3 ? "down" : "";
  const ttxt = t == null ? ["Not enough data yet", "Take a few more exams to see your trend."] : t >= 3 ? ["Improving", "Your last 5 exams average " + t + " points higher than the 5 before."] : t <= -3 ? ["Dropping", "Your last 5 exams average " + Math.abs(t) + " points lower than the 5 before."] : ["Steady", "Your recent scores are close to your earlier ones."];
  const best = a.subjects[0], worst = a.subjects[a.subjects.length - 1];
  return `<div class="pg-top"><div class="pg-ring">${ringSvg(a.avg)}<b>${a.avg}%</b></div><div><h4>${vh}</h4><p>${vt}</p></div></div>
  <div class="pg-grid"><div><b>${a.n}</b><small>Exams taken</small></div><div><b>${a.pass}%</b><small>Pass rate</small></div><div><b>${a.best}%</b><small>Best score</small></div>
    <div><b>${a.streak}</b><small>Day streak</small></div><div><b>${a.lvl.level}</b><small>${esc(a.lvl.title)}</small></div><div><b>${a.week}</b><small>This week</small></div></div>
  <div class="pg-h">Trend</div><div class="pg-tr ${tcls}">${sparkSvg(a.spark, colour(a.avg))}<div class="t"><b>${ttxt[0]}</b>${ttxt[1]}</div></div>
  <div class="pg-h">By subject</div>${a.subjects.map((s) => `<div class="pg-sub"><div class="r"><span>${esc(s.subject)}</span><span>${s.avg}% <small>· ${s.n} exam${s.n === 1 ? "" : "s"}</small></span></div><div class="pg-bar"><i style="width:${Math.max(3, s.avg)}%;background:${colour(s.avg)}"></i></div></div>`).join("")}
  ${a.subjects.length > 1 ? `<div class="pg-bx ok"><b>Strongest: ${esc(best.subject)}</b>${best.avg}% average, best ${best.best}%.</div><div class="pg-bx err"><b>Needs work: ${esc(worst.subject)}</b>${worst.avg}% average, latest ${worst.last}%.</div>` : ""}
  ${a.learn.total ? `<div class="pg-h">Learning</div><div class="pg-bx"><b>${a.learn.started} of ${a.learn.total} lessons started</b>${a.learn.read} read${a.learn.cards ? " · " + a.learn.known + " of " + a.learn.cards + " flashcards known" : ""}.</div>` : ""}
  <div class="pg-h">Next steps</div><ol class="pg-st">${steps(a).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`;
}

// ctx: { me, results, tuts, tutProg }
export function openProgress(ctx) {
  const box = document.getElementById("mbox");
  box.innerHTML = `<div class="row sp"><h3>Your progress</h3><button class="btn ghost sm" id="mx">Close</button></div>` + html(analyse(ctx));
  openModal();
}
