/* Help guide, the phone remote: turn it on in Settings, allow private networks, open the
   link on the phone, add it to the home screen, then a tap switches the desk. */
GlanceAnim.scene('guide-phone-remote', {
  duration: 15,
  label: 'In Glance Settings, on the Network tab, the phone remote is turned on. Windows asks about networks and only Private is ticked. Copy phone link is pressed and the page opens on a phone, listing the scenes. The page is added to the phone\'s home screen. Opened from there, a tap on Couch switches the desk: the monitors go off and the TV comes on.',
  steps: [[0, 'Settings, Network, turn on the phone remote'], [3.6, 'Allow private networks only'], [5.8, 'Open the link on your phone'], [8.6, 'Add it to your home screen'], [11.2, 'Tap a scene to switch the desk']],
  build: function (layer, A) {
    'use strict';
    var a = A.appWindow(layer, { scenes: ['Everyday', 'Couch'] });

    var map = a.view();
    var mapName = A.el(map, 'div.ga-h', 'Everyday');
    var sizer = A.el(map, 'div.ga-sizer');
    var desk = A.desk(A.el(sizer, 'div.ga-map'));

    var set = a.view();
    A.el(set, 'div.ga-h', 'Settings');
    var tabs = A.el(set, 'div.ga-tabs');
    var tab = {};
    ['General', 'Sound', 'Network', 'Backup', 'About'].forEach(function (n) { tab[n] = A.el(tabs, 'div.ga-tab', n); });
    var net = A.el(set, 'div');
    net.style.width = '310px';
    A.el(net, 'div.ga-h4', 'Phone remote');
    var state = A.el(net, 'div.ga-p', 'Switch scenes from a phone, a Stream Deck or Home Assistant');
    var ch = A.el(net, 'div.ga-choices.is-two');
    var onC = A.el(ch, 'div.ga-choice', '<b>On</b><small>Devices on your home network can switch scenes, if they have the link</small>');
    var offC = A.el(ch, 'div.ga-choice.is-on', '<b>Off</b><small>Glance listens to nothing on the network</small>');
    var btns = A.el(net, 'div');
    btns.style.marginTop = '10px';
    var copy = A.el(btns, 'div.ga-btn', 'Copy phone link');
    A.el(btns, 'div.ga-btn', 'New key').style.marginLeft = '6px';
    A.el(net, 'div.ga-p', 'Only devices on your network can reach it, and only with the link\'s key.');

    var dlg = A.el(layer, 'div.ga-dialog');
    A.el(dlg, 'div.ga-dialog-h', 'Allow Glance on these networks?');
    A.el(dlg, 'div', 'Windows Firewall has blocked some features of Glance.');
    var priv = A.el(dlg, 'div.ga-check', '<i></i><span>Private networks, such as home</span>');
    A.el(dlg, 'div.ga-check', '<i></i><span>Public networks, such as cafes</span>');
    var allow = A.el(A.el(dlg, 'div.ga-dialog-btns'), 'div.ga-btn.is-primary', 'Allow');
    var toast = A.el(layer, 'div.ga-toast', '<b>Link copied.</b> <span>Open it on your phone</span>');

    var phone = A.el(layer, 'div.ga-phone');
    A.el(phone, 'div.ga-ph-title', 'Glance');
    A.el(phone, 'div.ga-ph-label', 'Scenes');
    var rows = {};
    ['Everyday', 'Focus', 'Couch'].forEach(function (n) { rows[n] = A.el(phone, 'div.ga-ph-row', '<span>' + n + '</span><span class="ga-ph-now">Now</span>'); });
    A.el(phone, 'div.ga-ph-label', 'Screens');
    A.el(phone, 'div.ga-ph-card.ga-blue', '<div class="ga-ph-cardhead"><span class="ga-sw"></span><span>Main monitor</span><span>On this PC</span></div><div class="ga-ph-btns"><div class="ga-ph-btn is-now">This PC<span>DisplayPort</span></div><div class="ga-ph-btn">Turn off</div></div>');
    var sheet = A.el(phone, 'div.ga-sheet');
    A.el(sheet, 'div.ga-sheet-row', 'Copy link');
    var addHome = A.el(sheet, 'div.ga-sheet-row', 'Add to home screen');
    A.el(sheet, 'div.ga-sheet-row', 'Share');
    var home = A.el(phone, 'div.ga-home');
    ['Clock', 'Photos', 'Music', 'Maps', 'Mail', 'Notes'].forEach(function (n) { A.el(home, 'div.ga-home-app', '<i></i>' + n); });
    var gl = A.el(home, 'div.ga-home-app.is-glance', '<i>' + A.icon('logo', 18) + '</i>Glance');

    var P = { gear: A.at(a.gear, 0.5, 0.5), net: A.at(tab.Network, 0.5, 0.5), on: A.at(onC, 0.4, 0.4), allow: A.at(allow, 0.5, 0.5), copy: A.at(copy, 0.5, 0.5) };
    var T = { add: A.at(addHome, 0.4, 0.5), gl: A.at(gl, 0.5, 0.35), couch: A.at(rows.Couch, 0.4, 0.5) };
    var mouse = A.cursor(layer, {
      keys: [[0, 420, 320], [0.2, 420, 320], [0.6, P.gear[0], P.gear[1]], [0.9, P.gear[0], P.gear[1]], [1.3, P.net[0], P.net[1]], [1.7, P.net[0], P.net[1]], [2.3, P.on[0], P.on[1]], [3.6, P.on[0], P.on[1]],
        [4.6, P.allow[0], P.allow[1]], [5.3, P.allow[0], P.allow[1]], [6.0, P.copy[0], P.copy[1]], [7.0, P.copy[0], P.copy[1]]],
      clicks: [0.7, 1.5, 2.5, 4.9, 6.2],
      seen: function (t) { return 1 - A.seg(t, 7.0, 7.3); }
    });
    var finger = A.cursor(layer, {
      touch: true,
      keys: [[0, T.add[0] + 20, T.add[1] + 60], [9.0, T.add[0] + 20, T.add[1] + 60], [9.5, T.add[0], T.add[1]], [10.0, T.add[0], T.add[1]], [11.4, T.gl[0], T.gl[1]], [11.9, T.gl[0], T.gl[1]],
        [12.5, T.couch[0], T.couch[1]], [13.4, T.couch[0], T.couch[1]], [14.0, T.couch[0] + 20, T.couch[1] + 80]],
      clicks: [9.7, 11.6, 12.7],
      seen: function (t) { return A.seg(t, 8.9, 9.2) * (1 - A.seg(t, 13.6, 14.0)); }
    });

    return function (t) {
      var inSet = t >= 0.8 && t < 11.0;
      A.show(set, inSet ? 1 : 0);
      A.show(map, inSet ? 0 : 1);
      A.cls(a.gear, 'is-hot', t > 0.4 && t < 0.8);
      a.pick(inSet ? null : a.scenes[t >= 12.75 ? 'Couch' : 'Everyday']);
      A.cls(tab.General, 'is-on', t < 1.55);
      A.cls(tab.Network, 'is-on', t >= 1.55);
      A.show(net, t >= 1.55 ? 1 : 0);
      var on = t >= 2.5;
      A.cls(onC, 'is-on', on); A.cls(offC, 'is-on', !on);
      A.cls(onC, 'is-hot', t > 2.2 && t < 2.5);
      A.text(state, on ? 'On at 192.168.1.20' : 'Switch scenes from a phone, a Stream Deck or Home Assistant');
      A.show(btns, on ? 1 : 0);
      A.cls(copy, 'is-hot', t > 5.9 && t < 6.3);

      A.show(dlg, A.seg(t, 3.7, 3.95) * (1 - A.seg(t, 5.0, 5.2)));
      A.cls(priv, 'is-on', t >= 4.3);
      A.cls(allow, 'is-hot', t > 4.6 && t < 5.0);
      A.show(toast, A.seg(t, 6.3, 6.5) * (1 - A.seg(t, 7.6, 7.9)));

      var ph = A.out(A.seg(t, 7.0, 7.6));
      A.show(phone, ph);
      phone.style.transform = 'translateY(' + ((1 - ph) * 40).toFixed(1) + 'px)';
      var sh = A.out(A.seg(t, 8.8, 9.1)) * (1 - A.seg(t, 9.8, 10.0));
      A.show(sheet, sh);
      sheet.style.transform = 'translateY(' + ((1 - sh) * 60).toFixed(1) + 'px)';
      A.cls(addHome, 'is-hot', t > 9.5 && t < 9.9);
      A.show(home, A.seg(t, 9.9, 10.2) * (1 - A.seg(t, 11.7, 11.9)));

      var tapped = t >= 12.75;
      A.cls(rows.Everyday, 'is-now', !tapped);
      A.cls(rows.Couch, 'is-now', tapped);
      A.cls(rows.Couch, 'is-hot', t > 12.6 && t < 13.0);
      var k = A.seg(t, 12.9, 13.9);
      desk.set(k);
      A.swap(mapName, 'Everyday', 'Couch', A.seg(t, 12.9, 13.3));
      mouse(t); finger(t);
    };
  }
});
