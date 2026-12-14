/* tutools.js: pure helpers (no Firebase, no DOM) for tutorials. Shared by admintut.js, learn.js, home.html and the tests.
   A tutorial = ONE topic of ONE subject. It holds lesson notes (sections) and flashcards (cards).
   1. buildTopics()/parseTopicLines(): bulk "subject + topic" creation
   2. notesPrompts()/cardsPrompts()/continuePrompt(): the ONE prompt (plus the continue prompt) to paste into your AI
   3. parseNotes()/parseCards(): one CSV for many tutorials, matched back to the right tutorial
   4. notesHTML(): turns a notes body into paragraphs, bullets and call-outs
   5. deck helpers for the flashcard player */
import { norm, subjKey, canonSubject, rich } from "./richtext.js";

const clip = (s, n) => String(s == null ? "" : s).trim().replace(/\s+/g, " ").slice(0, n);

/* ---------- 1. topics ---------- */
// rows: [{ subject, topic }]. Blank topics are dropped, repeats (same subject + topic) are marked.
export function buildTopics(rows = [], have = []) {
  const seen = new Set(have.map((t) => subjKey(t.subject) + "¦" + norm(t.title)));
  return rows.map((r, i) => {
    const subject = clip(r.subject, 60), title = clip(r.topic != null ? r.topic : r.title, 100), k = subjKey(subject) + "¦" + norm(title);
    const dup = seen.has(k) ? (have.some((t) => subjKey(t.subject) + "¦" + norm(t.title) === k) ? "exists" : "twice") : ""; seen.add(k);
    return { key: "t" + i, subject, title, dup };
  }).filter((r) => r.title);
}
// Lines: "Subject | Topic" (also tab separated). Several topics on one line: "Physics | Motion; Force; Energy".
export function parseTopicLines(text, pool = []) {
  const out = [];
  String(text || "").replace(/\r/g, "").split("\n").forEach((raw) => {
    const line = raw.trim(); if (!line) return;
    const p = line.split(/\s*[|\t]\s*/).map((x) => x.trim()); if (p.length < 2) return;
    const subject = canonSubject(p[0], pool) || p[0];
    p.slice(1).join(" | ").split(/\s*;\s*/).forEach((t) => { if (t.trim()) out.push({ subject, topic: t.trim() }); });
  });
  return out;
}

/* ---------- 2. prompts ---------- */
const HEAD_N = "Code,Subject,Topic,Heading,Body", HEAD_C = "Code,Subject,Topic,Front,Back,Hint";
const FORMAT = "Plain text only. You may use only these tags: <u> <b> <i> <sub> <sup> <br>. Write chemical formulas and units with them (H<sub>2</sub>O, m/s<sup>2</sup>). Write fractions as 3/4, powers as x^2 and roots with the √ sign. No LaTeX, no markdown symbols (no #, no **), no emojis.";
const csvRules = (head) => [
  "1. Reply with ONE CSV only. No text before or after it, no code fences, no numbering column, no comments.",
  "2. The first line is this header, exactly: " + head,
  "3. Code, Subject and Topic are copied exactly as written in the list above, on every row of that topic.",
  "4. Put double quotes around EVERY field. Double any quote inside a field. Never put a real line break inside a field: write line breaks as <br>. Use UTF-8.",
];
export const codeOf = (i) => "T" + (i + 1);
const group = (rows) => rows.map((r, i) => ({ ...r, code: codeOf(i) }));
const listOf = (g) => g.map((r) => "- Code " + r.code + " | Subject \"" + r.subject + "\" | Topic \"" + r.title + "\"").join("\n");

// rows: [{ title, subject }]. ALWAYS one prompt holding every topic (a single topic gets a single-topic prompt).
export function notesPrompts({ rows = [], level = "", notes = "" } = {}) {
  if (!rows.length) return [];
  return [group(rows)].map((g) => {
    const ex = g[0], text = [
      "You are an experienced Nigerian teacher writing clear, complete lesson notes" + (level ? " for " + level : "") + ", following the Nigerian secondary school and JAMB/WAEC syllabus.",
      "",
      g.length === 1 ? "WRITE LESSON NOTES FOR THIS TOPIC" : "WRITE LESSON NOTES FOR ALL " + g.length + " TOPICS BELOW (in this one reply, in the order given)",
      listOf(g),
      notes ? "\nEXTRA INSTRUCTIONS\n" + notes.trim() : "",
      "",
      "HOW EACH TOPIC MUST BE WRITTEN",
      "- 8 to 12 sections per topic, in teaching order: Introduction (what it is and why it matters), the key ideas one by one (definitions, laws, rules, formulas, classifications), worked examples with every step shown, common mistakes and exam tips, and a final section called Summary.",
      "- Each section is a short, clear explanation of about 120 to 250 words. Explain like a good teacher: simple words first, then the technical term. Nothing should be skipped just because it is \"obvious\".",
      "- Inside a Body, put a blank line between paragraphs by writing <br><br>. Write a list by starting each item on a new line with \"- \" (write the new line as <br>). Write numbered steps as \"1. \", \"2. \" the same way.",
      "- To highlight something, start a line with one of these words and a colon: Note:  Remember:  Tip:  Example:  Warning:",
      "- Use Nigerian examples, names, money and places where they fit. Be accurate: check every fact, formula and calculation twice.",
      "",
      "OUTPUT FORMAT (follow exactly)",
      ...csvRules(HEAD_N),
      "5. One row per section. All sections of one topic stay together, in order. Heading is a short title (2 to 6 words). Body is the full text of that section.",
      "6. " + FORMAT,
      "7. Cover every topic in the list in this one reply, in the order given, and do not stop to ask me questions. Only if you truly run out of space, stop after a complete row; I will ask you to continue.",
      "",
      "EXAMPLE ROW",
      HEAD_N,
      "\"" + ex.code + "\",\"" + ex.subject + "\",\"" + ex.title + "\",\"Introduction\",\"First paragraph.<br><br>Second paragraph.<br><br>- first point<br>- second point<br><br>Remember: the one thing to keep in mind.\"",
    ].filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n");
    return { label: g.length === 1 ? ex.subject + " · " + ex.title : g.length + " topics", text, total: g.length };
  });
}
export function cardsPrompts({ rows = [], count = 20, level = "", notes = "" } = {}) {
  if (!rows.length) return [];
  const n = Math.max(1, Math.min(60, parseInt(count, 10) || 20));
  return [group(rows)].map((g) => {
    const ex = g[0], total = g.length * n, text = [
      "You are an experienced Nigerian teacher writing revision flashcards" + (level ? " for " + level : "") + ", following the Nigerian secondary school and JAMB/WAEC syllabus.",
      "",
      "WRITE EXACTLY " + n + " FLASHCARDS " + (g.length === 1 ? "FOR THIS TOPIC" : "FOR EACH OF THE " + g.length + " TOPICS BELOW (" + total + " cards in total, all in this one reply, in the order given)") + "",
      listOf(g),
      notes ? "\nEXTRA INSTRUCTIONS\n" + notes.trim() : "",
      "",
      "HOW EACH CARD MUST BE WRITTEN",
      "- Front: one clear question or prompt (a term to define, \"State the law of...\", \"What is the formula for...\", \"Why does...\", a short calculation). Only one idea per card.",
      "- Back: the answer, short and exact (1 to 3 sentences, or a formula with its meaning). For a calculation, show the key steps in one line.",
      "- Hint: 2 to 6 words that nudge memory without giving the answer away. May be empty.",
      "- Cover the whole topic, from the basics to the parts that JAMB and WAEC like to ask. No two cards may ask the same thing. Be accurate: check every fact and calculation twice.",
      "",
      "OUTPUT FORMAT (follow exactly)",
      ...csvRules(HEAD_C),
      "5. One row per card. All cards of one topic stay together.",
      "6. " + FORMAT,
      "7. Give the exact number of cards requested for each topic, cover every topic in this one reply, and do not stop to ask me questions. Only if you truly run out of space, stop after a complete row; I will ask you to continue.",
      "",
      "EXAMPLE ROW",
      HEAD_C,
      "\"" + ex.code + "\",\"" + ex.subject + "\",\"" + ex.title + "\",\"State Newton's second law of motion.\",\"The force on a body equals its mass times its acceleration (F = ma).\",\"Force, mass, acceleration\"",
    ].filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n");
    return { label: g.length === 1 ? ex.subject + " · " + ex.title + " · " + n : g.length + " topics · " + total + " cards", text, total };
  });
}
export const continuePrompt = () => "Continue the same CSV from exactly where you stopped. Do not repeat the header row and do not repeat any row you already wrote. Keep the same columns and the same rules. Carry on until you have finished every topic in my list, then stop. CSV rows only, no other text.";

/* ---------- 3. one CSV for many tutorials ---------- */
// rows: arrays of cells (from parseCSV or a sheet). Every row is kept; a bad one carries an `error` the admin sees in the review.
function headerMap(rows, names) {
  const head = rows[0].map((x) => String(x == null ? "" : x).trim().toLowerCase());
  const ix = {}; let found = 0;
  for (const [k, alts] of Object.entries(names)) { ix[k] = -1; for (const a of alts) { const i = head.indexOf(a); if (i >= 0) { ix[k] = i; found++; break; } } }
  return { ix, hasHead: found >= 3 };
}
function parseRows(rows, names, fallback, build) {
  const out = []; if (!rows || !rows.length) return out;
  let { ix, hasHead } = headerMap(rows, names), body = hasHead ? rows.slice(1) : rows;
  if (!hasHead) ix = fallback(rows[0].length);
  body.forEach((r, i) => {
    if (!r.some((x) => String(x == null ? "" : x).trim())) return;
    const v = (k) => (ix[k] >= 0 && r[ix[k]] != null ? String(r[ix[k]]).trim() : "");
    if (v("subject").toLowerCase() === "subject" && v("topic").toLowerCase() === "topic") return;   // a repeated header from a "continue" reply
    out.push({ rowNo: i + (hasHead ? 2 : 1), code: v("code").toUpperCase(), subject: v("subject"), topic: v("topic"), ...build(v) });
  });
  return out;
}
export function parseNotes(rows) {
  return parseRows(rows, { code: ["code", "tutorial"], subject: ["subject"], topic: ["topic", "title"], heading: ["heading", "section", "title of section"], body: ["body", "content", "text", "notes"] },
    (w) => (w >= 5 ? { code: 0, subject: 1, topic: 2, heading: 3, body: 4 } : { code: -1, subject: 0, topic: 1, heading: 2, body: 3 }),
    (v) => { const heading = clip(v("heading"), 120), body = v("body").replace(/\r/g, "").trim();
      return { heading, body, error: !body ? "No text" : !heading ? "No heading" : "" }; });
}
export function parseCards(rows) {
  return parseRows(rows, { code: ["code", "tutorial"], subject: ["subject"], topic: ["topic", "title"], front: ["front", "question", "term"], back: ["back", "answer", "definition"], hint: ["hint"] },
    (w) => (w >= 6 ? { code: 0, subject: 1, topic: 2, front: 3, back: 4, hint: 5 } : { code: -1, subject: 0, topic: 1, front: 2, back: 3, hint: 4 }),
    (v) => { const front = v("front"), back = v("back");
      return { front, back, hint: clip(v("hint"), 120), error: !front ? "No front" : !back ? "No back" : "" }; });
}
// Finds the tutorial a CSV row belongs to. Subject + topic win (a code the AI got wrong can never send rows to the wrong tutorial);
// the code is the fallback when the AI re-worded the topic. codes: Map("T1" -> tutorial id) from the last built prompt. list: [{ id, title, subject }]
export function matchTutorial(row, list, codes) {
  const t = norm(row.topic), s = subjKey(row.subject);
  let hit = list.filter((x) => norm(x.title) === t && subjKey(x.subject) === s);
  if (hit.length === 1) return hit[0].id;
  if (row.code && codes && codes.get(row.code)) { const id = codes.get(row.code), x = list.find((y) => y.id === id); if (x && (!s || subjKey(x.subject) === s)) return id; }
  if (!hit.length && t) { hit = list.filter((x) => norm(x.title) === t); if (hit.length === 1) return hit[0].id; }
  return "";
}
export const groupKey = (r) => (r.code || "") + "¦" + subjKey(r.subject) + "¦" + norm(r.topic);
export const dedupeCards = (cards, existing = []) => {
  const seen = new Set(existing.map((c) => norm(c.front))), out = [], skipped = [];
  cards.forEach((c) => { const k = norm(c.front); if (seen.has(k)) skipped.push(c); else { seen.add(k); out.push(c); } });
  return { out, skipped };
};

/* ---------- 4. notes layout ---------- */
// Body text -> paragraphs, bullet lists, numbered steps and call-outs. All text goes through rich(), so only <u><b><i><sub><sup><br> survive.
const CALL = /^(note|remember|tip|example|warning|key point|exam tip)\s*:\s*/i;
export function notesHTML(body, opts = {}) {
  const r = (t) => rich(t, opts), lines = String(body || "").replace(/\r/g, "").replace(/<br\s*\/?>/gi, "\n").split("\n").map((l) => l.trim());
  let out = "", list = null, para = [];
  const flushP = () => { if (para.length) { out += "<p>" + para.map(r).join("<br>") + "</p>"; para = []; } };
  const flushL = () => { if (list) { out += "<" + list.t + ">" + list.items.map((x) => "<li>" + r(x) + "</li>").join("") + "</" + list.t + ">"; list = null; } };
  for (const l of lines) {
    if (!l) { flushP(); flushL(); continue; }
    let m;
    if ((m = /^(?:[-•*–]\s+)(.+)$/.exec(l))) { flushP(); if (!list || list.t !== "ul") { flushL(); list = { t: "ul", items: [] }; } list.items.push(m[1]); continue; }
    if ((m = /^\d{1,2}[.)]\s+(.+)$/.exec(l))) { flushP(); if (!list || list.t !== "ol") { flushL(); list = { t: "ol", items: [] }; } list.items.push(m[1]); continue; }
    if ((m = CALL.exec(l))) { flushP(); flushL(); const k = m[1].toLowerCase().replace("exam ", "").replace("key point", "note"); out += `<div class="nt-call ${/warn/.test(k) ? "w" : /tip|remember/.test(k) ? "t" : /example/.test(k) ? "e" : "n"}"><b>${m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()}</b> ${r(l.slice(m[0].length))}</div>`; continue; }
    flushL(); para.push(l);
  }
  flushP(); flushL(); return out;
}
export const readMins = (sections) => Math.max(1, Math.round((sections || []).reduce((a, s) => a + String(s.body || "").split(/\s+/).length, 0) / 180));

/* ---------- 5. flashcard player ---------- */
export function shuffle(arr, rnd = Math.random) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// queue = ids still to learn. "Got it" removes the card, "Again" sends it to the back (after at least 3 others when the queue is long enough).
export function answerCard(queue, known, id, gotIt) {
  const q = queue.filter((x) => x !== id), k = new Set(known);
  if (gotIt) { k.add(id); return { queue: q, known: [...k] }; }
  k.delete(id); const at = Math.min(q.length, 3); q.splice(at, 0, id); return { queue: q, known: [...k] };
}
export const tutorialReady = (t) => !!t && ((t.sectionCount || 0) > 0 || (t.cardCount || 0) > 0);
