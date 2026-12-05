import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { firebaseConfig, APP_NAME, API_URL } from "./firebase-config.js";

export const configured = !String(firebaseConfig.apiKey).startsWith("PASTE");
const app = initializeApp(configured ? firebaseConfig : { apiKey: "x", projectId: "x", appId: "x" });
export const auth = getAuth(app);
export const db = getFirestore(app);
export { APP_NAME, API_URL };

export const TRACKS = {
  science:    { label: "Science",    icon: "🔬", note: "Physics, Chemistry, Biology and more" },
  arts:       { label: "Arts",       icon: "📚", note: "Literature, Government, CRK/IRK and more" },
  commercial: { label: "Commercial", icon: "📈", note: "Economics, Accounting, Commerce and more" }
};

export function toast(msg, bad) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.className = "show" + (bad ? " bad" : "");
  clearTimeout(t._h); t._h = setTimeout(() => (t.className = ""), 3500);
}
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Asks the server to email a welcome message. Never blocks sign-up if it fails.
export async function sendWelcome(user) {
  try {
    const token = await user.getIdToken();
    await fetch(API_URL + "/api/welcome", { method: "POST", headers: { Authorization: "Bearer " + token } });
  } catch (e) { console.warn("welcome email skipped", e); }
}
