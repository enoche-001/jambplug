// POST /api/ai-generate
// Headers: Authorization: Bearer <Firebase ID token of a signed-in ADMIN>
// Body (topic mode):  { subject, topic, className, count (1-12), difficulty, style, material, diagrams, avoid }
// Body (import mode): { mode:"import", subject, subjects:[...], diagrams, files:[{mime, data(base64)}] }  (pictures or PDF)
// Returns: { ok:true, questions:[{questionText, options:{a,b,c,d}, correctAnswer, explanation, subject?, fromSource?, diagramSvg?}], model }
// GET shows whether the server is set up (no secrets shown).
//
// AI provider: OpenRouter (https://openrouter.ai)
// Vercel environment variables:
//   OPENROUTER_API_KEY   your key from https://openrouter.ai/keys   (REQUIRED)
//   OPENROUTER_MODEL     optional. Default "openrouter/free" (OpenRouter picks a free model that fits the request,
//                        including pictures). To pick your own, copy a model id from https://openrouter.ai/collections/free-models
//                        (free ones end in ":free"). You can list several, comma separated: they are tried in order.
//   OPENROUTER_MAX_TOKENS optional, default 6000
// Optional: ALLOWED_ORIGIN, FIREBASE_PROJECT_ID

const PROJECT = process.env.FIREBASE_PROJECT_ID || 'jambplug-b225b';
const SITE = 'https://jambplug.vercel.app';
const OR_URL = 'https://openrouter.ai/api/v1';
const MODELS = String(process.env.OPENROUTER_MODEL || 'openrouter/free').split(',').map(x => x.trim()).filter(Boolean);
const MODEL = MODELS[0];

const cors = require('./_cors');
const setCors = (req, res, headers) => cors(req, res, headers);

function uidFromToken(t) {
  try {
    const payload = JSON.parse(Buffer.from(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    return payload.user_id || payload.sub || '';
  } catch (e) { return ''; }
}
// Firestore itself rejects fake/expired tokens (401); the rules only let a user read their OWN
// admins/{uid} doc, so a 200 proves a real signed-in admin.
async function role(idToken) {
  const uid = uidFromToken(idToken);
  if (!uid || !/^[A-Za-z0-9]{10,128}$/.test(uid)) return null;
  for (const col of ['admins']) {
    const r = await fetch('https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/' + col + '/' + encodeURIComponent(uid),
      { headers: { Authorization: 'Bearer ' + idToken } });
    if (r.status === 200) return { uid, role: col };
  }
  return null;
}

// Best-effort limiter (resets when the server instance recycles): 40 requests / hour / user.
const hits = new Map();
function limited(uid) {
  const now = Date.now(), arr = (hits.get(uid) || []).filter(t => now - t < 3600e3);
  arr.push(now); hits.set(uid, arr);
  return arr.length > 40;
}

// ---- SVG safety: keep only simple drawing tags/attributes ----
const TAGS = new Set(['svg','g','line','polyline','polygon','rect','circle','ellipse','path','text','tspan','defs','marker']);
function cleanSvg(s) {
  if (typeof s !== 'string') return '';
  s = s.trim();
  if (!/^<svg[\s>]/i.test(s) || s.length > 6000) return '';
  if (/<\s*(script|style|foreignObject|image|use|a|iframe|animate|set)\b/i.test(s)) return '';
  if (/\son\w+\s*=|javascript:|data:|href\s*=|xlink|<!|<\?/i.test(s)) return '';
  const tags = s.match(/<\/?\s*([a-zA-Z0-9]+)/g) || [];
  for (const t of tags) { if (!TAGS.has(t.replace(/[<\/\s]/g, '').toLowerCase())) return ''; }
  return s;
}

function parseJSON(text) {
  text = String(text || '').replace(/```json/gi, '').replace(/```/g, '');
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('no json');
  return JSON.parse(text.slice(a, b + 1));
}

function buildPrompt(b) {
  const math = /math|further|geometry|trigonometry|physics|technical drawing|basic science|chemistry|biology|geography/i.test(b.subject);
  const diagrams = b.diagrams === true;
  return [
    'You are an expert Nigerian secondary-school examination setter (JAMB UTME / WAEC standard).',
    'Write exactly ' + b.count + ' multiple-choice questions for the subject "' + b.subject + '"' + (b.className ? ' for class "' + b.className + '"' : '') + '.',
    b.topic ? 'Focus area: ' + b.topic + '.' : '',
    'Difficulty: ' + b.difficulty + '. Style: ' + b.style + '.',
    b.material ? 'Base the questions ONLY on the teaching material between the markers below. Do not ask about things the material does not cover.\n<<<MATERIAL\n' + b.material + '\nMATERIAL>>>' : '',
    b.avoid && b.avoid.length ? 'Do NOT repeat or closely resemble these existing questions: ' + b.avoid.join(' | ') : '',
    '',
    'RULES',
    '- Every question has exactly 4 options (a, b, c, d) and exactly ONE correct option. Distractors must be plausible, not silly.',
    '- Numeric questions: solve every one step by step BEFORE writing the options, then re-check the arithmetic. The marked answer must be mathematically correct and appear among the options.',
    '- Write maths in plain Unicode only (x², x³, √, ½, ¾, π, °, ×, ÷, ≤, ≥, ≠, ∠, △, ⊥, ∥, θ). Never use LaTeX, $ signs or backslashes.',
    '- Keep the explanation to 1-2 short sentences (for numeric questions show the key working).',
    diagrams
      ? '- DIAGRAMS: Where a question is about a shape or figure (triangles, circles, rectangles, parallel lines, angles, polygons, bearings, graphs of lines, etc.) include a "diagramSvg" string with a clean, accurate SVG drawing. Other questions must omit diagramSvg. Every length, angle and label written in the question must match the drawing. SVG rules: one <svg viewBox="0 0 300 200"> element; use only line, polyline, polygon, rect, circle, ellipse, path, text, g; black strokes (stroke="#111" stroke-width="2"), fill="none" or a light fill like "#eef2ff"; labels with <text font-size="14" font-family="Arial"> placed next to the vertices/sides; mark right angles with a small square; no scripts, no images, no CSS, no external references; under 2500 characters. Draw to scale where possible.'
      : '- Do not include diagrams.',
    '',
    'Respond with ONLY valid JSON (no markdown, no commentary) in exactly this shape:',
    '{"questions":[{"questionText":"...","options":{"a":"...","b":"...","c":"...","d":"..."},"correctAnswer":"a","explanation":"..."' + (diagrams ? ',"diagramSvg":"<svg ...>...</svg>"' : '') + '}]}'
  ].filter(Boolean).join('\n');
}

// ---- import mode prompt (questions already printed in pictures / a PDF) ----
function buildImportPrompt(b) {
  const grouped = b.subjects.length > 0;
  return [
    'You are reading pictures or PDF pages of a printed or handwritten exam / past-question paper.',
    'Extract EVERY complete multiple-choice question you can read, in order. Copy the wording faithfully; fix only obvious scan typos.',
    grouped ? 'Set "subject" on each question to exactly one of: ' + b.subjects.join(', ') + '. Choose by the question content.' : 'The subject is "' + b.subject + '".',
    'Each question needs exactly 4 options (a, b, c, d). If the paper uses A-E or 1-4, keep the first four sensible options only when the fifth is clearly extra; otherwise skip the question.',
    'If the paper shows the correct answer (answer key, tick, circle), use it and set "fromSource": true. If it does NOT show the answer, work it out yourself, set "fromSource": false.',
    'Skip any question that is cut off, unreadable, or depends on a picture you cannot reproduce (unless diagrams are allowed below).',
    '- Write maths in plain Unicode only (x², √, ½, π, °, ×, ÷, ≤, ≥). Never use LaTeX, $ signs or backslashes.',
    '- "explanation": 1 short sentence, or "" if you have nothing useful.',
    b.diagrams
      ? '- DIAGRAMS: when a question refers to a figure you can see, redraw it as a simple accurate SVG in "diagramSvg": one <svg viewBox="0 0 300 200"> using only line, polyline, polygon, rect, circle, ellipse, path, text, g; stroke="#111" stroke-width="2"; fill="none" or "#eef2ff"; labels in <text font-size="14" font-family="Arial">; no scripts, images, CSS or external references; under 2500 characters.'
      : '- Do not include diagrams.',
    '',
    'Respond with ONLY valid JSON (no markdown, no commentary) in exactly this shape:',
    '{"questions":[{"questionText":"...","options":{"a":"...","b":"...","c":"...","d":"..."},"correctAnswer":"a","explanation":"...","subject":"...","fromSource":true' + (b.diagrams ? ',"diagramSvg":"<svg ...>...</svg>"' : '') + '}]}'
  ].join('\n');
}

const GOOD_MIME = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/;
const B64 = /^[A-Za-z0-9+/=\s]+$/;

function msgText(data) {
  const m = data && data.choices && data.choices[0] && data.choices[0].message;
  if (!m) return '';
  if (typeof m.content === 'string') return m.content;
  if (Array.isArray(m.content)) return m.content.map(p => (p && p.text) || '').join('');
  return '';
}

module.exports = async (req, res) => {
  setCors(req, res, 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const key = process.env.OPENROUTER_API_KEY;
  if (req.method === 'GET') {
    let keyValid = null;
    if (key) {
      try {
        const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000);
        const r = await fetch(OR_URL + '/key', { headers: { Authorization: 'Bearer ' + key }, signal: ac.signal });
        clearTimeout(t); keyValid = r.ok;
      } catch (e) { keyValid = null; }
    }
    return res.status(200).json({ ok: true, service: 'ai-generate', provider: 'openrouter', openrouterKeySet: !!key, openrouterKeyValid: keyValid, models: MODELS });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method not allowed' });

  if (!key) return res.status(500).json({ ok: false, message: 'AI is not set up on the server yet (OPENROUTER_API_KEY missing).' });

  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  if (!m) return res.status(401).json({ ok: false, message: 'Please sign in again.' });
  let who;
  try { who = await role(m[1]); } catch (e) { return res.status(502).json({ ok: false, message: 'Could not verify your login. Try again.' }); }
  if (!who) return res.status(403).json({ ok: false, message: 'Only admins can use the AI generator.' });
  if (limited(who.uid)) return res.status(429).json({ ok: false, message: 'Too many AI requests this hour. Please wait a while.' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const isImport = body.mode === 'import';
  const b = {
    subject: String(body.subject || '').slice(0, 80).trim(),
    subjects: Array.isArray(body.subjects) ? body.subjects.slice(0, 30).map(x => String(x).slice(0, 80).trim()).filter(Boolean) : [],
    topic: String(body.topic || '').slice(0, 200).trim(),
    className: String(body.className || '').slice(0, 40).trim(),
    difficulty: ['easy', 'medium', 'hard', 'mixed'].includes(body.difficulty) ? body.difficulty : 'medium',
    style: String(body.style || 'WAEC/JAMB style').slice(0, 60),
    count: Math.max(1, Math.min(12, parseInt(body.count, 10) || 5)),
    material: String(body.material || '').slice(0, 24000).trim(),
    diagrams: body.diagrams === true,
    avoid: Array.isArray(body.avoid) ? body.avoid.slice(0, 40).map(x => String(x).slice(0, 70)) : []
  };
  if (!isImport) {
    if (!b.subject) return res.status(400).json({ ok: false, message: 'Subject is required.' });
    if (!b.topic && !b.material) return res.status(400).json({ ok: false, message: 'Give a topic or upload teaching material.' });
  }

  // Build the message sent to the AI
  let content, hasPdf = false;
  if (isImport) {
    const files = Array.isArray(body.files) ? body.files.slice(0, 8) : [];
    if (!files.length) return res.status(400).json({ ok: false, message: 'No files received.' });
    const parts = [{ type: 'text', text: buildImportPrompt(b) }];
    for (let i = 0; i < files.length; i++) {
      const f = files[i] || {}, mime = String(f.mime || ''), data = String(f.data || '');
      if (!GOOD_MIME.test(mime) || !data || !B64.test(data)) return res.status(400).json({ ok: false, message: 'One of the files could not be read. Use JPG, PNG or PDF.' });
      const url = 'data:' + mime + ';base64,' + data.replace(/\s+/g, '');
      if (mime === 'application/pdf') { hasPdf = true; parts.push({ type: 'file', file: { filename: 'paper-' + (i + 1) + '.pdf', file_data: url } }); }
      else parts.push({ type: 'image_url', image_url: { url } });
    }
    content = parts;
  } else {
    content = buildPrompt(b);
  }

  const maxTokens = parseInt(process.env.OPENROUTER_MAX_TOKENS, 10) || (isImport ? 8000 : 6000);
  const deadline = Date.now() + 54000;                 // Vercel stops the function at 60 seconds
  // With one model name (the free router picks a different free model each time) try twice.
  const attempts = MODELS.length === 1 ? [MODELS[0], MODELS[0]] : MODELS;
  let parsed = null, lastErr = null, usedModel = '';

  for (const model of attempts) {
    const left = deadline - Date.now();
    if (left < 6000) { lastErr = lastErr || { status: 504, message: 'The AI took too long.' }; break; }
    let r, data = {};
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), left);
    try {
      const payload = { model, messages: [{ role: 'user', content }], temperature: isImport ? 0.2 : 0.4, max_tokens: maxTokens };
      if (hasPdf) payload.plugins = [{ id: 'file-parser', pdf: { engine: 'pdf-text' } }];   // free text reading of PDFs
      r = await fetch(OR_URL + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, 'HTTP-Referer': SITE, 'X-Title': 'PrepHub' },
        body: JSON.stringify(payload),
        signal: ac.signal
      });
      try { data = await r.json(); } catch (e) {}
    } catch (e) {
      clearTimeout(timer);
      lastErr = { status: 0, message: ac.signal.aborted ? 'The AI took too long. Try fewer questions or fewer pages.' : 'Could not reach the AI service. Try again.' };
      if (ac.signal.aborted) break;
      continue;
    }
    clearTimeout(timer);
    // OpenRouter can answer 200 with an "error" object inside
    const apiErr = data && data.error;
    if (!r.ok || apiErr) {
      const status = r.ok ? ((apiErr && apiErr.code) | 0) || 502 : r.status;
      const gm = (apiErr && (apiErr.message || (apiErr.metadata && apiErr.metadata.raw))) || ('AI service error ' + status);
      lastErr = { status, message: String(gm).slice(0, 300), model };
      if ([401, 402, 403].includes(status)) break;               // key / credits problem: another model will not help
      continue;                                                  // busy, rate-limited, model gone, bad output: try again / next model
    }
    const text = msgText(data);
    if (!text.trim()) { lastErr = { status: 200, message: 'The AI returned nothing usable. Try different wording or fewer questions.', model }; continue; }
    try { parsed = parseJSON(text); usedModel = data.model || model; lastErr = null; break; }
    catch (e) { lastErr = { status: 200, message: 'The AI gave an unreadable answer. Please try again.', model, unreadable: true }; continue; }
  }

  if (!parsed) {
    const e = lastErr || { status: 502, message: 'The AI did not answer.' };
    if (e.status === 401) return res.status(502).json({ ok: false, message: 'OpenRouter rejected the API key. Check OPENROUTER_API_KEY on Vercel.' });
    if (e.status === 402) return res.status(502).json({ ok: false, message: 'OpenRouter says this needs credits. Use a free model (id ending in :free) or add credits.' });
    if (e.status === 429) return res.status(429).json({ ok: false, message: 'The free AI is busy or today\'s free limit is reached. Please try again later.' });
    if (e.status === 504 || e.status === 0 || e.unreadable || e.status === 200) return res.status(502).json({ ok: false, message: e.message });
    return res.status(502).json({ ok: false, message: 'AI error: ' + e.message });
  }

  const out = [];
  (Array.isArray(parsed.questions) ? parsed.questions : []).forEach(q => {
    if (!q || typeof q.questionText !== 'string' || !q.questionText.trim() || !q.options) return;
    const o = {}; for (const k of ['a', 'b', 'c', 'd']) { if (q.options[k] == null || String(q.options[k]).trim() === '') return; o[k] = String(q.options[k]).trim(); }
    const ca = String(q.correctAnswer || '').toLowerCase().trim();
    if (!['a', 'b', 'c', 'd'].includes(ca)) return;
    if (new Set(Object.values(o)).size < 4) return;                // duplicate options = broken question
    const item = { questionText: q.questionText.trim(), options: o, correctAnswer: ca, explanation: String(q.explanation || '').trim() };
    if (isImport) {
      const want = String(q.subject || '').trim().toLowerCase();
      item.subject = b.subjects.find(s => s.toLowerCase() === want) || (b.subjects.length ? b.subjects[0] : b.subject);
      item.fromSource = q.fromSource !== false;
    }
    if (b.diagrams && q.diagramSvg) { const s = cleanSvg(q.diagramSvg); if (s) item.diagramSvg = s; }
    out.push(item);
  });
  if (!out.length) return res.status(502).json({ ok: false, message: isImport ? 'No complete questions could be read. Try a clearer picture.' : 'No usable questions came back. Try again or change the topic.' });
  return res.status(200).json({ ok: true, questions: out, model: usedModel });
};
