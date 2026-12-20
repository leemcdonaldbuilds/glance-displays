/* Runs in <head>, before the page paints, so the right colours show from the first frame.
   Order: ?theme=light|dark in the address (for screenshots, not remembered), then the
   choice saved by the toggle, then the system setting (no attribute at all). */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  var theme = null;
  try {
    var q = new URLSearchParams(location.search).get('theme');
    if (q === 'light' || q === 'dark') theme = q;
    else {
      var saved = localStorage.getItem('glance-theme');
      if (saved === 'light' || saved === 'dark') theme = saved;
    }
  } catch (e) { /* file:// with storage blocked: follow the system */ }
  if (theme) root.setAttribute('data-theme', theme);
})();
