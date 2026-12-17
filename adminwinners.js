/* Admin side of WINNER ANNOUNCEMENTS.
   An announcement with type "winner" carries: comp (competition name), prize, winners[] ({ uid, name, username, photoURL, className }).
   Posting one also writes hallWinners/{annId}_{uid} for each winner, which is how they enter the Hall of Fame. */
import { esc, ic, avatar, hit } from "./app.js";

const $ = (i) => document.getElementById(i);
const empty = (t) => `<p class="empty">${t}</p>`;
const first = (u) => String(u.name || u.username || "there").trim().split(/\s+/)[0];
export const listNames = (ws) => { const n = ws.map((w) => w.name || "@" + w.username); return n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n[n.length - 1]; };

// Extra fields shown in the announcement form when "Winner announcement" is picked.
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

// The announcement text. It says the winner gets a chat from the official PrepHub account (nothing else).
export function winnerBody({ comp, prize, winners }, note) {
  const many = winners.length > 1;
  return `Congratulations to ${listNames(winners)}, ${many ? "winners" : "the winner"} of ${comp}! Prize: ${prize}. ${many ? "The winners" : "The winner"} will receive a chat from the official PrepHub account about the prize. ${many ? "The winners have" : "The winner has"} been added to the Hall of Fame.` + (note ? "\n\n" + note : "");
}
// Ready-made chat message the admin can edit before sending as PrepHub.
export const winnerTemplate = (w, a) => `Congratulations ${first(w)}! You won ${a.comp || "the PrepHub competition"} and you've been added to the PrepHub Hall of Fame. Your prize: ${a.prize || "a prize"}. Please reply with your account number (if your prize is cash) or your phone number (if your prize is airtime).`;

// Winner part of a posted announcement in the admin list (one "Message as PrepHub" button per winner).
export const winnerListHTML = (a) => `<div class="wl"><div class="row" style="gap:6px;flex-wrap:wrap;margin:4px 0"><span class="tag">${ic("trophy")} Winner</span>${a.comp ? `<span class="tag gray">${esc(a.comp)}</span>` : ""}${a.prize ? `<span class="tag gray">${esc(a.prize)}</span>` : ""}</div>
  ${(a.winners || []).map((w) => `<div class="wl-r">${avatar(w.photoURL, w.name || w.username)}<span class="grow"><b>${esc(w.name || "@" + w.username)}</b>${a.messaged && a.messaged[w.uid] ? '<small style="color:var(--ok)">Messaged as PrepHub</small>' : '<small>Not messaged yet</small>'}</span><button class="btn sm" data-wm="${esc(a.id)}|${esc(w.uid)}">${ic("chat")}${a.messaged && a.messaged[w.uid] ? "Again" : "Message"}</button></div>`).join("")}</div>`;
