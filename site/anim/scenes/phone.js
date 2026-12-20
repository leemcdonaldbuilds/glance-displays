/* Phone remote: a tap on the phone page switches the scene on the desk. */
GlanceAnim.scene('phone', {
  duration: 6,
  label: 'A phone shows the Glance remote page with a list of scenes. A tap on Couch switches the desk behind it: the monitors turn off and the TV turns on.',
  build: function (layer, A) {
    'use strict';
    var d = A.desktop(layer);
    var phone = A.el(layer, 'div.ga-phone');
    A.el(phone, 'div.ga-ph-title', 'Glance');
    A.el(phone, 'div.ga-ph-label', 'Scenes');
    var rows = {};
    ['Everyday', 'Focus', 'Couch', 'All three'].forEach(function (name) {
      rows[name] = A.el(phone, 'div.ga-ph-row', '<span>' + name + '</span><span class="ga-ph-now">Now</span>');
    });
    A.el(phone, 'div.ga-ph-label', 'Screens');
    A.el(phone, 'div.ga-ph-card.ga-blue', '<div class="ga-ph-cardhead"><span class="ga-sw"></span><span>Main monitor</span><span>On this PC</span></div>' +
      '<div class="ga-ph-btns"><div class="ga-ph-btn is-now">This PC<span>DisplayPort</span></div><div class="ga-ph-btn">Work laptop<span>HDMI</span></div></div>' +
      '<div class="ga-ph-btns"><div class="ga-ph-btn">Turn off</div></div>');
    var to = A.at(rows.Couch, 0.42, 0.5);
    var cur = A.cursor(layer, {
      touch: true,
      keys: [[0, to[0] + 30, to[1] + 120], [0.7, to[0] + 30, to[1] + 120], [1.4, to[0], to[1]], [2.3, to[0], to[1]], [3.0, to[0] + 30, to[1] + 120]],
      clicks: [1.6],
      seen: function (t) { return A.seg(t, 0.6, 0.9) * (1 - A.seg(t, 2.6, 3.0)); }
    });
    return function (t) {
      var tapped = t >= 1.6;
      A.cls(rows.Everyday, 'is-now', !tapped);
      A.cls(rows.Couch, 'is-now', tapped);
      A.cls(rows.Couch, 'is-hot', t >= 1.5 && t < 1.9);
      d.win.scene(A.seg(t, 1.85, 2.95), A.seg(t, 2.85, 3.45));
      cur(t);
    };
  }
});
