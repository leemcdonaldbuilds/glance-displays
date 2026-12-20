/* Suggestions: the TV turns on, a pop-up by the tray offers the Couch scene. */
GlanceAnim.scene('suggestion', {
  duration: 6.5,
  label: 'The living room TV turns on. A small pop-up above the taskbar says so and offers Switch to Couch. The pointer clicks it, the map changes to the TV and sound moves to the TV.',
  build: function (layer, A) {
    'use strict';
    var d = A.desktop(layer);
    var desk = d.win.desk;
    var pill = A.el(layer, 'div.ga-pill', A.icon('pad', 15) + '<span>Living room TV just turned on</span><span class="ga-pill-yes">Switch to Couch</span><span class="ga-pill-x">' + A.icon('x', 10) + '</span>');
    var yes = pill.querySelector('.ga-pill-yes');
    var to = A.at(yes, 0.5, 0.55);
    var cur = A.cursor(layer, {
      keys: [[0, 520, 250], [1.5, 520, 250], [2.3, to[0], to[1]], [3.1, to[0], to[1]], [4.0, to[0] + 40, to[1] - 60]],
      clicks: [2.6]
    });
    return function (t) {
      var on = A.seg(t, 0.5, 0.9);
      var pop = A.out(A.seg(t, 1.0, 1.25)) * (1 - A.seg(t, 2.72, 2.9));
      var k = A.seg(t, 2.9, 4.0);
      d.win.scene(k, A.seg(t, 3.9, 4.5));
      /* before it turns on the TV is switched off: dim tile, grey dot */
      desk.tv.el.style.opacity = A.lerp(0.4, 1, on);
      A.show(desk.tv.glow, k > 0 ? 0 : Math.sin(A.seg(t, 0.5, 1.5) * Math.PI));
      A.text(desk.tvState, on < 0.5 ? 'Switched off' : 'Connected, not in use');
      A.cls(desk.tvDot, 'is-off', on < 0.5);
      A.cls(desk.tvDot, 'is-idle', on >= 0.5);
      A.show(pill, pop);
      pill.style.transform = 'translateY(' + ((1 - pop) * 10).toFixed(2) + 'px)';
      var p = cur(t);
      A.cls(yes, 'is-hot', pop > 0.6 && Math.abs(p.x - to[0]) < 50 && Math.abs(p.y - to[1]) < 14);
    };
  }
});
