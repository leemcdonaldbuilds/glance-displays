/* Scenes in the tray: click the tray icon, pick Couch, and the desk rearranges. */
GlanceAnim.scene('tray', {
  duration: 6.5,
  label: 'The tray icon is clicked and a menu of scenes opens. The pointer picks Couch. On the map the two monitors turn off, the TV turns on and sound moves to the TV.',
  build: function (layer, A) {
    'use strict';
    var d = A.desktop(layer, { menu: true });
    var spots = d.menu.rows.map(A.rect);
    var icon = A.at(d.trayIcon, 0.45, 0.45);
    var couch = A.at(d.menu.items.couch, 0.5, 0.55);
    var cur = A.cursor(layer, {
      keys: [[0, 548, 318], [0.35, 548, 318], [1.0, icon[0], icon[1]], [1.5, icon[0], icon[1]],
        [2.25, couch[0], couch[1]], [3.0, couch[0], couch[1]], [3.9, couch[0] + 26, couch[1] + 70]],
      clicks: [1.1, 2.5]
    });
    return function (t) {
      var open = A.out(A.seg(t, 1.15, 1.4)) * (1 - A.seg(t, 2.62, 2.8));
      d.menu.open(open);
      d.win.scene(A.seg(t, 2.8, 3.9), A.seg(t, 3.8, 4.4));
      var p = cur(t);
      d.menu.hover(open > 0.6 ? p : null, spots);
      A.cls(d.trayIcon, 'is-hot', t > 0.9 && t < 2.7);
    };
  }
});
