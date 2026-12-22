/* Help guide, link two computers: open Phone and network, Computers, find the other one, pair
   with the PIN it shows, then each lists the other under Other computers. */
GlanceAnim.scene('guide-link-computers', {
  duration: 11.5,
  label: 'Two computers, Home PC and Work laptop, both running Glance. On Home PC, Phone and network is opened at Computers. It finds Work laptop and Pair is pressed. Work laptop shows a six digit PIN, which is typed on Home PC before pressing Link. Each now lists the other in its sidebar under Other computers.',
  steps: [[0, 'Glance open on both computers'], [1.3, 'Phone and network, then Computers'], [4.4, 'Press Pair and type the PIN the other shows'], [8.0, 'Each lists the other under Other computers']],
  build: function (layer, A) {
    'use strict';
    A.el(layer, 'div.ga-room');
    function mini(x, me, other, scenes, screens) {
      var m = { el: A.el(layer, 'div.ga-duo') };
      m.el.style.left = x + 'px';
      A.el(m.el, 'div.ga-title', A.icon('logo', 13) + '<span>Glance</span>');
      var sb = A.el(m.el, 'div.ga-sb');
      m.sb = sb;
      m.phoneBtn = A.el(A.el(sb, 'div.ga-sb-h', '<span>Scenes</span>'), 'span.ga-gear', A.icon('phone', 12));
      A.el(sb, 'div.ga-sb-i.is-on', '<span class="ga-sb-t">' + scenes[0] + '</span>');
      A.el(sb, 'div.ga-sb-i', '<span class="ga-sb-t">' + scenes[1] + '</span>');
      m.others = A.el(sb, 'div');
      A.el(m.others, 'div.ga-sb-h', '<span>Other computers</span>');
      A.el(m.others, 'div.ga-sb-i', '<span class="ga-sb-t">' + other + '</span>');
      m.pane = A.el(m.el, 'div.ga-pane');
      m.home = A.el(m.pane, 'div.ga-view');
      A.el(m.home, 'div.ga-h', scenes[0]);
      var d1 = A.monitor(m.home, screens[0], 1, screens[1], ''), d2 = A.monitor(m.home, screens[2], 2, screens[3], '');
      d1.place([12, 86, 116, 66], 1); d2.place([132, 100, 78, 48], 1);
      A.el(layer, 'div.ga-duo-name', me).style.left = x + 'px';
      return m;
    }
    var L = mini(16, 'Home PC', 'Work laptop', ['Everyday', 'Couch'], ['blue', 'Main monitor', 'green', 'Side']),
      R = mini(368, 'Work laptop', 'Home PC', ['At the desk', 'Just the laptop'], ['coral', 'Tall monitor', 'amber', 'Laptop']);

    /* Phone and network, open at Computers */
    var nav = A.el(L.el, 'div.ga-sb.ga-netnav');
    A.el(nav, 'div.ga-netnav-h', 'Phone and network');
    A.el(nav, 'div.ga-sb-i', A.icon('phone', 11) + '<span class="ga-sb-t">Phone</span>');
    var navPc = A.el(nav, 'div.ga-sb-i', A.icon('laptop', 11) + '<span class="ga-sb-t">Computers</span>');
    A.el(nav, 'div.ga-sb-i', A.icon('swap', 11) + '<span class="ga-sb-t">Network</span>');
    L.view = A.el(L.pane, 'div.ga-view');
    var title = A.el(L.view, 'div.ga-h', 'Computers');
    var body = A.el(L.view, 'div');
    A.el(body, 'div.ga-h4', 'Link a computer');
    var finder = A.el(body, 'div.ga-card');
    var look = A.el(finder, 'div.ga-card-t', '<b>Looking on your network</b>');
    var spin = A.el(finder, 'div.ga-spin');
    var found = A.el(body, 'div.ga-card', '<div class="ga-card-t"><b>Work laptop</b><small>192.168.1.31</small></div>');
    var pair = A.el(found, 'div.ga-btn.is-primary', 'Pair');
    var entry = A.el(body, 'div');
    A.el(entry, 'div.ga-p', 'Type the 6 digits showing on Work laptop');
    var line = A.el(entry, 'div.ga-card');
    var pin = A.el(line, 'div.ga-pin.is-wide'); pin.setAttribute('data-hint', '000000');
    var link = A.el(line, 'div.ga-btn.is-primary', 'Link');
    var linked = A.el(body, 'div.ga-card', '<div class="ga-card-t"><b>Work laptop</b><small>Using At the desk</small></div><div class="ga-btn">Unlink</div>');

    var pop = A.el(R.el, 'div.ga-pinpop', '<b>Home PC wants to link</b>Type this on Home PC<div class="ga-pindigits"><i>4</i><i>8</i><i>2</i><i>9</i><i>1</i><i>3</i></div>');
    var toast = A.el(L.el, 'div.ga-toast', '<b>Linked to Work laptop</b>');
    toast.style.top = '40px';

    finder.style.display = 'none'; linked.style.display = 'none';
    var P = { btn: A.at(L.phoneBtn, 0.5, 0.5), nav: A.at(navPc, 0.4, 0.5), pair: A.at(pair, 0.5, 0.5), pin: A.at(pin, 0.5, 0.5), link: A.at(link, 0.5, 0.5) };
    var cur = A.cursor(layer, {
      keys: [[0, 340, 330], [0.3, 340, 330], [1.1, P.btn[0], P.btn[1]], [1.5, P.btn[0], P.btn[1]], [2.0, P.nav[0], P.nav[1]], [2.6, P.nav[0], P.nav[1]], [3.2, P.nav[0] + 60, P.nav[1] + 120],
        [4.3, P.pair[0], P.pair[1]], [4.9, P.pair[0], P.pair[1]], [5.5, P.pin[0], P.pin[1]], [6.9, P.pin[0], P.pin[1]], [7.3, P.link[0], P.link[1]], [7.8, P.link[0], P.link[1]], [8.8, P.link[0] + 50, P.link[1] + 60]],
      clicks: [1.3, 2.3, 4.6, 5.6, 7.5]
    });

    function shown(node, on) { node.style.display = on ? '' : 'none'; }
    return function (t) {
      var inNet = t >= 1.35 && t < 9.2, at = t >= 2.35;
      A.show(nav, inNet ? 1 : 0);
      A.show(L.sb, inNet ? 0 : 1);
      A.show(L.view, inNet ? 1 : 0);
      A.show(L.home, inNet ? 0 : 1);
      A.show(body, inNet && at ? 1 : 0);
      A.text(title, at ? 'Computers' : 'Phone');
      A.cls(nav.children[1], 'is-on', !at);
      A.cls(navPc, 'is-on', at);
      A.cls(L.phoneBtn, 'is-hot', t > 1.0 && t < 1.35);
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
      A.show(L.others, done && !inNet ? 1 : 0);
      A.show(R.others, A.seg(t, 8.2, 8.6));
      cur(t);
    };
  }
});
