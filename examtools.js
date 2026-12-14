/* examtools.js: pure helpers (no Firebase, no DOM) shared by exam.html, home.html, admin.js and the tests.
   1. shuffleOptions(): shuffles A-D for a student and keeps the answer (and "Option B" mentions) correct
   2. takeFor()/examQCount(): "questions per attempt" (a random pick from the pool of questions)
   3. buildTitles()/parseExamLines(): bulk exam creation
   4. buildPrompts()/continuePrompt()/suggestCount(): the prompt to paste into ChatGPT or Gemini
   5. stripFences()/parseMulti(): one CSV for many exams */
import { norm, canonSubject, subjKey } from "./richtext.js";

const L4 = ["a", "b", "c", "d"];

/* ---------- 1. option shuffle ---------- */
// Options that point at other options ("All of the above", "Both A and B") break when moved, so those questions keep their order.
const POS_RE = /\b(above|below|both|neither|all of these|none of these|any of these|option\s*[a-d])\b|\b[a-d]\s*(?:and|&|or|,)\s*[a-d]\b/i;
export function canShuffle(q) {
  const o = q && q.options; if (!o) return false;
  if (L4.some((k) => o[k] == null || !String(o[k]).trim())) return false;
  if (!L4.includes(q.correct)) return false;
  return !L4.some((k) => POS_RE.test(String(o[k])));
}
// "Option B", "answer is C", "Choice D" in an explanation follow the answer to its new letter.
export function remapLetters(text, map) {
  return String(text).replace(/\b([Oo]ption|[Aa]nswer|[Cc]hoice)(\s+(?:[Ii]s\s+)?\(?)([A-D])\b/g, (m, w, sp, l) => (map[l.toLowerCase()] ? w + sp + map[l.toLowerCase()].toUpperCase() : m));
}
export function shuffleOptions(q, rnd = Math.random) {
  if (!canShuffle(q)) return q;
  const order = L4.slice();
  for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const options = {}, map = {};
  order.forEach((old, i) => { options[L4[i]] = q.options[old]; map[old] = L4[i]; });
  const out = { ...q, options, correct: map[q.correct] };
  if (q.explanation) out.explanation = remapLetters(q.explanation, map);
  return out;
}

/* ---------- 2. questions per attempt ---------- */
// 0 means "all of them". Past questions and competitions always give every question.
export function takeFor(exam, name) {
  if (!exam || (exam.pq && exam.pq.on) || (exam.comp && exam.comp.on)) return 0;
  const n = exam.grouped ? Number(exam.takes && exam.takes[name]) : Number(exam.take);
  return n > 0 ? Math.floor(n) : 0;
}
// How many questions a student actually sees in one sitting.
export function examQCount(e) {
  if (!e.grouped) return takeFor(e, e.subject) || e.qCount || 0;
  return (e.subjects || []).reduce((a, s) => a + (takeFor(e, s.name) || (e.subjCounts && e.subjCounts[s.name]) || 0), 0);
}
// null when the pool is big enough, otherwise a short sentence for the admin.
export function poolShort(e) {
  if (e.grouped) { for (const s of e.subjects || []) { const t = takeFor(e, s.name), c = (e.subjCounts && e.subjCounts[s.name]) || 0; if (t && c < t) return s.name + " has " + c + " question" + (c === 1 ? "" : "s") + " but each student gets " + t; } return null; }
  const t = takeFor(e, e.subject), c = e.qCount || 0; return t && c < t ? "Only " + c + " question" + (c === 1 ? "" : "s") + " but each student gets " + t : null;
}

/* ---------- 3. bulk exam titles ---------- */
export const SEPS = { dash: " – ", hyphen: " - ", colon: ": ", space: " " };
const clip = (s) => String(s).trim().replace(/\s+/g, " ").slice(0, 80);
const join = (prefix, subject, order, sep) => (!prefix ? subject : order === "subject" ? subject + sep + prefix : prefix + sep + subject);
// One exam per subject (and per numbered copy). pq = { body, year } fills the prefix when it is empty.
export function buildTitles({ subjects = [], prefix = "", order = "prefix", sep = SEPS.dash, copies = 1, start = 1, pq = null } = {}) {
  const out = [], n = Math.max(1, Math.min(30, parseInt(copies, 10) || 1)), s0 = parseInt(start, 10) || 1, p = String(prefix || "").trim();
  for (const subject of subjects) for (let c = 0; c < n; c++) {
    let base = p; if (n > 1) base = p ? p + " " + (s0 + c) : String(s0 + c);
    if (!base && pq && pq.year) base = (pq.body || "Past question") + " " + pq.year;
    out.push({ key: subject + "#" + c, title: clip(join(base, subject, order, sep)), subject });
  }
  return out;
}
// Lines: Title | Subject | minutes | marks (the last two optional). "Physics" alone is a subject and gets an automatic title.
export function parseExamLines(text, pool = []) {
  const out = [];
  String(text || "").replace(/\r/g, "").split("\n").forEach((raw, i) => {
    const line = raw.trim(); if (!line) return;
    const p = line.split(/\s*[|\t]\s*/).map((x) => x.trim()), num = (x) => { const v = Number(String(x || "").replace(/[^\d.]/g, "")); return v > 0 ? v : 0; };
    let title = p[0], subject = canonSubject(p[1] || "", pool) || (p[1] || "");
    if (p.length === 1) { const s = canonSubject(p[0], pool); if (s) { title = ""; subject = s; } else { subject = ""; } }
    out.push({ key: "p" + i, title: clip(title), subject, minutes: num(p[2]), marks: num(p[3]), pasted: true });
  });
  return out;
}

/* ---------- 4. the prompt for ChatGPT / Gemini ---------- */
export const DIFF = { easy: "easy (recall and direct application)", medium: "medium (JAMB average)", hard: "hard (multi-step, tricky distractors)", mixed: "mixed (about 30% easy, 50% medium, 20% hard)" };
// How many to ask for: what the exam wants (per attempt, or its marks at 1 mark each) minus what it already holds.
export function suggestCount(exam, name, existing = 0) {
  const marks = exam.grouped ? Number(((exam.subjects || []).find((s) => s.name === name) || {}).marks) || 0 : Number(exam.totalMarks) || 0;
  const target = takeFor(exam, name) || Math.round(marks) || 40;
  return Math.max(0, Math.min(300, target - existing));
}
const HEAD = "Subject,Question,A,B,C,D,Answer,Explanation";
export function buildPrompts({ rows = [], style = "JAMB UTME", level = "", notes = "", mode = "each", withExam = false } = {}) {
  const use = rows.filter((r) => r.count > 0); if (!use.length) return [];
  const header = withExam ? "Exam," + HEAD : HEAD, groups = mode === "each" ? use.map((r) => [r]) : [use];
  return groups.map((g) => {
    const total = g.reduce((a, r) => a + r.count, 0), ex = g[0];
    const list = g.map((r) => "- " + (withExam ? "Exam code " + r.code + ", " : "") + "Subject \"" + r.subject + "\": exactly " + r.count + " questions, difficulty " + (DIFF[r.difficulty] || DIFF.medium) + (r.topic ? ", focus topic: " + r.topic : ", whole syllabus") + (withExam ? "  (for " + r.examTitle + ")" : "")).join("\n");
    const example = (withExam ? ex.code + "," : "") + "\"" + ex.subject + "\",What is the SI unit of force?,Joule,Newton,Watt,Pascal,B,Force is measured in newtons.";
    const text = [
      "You are an experienced Nigerian examiner writing " + style + " multiple-choice questions" + (level ? " for " + level : "") + ".",
      "",
      "WHAT TO WRITE (" + total + " questions in total)",
      list,
      notes ? "\nEXTRA INSTRUCTIONS\n" + notes.trim() : "",
      "",
      "OUTPUT FORMAT (follow exactly)",
      "1. Reply with ONE CSV only. No text before or after it, no code fences, no numbering column, no comments.",
      "2. The first line is this header, exactly: " + header,
      withExam ? "3. The Exam column holds the exam code shown above (for example " + ex.code + "). The Subject column holds the subject name exactly as written above." : "3. The Subject column holds the subject name exactly as written above, on every row.",
      "4. Exactly 4 options A, B, C, D. They must be different from each other, and exactly one is correct. Answer is a single capital letter: A, B, C or D. Spread the correct answers fairly evenly across A, B, C and D.",
      "5. Put double quotes around any field that contains a comma, a quote or a line break, and double any quote inside it. Use UTF-8.",
      "6. Plain text only. You may use only these tags for formatting: <u> <b> <i> <sub> <sup> <br>. Write chemical formulas and units with them (H<sub>2</sub>O, m/s<sup>2</sup>). Write fractions as 3/4, powers as x^2 and roots with the √ sign. No LaTeX, no markdown, no emojis.",
      "7. Explanation: one or two short sentences, with the key working for calculations. Never refer to an option by its letter in the explanation, and never use options such as \"All of the above\", \"None of the above\" or \"Both A and B\".",
      "8. For calculation questions, solve them step by step first, check the arithmetic again, and make sure the correct answer is one of the four options.",
      "9. Every question must be accurate, within the Nigerian JAMB/WAEC syllabus, and different from the others. Do not write questions that need a diagram or picture.",
      "10. Give the exact number of questions requested for each subject. If you run out of space, stop after a complete row; I will ask you to continue.",
      "",
      "EXAMPLE ROW",
      header,
      example,
    ].filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n");
    const label = mode === "each" ? g[0].subject + (withExam ? " (" + g[0].code + ")" : "") + " · " + total : "All subjects · " + total;
    return { label, text, total };
  });
}
export const continuePrompt = () => "Continue the same CSV from exactly where you stopped. Do not repeat the header row and do not repeat any question you already wrote. Keep the same columns and the same rules. Carry on until you have given the full number requested for each subject, then stop. CSV rows only, no other text.";

/* ---------- 5. one CSV for many exams ---------- */
export function stripFences(text) {
  return String(text || "").replace(/^﻿/, "").replace(/\r/g, "").split("\n").filter((l) => !/^\s*```/.test(l)).join("\n").replace(/^\s*csv\s*\n/i, "");
}
const asLetter = (raw, o) => {
  const r = String(raw || "").trim(); if (!r) return "";
  if (/^[a-d]$/i.test(r)) return r.toLowerCase();
  let m = /^\(?([a-d])[.):]\s/i.exec(r); if (m) return m[1].toLowerCase();
  if (/^[1-4]$/.test(r)) return L4[+r - 1];
  return L4.find((k) => o[k] && norm(o[k]) === norm(r)) || "";
};
// rows: arrays of cells (from parseCSV or an Excel sheet). Every row is kept; a bad one carries an `error` the admin can fix in the review.
export function parseMulti(rows, source = "") {
  const out = []; if (!rows || !rows.length) return out;
  const head = rows[0].map((x) => String(x == null ? "" : x).trim().toLowerCase());
  const at = (...n) => { for (const k of n) { const i = head.indexOf(k); if (i >= 0) return i; } return -1; };
  let ix = { x: at("exam", "exam code", "code"), s: at("subject"), q: at("question", "questions"), a: at("a"), b: at("b"), c: at("c"), d: at("d"), ans: at("answer", "ans", "correct"), e: at("explanation", "exp") }, body = rows;
  if (ix.q >= 0 && ix.a >= 0 && ix.d >= 0 && ix.ans >= 0) body = rows.slice(1);
  else { const w = rows[0].length >= 9 ? 1 : 0; ix = { x: w ? 0 : -1, s: w, q: w + 1, a: w + 2, b: w + 3, c: w + 4, d: w + 5, ans: w + 6, e: w + 7 }; }
  body.forEach((r, i) => {
    const v = (k) => (ix[k] >= 0 && r[ix[k]] != null ? String(r[ix[k]]).trim() : "");
    if (!r.some((x) => String(x == null ? "" : x).trim())) return;
    if (/^question$/i.test(v("q")) && /^answer$/i.test(v("ans"))) return;             // a repeated header from a "continue" reply
    const o = { a: v("a"), b: v("b"), c: v("c"), d: v("d") }, text = v("q"), correct = asLetter(v("ans"), o), miss = L4.filter((k) => !o[k]);
    const error = !text ? "No question text" : miss.length ? "Missing option " + miss.join(", ").toUpperCase() : !correct ? "Answer must be A, B, C or D" : "";
    out.push({ rowNo: i + 1 + (body === rows ? 0 : 1), source, exam: v("x"), subject: v("s"), text, options: o, correct, explanation: v("e"), error });
  });
  return out;
}
