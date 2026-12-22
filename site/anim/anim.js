/* Glance animations: the player and the parts the scenes share.

   A scene is a drawing of the app built from plain elements, with one function
   render(t) that sets everything that moves for the time t, in seconds. Nothing
   moves by CSS transition, so any moment can be drawn exactly.

   On its own page, a scene plays on a loop. Add ?t=1.25 to the address to freeze
   it at that time, which is how tools/anim/render.mjs takes its frames.

   GlanceAnim.scene(name, { duration, label, build(layer, A) -> render(t) })
   GlanceAnim.mount(host, name) -> { play(), pause(), seek(t), duration, playing() } */
(function () {
  'use strict';

  var W = 720;
  var FADE = 0.4; /* the last moments of each loop fade back to the first frame */
  var scenes = {};
  var players = [];

  /* ---- small maths ---- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function io(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function out(k) { return 1 - Math.pow(1 - k, 3); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function mix(r1, r2, k) { return r1.map(function (v, i) { return lerp(v, r2[i], k); }); }

  /* ---- elements ---- */
  function el(parent, spec, html) {
    var parts = spec.split('.');
    var node = document.createElement(parts[0] || 'div');
    if (parts.length > 1) node.className = parts.slice(1).join(' ');
    if (html != null) node.innerHTML = html;
    if (parent) parent.appendChild(node);
    return node;
  }
  function svg(parent, tag, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    if (parent) parent.appendChild(node);
    return node;
  }
  function box(node, r) {
    node.style.left = r[0] + 'px'; node.style.top = r[1] + 'px';
    node.style.width = r[2] + 'px'; node.style.height = r[3] + 'px';
  }
  function show(node, o) {
    node.style.opacity = o;
    node.style.visibility = o <= 0 ? 'hidden' : 'visible';
  }
  function cls(node, name, on) { node.classList.toggle(name, !!on); }
  function text(node, value) { if (node.textContent !== value) node.textContent = value; }
  /* Fade one piece of text out and the next one in, as k goes from 0 to 1. */
  function swap(node, a, b, k) {
    text(node, k < 0.5 ? a : b);
    node.style.opacity = Math.abs(2 * k - 1);
  }

  var ICONS = {
    logo: '<rect x="2" y="3.5" width="12" height="8" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 3.5v8" stroke="currentColor" stroke-width="1.4"/><rect x="5.5" y="13" width="5" height="1.4" fill="currentColor"/>',
    tick: '<path d="m3.5 8.4 3 3 6-6.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    swap: '<path d="M2.5 5.5h10m-3-3 3 3-3 3M13.5 10.5h-10m3-3-3 3 3 3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>',
    sound: '<path d="M2.5 6.2h2.3L8 3.6v8.8L4.8 9.8H2.5z" fill="currentColor"/><path d="M10 5.8a3 3 0 0 1 0 4.4M11.8 4a5.4 5.4 0 0 1 0 8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>',
    pad: '<rect x="1.5" y="4.5" width="13" height="7.5" rx="3.7" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M4.6 8.2h2.6M5.9 6.9v2.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><circle cx="10.6" cy="8.2" r="0.9" fill="currentColor"/>',
    x: '<path d="m4 4 8 8m0-8-8 8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
    plus: '<path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    down: '<path d="m4 6.2 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    pc: '<rect x="1.5" y="3" width="9" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M4 13h4M6 10v3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><rect x="12" y="4" width="2.6" height="9" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2"/>',
    laptop: '<rect x="3" y="3.5" width="10" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.5 12.5h13" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    left: '<path d="M13 8H3.5m4-4-4 4 4 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    right: '<path d="M3 8h9.5m-4-4 4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    phone: '<rect x="4.6" y="1.8" width="6.8" height="12.4" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M7 11.8h2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>',
    chev: '<path d="m6 4 4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
    min: '<path d="M3 8h10" stroke="currentColor" stroke-width="1.1"/>',
    gear: '<circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4 5 11M11 5l1.4-1.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
    max: '<rect x="3.5" y="3.5" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1.1"/>'
  };
  function icon(name, size) {
    var s = size || 14;
    return '<svg viewBox="0 0 16 16" width="' + s + '" height="' + s + '" aria-hidden="true">' + ICONS[name] + '</svg>';
  }
  var ARROW = '<svg viewBox="0 0 18 22" width="18" height="22" aria-hidden="true"><path d="M2 1.5v16.2l4.3-3.9 2.9 6.6 2.6-1.1-2.9-6.5h5.9z" fill="#ffffff" stroke="#000000" stroke-width="1.2" stroke-linejoin="round"/></svg>';

  /* ---- the drawn pointer ----
     keys: [[t, x, y], ...] where the pointer is at each time, eased in between.
     clicks: [t, ...] times a click lands, each drawn as a ring.
     holds: [[t0, t1], ...] while the button stays down, for drags.
     touch: draw a fingertip circle, not an arrow. seen(t) -> 0..1 hides it. */
  function cursor(layer, o) {
    var ptr = el(layer, 'div.ga-ptr' + (o.touch ? '.ga-touch' : ''), o.touch ? '' : ARROW);
    var clicks = o.clicks || [];
    var holds = o.holds || [];
    var rings = clicks.map(function () { return el(layer, 'div.ga-ripple'); });
    function where(t) {
      var k = o.keys, x = k[0][1], y = k[0][2];
      for (var i = 0; i < k.length - 1; i++) {
        if (t >= k[i][0]) {
          var u = io(seg(t, k[i][0], k[i + 1][0]));
          x = lerp(k[i][1], k[i + 1][1], u);
          y = lerp(k[i][2], k[i + 1][2], u);
        }
      }
      return { x: x, y: y };
    }
    return function (t) {
      var p = where(t);
      var press = 0;
      clicks.forEach(function (c, i) {
        var u = (t - c) / 0.5;
        if (u >= 0 && u <= 1) {
          var at = where(c);
          rings[i].style.transform = 'translate(' + at.x + 'px,' + at.y + 'px) scale(' + lerp(0.25, 1.25, out(u)) + ')';
          show(rings[i], 1 - u);
        } else show(rings[i], 0);
        var d = Math.abs(t - c);
        if (d < 0.12) press = Math.max(press, 1 - d / 0.12);
      });
      holds.forEach(function (h) { if (t >= h[0] && t <= h[1]) press = 1; });
      ptr.style.transform = 'translate(' + p.x.toFixed(2) + 'px,' + p.y.toFixed(2) + 'px) scale(' + (1 - 0.14 * press).toFixed(3) + ')';
      if (o.seen) show(ptr, o.seen(t));
      return p;
    };
  }

  /* ---- shared drawings ---- */

  /* One display on the map. on: 1 shows its picture, 0 the dashed "not in use" outline. */
  function monitor(parent, tint, num, name, res) {
    var m = { el: el(parent, 'div.ga-mon.ga-' + tint) };
    m.off = el(m.el, 'div.ga-mon-off');
    m.away = el(m.el, 'div.ga-mon-away');
    m.face = el(m.el, 'div.ga-mon-face', '<div class="ga-mon-w1"></div><div class="ga-mon-w2"></div><div class="ga-mon-tb"></div>');
    m.glow = el(m.el, 'div.ga-mon-glow');
    m.sel = el(m.el, 'div.ga-mon-sel');
    m.txt = el(m.el, 'div.ga-mon-txt');
    el(m.txt, 'div.ga-mon-num', '<span class="ga-dot"></span>' + num);
    m.main = el(m.txt, 'div.ga-pillmain', 'Main');
    var label = el(m.txt, 'div.ga-mon-label');
    m.name = el(label, 'div.ga-mon-name', name);
    m.res = el(label, 'div.ga-mon-res', res);
    m.state = el(m.txt, 'div.ga-mon-state', '<span class="ga-dot"></span><span>In use</span>');
    m.stateText = m.state.lastChild;
    show(m.main, 0);
    m.place = function (r, on) {
      box(m.el, r);
      show(m.face, on);
      show(m.off, 1 - on);
      show(m.txt, clamp(on * 2 - 1, 0, 1));
    };
    return m;
  }

  var E = { main: [20, 34, 212, 119], side: [236, 64, 152, 89], tv: [18, 238, 54, 31] };
  var C = { main: [18, 238, 54, 31], side: [210, 239, 50, 29], tv: [70, 24, 270, 152] };

  /* The made-up desk every desktop scene uses: two monitors and a TV.
     set(k) moves it from the Everyday scene (0) to the Couch scene (1). */
  function desk(map) {
    el(map, 'div.ga-strip-line');
    el(map, 'div.ga-strip-head', 'Not in this scene');
    var d = {
      main: monitor(map, 'blue', 1, 'Main monitor', '3840 × 2160 · 144 Hz'),
      side: monitor(map, 'green', 2, 'Side monitor', '2560 × 1440 · 75 Hz'),
      tv: monitor(map, 'coral', 3, 'Living room TV', '3840 × 2160 · 120 Hz')
    };
    var idle = '<span class="ga-st"><span class="ga-dot is-idle"></span><span class="ga-st-t">Connected, not in use</span></span>';
    d.labelMain = el(map, 'div.ga-strip-item', 'Main monitor' + idle);
    d.labelSide = el(map, 'div.ga-strip-item', 'Side monitor' + idle);
    d.labelTv = el(map, 'div.ga-strip-item', 'Living room TV' + idle);
    d.tvDot = d.labelTv.querySelector('.ga-dot');
    d.tvState = d.labelTv.querySelector('.ga-st-t');
    d.labelMain.style.left = '82px';
    d.labelSide.style.left = '270px';
    d.labelTv.style.left = '82px';
    d.set = function (k) {
      /* the monitors leave first, then the TV comes up */
      var km = io(seg(k, 0, 0.7)), ks = io(seg(k, 0.08, 0.78)), kt = io(seg(k, 0.3, 1));
      d.main.place(mix(E.main, C.main, km), 1 - km);
      d.side.place(mix(E.side, C.side, ks), 1 - ks);
      d.tv.place(mix(E.tv, C.tv, kt), kt);
      show(d.main.main, 1 - km);
      show(d.tv.main, kt);
      show(d.labelMain, clamp(km * 2 - 1, 0, 1));
      show(d.labelSide, clamp(ks * 2 - 1, 0, 1));
      show(d.labelTv, clamp(1 - kt * 2, 0, 1));
    };
    return d;
  }

  /* The Glance window, drawn small: title bar, the scene's name, where sound plays, and the map. */
  function glanceWindow(layer) {
    var win = el(layer, 'div.ga-win');
    el(win, 'div.ga-title', icon('logo', 13) + '<span>Glance</span><span class="ga-ctl">' + icon('min', 10) + icon('max', 10) + icon('x', 10) + '</span>');
    var head = el(win, 'div.ga-head');
    var w = { el: win, name: el(head, 'div.ga-name', 'Everyday') };
    w.soundChip = el(head, 'div.ga-chip', icon('sound', 13) + '<span>Speakers</span>');
    w.sound = w.soundChip.lastChild;
    el(head, 'div.ga-chip', icon('tick', 12) + '<span>Live</span>');
    w.map = el(win, 'div.ga-map');
    w.desk = desk(w.map);
    /* k: 0 is Everyday, 1 is Couch. ks: the same for where sound plays, which follows a moment later. */
    w.scene = function (k, ks) {
      w.desk.set(k);
      swap(w.name, 'Everyday', 'Couch', seg(k, 0.15, 0.6));
      swap(w.sound, 'Speakers', 'Living room TV', ks);
      cls(w.soundChip, 'is-lit', ks > 0.5 && ks < 1);
    };
    return w;
  }

  function thumb(tints) {
    return '<span class="ga-th">' + tints.map(function (tint, i) {
      return '<span class="ga-th-b ga-' + tint + (i ? ' is-small' : '') + '"></span>';
    }).join('') + '</span>';
  }

  /* The little picture a scene has in the menus, drawn flat. */
  var PICS = {
    desk: '<rect width="58" height="34" fill="#2b4a63"/><circle cx="44" cy="9" r="13" fill="#3c6684"/><rect y="26" width="58" height="8" fill="#182a38"/><rect x="19" y="9" width="21" height="13" rx="1.5" fill="#0e1a23"/><rect x="20.5" y="10.5" width="18" height="10" fill="#4cc2ff"/><path d="M28 22h3v4h-3z" fill="#0e1a23"/><path d="M9 26v-7m0 0c-3-1-4-4-3-6 2 0 4 3 3 6zm0 1c3-1 4-3 3-5-2 0-3 2-3 5z" fill="#6ccb5f" stroke="#6ccb5f"/>',
    lamp: '<rect width="58" height="34" fill="#5b4a2c"/><circle cx="29" cy="15" r="15" fill="#8d7038"/><rect y="28" width="58" height="6" fill="#33291a"/><path d="M23 16h12l-3-9h-6z" fill="#ffe2a0"/><path d="M29 16v12m-4 0h8" stroke="#1f1810" stroke-width="1.6"/>',
    pad: '<rect width="58" height="34" fill="#4d2f20"/><circle cx="12" cy="30" r="17" fill="#73452c"/><g fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"><rect x="17" y="10" width="24" height="14" rx="7"/><path d="M22 17h5m-2.5-2.5v5"/></g><circle cx="33" cy="19" r="1.4" fill="#ffffff"/><circle cx="36" cy="15.5" r="1.4" fill="#ffffff"/>',
    room: '<rect width="58" height="34" fill="#5d6f64"/><rect y="25" width="58" height="9" fill="#37433b"/><rect x="33" y="6" width="18" height="11" rx="1" fill="#161c18"/><path d="M7 25v-7a2 2 0 0 1 2-2h15a2 2 0 0 1 2 2v7z" fill="#d8dcd2"/>'
  };
  function pic(name) {
    return '<span class="ga-th ga-art"><svg viewBox="0 0 58 34" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + PICS[name] + '</svg></span>';
  }

  /* One monitor that two computers share, as the tray menu and the phone page list it.
     away(k, where, asking): k 0 is here with a Send button, 1 is on the other computer with Bring back. */
  function moveRow(parent, tint, name, to) {
    var m = { el: el(parent, 'div.ga-mv.ga-' + tint) };
    m.mon = el(m.el, 'span.ga-mv-mon', icon('swap', 9));
    var words = el(m.el, 'span.ga-mv-text', '<b>' + name + '</b>');
    m.state = el(words, 'small', 'In use');
    m.btn = el(m.el, 'span.ga-mv-btn');
    m.send = el(m.btn, 'span.ga-pillbtn', '<span>Send to ' + to + '</span>' + icon('right', 10));
    m.bring = el(m.btn, 'span.ga-pillbtn.is-accent', icon('left', 10) + '<span>Bring back</span>');
    m.away = function (on, state) {
      cls(m.el, 'is-away', on);
      text(m.state, state || (on ? 'Showing ' + to : 'In use'));
      show(m.send, on ? 0 : 1);
      show(m.bring, on ? 1 : 0);
    };
    m.away(false);
    return m;
  }

  /* A linked computer's line in a menu: its picture, name and what it is doing. */
  function machRow(parent, glyph, name, using, back) {
    var row = el(parent, 'div.ga-mach', (back ? '<span class="ga-mach-i">' + icon('left', 12) + '</span>' : '<span class="ga-mach-i">' + icon(glyph, 14) + '</span>') +
      '<span class="ga-mach-t"><b>' + name + '</b><small><span class="ga-dot"></span><span class="ga-mach-u">' + using + '</span></small></span>' + (back ? '' : icon('chev', 11)));
    return row;
  }

  /* The tray menu, with a linked computer. open(o) fades it in from just below; hover(p) lights the row under the pointer. */
  function trayMenu(layer) {
    var node = el(layer, 'div.ga-menu.is-tight');
    var m = { el: node, items: {}, rows: [] };
    function add(id, row) { m.items[id] = row; m.rows.push(row); }
    function scene(id, name, sub, picture) {
      add(id, el(node, 'div.ga-mi', picture + '<span class="ga-mi-text"><span class="ga-mi-name">' + name + '</span><br><span class="ga-mi-sub">' + sub + '</span></span><span class="ga-mi-tick">' + icon('tick', 14) + '</span>'));
    }
    scene('everyday', 'Everyday', 'Alt + 1', pic('desk'));
    scene('focus', 'Focus', 'Alt + 2', pic('lamp'));
    scene('couch', 'Couch', 'Alt + 3', pic('pad'));
    scene('all', 'All three', '3 displays', thumb(['coral', 'blue', 'green']));
    el(node, 'div.ga-menu-hr');
    el(node, 'div.ga-menu-h', 'Shared monitors');
    m.main = moveRow(node, 'blue', 'Main monitor', 'Work laptop');
    m.side = moveRow(node, 'green', 'Side monitor', 'Work laptop');
    m.items.sendMain = m.main.btn; m.items.sendSide = m.side.btn;
    el(node, 'div.ga-menu-hr');
    add('laptop', machRow(node, 'laptop', 'Work laptop', 'Using At the desk'));
    el(node, 'div.ga-menu-hr');
    add('open', el(node, 'div.ga-mi.ga-mi-plain', '<span>Open Glance</span>'));
    add('quit', el(node, 'div.ga-mi.ga-mi-plain', '<span>Quit</span>'));
    cls(m.items.everyday, 'is-on', true);
    menuMoves(m);
    return m;
  }
  function menuMoves(m) {
    m.open = function (o) {
      show(m.el, o);
      m.el.style.transform = 'translateY(' + ((1 - o) * 10).toFixed(2) + 'px)';
    };
    m.hover = function (p, spots) {
      m.rows.forEach(function (row, i) {
        var s = spots[i];
        cls(row, 'is-hot', !!p && p.x >= s[0] && p.x <= s[2] && p.y >= s[1] && p.y <= s[3]);
      });
    };
  }

  /* The phone page. o.cls adds a class, o.computers is [[glyph, name, using], ...] for the row at the
     top, o.scenes is [[name, screens, picture], ...]. What it lists can be built again on more than one
     list() for the other computers. */
  function phonePage(layer, o) {
    var ph = { el: el(layer, 'div.ga-phone' + (o.cls ? '.' + o.cls : '')), machines: {} };
    if (o.computers) {
      var top = el(ph.el, 'div.ga-ph-top');
      o.computers.forEach(function (c) {
        ph.machines[c[1]] = el(top, 'div.ga-ph-m', '<span class="ga-ph-mi">' + icon(c[0], 14) + '</span><span class="ga-ph-mt"><b>' + c[1] + '</b><small><span class="ga-dot"></span><span class="ga-ph-u">' + c[2] + '</span></small></span>');
      });
    } else if (o.title) el(ph.el, 'div.ga-ph-title', o.title);
    ph.body = el(ph.el, 'div.ga-ph-body');
    ph.list = function (scenes) {
      var l = { el: el(ph.body, 'div.ga-ph-list'), rows: {} };
      scenes.forEach(function (s) {
        l.rows[s[0]] = el(l.el, 'div.ga-ph-row', s[2] + '<span class="ga-ph-rt"><b>' + s[0] + '</b><small>' + s[1] + '</small></span><span class="ga-ph-now">' + icon('tick', 13) + '</span>');
      });
      return l;
    };
    return ph;
  }

  /* A Windows desktop with a taskbar, the Glance window and, if asked for, the tray menu. */
  function desktop(layer, o) {
    o = o || {};
    el(layer, 'div.ga-wall');
    var d = { win: glanceWindow(layer) };
    var bar = el(layer, 'div.ga-taskbar', '<span class="ga-apps"><span class="ga-app ga-blue"></span><span class="ga-app"></span><span class="ga-app ga-amber"></span><span class="ga-app ga-green"></span><span class="ga-app ga-coral"></span></span>');
    el(bar, 'span.ga-traydot');
    el(bar, 'span.ga-traydot');
    d.trayIcon = el(bar, 'span.ga-trayicon', icon('logo', 16));
    el(bar, 'span.ga-clock', '09:41<br>14/03');
    if (o.menu) d.menu = trayMenu(layer);
    return d;
  }


  /* Show the first part of a word, as if it is being typed, as k goes from 0 to 1. */
  function typed(node, full, k) { text(node, full.slice(0, Math.round(full.length * clamp(k, 0, 1)))); }

  /* A menu by the tray, from a list of rows:
     { id, name, sub, tints } a scene with its picture, { id, plain, glyph } a plain command,
     { id, quiet } a small heading that opens, { id, socket, sub, now } an input under it, '-' a line. */
  function menu(layer, list) {
    var node = el(layer, 'div.ga-menu');
    var m = { el: node, items: {}, rows: [] };
    list.forEach(function (r) {
      if (r === '-') { el(node, 'div.ga-menu-hr'); return; }
      var row = r.quiet
        ? el(node, 'div.ga-mi.ga-mi-quiet', '<span>' + r.quiet + '</span>' + icon(r.glyph || 'down', 10))
        : r.socket
        ? el(node, 'div.ga-mi.ga-mi-socket', '<span class="ga-mi-text">' + r.socket + '<br><span class="ga-mi-sub">' + r.sub + '</span></span>' + (r.now ? '<span class="ga-mi-sub">In use</span>' + icon('tick', 11) : ''))
        : r.plain
        ? el(node, 'div.ga-mi.ga-mi-plain', (r.glyph ? icon(r.glyph, 13) : '') + '<span>' + r.plain + '</span>')
        : el(node, 'div.ga-mi', thumb(r.tints) + '<span class="ga-mi-text"><span class="ga-mi-name">' + r.name + '</span><br><span class="ga-mi-sub">' + r.sub + '</span></span><span class="ga-mi-tick">' + icon('tick', 14) + '</span>');
      m.items[r.id] = row; m.rows.push(row);
    });
    menuMoves(m);
    return m;
  }

  /* The whole Glance window above a taskbar: the sidebar on the left and a pane for the scene to fill.
     o.scenes: names in the sidebar (the first is chosen). o.screens: [tint, name] rows under Right now. */
  function appWindow(layer, o) {
    o = o || {};
    el(layer, 'div.ga-wall');
    var a = { el: el(layer, 'div.ga-app'), scenes: {}, screens: {} };
    el(a.el, 'div.ga-title', icon('logo', 13) + '<span>Glance</span><span class="ga-ctl">' + icon('min', 10) + icon('max', 10) + icon('x', 10) + '</span>');
    var sb = a.sb = el(a.el, 'div.ga-sb');
    var top = el(sb, 'div.ga-sb-h.is-top', '<span>Scenes</span>');
    a.phoneBtn = el(top, 'span.ga-gear', icon('phone', 12));
    a.gear = el(top, 'span.ga-gear', icon('gear', 12));
    (o.scenes || ['Everyday', 'Couch']).forEach(function (name, i) {
      a.scenes[name] = el(sb, 'div.ga-sb-i' + (i ? '' : '.is-on'), '<span class="ga-sb-t">' + name + '</span>');
    });
    a.newScene = el(sb, 'div.ga-sb-new', icon('plus', 11) + '<span>New scene from this one</span>');
    el(sb, 'div.ga-sb-h', '<span>Right now</span>');
    (o.screens || [['blue', 'Main monitor'], ['green', 'Side monitor'], ['coral', 'Living room TV']]).forEach(function (s) {
      a.screens[s[1]] = el(sb, 'div.ga-sb-i.ga-' + s[0], '<span class="ga-sw"></span><span class="ga-sb-t">' + s[1] + '</span>');
    });
    a.pane = el(a.el, 'div.ga-pane');
    var bar = el(layer, 'div.ga-taskbar', '<span class="ga-apps"><span class="ga-app ga-blue"></span><span class="ga-app"></span><span class="ga-app ga-amber"></span><span class="ga-app ga-green"></span></span>');
    el(bar, 'span.ga-traydot');
    a.trayIcon = el(bar, 'span.ga-trayicon', icon('logo', 16));
    el(bar, 'span.ga-clock', '09:41<br>14/03');
    /* a view fills the pane; the scene shows one at a time */
    a.view = function () { return el(a.pane, 'div.ga-view'); };
    a.pick = function (node) {
      Array.prototype.forEach.call(sb.querySelectorAll('.ga-sb-i'), function (n) { cls(n, 'is-on', n === node); });
    };
    return a;
  }

  /* The Computers and cables board. Spots are in the board's own pixels. */
  function wiring(parent, r) {
    var w = { el: el(parent, 'div.ga-wires') };
    box(w.el, r);
    w.svg = svg(w.el, 'svg', { 'class': 'ga-cables', viewBox: '0 0 ' + r[2] + ' ' + r[3] });
    w.svg.style.width = r[2] + 'px'; w.svg.style.height = r[3] + 'px';
    w.node = function (b, extra, html) {
      var n = el(w.el, 'div.ga-node' + extra, html);
      n.style.left = b[0] + 'px'; n.style.top = b[1] + 'px'; n.style.width = b[2] + 'px';
      if (b[3]) n.style.height = b[3] + 'px';
      return n;
    };
    w.words = function (name, sub) { return '<div><div class="ga-node-name">' + name + '</div><div class="ga-node-sub">' + sub + '</div></div>'; };
    w.plug = function (at, tint) {
      var p = el(w.el, 'div.ga-plug' + (tint ? '.ga-' + tint : ''));
      p.style.left = at[0] + 'px'; p.style.top = at[1] + 'px';
      return p;
    };
    w.curve = function (a, b) {
      var k = Math.max(40, Math.abs(b[0] - a[0]) / 2);
      return 'M' + a[0] + ',' + a[1] + ' C' + (a[0] + k) + ',' + a[1] + ' ' + (b[0] - k) + ',' + b[1] + ' ' + b[0] + ',' + b[1];
    };
    w.cable = function (a, b, colour) {
      var g = svg(w.svg, 'g', {});
      svg(g, 'path', { 'class': 'ga-edge', d: w.curve(a, b) });
      svg(g, 'path', { d: w.curve(a, b), stroke: colour });
      return g;
    };
    w.loose = svg(w.svg, 'path', { 'class': 'ga-loose' });
    return w;
  }

  /* ---- the player ---- */
  function mount(host, name) {
    var def = scenes[name];
    if (!def) throw new Error('No Glance animation called ' + name);
    var D = def.duration;
    host.classList.add('ga-host');
    var stage = el(host, 'div.ga-stage');
    var scale = 1;
    function fit() {
      var w = host.clientWidth;
      if (!w) return;
      scale = w / W;
      stage.style.transform = 'scale(' + scale + ')';
    }
    fit();

    /* Where an element is on the stage, in stage pixels. fx and fy pick a point inside it. */
    function at(node, fx, fy) {
      var s = stage.getBoundingClientRect(), r = node.getBoundingClientRect();
      var k = s.width / W || 1;
      return [(r.left - s.left + r.width * (fx == null ? 0.5 : fx)) / k, (r.top - s.top + r.height * (fy == null ? 0.5 : fy)) / k];
    }
    function rect(node) { var a = at(node, 0, 0), b = at(node, 1, 1); return [a[0], a[1], b[0], b[1]]; }

    var A = {
      clamp: clamp, seg: seg, io: io, out: out, lerp: lerp, mix: mix,
      el: el, svg: svg, box: box, show: show, cls: cls, text: text, swap: swap, icon: icon,
      cursor: cursor, monitor: monitor, desk: desk, desktop: desktop, glanceWindow: glanceWindow, thumb: thumb, pic: pic, moveRow: moveRow, machRow: machRow, phonePage: phonePage, at: at, rect: rect,
      typed: typed, menu: menu, appWindow: appWindow, wiring: wiring
    };

    var mainLayer = el(stage, 'div.ga-layer');
    var ghostLayer = el(stage, 'div.ga-layer.ga-ghost');
    var render = def.build(mainLayer, A);
    def.build(ghostLayer, A)(0);

    /* Steps: def.steps is [[start time, caption], ...]. The caption is drawn on the stage,
       and player.onstep(i) is called whenever the step showing changes, so a page can light
       up the matching line of its own list. */
    var steps = def.steps || [];
    var cap = steps.length ? el(stage, 'div.ga-cap') : null;
    var now = -1;
    function stepAt(at) {
      var i = -1;
      for (var j = 0; j < steps.length; j++) if (at >= steps[j][0]) i = j;
      return i;
    }

    var t = 0, playing = false, last = 0, frame = 0, player = null;
    function draw() {
      render(t);
      show(ghostLayer, io(seg(t, D - FADE, D)));
      if (!cap) return;
      var i = stepAt(t);
      if (i >= 0) {
        var end = i + 1 < steps.length ? steps[i + 1][0] : D - FADE;
        text(cap, steps[i][1]);
        show(cap, Math.min(seg(t, steps[i][0], steps[i][0] + 0.25), 1 - seg(t, end - 0.25, end)));
      } else show(cap, 0);
      if (i !== now) { now = i; if (player && player.onstep) player.onstep(i); }
    }
    function tick(now) {
      if (!playing) return;
      t = (t + Math.min(0.25, (now - last) / 1000)) % D;
      last = now;
      draw();
      frame = requestAnimationFrame(tick);
    }
    player = {
      name: name,
      duration: D,
      steps: steps.map(function (s) { return s[0]; }),
      step: function () { return now; },
      onstep: null,
      play: function () {
        if (playing) return;
        playing = true;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      },
      pause: function () { playing = false; cancelAnimationFrame(frame); },
      seek: function (to) { t = clamp(to, 0, D); draw(); },
      playing: function () { return playing; }
    };
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(host);
    else window.addEventListener('resize', fit);
    draw();
    players.push(player);
    return player;
  }

  window.GlanceAnim = {
    scene: function (name, def) { scenes[name] = def; },
    scenes: scenes,
    mount: mount,
    players: players
  };

  /* A scene's own page: play on a loop, or hold still at ?t=. */
  document.addEventListener('DOMContentLoaded', function () {
    var hosts = document.querySelectorAll('[data-ga-auto]');
    var match = /[?&]t=([0-9.]+)/.exec(location.search);
    Array.prototype.forEach.call(hosts, function (host) {
      var player = mount(host, host.getAttribute('data-ga-auto'));
      if (match) player.seek(parseFloat(match[1]));
      else player.play();
    });
    document.documentElement.setAttribute('data-ga-ready', '');
  });
})();
