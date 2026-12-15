// POST /api/ai-overview   Header: Authorization: Bearer <Firebase ID token of the signed-in student>
// Body: { name, track, className, target, totalExams, avg, streak, bestStreak, xp, subjects:[{subject, n, avg, last, best}],
//         recent:[{title, subject, pct, day}] }   (the app builds this from the student's own results)
// Returns: { ok:true, overview:{ headline, summary, strengths[], focus[], plan[], note }, model }
// This is NOT a chat. The student taps one button and gets a short overview of their progress.
// GET shows whether the server is set up (no secrets shown).
// Vercel env vars (same as ai-generate): OPENROUTER_API_KEY (required), OPENROUTER_MODEL (optional), FIREBASE_API_KEY (already set for emails).
const cors = require('./_cors');
const { whoIs } = require('./_mail');

const OR_URL = 'https://openrouter.ai/api/v1';
const SITE = 'https://prephub.com.ng';
const MODELS = String(process.env.OPENROUTER_MODEL || 'openrouter/free').split(',').map((x) => x.trim()).filter(Boolean);

// Best-effort limiter (resets when the server instance recycles): 8 overviews / hour / student, 20 seconds apart.
const hits = new Map();
function limited(uid) {
  const now = Date.now(), arr = (hits.get(uid) || []).filter((t) => now - t < 3600e3);
  const tooSoon = arr.length && now - arr[arr.length - 1] < 20000;
  if (tooSoon || arr.length >= 8) { hits.set(uid, arr); return tooSoon ? 'soon' : 'hour'; }
  arr.push(now); hits.set(uid, arr); return '';
}

const cl = (s, n) => String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (x, max) => Math.max(0, Math.min(max || 100000, Math.round(Number(x) || 0)));
const list = (x, n, len) => (Array.isArray(x) ? x : []).slice(0, n).map((v) => cl(v, len)).filter(Boolean);

function clean(b) {
  b = b || {};
  return {
    name: cl(b.name, 40) || 'Student',
    track: cl(b.track, 40), className: cl(b.className, 40), target: cl(b.target, 60),
    totalExams: num(b.totalExams), avg: num(b.avg, 100), streak: num(b.streak, 3650), bestStreak: num(b.bestStreak, 3650), xp: num(b.xp, 10000000),
    subjects: (Array.isArray(b.subjects) ? b.subjects : []).slice(0, 25).map((s) => ({ subject: cl(s && s.subject, 60), n: num(s && s.n, 10000), avg: num(s && s.avg, 100), last: num(s && s.last, 100), best: num(s && s.best, 100) })).filter((s) => s.subject && s.n),
    recent: (Array.isArray(b.recent) ? b.recent : []).slice(0, 20).map((r) => ({ title: cl(r && r.title, 70), subject: cl(r && r.subject, 50), pct: num(r && r.pct, 100), day: cl(r && r.day, 12) })).filter((r) => r.title)
  };
}

function buildPrompt(d) {
  const subj = d.subjects.map((s) => '- ' + s.subject + ': ' + s.n + ' exam(s), average ' + s.avg + '%, best ' + s.best + '%, latest ' + s.last + '%').join('\n') || '- none yet';
  const rec = d.recent.map((r) => '- ' + r.day + ' ' + r.title + (r.subject ? ' (' + r.subject + ')' : '') + ': ' + r.pct + '%').join('\n') || '- none yet';
  return [
    'You are a warm, honest study coach inside PrepHub, a Nigerian JAMB UTME / WAEC practice app.',
    'A student tapped a button to see an OVERVIEW of their progress so far. Write it directly to the student (use "you"). Nigerian secondary-school student, simple clear English, no slang, no emojis.',
    'Use ONLY the facts below. Never invent scores, subjects or dates. If there is little data, say so kindly and tell them how to start (a pass mark is 50%).',
    '',
    'STUDENT: ' + d.name + (d.className ? ', class ' + d.className : '') + (d.track ? ', track ' + d.track : '') + (d.target ? ', target: ' + d.target : ''),
    'TOTAL EXAMS TAKEN: ' + d.totalExams + ' | OVERALL AVERAGE: ' + d.avg + '% | STREAK: ' + d.streak + ' day(s) (best ' + d.bestStreak + ') | XP: ' + d.xp,
    'BY SUBJECT:\n' + subj,
    'RECENT RESULTS (newest first):\n' + rec,
    '',
    'WRITE',
    '- "headline": one short line (max 12 words) that sums up where they are.',
    '- "summary": 2 to 3 sentences on their overall progress and the direction it is moving (improving, steady or dropping, judged from recent results).',
    '- "strengths": 1 to 3 short points naming their strongest subjects or habits, with the numbers.',
    '- "focus": 1 to 3 short points naming the weakest subjects or what is holding them back, with the numbers.',
    '- "plan": exactly 3 specific, doable next steps for this week (for example which subject to practise and how many quick tests).',
    '- "note": one short, genuine encouragement.',
    'Each point is one sentence, max 25 words.',
    '',
    'Respond with ONLY valid JSON (no markdown, no commentary) in exactly this shape:',
    '{"headline":"...","summary":"...","strengths":["..."],"focus":["..."],"plan":["...","...","..."],"note":"..."}'
  ].join('\n');
}

function parseJSON(text) {
  text = String(text || '').replace(/```json/gi, '').replace(/```/g, '');
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no json');
  return JSON.parse(text.slice(a, b + 1));
}
function msgText(data) {
  const m = data && data.choices && data.choices[0] && data.choices[0].message;
  if (!m) return '';
  if (typeof m.content === 'string') return m.content;
  if (Array.isArray(m.content)) return m.content.map((p) => (p && p.text) || '').join('');
  return '';
}

// Tries each model (twice when there is only one: the free router picks a different free model each time).
async function ask(key, prompt) {
  const deadline = Date.now() + 25000;                       // Vercel stops the function at 30 seconds
  const attempts = MODELS.length === 1 ? [MODELS[0], MODELS[0]] : MODELS;
  let last = null;
  for (const model of attempts) {
    const left = deadline - Date.now();
    if (left < 5000) break;
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), left);
    try {
      const r = await fetch(OR_URL + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, 'HTTP-Referer': SITE, 'X-Title': 'PrepHub' },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], temperature: 0.4, max_tokens: 1200 }),
        signal: ac.signal
      });
      const data = await r.json().catch(() => ({}));
      clearTimeout(timer);
      if (!r.ok || (data && data.error)) { last = { status: r.ok ? 502 : r.status }; if ([401, 402, 403].includes(last.status)) break; continue; }
      try { return { parsed: parseJSON(msgText(data)), model: data.model || model }; } catch (e) { last = { status: 200 }; }
    } catch (e) { clearTimeout(timer); last = { status: 0 }; if (ac.signal.aborted) break; }
  }
  return { err: last || { status: 502 } };
}

function shape(p) {
  const out = {
    headline: cl(p.headline, 120), summary: cl(p.summary, 600),
    strengths: list(p.strengths, 3, 220), focus: list(p.focus, 3, 220), plan: list(p.plan, 3, 220), note: cl(p.note, 220)
  };
  return out.summary && (out.plan.length || out.focus.length || out.strengths.length) ? out : null;
}

module.exports = async (req, res) => {
  cors(req, res, 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const key = process.env.OPENROUTER_API_KEY;
  if (req.method === 'GET') return res.status(200).json({ ok: true, service: 'ai-overview', openrouterKeySet: !!key, firebaseApiKeySet: !!process.env.FIREBASE_API_KEY, models: MODELS });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method not allowed' });
  try {
    if (!key) return res.status(500).json({ ok: false, message: 'The AI helper is not available right now. Please try again later.' });
    const u = await whoIs(req);
    if (!u) return res.status(401).json({ ok: false, message: 'Please sign in again.' });
    const lim = limited(u.uid);
    if (lim === 'soon') return res.status(429).json({ ok: false, message: 'Please wait a few seconds before asking again.' });
    if (lim) return res.status(429).json({ ok: false, message: 'You have used your overviews for this hour. Please try again later.' });
    let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const ran = await ask(key, buildPrompt(clean(body)));
    if (ran.err) {
      console.error('[ai-overview]', ran.err.status);
      return res.status(ran.err.status === 429 ? 429 : 502).json({ ok: false, message: ran.err.status === 429 ? 'The AI helper is busy right now. Please try again in a few minutes.' : 'The AI helper could not answer right now. Please try again.' });
    }
    const overview = shape(ran.parsed || {});
    if (!overview) return res.status(502).json({ ok: false, message: 'The AI gave an unreadable answer. Please try again.' });
    return res.status(200).json({ ok: true, overview, model: ran.model });
  } catch (e) {
    console.error('[ai-overview]', e && e.message);
    return res.status(500).json({ ok: false, message: 'Something went wrong. Please try again.' });
  }
};
