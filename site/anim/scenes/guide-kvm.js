/* Help guide, KVMs and switch boxes: add a switch, wire both computers into it and it into
   the monitor, then the monitor's page warns that the box picks the computer. */
GlanceAnim.scene('guide-kvm', {
  duration: 13,
  label: 'On Computers and cables, Add a switch or KVM is pressed and the new box is named Desk KVM. Cables are drawn from This PC and from the Mac into it, then from it to the main monitor\'s HDMI 1 socket, which now reads This PC or Mac, through Desk KVM. The monitor\'s page then shows a caution note: the box picks which computer shows there.',
  steps: [[0, 'Press Add a switch and name it'], [2.8, 'Draw a cable from each computer into it'], [5.9, 'Draw a cable from it to the monitor'], [8.4, 'The monitor\'s page now warns about the box']],
  build: function (layer, A) {
    'use strict';
    var a = A.appWindow(layer, { scenes: ['Everyday', 'Couch'] });
    var GREY = '#9a9a9a', BLUE = '#4cc2ff';

    var wv = a.view();
    A.el(wv, 'div.ga-h', 'Computers and cables');
    var add = A.el(wv, 'div.ga-addgo', A.icon('plus', 11) + '<span>Add a switch or KVM</span>');
    add.style.position = 'absolute'; add.style.right = '20px'; add.style.top = '16px';
    var w = A.wiring(wv, [20, 50, 510, 300]);
    var face = '<span class="ga-peek"><span class="ga-mon-w1"></span><span class="ga-mon-w2"></span><span class="ga-mon-tb"></span></span>';
    w.node([16, 30, 160, 50], '.is-self', A.icon('pc', 18) + w.words('This PC', 'Worked out for you') + '<span class="ga-thispc">This PC</span>');
    w.node([16, 110, 160, 50], '', A.icon('laptop', 18) + w.words('Mac', 'Drag from the dot'));
    var kvm = w.node([196, 214, 126, 46], '.is-switch', A.icon('swap', 16) + '<div><div class="ga-node-name">Switch</div><div class="ga-node-sub">Switch box</div></div>');
    var kvmName = kvm.querySelector('.ga-node-name');
    var scr = w.node([334, 30, 166, 0], '.ga-screen-node.ga-blue', '<div class="ga-screenhead">' + face + '<div><div class="ga-node-name">Main monitor</div><div class="ga-node-sub"><span class="ga-dot"></span> In use</div></div></div>' +
      '<div class="ga-port is-now" data-p="dp"><span>DisplayPort</span><span class="ga-now">Showing now</span></div>' +
      '<div class="ga-port" data-p="h1"><span>HDMI 1</span></div><div class="ga-node-sub" data-via>Nothing plugged in</div>');
    var h1 = scr.querySelector('[data-p="h1"]'), via = scr.querySelector('[data-via]');
    via.style.margin = '-2px 0 2px'; via.style.whiteSpace = 'normal';

    /* the monitor's page afterwards */
    var page = a.view();
    A.el(page, 'div.ga-h', 'Main monitor');
    A.el(page, 'div.ga-h4', 'Inputs');
    A.el(page, 'div.ga-card', '<div class="ga-card-t"><b>DisplayPort</b><small>This PC</small></div><span class="ga-now">Showing now</span>');
    A.el(page, 'div.ga-card', '<div class="ga-card-t"><b>HDMI 1</b><small>This PC or Mac, through Desk KVM</small></div>');
    A.el(page, 'div.ga-caution', '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 2 1.5 13.5h13z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M8 6.5v3.2M8 11.4v.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>' +
      '<span>The HDMI 1 socket is fed through Desk KVM. That box picks which computer shows there, so changing this monitor\'s input may not get you the computer you want. Use the button on Desk KVM for that.</span>');

    var origin = A.at(w.el, 0, 0);
    function portY(port) { return A.at(port, 0, 0.5)[1] - origin[1] - 1; }
    var S = { pc: [176, 55], mac: [176, 135], kIn: [196, 237], kOut: [322, 237], dp: [334, portY(scr.querySelector('[data-p="dp"]'))], h1: [334, portY(h1)] };
    w.plug(S.pc); w.plug(S.mac);
    var kIn = w.plug(S.kIn), kOut = w.plug(S.kOut);
    A.cls(w.plug(S.dp, 'blue'), 'is-fed', true);
    var h1Plug = w.plug(S.h1, 'blue');
    w.cable(S.pc, S.dp, BLUE);
    var c1 = w.cable(S.pc, S.kIn, GREY), c2 = w.cable(S.mac, S.kIn, GREY), c3 = w.cable(S.kOut, S.h1, BLUE);
    function on(s) { return [origin[0] + 1 + s[0], origin[1] + 1 + s[1]]; }
    var P = { add: A.at(add, 0.5, 0.55), pc: on(S.pc), mac: on(S.mac), kIn: on(S.kIn), kOut: on(S.kOut), h1: on(S.h1), main: A.at(a.screens['Main monitor'], 0.4, 0.5) };
    var drags = [[3.2, 4.0, 'pc'], [4.6, 5.4, 'mac'], [6.3, 7.1, 'kOut']];
    var cur = A.cursor(layer, {
      keys: [[0, 420, 320], [0.3, 420, 320], [0.7, P.add[0], P.add[1]], [1.1, P.add[0], P.add[1]], [2.8, P.pc[0], P.pc[1]], [3.2, P.pc[0], P.pc[1]], [4.0, P.kIn[0], P.kIn[1]],
        [4.2, P.kIn[0], P.kIn[1]], [4.6, P.mac[0], P.mac[1]], [5.4, P.kIn[0], P.kIn[1]], [5.8, P.kIn[0], P.kIn[1]], [6.3, P.kOut[0], P.kOut[1]], [7.1, P.h1[0], P.h1[1]],
        [7.9, P.h1[0], P.h1[1]], [8.5, P.main[0], P.main[1]], [9.0, P.main[0], P.main[1]], [10.0, P.main[0] + 60, P.main[1] + 70]],
      clicks: [0.8, 3.2, 4.6, 6.3, 8.7],
      holds: drags.map(function (d) { return [d[0], d[1]]; })
    });

    return function (t) {
      var p = cur(t);
      var local = [p.x - origin[0] - 1, p.y - origin[1] - 1];
      var dragging = null;
      drags.forEach(function (d) { if (t >= d[0] && t < d[1]) dragging = d[2]; });
      if (dragging) w.loose.setAttribute('d', w.curve(S[dragging], local));
      A.show(w.loose, dragging ? 1 : 0);

      A.cls(add, 'is-hot', t > 0.5 && t < 0.9);
      var pop = A.out(A.seg(t, 0.9, 1.15));
      A.show(kvm, pop); A.show(kIn, pop); A.show(kOut, pop);
      kvm.style.transform = 'scale(' + A.lerp(0.9, 1, pop).toFixed(4) + ')';
      A.text(kvmName, t < 1.4 ? 'Switch' : 'Desk KVM'.slice(0, Math.max(1, Math.round(8 * A.seg(t, 1.4, 2.2)))));
      A.cls(kvm, 'is-drop', (t > 3.7 && t < 4.0) || (t > 5.1 && t < 5.4));
      A.show(c1, t >= 4.0 ? 1 : 0);
      A.show(c2, t >= 5.4 ? 1 : 0);
      A.show(c3, t >= 7.1 ? 1 : 0);
      A.cls(h1Plug, 'is-fed', t >= 7.1);
      A.cls(h1, 'is-drop', t > 6.8 && t < 7.1);
      A.text(via, t < 7.1 ? 'Nothing plugged in' : 'This PC or Mac, through Desk KVM');
      A.cls(via, 'is-lit', t >= 7.1);

      var pg = t >= 8.8;
      A.show(wv, pg ? 0 : 1);
      A.show(page, pg ? 1 : 0);
      a.pick(pg ? a.screens['Main monitor'] : null);
    };
  }
});
