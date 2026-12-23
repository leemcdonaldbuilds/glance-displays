/* Builds every shot once; seekTrailer(t) shows the right one and sets every moving value for time t.
   It returns a promise that settles once the pictures for that moment are decoded. */
(function () {
  var q = new URLSearchParams(location.search);
  var W = +(q.get('w') || 1920), H = +(q.get('h') || 1080);
  var cut = window.CUTS[q.get('cut') || 'main'];
  if (q.get('nocap') === '1') document.documentElement.classList.add('nocap');
  var frame = document.getElementById('frame');
  var u = Math.min(W, H) / 1080;
  var wide = W / H > 1.5, tall = H / W > 1.5;
  var capTop = wide ? H * 0.83 : tall ? H * 0.22 : H * 0.84;
  var vars = { '--w': W + 'px', '--h': H + 'px', '--u': u + 'px', '--capTop': capTop + 'px', '--capSize': (wide ? 62 : 56) * u + 'px' };
  for (var k in vars) frame.style.setProperty(k, vars[k]);

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function io(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
  function lerp(a, b, x) { return a + (b - a) * x; }
  function el(parent, cls, html) { var d = document.createElement('div'); if (cls) d.className = cls; if (html) d.innerHTML = html; parent.appendChild(d); return d; }
  var loading = [];
  function img(parent, src, cls) {
    var i = document.createElement('img'); i.src = src; if (cls) i.className = cls; parent.appendChild(i);
    loading.push(i.decode().catch(function () {}));
    return i;
  }
  var SW = 344, SH = 192; // PixelLab scene size
  function scaleFor(k) { return wide ? k : Math.max(2, Math.round(k / 2)); }
  // place a pixel-art layer so source point c sits in the middle of the frame (or of box [top, height])
  function placePix(node, k, c, box) {
    var top = box ? box[0] : 0, h = box ? box[1] : H;
    var x = Math.round(W / 2 - c[0] * k), y = Math.round(top + h / 2 - c[1] * k);
    if (!box || wide) { x = clamp(x, W - SW * k, 0); y = clamp(y, top + h - SH * k, top); }
    node.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')';
  }
  // the band of frame a pixel scene sits in on square and vertical frames
  function band(k) { return wide ? null : [Math.round((H - SH * k) / 2 + (tall ? 120 * u : -40 * u)), SH * k]; }

  // recordings of the real interface
  var clips = {};
  function loadClip(name) {
    if (!clips[name]) clips[name] = fetch('capture/' + name + '/times.json').then(function (r) { return r.json(); }).then(function (t) { clips[name] = t; });
    loading.push(clips[name]);
  }
  function frameAt(name, t) {
    var times = clips[name], i = 0;
    while (i + 1 < times.length && times[i + 1] <= t) i++;
    return 'capture/' + name + '/' + String(i).padStart(5, '0') + '.jpg';
  }
  function setSrc(i, src) { if (i.getAttribute('src') !== src) { i.src = src; return i.decode().catch(function () {}); } return null; }

  var BUILD = {
    pix: function (shot, def) {
      var k = scaleFor(def.k), b = band(k);
      if (b) el(shot, 'soft');
      var p = img(shot, 'art/' + def.src + '.png', 'pix');
      return function (t, len) {
        var x = io(seg(t, 0, len));
        var c = [lerp(def.a[0], def.b[0], x), lerp(def.a[1], def.b[1], x)];
        if (def.shake) { var j = Math.floor(t * 6) % 4; c = [c[0] + [0, 1, 0, -1][j] * def.shake * (j % 2), c[1] + [0, 0, 1, 0][j]]; }
        placePix(p, k, c, b);
      };
    },
    dissolve: function (shot, def) {
      var k = scaleFor(def.k), b = band(k);
      if (b) el(shot, 'soft');
      var cv = document.createElement('canvas'); cv.width = SW; cv.height = SH; cv.className = 'pixcanvas'; shot.appendChild(cv);
      var g = cv.getContext('2d');
      var A = img(document.createElement('div'), 'art/' + def.src + '.png'), B = img(document.createElement('div'), 'art/' + def.to + '.png');
      var blocks = [], n = 8;
      for (var y = 0; y < SH; y += n) for (var x = 0; x < SW; x += n) blocks.push([x, y, Math.random()]);
      var seed = 7; blocks.forEach(function (bk) { seed = (seed * 9301 + 49297) % 233280; bk[2] = seed / 233280; });
      var logo = null;
      if (def.logo) {
        logo = el(shot, 'logo-row pill'); logo.style.top = (wide ? H * 0.36 : H * 0.4) + 'px';
        var li = img(logo, '/img/logo.png'); li.style.width = li.style.height = 130 * u + 'px';
        el(logo, '', '<h1>Glance</h1>');
      }
      return function (t) {
        var x = seg(t, 0.3, 1.6);
        g.drawImage(A, 0, 0);
        blocks.forEach(function (bk) { if (bk[2] < x) g.drawImage(B, bk[0], bk[1], n, n, bk[0], bk[1], n, n); });
        placePix(cv, k, [172, 96], b);
        if (logo) logo.style.opacity = seg(t, 1.5, 1.9);
      };
    },
    clip: function (shot, def) {
      el(shot, 'soft');
      loadClip(def.name);
      var bw = wide ? 1560 * u : W * 0.94, bh = bw / 1.6;
      var box = el(shot, 'win');
      Object.assign(box.style, { width: bw + 'px', height: bh + 'px', left: (W - bw) / 2 + 'px', top: (wide ? (H - bh) / 2 - 50 * u : tall ? H * 0.36 : (H - bh) / 2 - 60 * u) + 'px' });
      var i = img(box, 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
      var tag = def.tag ? el(shot, 'tag', def.tag) : null;
      if (tag) Object.assign(tag.style, { left: ((W - bw) / 2 + 24 * u) + 'px', top: (parseFloat(box.style.top) + 24 * u) + 'px' });
      return function (t, len) {
        var x = io(seg(t, 0, len));
        var r = def.a.map(function (v, j) { return lerp(v, def.b[j], x); });
        var s = bw / r[2];
        i.style.transform = 'scale(' + s + ') translate(' + (-r[0]) + 'px,' + (-r[1]) + 'px)';
        if (tag) tag.style.opacity = seg(t, 0.4, 0.7);
        return setSrc(i, frameAt(def.name, def.from + t));
      };
    },
    phone: function (shot, def) {
      var k = scaleFor(6), b = band(k);
      if (b) el(shot, 'soft');
      var p = img(shot, 'art/' + def.bg + '.png', 'pix');
      el(shot, 'dim').style.opacity = 0.5;
      loadClip(def.name);
      var ph = (wide ? 0.8 : 0.62) * H, pw = ph / 2;
      var box = el(shot, 'phone');
      Object.assign(box.style, { width: pw + 'px', height: ph + 'px', left: (W - pw) / 2 + 'px', top: (wide ? H * 0.04 : tall ? H * 0.3 : H * 0.05) + 'px' });
      var i = img(box, 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
      return function (t) {
        placePix(p, k, [172, 96], b);
        box.style.transform = 'translateY(' + (1 - io(seg(t, 0, 0.5))) * 60 * u + 'px)';
        return setSrc(i, frameAt(def.name, def.from + t));
      };
    },
    end: function (shot, def) {
      var k = scaleFor(6), b = band(k);
      if (b) el(shot, 'soft');
      var p = img(shot, 'art/tidy.png', 'pix');
      el(shot, 'dim').style.background = 'rgb(10 18 28 / 80%)';
      var top = wide ? H * 0.08 : tall ? H * 0.26 : H * 0.06;
      var row = el(shot, 'logo-row'); row.style.top = top + 'px';
      var li = img(row, '/img/logo.png'); li.style.width = li.style.height = 104 * u + 'px';
      el(row, '', '<h1 style="font-size:calc(var(--u)*96)">Glance</h1>');
      var bot = img(shot, '/img/mascot/cheer.png', 'pix');
      var bk = 3;
      var txt = el(shot, 'endtext', '<div class="big">Free and open source.</div><div class="url">glance-displays.netlify.app</div>' +
        '<div class="gh">github.com/leemcdonaldbuilds/glance-displays</div><div class="small">Windows. Early test builds.</div>');
      txt.style.top = (top + 540 * u) + 'px';
      return function (t) {
        placePix(p, k, [172, 96], b);
        shot.style.opacity = seg(t, 0, 0.35);
        var hop = t < 2 ? Math.round(Math.abs(Math.sin(t * 6)) * 6) * bk : 0;
        bot.style.transform = 'translate(' + Math.round(W / 2 - 64 * bk) + 'px,' + Math.round(top + 130 * u - hop) + 'px) scale(' + bk + ')';
      };
    }
  };

  var shots = cut.shots.map(function (def, i) {
    var node = el(document.getElementById('shots'), 'shot on');
    var end = i + 1 < cut.shots.length ? cut.shots[i + 1].at : cut.duration;
    return { def: def, node: node, end: end, render: BUILD[def.type](node, def) };
  });
  var cap = document.querySelector('#cap span'), capBox = document.getElementById('cap');

  window.trailerDuration = cut.duration;
  window.seekTrailer = function (t) {
    var cur = null;
    shots.forEach(function (s) { var on = t >= s.def.at && t < s.end; s.node.classList.toggle('on', on); if (on) cur = s; });
    if (!cur) { cur = shots[shots.length - 1]; cur.node.classList.add('on'); }
    var wait = cur.render(t - cur.def.at, cur.end - cur.def.at);
    var c = cut.captions.filter(function (c) { return t >= c[0] && t < c[1]; })[0];
    capBox.style.display = c ? 'flex' : 'none';
    if (c) { cap.textContent = c[2]; capBox.style.opacity = Math.min(seg(t, c[0], c[0] + 0.12), 1 - seg(t, c[1] - 0.12, c[1])); }
    return wait || Promise.resolve();
  };
  Promise.all(loading).then(function () { return window.seekTrailer(0); }).then(function () { window.trailerReady = true; });
})();
