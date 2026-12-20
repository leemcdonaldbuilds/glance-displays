/* Keep it or go back: a new layout asks on every screen and undoes itself if nobody answers.
   The top of the picture is the screen. The strip under it is a note, not part of the app:
   it shows which displays are on and says what just happened. */
GlanceAnim.scene('keep', {
  duration: 7,
  label: 'A new layout asks Keep this? with a countdown. First the pointer presses Keep it and the layout stays. Then another new layout asks, nobody answers, the count reaches nothing and the screens go back.',
  build: function (layer, A) {
    'use strict';
    var screen = A.el(layer, 'div.ga-screen');
    A.el(screen, 'div.ga-wall');
    var dim = A.el(screen, 'div.ga-dim');
    var card = A.el(screen, 'div.ga-keep',
      '<div class="ga-keep-h">Keep this?</div>' +
      '<div class="ga-keep-p">Your screens go back to how they were in <span class="ga-keep-n">15</span> <span class="ga-keep-u">seconds</span>.</div>' +
      '<div class="ga-keep-btns"><div class="ga-keep-btn ga-keep-yes">Keep it<span>Enter</span></div><div class="ga-keep-btn">Go back<span>Esc</span></div></div>' +
      '<div class="ga-keep-bar"></div>');
    var count = card.querySelector('.ga-keep-n');
    var unit = card.querySelector('.ga-keep-u');
    var bar = card.querySelector('.ga-keep-bar');
    var yes = card.querySelector('.ga-keep-yes');

    var note = A.el(layer, 'div.ga-note');
    var mini = A.el(note, 'div.ga-mini');
    function small(tint, r) {
      var d = A.el(mini, 'div.ga-mini-d.ga-' + tint);
      d.style.left = r[0] + 'px'; d.style.width = r[1] + 'px'; d.style.height = r[2] + 'px';
      return A.el(d, 'div.ga-mini-f');
    }
    var main = small('blue', [0, 62, 37]), side = small('green', [66, 42, 26]), tv = small('coral', [112, 38, 24]);
    var words = A.el(note, 'div.ga-note-text');
    var lines = [
      ['Couch is a new layout, so every screen asks', 'Press Keep it, or do nothing and your screens go back.'],
      ['Kept', 'Glance will not ask about this layout again.'],
      ['All three is new too, and this time nobody answers', 'These are the last 3 of its 15 seconds.'],
      ['Went back', 'Nobody answered, so the screens are how they were.']
    ].map(function (pair) {
      return A.el(words, 'div.ga-note-line', '<div class="ga-note-a">' + pair[0] + '</div><div class="ga-note-b">' + pair[1] + '</div>');
    });

    var to = A.at(yes, 0.55, 0.6);
    var cur = A.cursor(layer, {
      keys: [[0, 520, 330], [0.4, 520, 330], [1.2, to[0], to[1]], [1.9, to[0], to[1]], [2.6, to[0] + 60, to[1] + 90]],
      clicks: [1.5],
      seen: function (t) { return 1 - A.seg(t, 2.2, 2.6); }
    });

    return function (t) {
      /* first ask: 15, 14, then Keep it. Second ask: 3, 2, 1, then back. */
      var first = 1 - A.seg(t, 1.6, 1.8);
      var second = A.seg(t, 2.6, 2.8) * (1 - A.seg(t, 5.8, 6.0));
      var asking = Math.max(first, second);
      var left = t < 2.2 ? 15 - Math.floor(t) : Math.max(1, 3 - Math.floor(Math.max(0, t - 2.8)));
      var exact = t < 2.2 ? 15 - t : Math.max(0, 3 - (t - 2.8));
      A.text(count, String(left));
      A.text(unit, left === 1 ? 'second' : 'seconds');
      bar.style.transform = 'scaleX(' + (exact / 15).toFixed(4) + ')';
      A.show(card, asking);
      A.show(dim, asking);
      card.style.transform = 'scale(' + A.lerp(0.96, 1, asking).toFixed(4) + ')';

      var all = A.io(A.seg(t, 2.55, 2.8)) * (1 - A.io(A.seg(t, 5.85, 6.2)));
      A.show(main, all); A.show(side, all); A.show(tv, 1);

      A.show(lines[0], 1 - A.seg(t, 1.5, 1.65));
      A.show(lines[1], A.seg(t, 1.65, 1.8) * (1 - A.seg(t, 2.45, 2.6)));
      A.show(lines[2], A.seg(t, 2.6, 2.75) * (1 - A.seg(t, 5.7, 5.85)));
      A.show(lines[3], A.seg(t, 5.85, 6.0));

      var p = cur(t);
      A.cls(yes, 'is-hot', first > 0.5 && Math.abs(p.x - to[0]) < 120 && Math.abs(p.y - to[1]) < 36);
    };
  }
});
