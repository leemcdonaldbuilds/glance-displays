/* The phone page: a tap switches the desk's scene, then the same phone opens the other
   computer from the row at the top and switches that one too. */
GlanceAnim.scene('phone', {
  duration: 9,
  label: 'A phone shows the Glance page: a row of computers at the top, then scenes with their pictures, then monitors. A tap on Couch switches the desk behind it: the monitors turn off and the TV turns on. A tap on Work laptop at the top shows that computer\'s scenes, and a tap on Just the laptop switches it.',
  build: function (layer, A) {
    'use strict';
    var d = A.desktop(layer);

    /* the work laptop, in front of the window while the phone is on it */
    var lapBox = A.el(layer, 'div.ga-ph-lap');
    var lap = A.el(lapBox, 'div.ga-tg-lap'), base = A.el(lapBox, 'div.ga-tg-base');
    lap.style.left = '12px'; lap.style.top = '0'; base.style.left = '0'; base.style.top = '104px';
    lap.style.background = '#1c1c1c';
    var lapName = A.el(lap, 'div.ga-ph-lapname', 'Work laptop');
    var two = A.monitor(lap, 'coral', 1, 'Tall monitor', ''), one = A.monitor(lap, 'amber', 2, 'Laptop', '');

    var ph = A.phonePage(layer, { computers: [['pc', 'Home PC', 'Using Everyday'], ['laptop', 'Work laptop', 'Using At the desk']] });
    var mine = ph.list([['Everyday', 'Main monitor, Side monitor', A.pic('desk')], ['Focus', 'Main monitor', A.pic('lamp')], ['Couch', 'Living room TV', A.pic('pad')],
      ['All three', 'Main monitor, Side monitor…', A.thumb(['coral', 'blue', 'green'])]]);
    A.el(mine.el, 'div.ga-ph-label', 'Monitors');
    var m1 = A.moveRow(mine.el, 'blue', 'Main monitor', 'Work laptop');
    var m2 = A.moveRow(mine.el, 'green', 'Side monitor', 'Work laptop');
    var theirs = ph.list([['At the desk', 'Tall monitor, Laptop', A.pic('lamp')], ['Just the laptop', 'Laptop', A.pic('room')]]);
    A.el(theirs.el, 'div.ga-ph-label', 'Monitors');
    A.moveRow(theirs.el, 'coral', 'Tall monitor', 'Home PC');
    var pc = ph.machines['Home PC'], wl = ph.machines['Work laptop'];
    var pcUse = pc.querySelector('.ga-ph-u'), wlUse = wl.querySelector('.ga-ph-u');

    var to = A.at(mine.rows.Couch, 0.42, 0.5), top = A.at(wl, 0.3, 0.5), just = A.at(theirs.rows['Just the laptop'], 0.42, 0.5);
    var cur = A.cursor(layer, {
      touch: true,
      keys: [[0, to[0] + 30, to[1] + 120], [0.7, to[0] + 30, to[1] + 120], [1.4, to[0], to[1]], [2.3, to[0], to[1]], [3.7, to[0] + 10, to[1] + 30], [4.4, top[0], top[1]], [5.0, top[0], top[1]], [5.9, just[0], just[1]], [6.8, just[0], just[1]], [7.4, just[0] + 20, just[1] + 80]],
      clicks: [1.6, 4.6, 6.2],
      seen: function (t) { return A.seg(t, 0.6, 0.9) * (1 - A.seg(t, 7.0, 7.4)); }
    });
    return function (t) {
      var tapped = t >= 1.6, there = t >= 4.65, done = t >= 6.25;
      A.cls(mine.rows.Everyday, 'is-now', !tapped);
      A.cls(mine.rows.Couch, 'is-now', tapped);
      A.cls(mine.rows.Couch, 'is-hot', t >= 1.5 && t < 1.9);
      m1.away(false, tapped ? 'Connected, not in use' : null);
      m2.away(false, tapped ? 'Connected, not in use' : null);
      A.text(pcUse, tapped ? 'Using Couch' : 'Using Everyday');
      A.cls(pc, 'is-on', !there); A.cls(wl, 'is-on', there);
      A.cls(wl, 'is-hot', t >= 4.5 && t < 4.75);
      A.show(mine.el, there ? 0 : 1);
      A.show(theirs.el, there ? A.seg(t, 4.65, 4.85) : 0);
      A.cls(theirs.rows['At the desk'], 'is-now', !done);
      A.cls(theirs.rows['Just the laptop'], 'is-now', done);
      A.cls(theirs.rows['Just the laptop'], 'is-hot', t >= 6.1 && t < 6.5);
      A.text(wlUse, done ? 'Using Just the laptop' : 'Using At the desk');
      d.win.scene(A.seg(t, 1.85, 2.95), A.seg(t, 2.85, 3.45));

      var up = A.out(A.seg(t, 4.7, 5.3));
      A.show(lapBox, up);
      lapBox.style.transform = 'translateY(' + ((1 - up) * 40).toFixed(1) + 'px)';
      var k = A.io(A.seg(t, 6.4, 7.2));
      two.place(A.mix([12, 24, 74, 50], [8, 66, 34, 22], k), 1 - k);
      one.place(A.mix([90, 34, 60, 40], [40, 22, 92, 60], k), 1);
      cur(t);
    };
  }
});
