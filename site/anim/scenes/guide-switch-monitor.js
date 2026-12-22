/* Help guide, send a monitor to another computer: DDC/CI on in the monitor's menu,
   the monitor's page lists its sockets, a cable is drawn for the Mac, then the tray sends it. */
GlanceAnim.scene('guide-switch-monitor', {
  duration: 14,
  label: 'In the side monitor\'s own menu, DDC/CI is turned on. In Glance the Side monitor page lists its sockets: DisplayPort, HDMI 1 and HDMI 2. On Computers and cables a cable is drawn from the Mac to HDMI 1. Then Mac is picked in the tray menu, under Other inputs on Side monitor, and the side monitor shows as away on the Mac.',
  steps: [[0, 'Turn on DDC/CI in the monitor\'s own menu'], [3.4, 'Open the monitor\'s page in Glance'], [6.0, 'Draw a cable from the other computer'], [8.8, 'Send it from the tray menu']],
  build: function (layer, A) {
    'use strict';
    var a = A.appWindow(layer, { scenes: ['Everyday', 'Couch'] });

    /* the side monitor's page */
    var page = a.view();
    A.el(page, 'div.ga-h', 'Side monitor');
    A.el(page, 'div.ga-p', 'Glance can press this monitor\'s input button for you. To say what is plugged into each socket, open Computers and cables.');
    A.el(page, 'div.ga-h4', 'Inputs');
    var now = '<span class="ga-now">Showing now</span>';
    A.el(page, 'div.ga-card', '<div class="ga-card-t"><b>DisplayPort</b><small>This PC</small></div>' + now);
    A.el(page, 'div.ga-card', '<div class="ga-card-t"><b>HDMI 1</b><small>Nothing plugged in</small></div>');
    A.el(page, 'div.ga-card', '<div class="ga-card-t"><b>HDMI 2</b><small>Nothing plugged in</small></div>');
    var toCables = A.el(page, 'div.ga-btn', 'Computers and cables');
    toCables.style.marginTop = '12px';

    /* computers and cables */
    var wv = a.view();
    A.el(wv, 'div.ga-h', 'Computers and cables');
    var w = A.wiring(wv, [20, 50, 510, 300]);
    var face = '<span class="ga-peek"><span class="ga-mon-w1"></span><span class="ga-mon-w2"></span><span class="ga-mon-tb"></span></span>';
    w.node([16, 30, 176, 50], '.is-self', A.icon('pc', 18) + w.words('This PC', 'Worked out for you') + '<span class="ga-thispc">This PC</span>');
    w.node([16, 110, 176, 50], '', A.icon('laptop', 18) + w.words('Mac', 'Drag from the dot'));
    var scr = w.node([306, 30, 188, 0], '.ga-screen-node.ga-green', '<div class="ga-screenhead">' + face + '<div><div class="ga-node-name">Side monitor</div><div class="ga-node-sub"><span class="ga-dot"></span> In use</div></div></div>' +
      '<div class="ga-port is-now" data-p="dp"><span>DisplayPort</span>' + now + '</div>' +
      '<div class="ga-port" data-p="h1"><span>HDMI 1</span><span class="ga-plugged">Plugged in</span></div>' +
      '<div class="ga-port" data-p="h2"><span>HDMI 2</span></div>');
    var h1 = scr.querySelector('[data-p="h1"]');
    var plugged = h1.querySelector('.ga-plugged');

    /* the scene's map */
    var mv = a.view();
    A.el(mv, 'div.ga-h', 'Everyday');
    var sizer = A.el(mv, 'div.ga-sizer');
    sizer.style.left = '60px';
    var desk = A.desk(A.el(sizer, 'div.ga-map'));
    desk.set(0);
    var badge = A.el(desk.side.txt, 'div.ga-badge', 'This PC');

    var menu = A.menu(layer, [{ id: 'everyday', name: 'Everyday', sub: 'Alt + 1', tints: ['blue', 'green'] }, { id: 'couch', name: 'Couch', sub: 'Alt + 2', tints: ['coral'] }, '-',
      { id: 'other', quiet: 'Other inputs on Side monitor' }, { id: 'here', socket: 'This PC', sub: 'DisplayPort', now: true }, { id: 'send', socket: 'Mac', sub: 'HDMI 1' }, '-', { id: 'open', plain: 'Open Glance' }, { id: 'quit', plain: 'Quit' }]);

    /* the monitor's own on-screen menu, in front of everything at the start */
    var osdWrap = A.el(layer, 'div.ga-osd-wrap');
    var bezel = A.el(osdWrap, 'div.ga-bezel.ga-green');
    A.el(bezel, 'div.ga-bezel-face');
    A.el(osdWrap, 'div.ga-stand'); A.el(osdWrap, 'div.ga-stand-foot');
    var osd = A.el(bezel, 'div.ga-osd');
    var ol = A.el(osd, 'div.ga-osd-l');
    ['Picture', 'Input', 'System'].forEach(function (n, i) { A.el(ol, 'div.ga-osd-i' + (i === 2 ? '.is-on' : ''), n); });
    var or = A.el(osd, 'div.ga-osd-r');
    A.el(or, 'div.ga-osd-i', '<span>Language</span><span class="ga-osd-v">English</span>');
    var ddc = A.el(or, 'div.ga-osd-i.is-on', '<span>DDC/CI</span><span class="ga-osd-v">Off</span>');
    var ddcV = ddc.lastChild;
    A.el(or, 'div.ga-osd-i', '<span>Power light</span><span class="ga-osd-v">On</span>');
    var keysRow = A.el(bezel, 'div.ga-osd-keys');
    keysRow.style.bottom = '6px';
    var keys = [0, 1, 2, 3].map(function () { return A.el(keysRow, 'div.ga-osd-key'); });

    var spots = menu.rows.map(A.rect);
    var origin = A.at(w.el, 0, 0);
    function portY(port) { return A.at(port, 0, 0.5)[1] - origin[1] - 1; }
    var S = { pc: [192, 55], mac: [192, 135], dp: [306, portY(scr.querySelector('[data-p="dp"]'))], h1: [306, portY(h1)], h2: [306, portY(scr.querySelector('[data-p="h2"]'))] };
    w.plug(S.pc); w.plug(S.mac);
    A.cls(w.plug(S.dp, 'green'), 'is-fed', true);
    var h1Plug = w.plug(S.h1, 'green');
    w.plug(S.h2, 'green');
    w.cable(S.pc, S.dp, '#6ccb5f');
    var macCable = w.cable(S.mac, S.h1, '#6ccb5f');
    function on(s) { return [origin[0] + 1 + s[0], origin[1] + 1 + s[1]]; }
    var P = { side: A.at(a.screens['Side monitor'], 0.4, 0.5), cables: A.at(toCables, 0.5, 0.5), mac: on(S.mac), h1: on(S.h1),
      every: A.at(a.scenes.Everyday, 0.4, 0.5), tray: A.at(a.trayIcon, 0.45, 0.45), send: A.at(menu.items.send, 0.4, 0.55) };

    var cur = A.cursor(layer, {
      keys: [[0, 520, 300], [3.4, 520, 300], [3.9, P.side[0], P.side[1]], [4.6, P.side[0], P.side[1]], [5.6, P.cables[0], P.cables[1]], [6.3, P.cables[0], P.cables[1]],
        [6.9, P.mac[0], P.mac[1]], [7.1, P.mac[0], P.mac[1]], [8.0, P.h1[0], P.h1[1]], [8.4, P.h1[0], P.h1[1]], [9.0, P.every[0], P.every[1]], [9.3, P.every[0], P.every[1]],
        [9.9, P.tray[0], P.tray[1]], [10.2, P.tray[0], P.tray[1]], [10.9, P.send[0], P.send[1]], [11.6, P.send[0], P.send[1]], [12.4, P.send[0] + 30, P.send[1] + 44]],
      clicks: [4.1, 6.1, 7.1, 9.1, 10.0, 11.0],
      holds: [[7.1, 8.0]],
      seen: function (t) { return A.seg(t, 3.3, 3.5); }
    });

    return function (t) {
      /* the monitor's menu: press a key, DDC/CI turns on */
      A.show(osdWrap, 1 - A.seg(t, 3.0, 3.4));
      keys.forEach(function (k, i) { A.cls(k, 'is-down', (i === 1 && t > 0.9 && t < 1.1) || (i === 2 && t > 1.6 && t < 1.8)); });
      A.text(ddcV, t < 1.7 ? 'Off' : 'On');
      A.cls(ddcV, 'is-ok', t >= 1.7);

      var pg = t >= 4.2 && t < 6.2, wr = t >= 6.2 && t < 9.2;
      A.show(page, pg ? 1 : 0);
      A.show(wv, wr ? 1 : 0);
      A.show(mv, !pg && !wr ? 1 : 0);
      a.pick(pg ? a.screens['Side monitor'] : wr ? null : a.scenes.Everyday);
      A.cls(toCables, 'is-hot', t > 5.7 && t < 6.2);

      var p = cur(t);
      var dragging = t >= 7.1 && t < 8.0;
      if (dragging) w.loose.setAttribute('d', w.curve(S.mac, [p.x - origin[0] - 1, p.y - origin[1] - 1]));
      A.show(w.loose, dragging ? 1 : 0);
      A.show(macCable, t >= 8.0 ? 1 : 0);
      A.cls(h1Plug, 'is-fed', t >= 8.0);
      A.show(plugged, t >= 8.0 ? 1 : 0);
      A.cls(h1, 'is-drop', t > 7.7 && t < 8.0);

      var mo = A.out(A.seg(t, 10.1, 10.35)) * (1 - A.seg(t, 11.1, 11.25));
      menu.open(mo);
      menu.hover(mo > 0.6 ? p : null, spots);
      A.cls(menu.items.everyday, 'is-on', true);
      A.cls(a.trayIcon, 'is-hot', t > 9.8 && t < 11.1);

      var side = desk.side, k = A.io(A.seg(t, 11.3, 11.9));
      A.show(side.face, 1 - k);
      A.show(side.away, k);
      A.show(side.res, 1 - k);
      A.show(side.state, Math.abs(2 * k - 1));
      A.text(side.stateText, k < 0.5 ? 'In use' : 'Showing the Mac');
      A.cls(side.state.firstChild, 'is-off', k >= 0.5);
      A.text(badge, k < 0.5 ? 'This PC' : 'Mac');
      A.cls(badge, 'is-away', k >= 0.5);
    };
  }
});
