/* Help guide, make your first scene: rename Current, make a new scene, move a screen,
   pick sound, a picture and a shortcut, then switch from the tray and keep it. */
GlanceAnim.scene('guide-first-scene', {
  duration: 18.5,
  label: 'Glance opens from the tray with one scene called Current. It is renamed Desk. New scene from this one makes a second scene. The side monitor is dragged into line, the sound output is set to Headphones, an amber picture and the shortcut Alt + 2 are chosen. The new scene is picked from the tray menu and Keep it is pressed.',
  steps: [[0, 'Open Glance from the tray'], [2.4, 'Rename Current'], [4.6, 'Press New scene'], [6.4, 'Click a screen, drag it into place'], [8.8, 'Pick a sound output'], [10.8, 'Give it a picture and a shortcut'], [13.4, 'Switch to it from the tray, then Keep it']],
  build: function (layer, A) {
    'use strict';
    var a = A.appWindow(layer, { scenes: ['Current', 'New scene'] });
    var first = a.scenes.Current, second = a.scenes['New scene'];
    var firstName = first.querySelector('.ga-sb-t');

    var v = a.view();
    v.style.padding = '0';
    var head = A.el(v, 'div.ga-h', 'Current');
    head.style.margin = '16px 0 0 20px';
    var sizer = A.el(v, 'div.ga-sizer');
    var map = A.el(sizer, 'div.ga-map');
    var desk = A.desk(map);

    var panel = A.el(v, 'div.ga-panel');
    A.el(panel, 'div.ga-side-h', 'Name');
    var field = A.el(panel, 'div.ga-field', 'Current');
    A.el(panel, 'div.ga-side-h', 'Sound');
    var sound = A.el(panel, 'div.ga-select', '<span>Speakers</span>' + A.icon('down', 12));
    var soundText = sound.firstChild;
    A.el(panel, 'div.ga-side-h', 'Picture');
    var pics = A.el(panel, 'div.ga-pics');
    var pic = ['blue', 'green', 'amber', 'coral'].map(function (tint, i) { return A.el(pics, 'div.ga-pic.ga-' + tint + (i ? '' : '.is-on')); });
    A.el(panel, 'div.ga-side-h', 'Shortcut');
    var keys = A.el(panel, 'div.ga-field', '');
    var list = A.el(panel, 'div.ga-list');
    var opts = ['Speakers', 'Headphones', 'Living room TV'].map(function (n) { return A.el(list, 'div.ga-opt', n); });

    /* the tray menu and the "keep this?" screen */
    var menu = A.menu(layer, [{ id: 'desk', name: 'Desk', sub: 'Alt + 1', tints: ['blue', 'green'] }, { id: 'next', name: 'New scene', sub: 'Alt + 2', tints: ['blue', 'green'] }, '-', { id: 'open', plain: 'Open Glance' }, { id: 'quit', plain: 'Quit' }]);
    var keep = A.el(layer, 'div.ga-screen');
    keep.style.height = '414px';
    A.el(keep, 'div.ga-dim');
    var card = A.el(keep, 'div.ga-keep');
    A.el(card, 'div.ga-keep-h', 'Keep this?');
    var countLine = A.el(card, 'div.ga-keep-p', 'Your screens go back to how they were in <span class="ga-keep-n">15</span> seconds.');
    var count = countLine.querySelector('.ga-keep-n');
    var btns = A.el(card, 'div.ga-keep-btns');
    var yes = A.el(btns, 'div.ga-keep-btn.ga-keep-yes', 'Keep it<span>Enter</span>');
    A.el(btns, 'div.ga-keep-btn', 'Go back<span>Esc</span>');
    var bar = A.el(card, 'div.ga-keep-bar');

    /* measure, with everything laid out */
    desk.set(0);
    var sr = A.rect(sound), vr = A.rect(panel);
    list.style.left = (sr[0] - vr[0]) + 'px'; list.style.top = (sr[3] - vr[1] + 3) + 'px'; list.style.width = (sr[2] - sr[0]) + 'px';
    var spots = menu.rows.map(A.rect);
    var P = {
      tray: A.at(a.trayIcon, 0.45, 0.45), field: A.at(field, 0.6, 0.5), add: A.at(a.newScene, 0.3, 0.5),
      side: A.at(desk.side.el, 0.5, 0.45), sound: A.at(sound, 0.5, 0.5), head: A.at(opts[1], 0.4, 0.5),
      amber: A.at(pic[2], 0.5, 0.5), keys: A.at(keys, 0.5, 0.5), next: A.at(menu.items.next, 0.5, 0.55), yes: A.at(yes, 0.4, 0.5)
    };
    var lift = 30 * 0.8; /* the side monitor moves up 30 map pixels, drawn at 0.8 */
    var cur = A.cursor(layer, {
      keys: [[0, 520, 300], [0.4, 520, 300], [0.75, P.tray[0], P.tray[1]], [1.1, P.tray[0], P.tray[1]], [2.0, 470, 300],
        [2.8, P.field[0], P.field[1]], [4.4, P.field[0], P.field[1]], [5.0, P.add[0], P.add[1]], [5.8, P.add[0], P.add[1]],
        [6.8, P.side[0], P.side[1]], [7.2, P.side[0], P.side[1]], [8.0, P.side[0], P.side[1] - lift], [8.6, P.side[0], P.side[1] - lift],
        [9.3, P.sound[0], P.sound[1]], [9.6, P.sound[0], P.sound[1]], [10.0, P.head[0], P.head[1]], [10.6, P.head[0], P.head[1]],
        [11.2, P.amber[0], P.amber[1]], [11.6, P.amber[0], P.amber[1]], [12.0, P.keys[0], P.keys[1]], [13.4, P.keys[0], P.keys[1]],
        [13.9, P.tray[0], P.tray[1]], [14.2, P.tray[0], P.tray[1]], [14.8, P.next[0], P.next[1]], [15.4, P.next[0], P.next[1]],
        [16.0, P.yes[0], P.yes[1]], [17.2, P.yes[0] + 40, P.yes[1] + 60]],
      clicks: [0.85, 2.95, 5.15, 7.2, 9.45, 10.2, 11.4, 12.1, 14.05, 15.0, 16.4],
      holds: [[7.2, 8.0]]
    });

    return function (t) {
      A.show(a.el, A.seg(t, 1.0, 1.4));
      A.cls(a.trayIcon, 'is-hot', (t > 0.6 && t < 1.2) || (t > 13.8 && t < 15.1));

      /* rename, then a new scene */
      var name = t < 3.2 ? 'Current' : t < 3.45 ? '' : 'Desk'.slice(0, Math.round(4 * A.seg(t, 3.45, 4.0)));
      A.cls(field, 'is-lit', (t > 2.95 && t < 4.4) || (t > 12.1 && t < 13.2));
      A.text(firstName, t < 4.0 ? 'Current' : 'Desk');
      var made = t >= 5.3;
      A.show(second, made ? 1 : 0);
      A.cls(a.newScene, 'is-hot', t > 4.9 && t < 5.3);
      a.pick(made ? second : first);
      A.text(field, made ? 'New scene' : name);
      A.text(head, made ? 'New scene' : t < 4.0 ? 'Current' : 'Desk');

      /* drag the side monitor up into line with the main one */
      desk.set(0);
      var k = A.io(A.seg(t, 7.2, 8.0));
      desk.side.place([236, 64 - 30 * k, 152, 89], 1);
      A.show(desk.side.sel, t > 7.2 && t < 8.6 ? 1 : 0);
      A.cls(desk.side.el, 'is-held', t > 7.2 && t < 8.0);

      /* sound */
      var open = A.seg(t, 9.5, 9.6) * (1 - A.seg(t, 10.25, 10.35));
      A.show(list, open);
      A.cls(sound, 'is-lit', open > 0);
      A.cls(opts[1], 'is-hot', t > 9.9 && t < 10.3);
      A.cls(opts[0], 'is-on', t < 10.2);
      A.cls(opts[1], 'is-on', t >= 10.2);
      A.text(soundText, t >= 10.2 ? 'Headphones' : 'Speakers');

      /* picture and shortcut */
      A.cls(pic[0], 'is-on', t < 11.4);
      A.cls(pic[2], 'is-on', t >= 11.4);
      A.text(keys, t < 12.5 ? '' : t < 12.8 ? 'Alt +' : 'Alt + 2');

      /* the tray, then keep it */
      var mo = A.out(A.seg(t, 14.1, 14.35)) * (1 - A.seg(t, 15.05, 15.2));
      menu.open(mo);
      var p = cur(t);
      menu.hover(mo > 0.6 ? p : null, spots);
      A.cls(menu.items.desk, 'is-on', true);
      var ko = A.seg(t, 15.3, 15.55) * (1 - A.seg(t, 16.45, 16.7));
      A.show(keep, ko);
      var left = 15 - Math.max(0, t - 15.3);
      A.text(count, String(Math.ceil(left)));
      bar.style.transform = 'scaleX(' + (left / 15).toFixed(4) + ')';
      A.cls(yes, 'is-hot', t > 16.0 && t < 16.5);
    };
  }
});
