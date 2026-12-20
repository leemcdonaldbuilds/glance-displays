/* A map you can drag: move a display, let it snap, then change its resolution for this scene. */
GlanceAnim.scene('map', {
  duration: 6.5,
  label: 'On the map the pointer drags the side monitor from beside the main monitor to above it, where it snaps into line. Then the pointer opens Resolution and picks 1920 by 1080, and the display on the map gets smaller.',
  build: function (layer, A) {
    'use strict';
    var win = A.el(layer, 'div.ga-win.ga-full');
    A.el(win, 'div.ga-title', A.icon('logo', 13) + '<span>Glance</span>');
    A.el(win, 'div.ga-head', '<div class="ga-name">Everyday</div>');
    var map = A.el(win, 'div.ga-map-big');
    A.el(map, 'div.ga-hint', 'Drag displays to arrange them. They snap together like in Windows.');
    var main = A.monitor(map, 'blue', 1, 'Main monitor', '3840 × 2160 · 144 Hz');
    var side = A.monitor(map, 'green', 2, 'Side monitor', '2560 × 1440 · 75 Hz');
    A.show(main.main, 1);
    A.show(side.state, 0);
    side.el.classList.add('is-low');

    var panel = A.el(win, 'div.ga-side');
    var idle = A.el(panel, 'div.ga-side-pane',
      '<div class="ga-side-p">Scene name</div><div class="ga-field">Everyday</div>' +
      '<div class="ga-side-p"><br>Click a display on the map to change what it does in this scene.</div>' +
      '<div class="ga-side-h">Sound</div><div class="ga-row"><span>Play sound through</span></div>' +
      '<div class="ga-row"><span class="ga-select"><span>Speakers</span>' + A.icon('down', 11) + '</span></div>');
    var chosen = A.el(panel, 'div.ga-side-pane.ga-green',
      '<div class="ga-side-top"><span class="ga-sw"></span><div class="ga-field">Side monitor</div></div>' +
      '<div class="ga-side-state"><span class="ga-dot"></span>In use</div>' +
      '<div class="ga-side-h">In Everyday</div>' +
      '<div class="ga-row"><span>Use this display</span><span class="ga-toggle"></span></div>' +
      '<div class="ga-row"><span>Main display</span><span class="ga-toggle is-off"></span></div>' +
      '<div class="ga-row"><span>Resolution</span><span class="ga-select" data-res><span>Default</span>' + A.icon('down', 11) + '</span></div>' +
      '<div class="ga-row"><span>Refresh rate</span><span class="ga-select"><span>Default</span>' + A.icon('down', 11) + '</span></div>' +
      '<div class="ga-row"><span>Scale</span><span class="ga-select"><span>Default</span>' + A.icon('down', 11) + '</span></div>');
    var select = chosen.querySelector('[data-res]');
    var value = select.firstChild;
    var list = A.el(layer, 'div.ga-list', '<div class="ga-opt is-on">Default</div><div class="ga-opt">2560 × 1440</div><div class="ga-opt">1920 × 1080</div><div class="ga-opt">1280 × 720</div>');
    var under = A.at(select, 0, 1);
    list.style.left = under[0] + 'px';
    list.style.top = (under[1] + 3) + 'px';
    var options = Array.prototype.slice.call(list.children);
    var optionSpots = options.map(A.rect);

    var M = [186, 112, 230, 130];
    var S0 = [32, 156, 154, 86];    /* beside the main monitor */
    var LOOSE = [204, 12, 154, 86]; /* where the pointer lets go */
    var S1 = [186, 26, 154, 86];    /* snapped: on top of it, left edges in line */
    var S2 = [186, 47, 115, 65];    /* at 1920 by 1080 */
    var origin = A.at(map, 0, 0);
    var grab = [origin[0] + S0[0] + 90, origin[1] + S0[1] + 50];
    var drop = [grab[0] + LOOSE[0] - S0[0], grab[1] + LOOSE[1] - S0[1]];
    var sel = A.at(select, 0.5, 0.5);
    var opt = A.at(options[2], 0.45, 0.5);
    var cur = A.cursor(layer, {
      keys: [[0, 330, 390], [0.35, 330, 390], [0.95, grab[0], grab[1]], [1.15, grab[0], grab[1]], [2.2, drop[0], drop[1]], [2.6, drop[0], drop[1]],
        [3.2, sel[0], sel[1]], [3.7, sel[0], sel[1]], [4.1, opt[0], opt[1]], [4.6, opt[0], opt[1]], [5.3, opt[0] - 50, opt[1] + 90]],
      clicks: [1.05, 3.4, 4.35],
      holds: [[1.05, 2.3]]
    });

    return function (t) {
      var p = cur(t);
      var r;
      if (t < 1.05) r = S0;
      else if (t < 2.3) r = [S0[0] + p.x - grab[0], S0[1] + p.y - grab[1], S0[2], S0[3]];
      else if (t < 4.45) r = A.mix(LOOSE, S1, A.out(A.seg(t, 2.3, 2.5)));
      else r = A.mix(S1, S2, A.io(A.seg(t, 4.45, 4.95)));
      main.place(M, 1);
      side.place(r, 1);
      A.cls(side.el, 'is-held', t >= 1.05 && t < 2.3);
      A.show(side.sel, t >= 1.05 ? 1 : 0);
      A.text(side.res, t < 4.45 ? '2560 × 1440 · 75 Hz' : '1920 × 1080 · 75 Hz');

      var picked = A.seg(t, 1.05, 1.3);
      A.show(idle, 1 - A.seg(picked, 0, 0.5));
      A.show(chosen, A.seg(picked, 0.5, 1));

      var open = A.out(A.seg(t, 3.45, 3.6)) * (1 - A.seg(t, 4.42, 4.52));
      A.show(list, open);
      list.style.transform = 'translateY(' + ((1 - open) * -6).toFixed(2) + 'px)';
      A.cls(select, 'is-hot', t > 3.1 && t < 3.45);
      A.cls(select, 'is-lit', t >= 3.45 && t < 5.6);
      A.text(value, t < 4.4 ? 'Default' : '1920 × 1080');
      options.forEach(function (o, i) {
        var s = optionSpots[i];
        A.cls(o, 'is-hot', open > 0.6 && p.x >= s[0] && p.x <= s[2] && p.y >= s[1] && p.y <= s[3]);
      });
    };
  }
});
