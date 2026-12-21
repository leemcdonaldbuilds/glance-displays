/* Builds every shot once, then seekTrailer(t) shows the right one and sets every moving value for time t. */
(function () {
  var q = new URLSearchParams(location.search);
  var W = +(q.get('w') || 1920), H = +(q.get('h') || 1080);
  var cut = window.CUTS[q.get('cut') || 'main'];
  var frame = document.getElementById('frame');
  var u = Math.min(W, H) / 1080;
  var wide = W / H > 1.5, tall = H / W > 1.5;
  var mediaW = wide ? Math.min(W, H * 1.6) : W;
  var mediaH = mediaW / 1.6;
  var mediaTop = wide ? (H - mediaH) / 2 : tall ? H * 0.42 : (H - mediaH) / 2 - 60 * u;
  var capTop = wide ? H * 0.80 : tall ? H * 0.42 - 210 * u : mediaTop + mediaH + 30 * u;
  var vars = { '--w': W + 'px', '--h': H + 'px', '--u': u + 'px', '--mediaW': mediaW + 'px', '--mediaTop': mediaTop + 'px', '--capTop': capTop + 'px', '--capSize': (wide ? 64 : 58) * u + 'px' };
  for (var k in vars) frame.style.setProperty(k, vars[k]);

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function io(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
  function lerp(a, b, x) { return a + (b - a) * x; }
  function el(parent, cls, html) { var d = document.createElement('div'); if (cls) d.className = cls; if (html) d.innerHTML = html; parent.appendChild(d); return d; }
  function media(shot) {
    var m = el(shot, 'media');
    m.style.setProperty('--u', (mediaW / 1728) + 'px');
    m.style.transform = 'translateX(-50%)';
    return m;
  }
  var assetsLoading = [];
  function img(parent, src, cls) {
    var i = document.createElement('img'); i.src = src; if (cls) i.className = cls; parent.appendChild(i);
    assetsLoading.push(i.decode().catch(function () {}));
    return i;
  }

  var BUILD = {
    hand: function (shot) {
      var m = media(shot); m.style.overflow = 'hidden';
      el(m, 'wall'); el(m, 'desk');
      var mon = el(m, 'mon'); Object.assign(mon.style, { left: '27%', top: '10%', width: '46%', height: '50%' });
      el(mon, 'scr', 'No signal'); el(mon, 'neck'); el(mon, 'foot');
      var arm = el(m, 'arm'); Object.assign(arm.style, { left: '69%', top: '30%', width: '46%', height: '9%' });
      el(arm, 'sleeve'); el(arm, 'hand');
      var fingers = [0, 1, 2, 3].map(function (i) { var f = el(arm, 'finger'); f.style.top = (2 + i * 24) + '%'; return f; });
      m.appendChild(mon); // the monitor in front: the hand is behind it
      var q1 = el(m, 'bubble', '?'); Object.assign(q1.style, { left: '78%', top: '14%' });
      var q2 = el(m, 'bubble', '?'); Object.assign(q2.style, { left: '84%', top: '24%', fontSize: 'calc(var(--u) * 60)' });
      return function (t) {
        var reach = io(seg(t, 0, 0.7));
        var wiggle = Math.sin(t * 14) * 4 * seg(t, 0.6, 0.9);
        arm.style.transform = 'translateX(' + lerp(70, 0, reach) + '%) rotate(' + (wiggle - 6) + 'deg)';
        fingers.forEach(function (f, i) { f.style.transform = 'translateX(' + (Math.sin(t * 18 + i) * 12) + '%)'; });
        mon.style.transform = 'rotate(' + (Math.sin(t * 20) * 0.6 * seg(t, 0.8, 1)) + 'deg)';
        q1.style.opacity = seg(t, 1.0, 1.2); q2.style.opacity = seg(t, 1.5, 1.7);
      };
    },
    winp: function (shot, def) {
      var m = media(shot);
      el(m, 'wall');
      var key = el(m, 'winp-key', '<b>Win</b><span>+</span><b>P</b>');
      var p = el(m, 'winp-panel', '<h4>Project</h4>');
      var g = el(p, 'winp-grid');
      var icons = [
        '<svg viewBox="0 0 60 40" height="100%"><rect x="2" y="4" width="34" height="24" rx="2" fill="#4cc2ff"/><rect x="28" y="12" width="30" height="20" rx="2" fill="none" stroke="#777" stroke-width="2"/></svg>',
        '<svg viewBox="0 0 60 40" height="100%"><rect x="2" y="4" width="34" height="24" rx="2" fill="#4cc2ff"/><rect x="24" y="12" width="34" height="24" rx="2" fill="#4cc2ff" stroke="#2b2b2b" stroke-width="2"/></svg>',
        '<svg viewBox="0 0 60 40" height="100%"><rect x="2" y="8" width="27" height="20" rx="2" fill="#4cc2ff"/><rect x="31" y="8" width="27" height="20" rx="2" fill="#4cc2ff"/></svg>',
        '<svg viewBox="0 0 60 40" height="100%"><rect x="2" y="4" width="30" height="20" rx="2" fill="none" stroke="#777" stroke-width="2"/><rect x="24" y="12" width="34" height="24" rx="2" fill="#4cc2ff"/></svg>'
      ];
      var tiles = ['PC screen only', 'Duplicate', 'Extend', 'Second screen only'].map(function (n, i) { return el(g, 'winp-tile', '<i>' + icons[i] + '</i>' + n); });
      var mon = el(m, 'mon'); Object.assign(mon.style, { left: '8%', top: '40%', width: '44%', height: '46%' });
      var scr = el(mon, 'scr');
      return function (t) {
        var step = def.fast ? 0.28 : 0.42;
        var i = Math.floor(t / step) % 4;
        tiles.forEach(function (x, j) { x.classList.toggle('sel', i === j); });
        var flick = Math.floor(t / step) % 2;
        scr.style.background = flick ? '#0b0b0b' : '#1c3d52';
        scr.textContent = flick ? 'No signal' : '';
        key.style.opacity = 1 - seg(t, 1.6, 2);
      };
    },
    pain: function (shot) {
      var m = media(shot);
      el(m, 'wall');
      var L = el(m, 'half'); L.style.left = '0';
      var R = el(m, 'half'); R.style.left = '50%'; R.style.background = '#1d3550';
      // left: a TV across the room on a long cable
      var tv = el(L, 'mon'); Object.assign(tv.style, { left: '30%', top: '14%', width: '62%', height: '40%' });
      el(tv, 'scr', 'No signal');
      var pc = el(L, 'box', 'PC'); Object.assign(pc.style, { left: '6%', top: '74%', width: '22%', height: '16%' });
      var c1 = el(L, 'cable');
      // right: two computers, one monitor
      var mon = el(R, 'mon'); Object.assign(mon.style, { left: '22%', top: '12%', width: '56%', height: '40%' });
      var rs = el(mon, 'scr');
      var lap = el(R, 'box', 'Work laptop'); Object.assign(lap.style, { left: '6%', top: '72%', width: '34%', height: '16%' });
      var pc2 = el(R, 'box', 'PC'); Object.assign(pc2.style, { left: '62%', top: '72%', width: '30%', height: '16%' });
      var ca = el(R, 'cable'), cb = el(R, 'cable');
      function line(c, x1, y1, x2, y2, box) {
        var bw = box.clientWidth, bh = box.clientHeight;
        var dx = (x2 - x1) * bw / 100, dy = (y2 - y1) * bh / 100;
        c.style.left = x1 + '%'; c.style.top = y1 + '%';
        c.style.width = Math.hypot(dx, dy) + 'px';
        c.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
      }
      return function (t) {
        line(c1, 17, 74, 50, 54, L);
        line(ca, 23, 72, 45, 52, R); line(cb, 77, 72, 55, 52, R);
        var who = Math.floor(t / 0.45) % 2;
        rs.textContent = who ? 'PC' : 'Work laptop';
        rs.style.background = who ? '#1c3d52' : '#24402a';
        L.style.opacity = 1; R.style.opacity = seg(t, 1.4, 1.6) * 0.75 + 0.25;
        L.style.filter = t > 1.5 ? 'brightness(0.6)' : 'none';
        R.style.filter = t > 1.5 ? 'none' : 'brightness(0.6)';
      };
    },
    logo: function (shot) {
      var row = el(shot, 'logo-row'); row.style.top = (H / 2 - 110 * u) + 'px';
      var lg = img(row, '/img/logo.png'); lg.style.width = lg.style.height = 160 * u + 'px';
      var h = el(row, ''); h.innerHTML = '<h1>Glance</h1>';
      var bot = img(shot, '/img/mascot/wave.png', 'pix');
      var sz = 128 * 2 * u; Object.assign(bot.style, { width: sz + 'px', height: sz + 'px', left: (W / 2 - sz / 2) + 'px', top: (H / 2 + 90 * u) + 'px' });
      return function (t) {
        shot.style.opacity = seg(t, 0.2, 0.5);
        bot.style.transform = 'rotate(' + (Math.sin(t * 7) * 4) + 'deg)';
        bot.style.opacity = seg(t, 0.6, 0.9);
      };
    },
    anim: function (shot, def) {
      var m = media(shot);
      var host = el(m, '');
      var player = window.GlanceAnim.mount(host, def.scene);
      var D = player.duration;
      return function (t) {
        player.seek(Math.min(def.from + t * def.speed, D - 0.45));
        var z = lerp(1, 1.04, seg(t, 0, 6));
        m.style.transform = 'translateX(-50%) scale(' + z + ')';
      };
    },
    img: function (shot, def) {
      var m = media(shot); m.style.overflow = 'hidden'; m.style.borderRadius = 12 * u + 'px'; m.style.background = '#202020';
      var i = img(m, def.src, 'shotimg');
      var tag = def.tag ? el(m, 'tag', def.tag) : null;
      if (tag) Object.assign(tag.style, { right: '3%', top: '4%' });
      return function (t, len) {
        var x = io(seg(t, 0, len));
        var r = def.a.map(function (v, j) { return lerp(v, def.b[j], x); });
        var s = mediaW / r[2];
        i.style.transform = 'scale(' + s + ') translate(' + (-r[0]) + 'px,' + (-r[1]) + 'px)';
        if (tag) tag.style.opacity = seg(t, 0.8, 1.1);
      };
    },
    end: function (shot, def) {
      el(shot, 'glow');
      var row = el(shot, 'logo-row'); row.style.top = (H * (tall ? 0.3 : 0.2)) + 'px';
      var lg = img(row, '/img/logo.png'); lg.style.width = lg.style.height = 110 * u + 'px';
      el(row, '', '<h1 style="font-size:calc(var(--u)*96)">Glance</h1>');
      var bot = img(shot, '/img/mascot/cheer.png', 'pix');
      var sz = 128 * 2 * u; Object.assign(bot.style, { width: sz + 'px', height: sz + 'px', left: (W / 2 - sz / 2) + 'px', top: (H * (tall ? 0.3 : 0.2) + 130 * u) + 'px' });
      var txt = el(shot, 'endtext', '<div class="big">Free and open source.</div><div class="url">glance-displays.netlify.app</div>' +
        '<div class="gh">github.com/lmcdonald18/glance-displays</div><div class="small">Windows. Early test builds.</div>');
      txt.style.top = (H * (tall ? 0.3 : 0.2) + 400 * u) + 'px';
      return function (t) {
        shot.style.opacity = seg(t, 0, 0.4);
        var hop = t < 2.2 ? Math.abs(Math.sin(t * 6)) * 14 * u : 0;
        bot.style.transform = 'translateY(' + (-hop) + 'px)';
      };
    }
  };

  var shots = cut.shots.map(function (def, i) {
    var node = el(document.getElementById('shots'), 'shot on');
    var end = i + 1 < cut.shots.length ? cut.shots[i + 1].at : cut.duration;
    return { def: def, node: node, end: end, render: BUILD[def.type](node, def) };
  });
  var cap = document.querySelector('#cap span'), capBox = document.getElementById('cap'), note = document.getElementById('note');

  window.trailerDuration = cut.duration;
  window.seekTrailer = function (t) {
    var cur = null;
    shots.forEach(function (s) { var on = t >= s.def.at && t < s.end; s.node.classList.toggle('on', on); if (on) cur = s; });
    if (!cur) cur = shots[shots.length - 1], cur.node.classList.add('on');
    cur.render(t - cur.def.at, cur.end - cur.def.at);
    note.style.display = cur.def.drawn ? 'block' : 'none';
    var c = cut.captions.filter(function (c) { return t >= c[0] && t < c[1]; })[0];
    capBox.style.display = c ? 'flex' : 'none';
    if (c) { cap.textContent = c[2]; capBox.style.opacity = Math.min(seg(t, c[0], c[0] + 0.12), 1 - seg(t, c[1] - 0.12, c[1])); }
  };
  Promise.all(assetsLoading).then(function () { window.seekTrailer(0); window.trailerReady = true; });
})();
