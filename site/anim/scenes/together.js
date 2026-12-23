/* A shared monitor goes from the home PC to the work laptop and comes back again,
   all from the tray menu on the home PC. */
GlanceAnim.scene('together', {
  duration: 11,
  label: 'A home PC, a work laptop and one monitor plugged into both. In the tray menu on the home PC, Side monitor has a button that says Send to Work laptop. After a click the monitor goes dark, then shows the work laptop, and the button becomes Bring back. A second click asks the work laptop over the home network, and the monitor returns to the home PC.',
  steps: [[0.2, 'One monitor, plugged into both computers'], [1.9, 'Send it, and it shows the work laptop'], [5.2, 'Bring it back'], [6.2, 'Glance asks the laptop to hand it over'], [7.8, 'Back on the home PC']],
  build: function (layer, A) {
    'use strict';
    A.el(layer, 'div.ga-room');

    /* cables: the live one is green. The dashed line is the home network. */
    var wires = A.svg(layer, 'svg', { 'class': 'ga-tg-wires', viewBox: '0 0 720 450' });
    var toPc = A.svg(wires, 'path', { d: 'M330,96 C362,96 374,118 406,118' });
    var toLap = A.svg(wires, 'path', { d: 'M670,120 C712,150 712,340 634,361' });
    var net = A.svg(wires, 'path', { 'class': 'is-net', d: 'M334,306 L446,306' });

    var pc = A.el(layer, 'div.ga-tg-pc');
    var menu = A.el(pc, 'div.ga-menu.is-tight');
    function scene(name, sub, pic, on) {
      A.el(menu, 'div.ga-mi' + (on ? '.is-on' : ''), A.pic(pic) + '<span class="ga-mi-text"><span class="ga-mi-name">' + name + '</span><br><span class="ga-mi-sub">' + sub + '</span></span><span class="ga-mi-tick">' + A.icon('tick', 14) + '</span>');
    }
    scene('Everyday', 'Alt + 1', 'desk', true);
    scene('Couch', 'Alt + 3', 'pad');
    A.el(menu, 'div.ga-menu-hr');
    A.el(menu, 'div.ga-menu-h', 'Shared monitors');
    A.moveRow(menu, 'blue', 'Main monitor', 'Work laptop');
    var side = A.moveRow(menu, 'green', 'Side monitor', 'Work laptop');
    A.el(menu, 'div.ga-menu-hr');
    A.machRow(menu, 'laptop', 'Work laptop', 'Using At the desk');
    var bar = A.el(pc, 'div.ga-taskbar');
    A.el(bar, 'span.ga-traydot');
    A.el(bar, 'span.ga-trayicon', A.icon('logo', 14));

    /* what each computer draws on a screen */
    function face(parent, kind, tag) {
      var f = A.el(parent, 'div.ga-tg-face.is-' + kind);
      var big = A.el(f, 'i'), small = A.el(f, 'i');
      big.style.cssText = 'left:9%;top:24%;width:48%;height:52%;background:' + (kind === 'pc' ? '#15212e' : '#f1e6cf');
      small.style.cssText = 'left:62%;top:32%;width:29%;height:40%;background:' + (kind === 'pc' ? '#4a6c96' : '#c99a45');
      A.el(f, 'div.ga-taskbar');
      if (tag) A.el(f, 'div.ga-tg-tag', tag);
      return f;
    }
    var mon = A.el(layer, 'div.ga-tg-mon');
    var fromLap = face(mon, 'lap', 'Work laptop'), fromPc = face(mon, 'pc', 'Home PC');
    A.el(layer, 'div.ga-tg-stand'); A.el(layer, 'div.ga-tg-foot');
    var lap = A.el(layer, 'div.ga-tg-lap');
    face(lap, 'lap');
    A.el(layer, 'div.ga-tg-base');

    function name(text, x, y, w) {
      var c = A.el(layer, 'div.ga-tg-cap', text);
      c.style.left = x + 'px'; c.style.top = y + 'px'; c.style.width = w + 'px';
      return c;
    }
    name('Home PC', 20, 376, 312);
    name('Side monitor', 404, 212, 268);
    name('Work laptop', 440, 372, 196);
    var netName = name('Home network', 334, 286, 112);
    netName.style.fontSize = '9.5px'; netName.style.fontWeight = '400';
    var pulse = A.el(layer, 'div.ga-pulse');

    var at = A.at(side.btn, 0.62, 0.6);
    var cur = A.cursor(layer, {
      keys: [[0, 250, 120], [0.5, 250, 120], [1.3, at[0], at[1]], [2.2, at[0], at[1]], [3.0, at[0] - 24, at[1] + 58], [4.6, at[0] - 24, at[1] + 58], [5.3, at[0], at[1]], [6.2, at[0], at[1]], [7.2, at[0] - 40, at[1] + 70]],
      clicks: [1.7, 5.7]
    });

    return function (t) {
      /* there: dark at 2.0, the laptop's picture by 2.9. back: dark at 6.9, the PC's by 7.8 */
      var gone = t >= 2.0 && t < 7.4;
      A.show(fromPc, t < 5 ? 1 - A.seg(t, 1.9, 2.05) : A.seg(t, 7.6, 7.9));
      A.show(fromLap, A.seg(t, 2.6, 2.9) * (1 - A.seg(t, 6.9, 7.05)));
      A.cls(toPc, 'is-live', !gone);
      A.cls(toLap, 'is-live', t >= 2.3 && t < 6.95);

      var asking = t >= 5.75 && t < 7.7;
      side.away(t >= 2.7 && t < 7.7, asking ? 'Asking Work laptop' : null);
      A.cls(side.send, 'is-hot', t > 1.3 && t < 2.2);
      A.cls(side.bring, 'is-hot', t > 5.2 && t < 6.2);
      side.btn.style.opacity = (t >= 1.75 && t < 2.7) || asking ? 0.45 : 1;

      /* the question crosses the home network */
      net.style.stroke = asking && t < 7 ? '#4cc2ff' : '';
      var u = A.seg(t, 5.95, 6.65);
      pulse.style.transform = 'translate(' + A.lerp(334, 446, A.io(u)).toFixed(2) + 'px,306px)';
      A.show(pulse, u > 0 && u < 1 ? Math.min(1, 5 * u, 5 * (1 - u)) : 0);
      cur(t);
    };
  }
});
