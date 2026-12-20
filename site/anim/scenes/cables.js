/* Computers and cables: draw a cable from a computer to a socket, then add a switch in between.
   Curves are the same plain bezier the app draws, with a dark gap where one cable passes over another. */
GlanceAnim.scene('cables', {
  duration: 7,
  label: 'On the Computers and cables screen the pointer drags a cable from the work laptop to the left monitor HDMI socket. It adds a switch, drags from the switch to the right monitor, then from the home PC to the switch.',
  build: function (layer, A) {
    'use strict';
    var BLUE = '#4cc2ff', GREEN = '#6ccb5f', GREY = '#9a9a9a';
    var root = A.el(layer, 'div.ga-wiring');
    A.el(root, 'div.ga-wr-h', 'Computers and cables');
    A.el(root, 'div.ga-wr-p', 'Drag from the dot on a computer to a socket on a monitor. Add a switch if a monitor goes through a push-button box or KVM.');
    A.el(root, 'div.ga-btn-done', 'Done');
    var bar = A.el(root, 'div.ga-wirebar');
    A.el(bar, 'div.ga-addgo', A.icon('plus', 11) + '<span>Add a computer</span>');
    var addSwitch = A.el(bar, 'div.ga-addgo', A.icon('plus', 11) + '<span>Add a switch or KVM</span>');

    var wires = A.el(root, 'div.ga-wires');
    var cables = A.svg(wires, 'svg', { 'class': 'ga-cables', viewBox: '0 0 688 336' });
    A.el(wires, 'div.ga-col-h', 'Computers').style.left = '16px';
    A.el(wires, 'div.ga-col-h', 'Screens').style.left = '462px';

    function node(r, extra, html) {
      var n = A.el(wires, 'div.ga-node' + extra, html);
      n.style.left = r[0] + 'px'; n.style.top = r[1] + 'px'; n.style.width = r[2] + 'px';
      if (r[3]) n.style.height = r[3] + 'px';
      return n;
    }
    function words(name, sub) { return '<div><div class="ga-node-name">' + name + '</div><div class="ga-node-sub">' + sub + '</div></div>'; }
    node([16, 36, 204, 50], '.is-self', A.icon('pc', 18) + words('Home PC', 'Its cables are worked out for you') + '<span class="ga-thispc">This PC</span>');
    node([16, 98, 204, 50], '', A.icon('laptop', 18) + words('Work laptop', 'Drag from the dot'));
    var box = node([262, 250, 150, 46], '.is-switch', A.icon('swap', 16) + words('Switch', '<span data-count>No in · none out</span>'));
    var counted = box.querySelector('[data-count]');
    var face = '<span class="ga-peek"><span class="ga-mon-w1"></span><span class="ga-mon-w2"></span><span class="ga-mon-tb"></span></span>';
    function head(name) { return '<div class="ga-screenhead">' + face + '<div><div class="ga-node-name">' + name + '</div><div class="ga-node-sub"><span class="ga-dot"></span> In use</div></div></div>'; }
    var now = '<span class="ga-now">Showing now</span>';
    var left = node([462, 36, 210, 0], '.ga-screen-node.ga-blue', head('Left monitor') +
      '<div class="ga-port is-now" data-port="dp"><span>DisplayPort</span>' + now + '</div>' +
      '<div class="ga-port" data-port="hdmi"><span>HDMI</span><span class="ga-plugged">Plugged in</span></div>');
    var right = node([462, 164, 210, 0], '.ga-screen-node.ga-green', head('Right monitor') +
      '<div class="ga-port is-now" data-port="hdmi"><span>HDMI</span>' + now + '</div>');
    var leftHdmi = left.querySelector('[data-port="hdmi"]');
    var plugged = leftHdmi.querySelector('.ga-plugged');

    /* spots, in the wiring box's own pixels */
    var origin = A.at(wires, 0, 0);
    function portY(port) { return A.at(port, 0, 0.5)[1] - origin[1] - 1; }
    var spot = {
      home: [220, 61], laptop: [220, 123], boxIn: [262, 273], boxOut: [412, 273],
      leftDp: [462, portY(left.querySelector('[data-port="dp"]'))],
      leftHdmi: [462, portY(leftHdmi)],
      rightHdmi: [462, portY(right.querySelector('[data-port="hdmi"]'))]
    };
    function plug(at, tint) {
      var p = A.el(wires, 'div.ga-plug' + (tint ? '.ga-' + tint : ''));
      p.style.left = at[0] + 'px'; p.style.top = at[1] + 'px';
      return p;
    }
    plug(spot.home); plug(spot.laptop);
    var boxPlugIn = plug(spot.boxIn), boxPlugOut = plug(spot.boxOut);
    A.cls(plug(spot.leftDp, 'blue'), 'is-fed', true);
    var hdmiPlug = plug(spot.leftHdmi, 'blue');
    A.cls(plug(spot.rightHdmi, 'green'), 'is-fed', true);

    function curve(a, b) {
      var k = Math.max(40, Math.abs(b[0] - a[0]) / 2);
      return 'M' + a[0] + ',' + a[1] + ' C' + (a[0] + k) + ',' + a[1] + ' ' + (b[0] - k) + ',' + b[1] + ' ' + b[0] + ',' + b[1];
    }
    function cable(a, b, colour) {
      var g = A.svg(cables, 'g', {});
      A.svg(g, 'path', { 'class': 'ga-edge', d: curve(a, b) });
      A.svg(g, 'path', { d: curve(a, b), stroke: colour });
      return g;
    }
    cable(spot.home, spot.leftDp, BLUE);
    var direct = cable(spot.home, spot.rightHdmi, GREEN);
    var c3 = cable(spot.laptop, spot.leftHdmi, BLUE);
    var c4 = cable(spot.boxOut, spot.rightHdmi, GREEN);
    var c5 = cable(spot.home, spot.boxIn, GREY);
    var loose = A.svg(cables, 'path', { 'class': 'ga-loose' });

    function on(name) { return [origin[0] + 1 + spot[name][0], origin[1] + 1 + spot[name][1]]; }
    var add = A.at(addSwitch, 0.5, 0.55);
    var k = [on('laptop'), on('leftHdmi'), on('boxOut'), on('rightHdmi'), on('home'), on('boxIn')];
    var drags = [[0.6, 1.5, 'laptop'], [3.1, 3.85, 'boxOut'], [4.55, 5.15, 'home']];
    var cur = A.cursor(layer, {
      keys: [[0, 330, 330], [0.5, k[0][0], k[0][1]], [0.65, k[0][0], k[0][1]], [1.4, k[1][0], k[1][1]], [1.6, k[1][0], k[1][1]],
        [2.1, add[0], add[1]], [2.45, add[0], add[1]], [3.0, k[2][0], k[2][1]], [3.15, k[2][0], k[2][1]], [3.75, k[3][0], k[3][1]], [3.95, k[3][0], k[3][1]],
        [4.45, k[4][0], k[4][1]], [4.6, k[4][0], k[4][1]], [5.05, k[5][0], k[5][1]], [5.3, k[5][0], k[5][1]], [6.1, k[5][0] + 60, k[5][1] + 34]],
      clicks: [0.6, 2.25, 3.1, 4.55],
      holds: drags.map(function (d) { return [d[0], d[1]]; })
    });

    return function (t) {
      var p = cur(t);
      var local = [p.x - origin[0] - 1, p.y - origin[1] - 1];
      var dragging = null;
      drags.forEach(function (d) { if (t >= d[0] && t < d[1]) dragging = d[2]; });
      if (dragging) loose.setAttribute('d', curve(spot[dragging], local));
      A.show(loose, dragging ? 1 : 0);

      A.show(c3, t >= 1.5 ? 1 : 0);
      A.cls(hdmiPlug, 'is-fed', t >= 1.5);
      A.show(plugged, t >= 1.5 ? 1 : 0);
      A.cls(leftHdmi, 'is-drop', t > 1.15 && t < 1.5);

      var pop = A.out(A.seg(t, 2.3, 2.55));
      A.show(box, pop);
      box.style.transform = 'scale(' + A.lerp(0.9, 1, pop).toFixed(4) + ')';
      A.show(boxPlugIn, pop); A.show(boxPlugOut, pop);
      A.cls(addSwitch, 'is-hot', t > 1.95 && t < 2.6);

      A.show(c4, t >= 3.85 ? 1 : 0);
      A.show(direct, 1 - A.seg(t, 3.85, 4.05));
      A.show(c5, t >= 5.15 ? 1 : 0);
      A.cls(box, 'is-drop', t > 4.85 && t < 5.15);
      A.text(counted, t < 3.85 ? 'No in · none out' : t < 5.15 ? 'No in · 1 out' : '1 in · 1 out');
    };
  }
});
