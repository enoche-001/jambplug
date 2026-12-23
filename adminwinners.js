/* Helpers for the winners side of the admin panel (used by Admin > Hall of Fame).
   The Hall of Fame itself is written ONLY when the admin verifies a closed competition (adminhall.js); an announcement never adds or moves anyone.
   This file holds the student picker for a special award, the text of the winner announcement, and the ready-made PrepHub chat for a winner. */
import { esc, ic, avatar, hit } from "./app.js";

const $ = (i) => document.getElementById(i);
const empty = (t) => `<p class="empty">${t}</p>`;
const first = (u) => String(u.name || u.username || "there").trim().split(/\s+/)[0];
export const listNames = (ws) => { const n = ws.map((w) => w.name || "@" + w.username); return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n[n.length - 1]; };

// The student picker used for a Special award (Admin > Hall of Fame).
export const winnerFormHTML = () => `<div id="wbox" class="hide">
    <input id="wcomp" placeholder="Competition name" maxlength="80"><input id="wprize" placeholder="Prize, e.g. ₦2,000 cash" maxlength="60">
    <label class="l">Winners (tag one or more)</label><div class="drop" id="wsel"></div>
    <input id="wq" type="search" placeholder="Search students by name, username or class" autocomplete="off"><div class="ofres" id="wres"></div></div>`;

// Wires the picker. Returns { get() } with the chosen values, or null when the winner part is not on the page.
export function wireWinnerForm(users) {
  if (!$("wbox")) return null; let sel = [], q = "";
  const paintSel = () => { $("wsel").innerHTML = sel.length ? sel.map((u, i) => `<span class="fchip"><span>${esc(u.name || "@" + u.username)}</span><button type="button" data-i="${i}" aria-label="Remove">${ic("x")}</button></span>`).join("") : '<small style="color:var(--muted)">No winner tagged yet</small>';
    $("wsel").querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { sel.splice(+b.dataset.i, 1); paintSel(); paintRes(); })); };
  const paintRes = () => { const t = q.trim(); if (!t) { $("wres").innerHTML = ""; return; }
    const l = users.filter((u) => !sel.some((x) => x.id === u.id) && hit(t, u.name, u.username, u.className, u.email)).slice(0, 20);
    $("wres").innerHTML = l.length ? l.map((u) => `<button type="button" class="sprow" data-p="${esc(u.id)}">${avatar(u.photoURL, u.name || u.username)}<span class="grow"><b>${esc(u.name || "@" + u.username)}</b><small>${u.username ? "@" + esc(u.username) + " · " : ""}${esc(u.className || "No class")}</small></span></button>`).join("") : empty("No student found.");
    $("wres").querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { sel.push(users.find((u) => u.id === b.dataset.p)); q = ""; $("wq").value = ""; paintSel(); paintRes(); })); };
  $("wq").oninput = () => { q = $("wq").value; paintRes(); }; paintSel();
  return { get: () => ({ comp: $("wcomp").value.trim(), prize: $("wprize").value.trim(), winners: sel.map((u) => ({ uid: u.id, name: u.name || "", username: u.username || "", photoURL: u.photoURL || "", className: u.className || "" })) }) };
}

// The announcement text. winners[] = { name, username, prize }. It says the winners get a chat from the official PrepHub account (nothing else).
export function winnerBody({ comp, winners }, note) {
  const many = winners.length > 1, prizes = winners.filter((w) => w.prize), nth = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10]);
  const same = prizes.length && prizes.every((w) => w.prize === prizes[0].prize);
  let t = `Congratulations to ${listNames(winners)}, ${many ? "winners" : "the winner"} of ${comp}!`;
  if (prizes.length && (!many || same)) t += ` Prize: ${prizes[0].prize}${many && prizes.length === winners.length ? " each" : ""}.`;
  else if (prizes.length) t += "\n" + winners.map((w, i) => `${nth(i + 1)} place: ${w.name || "@" + w.username}${w.prize ? " (" + w.prize + ")" : ""}`).join("\n") + "\n";
  const sp = () => (t.endsWith("\n") ? "" : " ");
  if (prizes.length) t += `${sp()}${many ? "The winners" : "The winner"} will receive a chat from the official PrepHub account about the prize.`;
  t += `${sp()}${many ? "The winners have" : "The winner has"} been added to the Hall of Fame.`;
  return t + (note ? "\n\n" + note : "");
}
// Ready-made chat message the admin can edit before sending as PrepHub. a = { comp, prize }.
export const winnerTemplate = (w, a) => `Congratulations ${first(w)}! You won ${a.comp || "the PrepHub competition"} and you've been added to the PrepHub Hall of Fame.${a.prize ? " Your prize: " + a.prize + ". Please reply with your account number (if your prize is cash) or your phone number (if your prize is airtime)." : ""}`;
