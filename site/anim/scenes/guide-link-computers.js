/* Help guide, link two computers: phone remote on both, find the other one, pair with the
   PIN it shows, then each lists the other under Other computers. */
GlanceAnim.scene('guide-link-computers', {
  duration: 11.5,
  label: 'Two computers, Home PC and Work laptop, both running Glance. The phone remote is turned on on each. On Home PC, Settings, Network finds Work laptop and Pair is pressed. Work laptop shows a six digit PIN, which is typed on Home PC before pressing Link. Each now lists the other in its sidebar under Other computers.',
  steps: [[0, 'Turn on the phone remote on both'], [2.4, 'Open Settings, Network on one of them'], [4.4, 'Press Pair and type the PIN the other shows'], [8.0, 'Each lists the other under Other computers']],
  build: function (layer, A) {
    'use strict';
    A.el(layer, 'div.ga-room');
    function mini(x, me, other) {
      var m = { el: A.el(layer, 'div.ga-duo') };
      m.el.style.left = x + 'px';
      A.el(m.el, 'div.ga-title', A.icon('logo', 13) + '<span>Glance</span>');
      var sb = A.el(m.el, 'div.ga-sb');
      A.el(sb, 'div.ga-sb-h', '<span>Scenes</span>');
      A.el(sb, 'div.ga-sb-i.is-on', '<span class="ga-sb-t">Everyday</span>');
      A.el(sb, 'div.ga-sb-i', '<span class="ga-sb-t">Couch</span>');
      m.others = A.el(sb, 'div');
      A.el(m.others, 'div.ga-sb-h', '<span>Other computers</span>');
      A.el(m.others, 'div.ga-sb-i', '<span class="ga-sb-t">' + other + '</span>');
      m.pane = A.el(m.el, 'div.ga-pane');
      m.view = A.el(m.pane, 'div.ga-view');
      A.el(m.view, 'div.ga-h', 'Network');
      var row = A.el(m.view, 'div.ga-row', '<span>Phone remote</span>');
      m.toggle = A.el(row, 'div.ga-toggle.is-off');
      A.el(layer, 'div.ga-duo-name', me).style.left = x + 'px';
      return m;
    }
    var L = mini(16, 'Home PC', 'Work laptop'), R = mini(368, 'Work laptop', 'Home PC');

    A.el(L.view, 'div.ga-h4', 'Other computers');
    var finder = A.el(L.view, 'div.ga-card');
    var look = A.el(finder, 'div.ga-card-t', '<b>Looking on your network</b>');
    var spin = A.el(finder, 'div.ga-spin');
    var found = A.el(L.view, 'div.ga-card', '<div class="ga-card-t"><b>Work laptop</b><small>192.168.1.31</small></div>');
    var pair = A.el(found, 'div.ga-btn.is-primary', 'Pair');
    var entry = A.el(L.view, 'div');
    A.el(entry, 'div.ga-p', 'Type the 6 digits showing on Work laptop');
    var line = A.el(entry, 'div.ga-card');
    var pin = A.el(line, 'div.ga-pin.is-wide'); pin.setAttribute('data-hint', '000000');
    var link = A.el(line, 'div.ga-btn.is-primary', 'Link');
    var linked = A.el(L.view, 'div.ga-card', '<div class="ga-card-t"><b>Work laptop</b><small>Reachable, 2 scenes</small></div><div class="ga-btn">Unlink</div>');

    var pop = A.el(R.el, 'div.ga-pinpop', '<b>Home PC wants to link</b>Type this on Home PC<div class="ga-pindigits"><i>4</i><i>8</i><i>2</i><i>9</i><i>1</i><i>3</i></div>');
    var toast = A.el(L.el, 'div.ga-toast', '<b>Linked to Work laptop</b>');
    toast.style.top = '40px';

    finder.style.display = 'none'; linked.style.display = 'none';
    var P = { tl: A.at(L.toggle, 0.5, 0.5), tr: A.at(R.toggle, 0.5, 0.5), pair: A.at(pair, 0.5, 0.5), pin: A.at(pin, 0.5, 0.5), link: A.at(link, 0.5, 0.5) };
    var cur = A.cursor(layer, {
      keys: [[0, 340, 330], [0.3, 340, 330], [0.8, P.tl[0], P.tl[1]], [1.0, P.tl[0], P.tl[1]], [1.5, P.tr[0], P.tr[1]], [1.8, P.tr[0], P.tr[1]], [2.8, 300, 300],
        [4.3, P.pair[0], P.pair[1]], [4.9, P.pair[0], P.pair[1]], [5.5, P.pin[0], P.pin[1]], [6.9, P.pin[0], P.pin[1]], [7.3, P.link[0], P.link[1]], [7.8, P.link[0], P.link[1]], [8.8, P.link[0] + 50, P.link[1] + 60]],
      clicks: [0.9, 1.6, 4.6, 5.6, 7.5]
    });

    function shown(node, on) { node.style.display = on ? '' : 'none'; }
    return function (t) {
      A.cls(L.toggle, 'is-off', t < 0.95);
      A.cls(R.toggle, 'is-off', t < 1.65);
      shown(finder, t >= 2.5 && t < 3.6);
      A.text(look.firstChild, 'Looking on your network');
      A.show(spin, 1);
      spin.style.transform = 'rotate(' + (t * 360).toFixed(0) + 'deg)';
      var asking = t >= 4.65, done = t >= 7.55;
      shown(found, t >= 3.6 && !done);
      A.show(pair, asking ? 0 : 1);
      A.cls(pair, 'is-hot', t > 4.3 && t < 4.65);
      shown(entry, asking && !done);
      A.typed(pin, '482913', A.seg(t, 5.8, 6.9));
      A.cls(link, 'is-hot', t > 7.2 && t < 7.55);
      A.show(pop, A.seg(t, 4.8, 5.1) * (1 - A.seg(t, 7.55, 7.8)));
      shown(linked, done);
      A.show(toast, A.seg(t, 7.6, 7.8) * (1 - A.seg(t, 9.6, 9.9)));
      A.show(L.others, A.seg(t, 8.0, 8.4));
      A.show(R.others, A.seg(t, 8.2, 8.6));
      cur(t);
    };
  }
});
