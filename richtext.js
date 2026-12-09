/* richtext.js: pure helpers with no Firebase or DOM, so app.js, admin.js, exam.html and the tests all share them.
   1. rich(): question text -> safe HTML (only <u> <b> <i> <sub> <sup> <br> survive; Arabic runs get RTL spans)
   2. dirOf()/dirAttr(): per-block reading direction (Arabic questions and options flip to RTL)
   3. decodeText()/parseCSV(): UTF-8 safe CSV reading (BOM, UTF-16, Windows-1252 fallback, quoted newlines)
   4. norm(): Unicode-aware key for duplicate and answer matching (keeps Yoruba/Hausa/Arabic letters and ₂ ⁻¹ digits)
   5. subjKey()/canonSubject(): maps names like "Use of English" or "Islamic Studies" to the subject lists */

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ESC[c]);

const AR = "\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF";
const AR_RUN = new RegExp(`[${AR}]+(?:[\\s\\u200c\\u200d\\u060c\\u061b\\u061f]*[${AR}]+)*`, "g");
const AR_TEST = new RegExp(`[${AR}]`);
const TAG_RE = /<\s*(\/?)\s*(u|b|i|em|strong|sub|sup|br)\s*(\/?)\s*>/gi;
const TAG_NAME = { u: "u", b: "b", i: "i", em: "i", strong: "b", sub: "sub", sup: "sup" };

/** Safe HTML for question text, options and explanations. Everything is escaped first; only the six allowed tags are
 *  turned back into real tags, and they are always balanced so an unclosed <u> can never leak onto the next question. */
export function rich(input, opts = {}) {
  const src = String(input ?? ""), stack = [], math = !!(opts && opts.math); let out = "", last = 0, m;
  const text = (t) => { out += (math ? mathify(escHtml(t)) : escHtml(t)).replace(AR_RUN, (r) => `<span class="ar" dir="rtl" lang="ar">${r}</span>`); };
  TAG_RE.lastIndex = 0;
  while ((m = TAG_RE.exec(src))) {
    text(src.slice(last, m.index)); last = TAG_RE.lastIndex;
    const closing = m[1] === "/", name = m[2].toLowerCase();
    if (name === "br") { if (!closing) out += "<br>"; continue; }
    const tag = TAG_NAME[name];
    if (!closing) { stack.push(tag); out += `<${tag}>`; continue; }
    const at = stack.lastIndexOf(tag); if (at < 0) continue;              // stray closing tag: ignore it
    const above = stack.splice(at);                                         // close everything opened after it, then reopen
    out += above.slice().reverse().map((t) => `</${t}>`).join("") + above.slice(1).map((t) => `<${t}>`).join(""); stack.push(...above.slice(1));
  }
  text(src.slice(last));
  return out + stack.slice().reverse().map((t) => `</${t}>`).join("");
}


/* ---------- maths and science layout ----------
   Used for Mathematics, Physics and Chemistry. Works on text that is already escaped and has no tags, and only
   produces self-contained spans, so the output stays balanced. Plain-text fractions, carets and roots get a real layout. */
const SUP = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁺": "+", "⁻": "−", "⁼": "=", "⁽": "(", "⁾": ")", "ⁿ": "n", "ⁱ": "i" };
const SUB = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9", "₊": "+", "₋": "−", "₌": "=", "₍": "(", "₎": ")", "ₓ": "x", "ₐ": "a", "ₑ": "e", "ₒ": "o", "ₙ": "n" };
export const isMathSubject = (name) => /math|physic|chem/i.test(String(name || ""));
const OP = "(\\d+(?:\\.\\d+)?|\\([^()]*\\)|[a-z])";
const FRAC_RE = new RegExp(`(?<![\\w.\\/&;])${OP}\\s?\\/\\s?${OP}(?![\\w\\/]|\\.\\d)`, "gi");
const strip = (x) => (/^\([^()]*\)$/.test(x) ? x.slice(1, -1) : x);
export function mathify(h) {
  let s = h;
  // 1. Unicode super/subscripts -> real <sup>/<sub> (one size and baseline in every font)
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]+/g, (r) => "<sup>" + [...r].map((c) => SUP[c]).join("") + "</sup>");
  s = s.replace(/[₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₓₐₑₒₙ]+/g, (r) => "<sub>" + [...r].map((c) => SUB[c]).join("") + "</sub>");
  // 2. a/b and (a+b)/(c) -> stacked fraction. At least one side must be a number or a bracket, so m/s and km/h are left alone.
  s = s.replace(FRAC_RE, (m, a, b) => (/^[a-z]$/i.test(a) && /^[a-z]$/i.test(b) ? m : `<span class="frac"><span>${strip(a)}</span><span>${strip(b)}</span></span>`));
  // 3. x^2, x^(-2/3), 3^(2x+1) -> superscript
  s = s.replace(/\^(\([^()]*\)|[-−]?[0-9a-z.]+)/gi, (m, e) => "<sup>" + strip(e).replace(/^-/, "−") + "</sup>");
  // 4. √(…), √5, ∛(…) -> root sign with a bar over what it covers
  s = s.replace(/([√∛])(\([^()]*\)|\d+(?:\.\d+)?|[a-z])/gi, (m, r, x) => `<span class="rad">${r}<span class="vin">${strip(x)}</span></span>`);
  // 5. real minus signs: "a - b", "(-3)", "= -2"
  s = s.replace(/(^|[\s(=])-(?=[\d(√a-z])/gi, "$1−").replace(/(\S)\s-\s(\S)/g, "$1 − $2");
  return s;
}

/** Plain text of a rich string (tags removed): for search, counting, direction. */
export const plain = (s) => String(s ?? "").replace(TAG_RE, (x, c, n) => (n.toLowerCase() === "br" ? " " : ""));

/** "rtl" when the first letter of the text is Arabic, otherwise "ltr". Digits, symbols and sub/superscripts are skipped. */
export function dirOf(s) { const m = /\p{L}/u.exec(plain(s)); return m && AR_TEST.test(m[0]) ? "rtl" : "ltr"; }
export const dirAttr = (s) => (dirOf(s) === "rtl" ? ' dir="rtl" lang="ar"' : ' dir="ltr"');

/** Duplicate / answer-matching key. Keeps letters, combining marks and digits from every script (the old a-z0-9 key
 *  erased Arabic, Yoruba tone marks and subscripts, so different questions looked identical). */
export const norm = (s) => plain(s).normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

/* ---------- CSV ---------- */
/** Bytes -> text. UTF-8 first (with or without BOM), UTF-16 if it has a BOM, Windows-1252 only if the bytes are not valid UTF-8. */
export function decodeText(buf) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (u[0] === 0xff && u[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(u.subarray(2)), encoding: "utf-16le" };
  if (u[0] === 0xfe && u[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(u.subarray(2)), encoding: "utf-16be" };
  try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(u).replace(/^\uFEFF/, ""), encoding: "utf-8" }; }
  catch (e) { return { text: new TextDecoder("windows-1252").decode(u), encoding: "windows-1252" }; }
}

/** RFC 4180 parser: quoted fields, "" escapes, commas and line breaks inside quotes, CRLF/LF/CR. Detects ; and tab files too. */
export function parseCSV(text) {
  const t = String(text ?? "").replace(/^\uFEFF/, ""), head = t.split(/\r\n|\n|\r/, 1)[0], n = (c) => head.split(c).length - 1;
  const d = n(";") > n(",") && n(";") >= n("\t") ? ";" : n("\t") > n(",") ? "\t" : ",";
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"' && f === "") q = true;
    else if (c === d) { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(f); f = ""; rows.push(row); row = []; }
    else f += c; }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim()));
}

/* ---------- subjects ---------- */
// Different spellings of one subject share one key. Keys are lower-case, accent-free letters.
const ALIAS = {
  "use of english": "english language", "english": "english language", "english studies": "english language", "english lang": "english language",
  "islamic studies": "irk", "islamic religious knowledge": "irk", "islamic religious studies": "irk", "islamic knowledge": "irk", "irs": "irk",
  "christian religious knowledge": "crk", "christian religious studies": "crk", "christian studies": "crk", "crs": "crk",
  "literature": "literature in english", "lit in english": "literature in english", "english literature": "literature in english",
  "agric": "agricultural science", "agric science": "agricultural science", "agriculture": "agricultural science",
  "math": "mathematics", "maths": "mathematics", "general mathematics": "mathematics",
  "fine arts": "fine art", "visual art": "fine art", "visual arts": "fine art",
  "yoruba language": "yoruba", "hausa language": "hausa", "igbo language": "igbo", "arabic language": "arabic", "french language": "french",
  "music studies": "music", "government studies": "government", "econs": "economics", "commerce studies": "commerce",
};
export const subjKey = (s) => { const k = String(s ?? "").normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); return ALIAS[k] || k; };
export const sameSubject = (a, b) => !!subjKey(a) && subjKey(a) === subjKey(b);
/** The entry of `list` that `name` means (exact, alias, then a loose contains-match), or "" when none fits. */
export function canonSubject(name, list) {
  const l = list || [], k = subjKey(name); if (!k) return "";
  return l.find((s) => String(s).trim().toLowerCase() === String(name).trim().toLowerCase()) || l.find((s) => subjKey(s) === k)
    || l.find((s) => { const x = subjKey(s); return x.length > 3 && k.length > 3 && (x.includes(k) || k.includes(x)); }) || "";
}
