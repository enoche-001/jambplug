/* JambPlug theme: light / dark / system. Load as a plain script in <head> so there is no flash. */
(function () {
  var K = "jp_theme", root = document.documentElement, mq = window.matchMedia && matchMedia("(prefers-color-scheme: dark)");
  function get() { try { return localStorage.getItem(K) || "system"; } catch (e) { return "system"; } }
  function eff(m) { return m === "system" ? (mq && mq.matches ? "dark" : "light") : m; }
  function apply() {
    var t = eff(get()); root.setAttribute("data-theme", t);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", t === "dark" ? "#0b1120" : "#f0f5fe");
    document.dispatchEvent(new CustomEvent("jp-theme", { detail: { mode: get(), theme: t } }));
  }
  function set(m) { try { localStorage.setItem(K, m); } catch (e) {} apply(); }
  if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (get() === "system") apply(); });
  window.JPTheme = { get: get, set: set, eff: function () { return eff(get()); }, toggle: function () { set(eff(get()) === "dark" ? "light" : "dark"); } };
  try { if ((window.matchMedia && matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone) root.classList.add("app"); } catch (e) {}
  // Low-data mode: turned on by the student (Settings) or automatically when the phone says Data Saver is on or the connection is 2G.
  var LK = "jp_low";
  function lowOn() { try { var v = localStorage.getItem(LK); if (v === "1") return true; if (v === "0") return false; var c = navigator.connection; return !!(c && (c.saveData || /2g$/.test(c.effectiveType || ""))); } catch (e) { return false; } }
  function lowAuto() { try { return localStorage.getItem(LK) === null && lowOn(); } catch (e) { return false; } }
  if (lowOn()) root.classList.add("low");
  window.JPLow = { on: lowOn, auto: lowAuto, set: function (v) { try { localStorage.setItem(LK, v ? "1" : "0"); } catch (e) {} root.classList.toggle("low", !!v); } };
  apply();
})();
