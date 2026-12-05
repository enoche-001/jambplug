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
  apply();
})();
