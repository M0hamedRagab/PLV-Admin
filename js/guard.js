/* Clickjacking guard (security K1). GitHub Pages cannot send X-Frame-Options, and frame-ancestors does not work in a
 * <meta> CSP, so the page hides itself unless it is the top window. styles.css keeps <html> hidden until this runs. */
(function () {
  var top = false;
  try { top = window.top === window.self; } catch (e) { top = false; }
  if (top) document.documentElement.setAttribute('data-top', '');
  else document.documentElement.hidden = true;
})();
