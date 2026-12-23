/* Every device on the network: the home PC's screens change scene when a phone,
   a second computer and a Stream Deck ask in turn. */
GlanceAnim.scene('devices', {
  duration: 9,
  label: 'Glance on a home PC, with a phone, a work laptop and a Stream Deck beside it. A tap on the phone switches the PC to Couch. A click on the laptop switches it back to Everyday. A press on a Stream Deck key switches it to Couch again, and the key for the scene in use is lit.',
  build: function (layer, A) {
    'use strict';
    A.el(layer, 'div.ga-room');
    var win = A.glanceWindow(layer);

    /* the phone page */
    var ph = A.phonePage(layer, { cls: 'ga-dv-phone', title: 'Home PC' });
    var phone = ph.el;
    var rows = ph.list([['Everyday', '', A.pic('desk')], ['Focus', '', A.pic('lamp')], ['Couch', '', A.pic('pad')], ['All three', '', A.thumb(['coral', 'blue', 'green'])]]).rows;
    var capPhone = A.el(layer, 'div.ga-dv-cap', 'Phone');
    capPhone.style.left = '449px'; capPhone.style.top = '211px';

    /* the second computer, with the home PC's own menu open in its copy of Glance */
    var lap = A.el(layer, 'div.ga-lap');
    A.el(layer, 'div.ga-lap-base');
    var lapUse = A.machRow(lap, 'pc', 'Home PC', 'Using Everyday', true).querySelector('.ga-mach-u');
    function lapRow(name, picture) {
      return A.el(lap, 'div.ga-mi', picture + '<span class="ga-mi-text"><span class="ga-mi-name">' + name + '</span></span><span class="ga-mi-tick">' + A.icon('tick', 11) + '</span>');
    }
    var lapEvery = lapRow('Everyday', A.pic('desk')), lapCouch = lapRow('Couch', A.pic('pad'));
    var capLap = A.el(layer, 'div.ga-dv-cap', 'Work laptop');
    capLap.style.left = '568px'; capLap.style.top = '160px';

    /* a plain slab with fifteen keys */
    var deck = A.el(layer, 'div.ga-deck');
    var POWER = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 2.5v5M4.6 4.6a4.8 4.8 0 1 0 6.8 0" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
    var keys = {};
    [['everyday', A.thumb(['blue', 'green']), 'Everyday'], ['focus', A.thumb(['blue']), 'Focus'], ['couch', A.thumb(['coral']), 'Couch'],
      ['all', A.thumb(['coral', 'blue', 'green']), 'All three'], ['send', A.icon('swap', 15), 'Send'], ['off', POWER, 'Off']
    ].forEach(function (k) { keys[k[0]] = A.el(deck, 'div.ga-key', k[1] + '<span>' + k[2] + '</span>'); });
    for (var i = 0; i < 9; i++) A.el(deck, 'div.ga-key.is-blank');
    var capDeck = A.el(layer, 'div.ga-dv-cap', 'Stream Deck');
    capDeck.style.left = '568px'; capDeck.style.top = '211px';

    /* the note under the picture: who asked, and for what */
    var note = A.el(layer, 'div.ga-dv-note');
    var lines = [
      'Glance on the home PC <span>takes requests from the devices on its network</span>',
      'From the phone: <span>switch to Couch</span>',
      'From the work laptop: <span>switch to Everyday</span>',
      'From the Stream Deck: <span>switch to Couch</span>'
    ].map(function (html) { return A.el(note, 'div.ga-dv-line', html); });

    var TAP = 1.4, CLICK = 4.0, PRESS = 6.5;
    var edge = [428, 205];
    var pulses = [
      { t: TAP, from: A.at(phone, 0, 0.5) },
      { t: CLICK, from: A.at(lap, 0, 0.5) },
      { t: PRESS, from: A.at(deck, 0, 0.3) }
    ].map(function (p) { p.el = A.el(layer, 'div.ga-pulse'); return p; });

    var toRow = A.at(rows.Couch, 0.45, 0.5);
    var finger = A.cursor(layer, {
      touch: true,
      keys: [[0, toRow[0] + 16, toRow[1] + 70], [0.6, toRow[0] + 16, toRow[1] + 70], [1.2, toRow[0], toRow[1]], [2.0, toRow[0], toRow[1]], [2.6, toRow[0] + 16, toRow[1] + 70]],
      clicks: [TAP],
      seen: function (t) { return A.seg(t, 0.5, 0.8) * (1 - A.seg(t, 2.2, 2.6)); }
    });
    var toBtn = A.at(lapEvery, 0.5, 0.55);
    var arrow = A.cursor(layer, {
      keys: [[0, toBtn[0] + 44, toBtn[1] - 34], [3.4, toBtn[0] + 44, toBtn[1] - 34], [3.85, toBtn[0], toBtn[1]], [4.6, toBtn[0], toBtn[1]], [5.3, toBtn[0] + 40, toBtn[1] + 10]],
      clicks: [CLICK],
      seen: function (t) { return A.seg(t, 3.3, 3.6) * (1 - A.seg(t, 5.2, 5.6)); }
    });
    var toKey = A.at(keys.couch, 0.5, 0.5);
    var thumb = A.cursor(layer, {
      touch: true,
      keys: [[0, toKey[0] + 30, toKey[1] + 74], [5.7, toKey[0] + 30, toKey[1] + 74], [6.35, toKey[0], toKey[1]], [7.1, toKey[0], toKey[1]], [7.7, toKey[0] + 30, toKey[1] + 74]],
      clicks: [PRESS],
      seen: function (t) { return A.seg(t, 5.6, 5.9) * (1 - A.seg(t, 7.3, 7.7)); }
    });

    function live(t, at) { return t >= at && t < at + 1.8; }

    return function (t) {
      /* the request crosses to the PC, then the screens move */
      var k = A.seg(t, TAP + 0.4, TAP + 1.4) - A.seg(t, CLICK + 0.4, CLICK + 1.4) + A.seg(t, PRESS + 0.4, PRESS + 1.4);
      var ks = A.seg(t, TAP + 1.3, TAP + 1.8) - A.seg(t, CLICK + 1.3, CLICK + 1.8) + A.seg(t, PRESS + 1.3, PRESS + 1.8);
      win.scene(k, ks);
      var couch = k > 0.5;

      /* every device shows which scene the PC is on */
      A.cls(rows.Everyday, 'is-now', !couch);
      A.cls(rows.Couch, 'is-now', couch);
      A.cls(rows.Couch, 'is-hot', t >= TAP - 0.1 && t < TAP + 0.3);
      A.cls(lapEvery, 'is-on', !couch);
      A.cls(lapCouch, 'is-on', couch);
      A.cls(lapEvery, 'is-hot', t >= CLICK - 0.1 && t < CLICK + 0.3);
      A.text(lapUse, couch ? 'Using Couch' : 'Using Everyday');
      A.cls(keys.everyday, 'is-lit', !couch);
      A.cls(keys.couch, 'is-lit', couch);
      A.cls(keys.couch, 'is-down', t >= PRESS - 0.08 && t < PRESS + 0.22);

      A.cls(phone, 'ga-dv-live', live(t, TAP));
      A.cls(capPhone, 'is-live', live(t, TAP));
      A.cls(lap, 'ga-dv-live', live(t, CLICK));
      A.cls(capLap, 'is-live', live(t, CLICK));
      A.cls(deck, 'ga-dv-live', live(t, PRESS));
      A.cls(capDeck, 'is-live', live(t, PRESS));

      pulses.forEach(function (p) {
        var u = (t - p.t) / 0.4;
        if (u < 0 || u > 1) { A.show(p.el, 0); return; }
        var e = A.io(u);
        p.el.style.transform = 'translate(' + A.lerp(p.from[0], edge[0], e).toFixed(2) + 'px,' + A.lerp(p.from[1], edge[1], e).toFixed(2) + 'px)';
        A.show(p.el, Math.min(1, 4 * u, 4 * (1 - u)));
      });
      var flash = Math.max(0, 1 - Math.abs(t - (TAP + 0.5)) / 0.35, 1 - Math.abs(t - (CLICK + 0.5)) / 0.35, 1 - Math.abs(t - (PRESS + 0.5)) / 0.35);
      win.el.style.outline = '2px solid rgb(76 194 255 / ' + flash.toFixed(3) + ')';

      var which = t < TAP ? 0 : t < CLICK ? 1 : t < PRESS ? 2 : 3;
      lines.forEach(function (line, n) {
        var from = [0, TAP, CLICK, PRESS][n];
        A.show(line, n === which ? (n ? A.seg(t, from, from + 0.25) : 1) : 0);
      });

      finger(t); arrow(t); thumb(t);
    };
  }
});
