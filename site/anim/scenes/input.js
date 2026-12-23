/* Monitor inputs: Main monitor, Send to Work laptop, from the tray menu. */
GlanceAnim.scene('input', {
  duration: 6,
  label: 'The tray menu is open. Main monitor has a button, Send to Work laptop, and the pointer clicks it. On the map the main monitor is marked as away and its badge changes from This PC to Work laptop.',
  build: function (layer, A) {
    'use strict';
    var d = A.desktop(layer, { menu: true });
    var main = d.win.desk.main, side = d.win.desk.side;
    var badge = A.el(main.txt, 'div.ga-badge', 'This PC');
    var spots = d.menu.rows.map(A.rect);
    var icon = A.at(d.trayIcon, 0.45, 0.45);
    var send = A.at(d.menu.items.sendMain, 0.55, 0.6);
    var cur = A.cursor(layer, {
      keys: [[0, icon[0], icon[1]], [0.5, icon[0], icon[1]], [1.3, send[0], send[1]], [2.0, send[0], send[1]], [2.9, send[0] + 30, send[1] + 44]],
      clicks: [1.55]
    });
    return function (t) {
      var open = 1 - A.seg(t, 1.68, 1.86);
      d.menu.open(open);
      d.win.scene(0, 0);
      var k = A.io(A.seg(t, 1.95, 2.6));
      A.show(main.face, 1 - k);
      A.show(main.away, k);
      A.show(main.main, 1 - k);
      A.show(side.main, k);
      A.show(main.res, 1 - k);
      A.show(main.state, Math.abs(2 * k - 1));
      A.text(main.stateText, k < 0.5 ? 'In use' : 'Showing Work laptop');
      A.cls(main.state.firstChild, 'is-off', k >= 0.5);
      /* the badge turns over like a card */
      var flip = A.seg(t, 2.05, 2.55);
      A.text(badge, flip < 0.5 ? 'This PC' : 'Work laptop');
      A.cls(badge, 'is-away', flip >= 0.5);
      badge.style.transform = 'scaleY(' + Math.max(0.02, Math.abs(Math.cos(flip * Math.PI))).toFixed(3) + ')';
      var p = cur(t);
      A.cls(d.menu.main.send, 'is-hot', t > 1.2 && t < 1.9);
      d.menu.hover(open > 0.6 ? p : null, spots);
      A.cls(d.trayIcon, 'is-hot', t < 1.8);
    };
  }
});
