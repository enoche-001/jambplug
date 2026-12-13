/* Draws a clean PrepHub result card (1080x1350, the app's own colours) and shares it with a short message:
   the phone's share sheet when it can send images (WhatsApp status, chats), otherwise it saves the picture and copies the text. No libraries. */
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
function lines(c, text, max) { const out = []; let cur = ""; String(text).split(/\s+/).forEach((w) => { const t = cur ? cur + " " + w : w; if (c.measureText(t).width > max && cur) { out.push(cur); cur = w; } else cur = t; }); if (cur) out.push(cur); return out; }
const fit = (c, text, weight, size, max, F) => { let s = size; c.font = `${weight} ${s}px ${F}`; while (c.measureText(text).width > max && s > 18) { s -= 2; c.font = `${weight} ${s}px ${F}`; } };
const dur = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}h ${String(m).padStart(2, "0")}m` : m ? `${m}m ${String(r).padStart(2, "0")}s` : `${r}s`; };
const day = (d) => (d instanceof Date ? d : new Date()).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const verdict = (p) => (p >= 80 ? ["Excellent", "#12805c"] : p >= 65 ? ["Great job", "#12805c"] : p >= 50 ? ["Good effort", "#2f6bed"] : p >= 40 ? ["Keep pushing", "#9a6208"] : ["Needs more practice", "#d13a47"]);

export async function drawCard(d) {
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d");
  const F = "'DM Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif", BLUE = "#2f6bed", TXT = "#0f1b33", MUT = "#58698a", BD = "#e1e9f7";
  const logo = await loadImg("icon-192.png");
  c.fillStyle = "#f0f5fe"; c.fillRect(0, 0, W, H);
  // brand band
  const g = c.createLinearGradient(0, 0, W, 300); g.addColorStop(0, "#2f6bed"); g.addColorStop(1, "#2459d4"); c.fillStyle = g; c.fillRect(0, 0, W, 300);
  c.fillStyle = "rgba(255,255,255,.08)"; c.beginPath(); c.arc(W - 90, 40, 220, 0, 7); c.fill();
  if (logo) { c.save(); rr(c, 60, 46, 84, 84, 22); c.clip(); c.drawImage(logo, 60, 46, 84, 84); c.restore(); }
  c.textAlign = "left"; c.fillStyle = "#fff"; c.font = `800 50px ${F}`; c.fillText("PrepHub", 166, 92); c.fillStyle = "rgba(255,255,255,.82)"; c.font = `600 28px ${F}`; c.fillText("Exam result", 166, 126);
  // card
  const T = 170; c.save(); c.shadowColor = "rgba(30,60,130,.18)"; c.shadowBlur = 40; c.shadowOffsetY = 14; c.fillStyle = "#fff"; rr(c, 60, T, W - 120, 1060, 48); c.fill(); c.restore();
  c.strokeStyle = BD; c.lineWidth = 2; rr(c, 60, T, W - 120, 1060, 48); c.stroke();
  c.textAlign = "center";
  // who
  const uname = d.username ? "@" + d.username : d.name || "Student", ini = (d.name || d.username || "S").trim().slice(0, 1).toUpperCase();
  c.fillStyle = "#eaf1ff"; c.beginPath(); c.arc(W / 2, 235, 46, 0, 7); c.fill(); c.fillStyle = BLUE; c.font = `800 46px ${F}`; c.fillText(ini, W / 2, 252);
  c.fillStyle = TXT; fit(c, uname, 800, 46, 820, F); c.fillText(uname, W / 2, 335);
  if (d.name && d.username) { c.fillStyle = MUT; fit(c, d.name, 500, 30, 820, F); c.fillText(d.name, W / 2, 378); }
  // score ring
  const [vt, vc] = verdict(d.pct), cx = W / 2, cy = 550, R = 125, p = Math.max(0, Math.min(100, d.pct)) / 100;
  c.lineWidth = 28; c.lineCap = "round"; c.strokeStyle = "#eaf1ff"; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
  if (p > 0) { c.strokeStyle = vc; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); c.stroke(); }
  c.fillStyle = TXT; c.font = `800 84px ${F}`; c.fillText(d.pct + "%", cx, cy + 30);
  c.fillStyle = vc; c.font = `800 38px ${F}`; c.fillText(vt, cx, 742);
  // exam
  c.fillStyle = TXT; c.font = `800 44px ${F}`; const all = lines(c, d.title || "Exam", 820), t = all.slice(0, 2);
  t.forEach((l, i) => c.fillText(l + (i === 1 && all.length > 2 ? "…" : ""), cx, 800 + i * 54));
  const sub = [d.subject && d.subject !== d.title ? d.subject : "", d.count ? d.count + " questions" : ""].filter(Boolean).join("  ·  ");
  if (sub) { c.fillStyle = MUT; fit(c, sub, 600, 30, 820, F); c.fillText(sub, cx, 800 + t.length * 54 + 4); }
  // detail tiles
  const tiles = [["Marks", `${d.score}/${d.total}`], ["Correct", `${d.correct}/${d.count}`], ["Time", dur(d.seconds)], ["Date", day(d.date)]];
  const extra = [d.rank ? ["Rank", d.rank.replace(/^Rank\s*/i, "")] : null, d.streak ? ["Streak", d.streak + (d.streak === 1 ? " day" : " days")] : null, d.level ? ["Level", String(d.level)] : null, d.duration ? ["Duration", d.duration + " min"] : null].filter(Boolean);
  while (tiles.length < 6 && extra.length) tiles.push(extra.shift());
  const tw = 276, th = 112, gap = 22, x0 = 100, y0 = 950;
  tiles.slice(0, 6).forEach((it, i) => { const r = Math.floor(i / 3), n = Math.min(3, tiles.length - r * 3), start = (W - (n * tw + (n - 1) * gap)) / 2, x = start + (i % 3) * (tw + gap), y = y0 + r * (th + gap);
    c.fillStyle = "#f5f8fe"; rr(c, x, y, tw, th, 24); c.fill(); c.strokeStyle = BD; c.lineWidth = 2; c.stroke();
    c.fillStyle = MUT; c.font = `600 24px ${F}`; c.fillText(it[0], x + tw / 2, y + 40); c.fillStyle = TXT; fit(c, it[1], 800, 38, tw - 36, F); c.fillText(it[1], x + tw / 2, y + 86); });
  // invite
  c.fillStyle = TXT; c.font = `800 54px ${F}`; c.fillText("Can you beat me?", W / 2, 1290);
  c.fillStyle = BLUE; c.font = `700 34px ${F}`; c.fillText((d.url || "").replace(/^https?:\/\//, "").replace(/\/$/, ""), W / 2, 1332);
  return cv;
}

// Short message people actually want to tap.
const short = (s, n) => { s = String(s || "").trim(); return s.length > n ? s.slice(0, n - 1).trim() + "…" : s; };
export function shareText(d) {
  const t = short(d.title, 38), who = d.username ? "@" + d.username : "";
  const a = d.pct >= 70 ? `🔥 I just scored ${d.pct}% in ${t} on PrepHub.\nThink you can beat me? 👇`
    : d.pct >= 50 ? `📚 I got ${d.pct}% in ${t} on PrepHub.\nBeat that if you can 😏👇`
    : `😅 ${t} on PrepHub humbled me (${d.pct}%).\nTry it and see if you can do better 👇`;
  return `${a}\n${d.url}${who ? "\n— " + who : ""}`;
}
export async function shareResult(d) {
  const cv = await drawCard(d), blob = await new Promise((r) => cv.toBlob(r, "image/png")), text = shareText(d), file = new File([blob], "my-prephub-score.png", { type: "image/png" });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, title: "My PrepHub score" }); return "shared"; } } catch (e) { if (e && e.name === "AbortError") return "cancel"; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "my-prephub-score.png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  try { await navigator.clipboard.writeText(text); } catch (e) {} return "saved";
}
