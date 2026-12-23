/* Help guide, the phone page: open Phone and network, show the code, scan it with the phone,
   add the page to the home screen, then a tap switches the desk. */
GlanceAnim.scene('guide-phone-remote', {
  duration: 14.5,
  label: 'In Glance the phone button at the top of the sidebar opens Phone and network. Show code is pressed and a QR code appears. A phone points its camera at the code and opens the link, and the page lists the scenes with their pictures. The page is added to the phone\'s home screen. Opened from there, a tap on Couch switches the desk: the monitors go off and the TV comes on.',
  steps: [[0, 'Press the phone button'], [1.7, 'Press Show code'], [3.4, 'Scan it and open the link'], [7.2, 'Add it to your home screen'], [10.2, 'Tap a scene to switch the desk']],
  build: function (layer, A) {
    'use strict';
    var a = A.appWindow(layer, { scenes: ['Everyday', 'Couch'] });

    var map = a.view();
    var mapName = A.el(map, 'div.ga-h', 'Everyday');
    var sizer = A.el(map, 'div.ga-sizer');
    var desk = A.desk(A.el(sizer, 'div.ga-map'));

    /* Phone and network has its own list on the left */
    var nav = A.el(a.el, 'div.ga-sb.ga-netnav');
    A.el(nav, 'div.ga-netnav-h', 'Phone and network');
    [['phone', 'Phone'], ['laptop', 'Computers'], ['swap', 'Network']].forEach(function (n, i) {
      A.el(nav, 'div.ga-sb-i' + (i ? '' : '.is-on'), A.icon(n[0], 12) + '<span class="ga-sb-t">' + n[1] + '</span>');
    });
    var net = a.view();
    A.el(net, 'div.ga-h', 'Phone');
    A.el(net, 'div.ga-p', 'Run this PC from a phone, with nothing to install on it.');
    var ch = A.el(net, 'div.ga-choices.is-two');
    ch.style.width = '300px';
    A.el(ch, 'div.ga-choice.is-on', '<b>On</b><small>Devices at home that have the link can control this PC</small>');
    A.el(ch, 'div.ga-choice', '<b>Off</b><small>Glance refuses everything that asks over the network</small>');
    A.el(net, 'div.ga-h4', 'Open it on your phone');
    var card = A.el(net, 'div.ga-card');
    card.style.width = '300px'; card.style.height = '154px'; card.style.whiteSpace = 'normal';
    var cover = A.el(card, 'div.ga-qrcover', A.icon('phone', 20) + 'Show code');
    var words = A.el(card, 'div.ga-card-t', '<div>Point the phone camera at the code and open the link it finds.</div>');
    words.style.fontSize = '10.5px';
    A.el(words, 'div.ga-btn', 'Copy link').style.marginTop = '10px';

    /* the look of a QR code. It is made up and holds nothing. */
    function qr(parent, big) {
      var q = A.el(parent, 'div.ga-qr' + (big ? '.is-big' : ''));
      var g = A.svg(q, 'svg', { viewBox: '0 0 25 25' }), d = '', n = 7;
      function corner(x, y) { return (x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16); }
      for (var y = 0; y < 25; y++) for (var x = 0; x < 25; x++) {
        n = (n * 73 + 41) % 1009;
        if (!corner(x, y) && n % 2) d += 'M' + x + ',' + y + 'h1.02v1.02h-1.02z';
      }
      [[0, 0], [18, 0], [0, 18]].forEach(function (c) {
        d += 'M' + c[0] + ',' + c[1] + 'h7v7h-7zm1,1v5h5v-5zm1,1h3v3h-3z';
      });
      A.svg(g, 'path', { d: d, fill: '#000000', 'fill-rule': 'evenodd' });
      return q;
    }
    var code = qr(card, true);

    var ph = A.phonePage(layer, { computers: [['pc', 'Home PC', 'Using Everyday']] });
    var phone = ph.el, use = phone.querySelector('.ga-ph-u');
    A.cls(ph.machines['Home PC'], 'is-on', true);
    var list = ph.list([['Everyday', 'Main monitor, Side monitor', A.pic('desk')], ['Focus', 'Main monitor', A.pic('lamp')], ['Couch', 'Living room TV', A.pic('pad')],
      ['All three', 'Main monitor, Side monitor…', A.thumb(['coral', 'blue', 'green'])]]);
    var rows = list.rows;
    var camera = A.el(phone, 'div.ga-view-find');
    qr(camera);
    var openIt = A.el(camera, 'div.ga-ph-open', 'Open link');
    var sheet = A.el(phone, 'div.ga-sheet');
    A.el(sheet, 'div.ga-sheet-row', 'Copy link');
    var addHome = A.el(sheet, 'div.ga-sheet-row', 'Add to home screen');
    A.el(sheet, 'div.ga-sheet-row', 'Share');
    var home = A.el(phone, 'div.ga-home');
    ['Clock', 'Photos', 'Music', 'Maps', 'Mail', 'Notes'].forEach(function (n) { A.el(home, 'div.ga-home-app', '<i></i>' + n); });
    var gl = A.el(home, 'div.ga-home-app.is-glance', '<i>' + A.icon('logo', 18) + '</i>Glance');

    var P = { btn: A.at(a.phoneBtn, 0.5, 0.5), show: A.at(cover, 0.5, 0.55) };
    var T = { open: A.at(openIt, 0.5, 0.5), add: A.at(addHome, 0.4, 0.5), gl: A.at(gl, 0.5, 0.35), couch: A.at(rows.Couch, 0.4, 0.5) };
    var mouse = A.cursor(layer, {
      keys: [[0, 400, 300], [0.3, 400, 300], [0.9, P.btn[0], P.btn[1]], [1.4, P.btn[0], P.btn[1]], [2.2, P.show[0], P.show[1]], [2.9, P.show[0], P.show[1]], [3.4, P.show[0] + 60, P.show[1] + 70]],
      clicks: [1.1, 2.5],
      seen: function (t) { return 1 - A.seg(t, 3.4, 3.7); }
    });
    var finger = A.cursor(layer, {
      touch: true,
      keys: [[0, T.open[0] + 20, T.open[1] + 70], [4.9, T.open[0] + 20, T.open[1] + 70], [5.4, T.open[0], T.open[1]], [6.2, T.open[0], T.open[1]], [7.9, T.add[0], T.add[1]], [8.6, T.add[0], T.add[1]],
        [10.3, T.gl[0], T.gl[1]], [10.9, T.gl[0], T.gl[1]], [11.6, T.couch[0], T.couch[1]], [12.6, T.couch[0], T.couch[1]], [13.2, T.couch[0] + 20, T.couch[1] + 80]],
      clicks: [5.7, 8.2, 10.6, 11.9],
      seen: function (t) { return A.seg(t, 4.8, 5.1) * (1 - A.seg(t, 12.8, 13.2)); }
    });

    return function (t) {
      var inNet = t >= 1.2 && t < 10.0;
      A.show(net, inNet ? 1 : 0);
      A.show(nav, inNet ? 1 : 0);
      A.show(a.sb, inNet ? 0 : 1);
      A.show(map, inNet ? 0 : 1);
      A.cls(a.phoneBtn, 'is-hot', t > 0.8 && t < 1.2);
      a.pick(a.scenes[t >= 11.95 ? 'Couch' : 'Everyday']);
      A.cls(cover, 'is-hot', t > 2.1 && t < 2.6);
      A.show(cover, t < 2.6 ? 1 : 0);
      A.show(code, inNet ? A.seg(t, 2.55, 2.75) : 0);

      var up = A.out(A.seg(t, 3.5, 4.1));
      A.show(phone, up);
      phone.style.transform = 'translateY(' + ((1 - up) * 40).toFixed(1) + 'px)';
      A.show(camera, 1 - A.seg(t, 5.8, 6.1));
      A.show(openIt, A.seg(t, 4.5, 4.8) * (1 - A.seg(t, 5.8, 6.1)));
      A.cls(openIt, 'is-hot', t > 5.5 && t < 5.9);
      var sh = A.out(A.seg(t, 7.2, 7.5)) * (1 - A.seg(t, 8.3, 8.5));
      A.show(sheet, sh);
      sheet.style.transform = 'translateY(' + ((1 - sh) * 60).toFixed(1) + 'px)';
      A.cls(addHome, 'is-hot', t > 8.0 && t < 8.4);
      A.show(home, A.seg(t, 8.5, 8.8) * (1 - A.seg(t, 10.7, 10.9)));

      var tapped = t >= 11.95;
      A.cls(rows.Everyday, 'is-now', !tapped);
      A.cls(rows.Couch, 'is-now', tapped);
      A.cls(rows.Couch, 'is-hot', t > 11.8 && t < 12.2);
      A.text(use, tapped ? 'Using Couch' : 'Using Everyday');
      desk.set(A.seg(t, 12.1, 13.1));
      A.swap(mapName, 'Everyday', 'Couch', A.seg(t, 12.1, 12.5));
      mouse(t); finger(t);
    };
  }
});
