/* Foul-language check used before any chat message is sent (class chat and direct messages).
   It catches the plain word, repeated letters (fuuuck), number/symbol swaps (f*ck, sh1t), accents and spaced-out letters (f u c k).
   It matches whole words for short words so normal words are not blocked. Add or remove words in the two lists below. */
const STRONG = ["fuck", "bitch", "asshole", "motherfucker", "bullshit", "nigga", "nigger", "whore", "pussy", "dickhead", "shithead", "cocksucker", "wanker", "ashawo", "olosho", "oloshi"];
const BOUND = ["shit", "shits", "shitty", "dick", "cunt", "slut", "bastard", "cock", "prick", "twat", "fuk", "fck", "stfu"];
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i", "+": "t", "*": "u" };
const collapse = (s) => s.replace(/(.)\1+/g, "$1");
const S = STRONG.map(collapse), B = new Set(BOUND.map(collapse));
export function foul(text) {
  let t = String(text || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[01345 7@$!+*]/g, (c) => (c === " " ? " " : LEET[c] || c));
  const words = t.split(/[^a-z]+/).filter(Boolean).map(collapse);
  if (words.some((w) => B.has(w) || S.some((b) => w.includes(b)))) return true;
  const squashed = collapse(t.replace(/[^a-z]/g, ""));          // "f u c k", "f.u.c.k"
  return S.some((b) => squashed.includes(b));
}
