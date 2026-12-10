/* Draws a score card (1080x1350 image) and shares it: the phone's share sheet when it can send images (WhatsApp status, chats),
   otherwise it saves the picture and copies the text. No libraries. */
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
function lines(c, text, max) { const out = []; let cur = ""; String(text).split(/\s+/).forEach((w) => { const t = cur ? cur + " " + w : w; if (c.measureText(t).width > max && cur) { out.push(cur); cur = w; } else cur = t; }); if (cur) out.push(cur); return out; }
export function drawCard(d) {
  const W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), F = "'DM Sans',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#2f6bed"); g.addColorStop(1, "#7b4fe0"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = "rgba(255,255,255,.09)"; c.beginPath(); c.arc(W - 120, 160, 330, 0, 7); c.fill(); c.beginPath(); c.arc(60, H - 80, 280, 0, 7); c.fill();
  c.textAlign = "center"; c.fillStyle = "#fff"; c.font = `800 60px ${F}`; c.fillText("JambPlug", W / 2, 130);
  c.fillStyle = "rgba(255,255,255,.16)"; rr(c, 90, 200, W - 180, 820, 56); c.fill(); c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 3; c.stroke();
  c.fillStyle = "rgba(255,255,255,.85)"; c.font = `600 44px ${F}`; c.fillText(d.name ? d.name + " scored" : "I scored", W / 2, 290);
  c.fillStyle = "#fff"; c.font = `800 330px ${F}`; c.fillText(d.pct + "%", W / 2, 610);
  c.font = `700 52px ${F}`; c.fillText(`${d.score}/${d.total} marks · ${d.correct} of ${d.count} right`, W / 2, 700);
  c.font = `700 50px ${F}`; const t = lines(c, d.title, 780).slice(0, 2); t.forEach((l, i) => c.fillText(l + (i === 1 && lines(c, d.title, 780).length > 2 ? "…" : ""), W / 2, 800 + i * 62));
  const chips = [d.streak ? d.streak + " day streak" : "", d.level ? "Level " + d.level : "", d.rank || ""].filter(Boolean); c.font = `700 36px ${F}`;
  const ws = chips.map((s) => c.measureText(s).width + 56), tot = ws.reduce((a, b) => a + b, 0) + (chips.length - 1) * 16; let x = (W - tot) / 2, y = 925;
  chips.forEach((s, i) => { c.fillStyle = "rgba(255,255,255,.22)"; rr(c, x, y - 44, ws[i], 70, 35); c.fill(); c.fillStyle = "#fff"; c.textAlign = "left"; c.fillText(s, x + 28, y + 4); x += ws[i] + 16; }); c.textAlign = "center";
  c.fillStyle = "#fff"; c.font = `800 64px ${F}`; c.fillText("Can you beat me?", W / 2, 1140);
  c.fillStyle = "rgba(255,255,255,.88)"; c.font = `600 40px ${F}`; c.fillText((d.url || "").replace(/^https?:\/\//, "").replace(/\/$/, ""), W / 2, 1210);
  return cv;
}
export async function shareResult(d) {
  const cv = drawCard(d), blob = await new Promise((r) => cv.toBlob(r, "image/png")), text = `I scored ${d.pct}% on "${d.title}" on JambPlug. Can you beat me? ${d.url}`, file = new File([blob], "my-jambplug-score.png", { type: "image/png" });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, title: "My JambPlug score" }); return "shared"; } } catch (e) { if (e && e.name === "AbortError") return "cancel"; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "my-jambplug-score.png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  try { await navigator.clipboard.writeText(text); } catch (e) {} return "saved";
}
