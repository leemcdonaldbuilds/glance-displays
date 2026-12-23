/* Glance site. Small, dependency-free, and the page reads fine without it. */
(function () {
  'use strict';

  var root = document.documentElement;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  /* ---- Light and dark ---- */
  function chosenTheme() { return root.getAttribute('data-theme'); }
  function effectiveTheme() { return chosenTheme() || (systemDark.matches ? 'dark' : 'light'); }

  function paintTheme() {
    var theme = effectiveTheme();
    var chosen = chosenTheme();
    root.classList.toggle('is-dark', theme === 'dark');
    $$('[data-theme-toggle]').forEach(function (btn) {
      var label = theme === 'dark' ? 'Switch to light colours' : 'Switch to dark colours';
      btn.setAttribute('aria-label', label);
      btn.title = label;
    });
    /* The hero <picture> picks dark or light by the system setting. When the toggle
       overrides the system, point the dark sources on or off to match. */
    $$('source[data-scheme="dark"]').forEach(function (source) {
      source.media = chosen ? (chosen === 'dark' ? 'all' : 'not all') : '(prefers-color-scheme: dark)';
    });
  }

  $$('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('glance-theme', next); } catch (e) { /* not remembered, still works */ }
      paintTheme();
    });
  });
  if (systemDark.addEventListener) systemDark.addEventListener('change', paintTheme);
  paintTheme();

  /* ---- The download buttons fit this computer. Without JS they stay on Windows ---- */
  var downloads = $$('[data-download]');
  if (downloads.length) {
    var ua = navigator.userAgent;
    var to = null;
    /* Phones and tablets cannot run Glance. An iPad says it is a Mac, but a Mac has no touch screen. */
    if (/Android|iPhone|iPad|Mobile/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) to = ['/#build', 'See the downloads'];
    else if (/Macintosh/.test(ua)) to = ['/download/mac', 'Download for macOS'];
    else if (/Linux/.test(ua)) to = ['/#build', 'Download for Linux'];
    if (to) downloads.forEach(function (a) {
      a.setAttribute('href', to[0]);
      $('[data-download-label]', a).textContent = to[1];
    });
  }

  /* ---- Header: a surface once you scroll, and the current section in the nav ---- */
  var header = $('[data-header]');
  if (header) {
    var onScroll = function () { header.classList.toggle('is-stuck', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  var navLinks = $$('[data-nav]');
  if (navLinks.length && 'IntersectionObserver' in window) {
    var byId = {};
    // Only links to a part of this page take part. Links to the other page are left alone.
    navLinks = navLinks.filter(function (a) { return a.getAttribute('href').charAt(0) === '#'; });
    navLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
        var link = byId[entry.target.id];
        if (link) link.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main section[id]').forEach(function (s) { spy.observe(s); });
  }

  /* ---- Reveal on scroll ---- */
  var reveals = $$('[data-reveal]');
  if ('IntersectionObserver' in window && !calm.matches) {
    $$('.grid, .platforms').forEach(function (list) {
      $$('[data-reveal]', list).forEach(function (el, i) { el.style.setProperty('--d', (i % 3) * 70 + 'ms'); });
    });
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        seen.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    reveals.forEach(function (el) { seen.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---- Hero screenshot leans a little towards the pointer ---- */
  var tilt = $('[data-tilt]');
  if (tilt && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    tilt.addEventListener('pointermove', function (e) {
      if (calm.matches) return;
      var r = tilt.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      tilt.style.setProperty('--ry', (x * 2.4).toFixed(2) + 'deg');
      tilt.style.setProperty('--rx', (-y * 2.4).toFixed(2) + 'deg');
    });
    tilt.addEventListener('pointerleave', function () {
      tilt.style.setProperty('--ry', '0deg');
      tilt.style.setProperty('--rx', '0deg');
    });
  }

  /* ---- The drawings with scene buttons ----
     Each shows its scenes in turn until someone presses one. It waits while it is off screen, under
     the pointer or holding the focus, and never moves by itself with "reduce motion" on. */
  $$('[data-play]').forEach(function (play) {
    var btns = $$('[data-play-scene]', play);
    var says = $('[data-play-says]', play);
    var inView = true;
    var cheer = null;
    var show = function (i) {
      play.setAttribute('data-at', btns[i].getAttribute('data-play-scene'));
      play.setAttribute('data-i', String(i));
      btns.forEach(function (b, n) { b.setAttribute('aria-pressed', String(n === i)); });
    };
    if (says.hasAttribute('data-try')) says.textContent = says.getAttribute('data-try');
    else says.setAttribute('aria-live', 'off'); /* it changes by itself, so stay quiet until a press */
    var timer = setInterval(function () {
      if (calm.matches || !inView || document.hidden || play.matches(':hover') || play.contains(document.activeElement)) return;
      var next = (Number(play.getAttribute('data-i')) + 1) % btns.length;
      show(next);
      if (!says.hasAttribute('data-try')) says.textContent = btns[next].getAttribute('data-says');
    }, says.hasAttribute('data-try') ? 2600 : 3600);
    btns.forEach(function (b, i) {
      b.addEventListener('click', function () {
        clearInterval(timer);
        show(i);
        says.setAttribute('aria-live', 'polite');
        says.textContent = b.getAttribute('data-says');
        play.classList.add('is-cheering');
        clearTimeout(cheer);
        cheer = setTimeout(function () { play.classList.remove('is-cheering'); }, 2400);
      });
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { inView = entries[entries.length - 1].isIntersecting; }, { threshold: 0.4 }).observe(play);
    }
  });

  /* ---- The tray menu drawing ----
     It follows the app's rule: a layout you have not kept yet asks "Keep this?" and
     goes back by itself after 15 seconds. A kept layout switches straight away. */
  var demo = $('[data-demo]');
  if (demo) {
    var SCENES = {
      everyday: { name: 'Everyday', on: ['main', 'side'], sound: 'the speakers' },
      focus: { name: 'Focus', on: ['main'], sound: 'the speakers' },
      couch: { name: 'Couch', on: ['tv'], sound: 'the TV' },
      all: { name: 'All three', on: ['main', 'side', 'tv'], sound: 'the speakers' }
    };
    var NAMES = { main: 'Main monitor', side: 'Side monitor', tv: 'Living room TV' };
    var SECONDS = 15;
    var items = $$('[data-scene]', demo);
    var displays = $$('[data-disp]', demo);
    var status = $('[data-demo-status]', demo);
    var keep = $('[data-keep]', demo);
    var keepCount = $('[data-keep-count]', demo);
    var keepUnit = $('[data-keep-unit]', demo);
    var keepLine = $('[data-keep-line]', demo);
    var live = 'everyday';
    var pending = null;
    var kept = { everyday: true };
    var timer = null;
    var left = SECONDS;

    var list = function (ids) {
      var names = ids.map(function (id) { return NAMES[id]; });
      if (names.length < 3) return names.join(' and ');
      return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
    };

    var draw = function (id) {
      var scene = SCENES[id];
      displays.forEach(function (d) {
        var on = scene.on.indexOf(d.getAttribute('data-disp')) !== -1;
        d.classList.toggle('is-on', on);
        $('.disp-state', d).textContent = on ? 'In use' : 'Off';
      });
      items.forEach(function (btn) {
        var mine = btn.getAttribute('data-scene');
        btn.setAttribute('aria-pressed', String(mine === live && !pending));
        btn.classList.toggle('is-pending', mine === pending);
      });
    };

    var showLeft = function () {
      keepCount.textContent = String(left);
      keepUnit.textContent = left === 1 ? 'second' : 'seconds';
    };

    var say = function (text) { status.textContent = text; };
    var sayLive = function (lead) {
      var scene = SCENES[live];
      say((lead ? lead + ' ' : '') + scene.name + ' is live. On: ' + list(scene.on) + '. Sound plays through ' + scene.sound + '.');
    };

    var stopAsking = function () {
      clearInterval(timer);
      timer = null;
      pending = null;
      keep.hidden = true;
      keepLine.classList.remove('is-running');
    };

    var goBack = function (why) {
      if (!pending) return;
      var moveFocus = keep.contains(document.activeElement);
      var was = pending;
      stopAsking();
      draw(live);
      sayLive(why || 'Went back.');
      if (moveFocus) { var b = $('[data-scene="' + was + '"]', demo); if (b) b.focus(); }
    };

    var keepIt = function () {
      if (!pending) return;
      var moveFocus = keep.contains(document.activeElement);
      kept[pending] = true;
      live = pending;
      stopAsking();
      draw(live);
      sayLive('Kept. Glance will not ask about this layout again.');
      if (moveFocus) { var b = $('[data-scene="' + live + '"]', demo); if (b) b.focus(); }
    };

    var ask = function (id) {
      pending = id;
      left = SECONDS;
      showLeft();
      keep.hidden = false;
      draw(id);
      say('Trying ' + SCENES[id].name + '. Keep it, or do nothing and the screens go back in ' + SECONDS + ' seconds. Esc goes back too.');
      keepLine.classList.remove('is-running');
      void keepLine.offsetWidth; /* restart the line from full width */
      keepLine.classList.add('is-running');
      timer = setInterval(function () {
        left -= 1;
        showLeft();
        if (left <= 0) goBack('Nobody answered, so the screens went back.');
      }, 1000);
    };

    items.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-scene');
        if (pending) { clearInterval(timer); stopAsking(); }
        if (id === live) { draw(live); sayLive(); return; }
        if (kept[id]) { live = id; draw(live); sayLive(); return; }
        ask(id);
      });
    });
    $('[data-keep-yes]', demo).addEventListener('click', keepIt);
    $('[data-keep-no]', demo).addEventListener('click', function () { goBack(); });
    demo.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && pending) { e.preventDefault(); goBack(); }
    });
  }

  /* ---- Tabs: built from stacked panels, so nothing is hidden without JS ---- */
  var tabSets = 0;
  $$('[data-tabs]').forEach(function (set) {
    var panels = $$('.tab-panel', set);
    if (panels.length < 2) return;
    var n = ++tabSets;
    var tablist = document.createElement('div');
    tablist.className = 'tablist';
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', set.getAttribute('data-tabs-label') || 'Views');
    var tabs = panels.map(function (panel, i) {
      var tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'tab';
      tab.id = 'tab-' + n + '-' + i;
      tab.textContent = panel.getAttribute('data-tab');
      tab.setAttribute('role', 'tab');
      panel.id = panel.id || 'panel-' + n + '-' + i;
      tab.setAttribute('aria-controls', panel.id);
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      tablist.appendChild(tab);
      return tab;
    });
    var select = function (index, focus) {
      tabs.forEach(function (tab, i) {
        var on = i === index;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        panels[i].hidden = !on;
      });
      if (focus) tabs[index].focus();
    };
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(i, false); });
      tab.addEventListener('keydown', function (e) {
        var to = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = tabs.length - 1;
        if (to === null) return;
        e.preventDefault();
        select(to, true);
      });
    });
    set.insertBefore(tablist, set.firstChild);
    set.classList.add('is-tabbed');
    select(0, false);
  });

  /* ---- Screenshots open full size ---- */
  var box = $('[data-lightbox]');
  if (box && typeof box.showModal === 'function') {
    var big = document.createElement('img');
    big.decoding = 'async';
    box.appendChild(big);
    var close = function () { if (box.open) box.close(); };
    $$('[data-zoom]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
        e.preventDefault();
        var small = $('img', link);
        big.src = link.getAttribute('href');
        big.alt = small ? small.alt : (link.getAttribute('data-alt') || '');
        big.width = Number(link.getAttribute('data-w')) || 0;
        big.height = Number(link.getAttribute('data-h')) || 0;
        box.showModal();
      });
    });
    $('[data-lightbox-close]', box).addEventListener('click', close);
    big.addEventListener('click', close);
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
  }

  /* ---- Drawings that move ----
     Each [data-anim] box starts as a still picture. When it scrolls into view the scene
     from site/anim is drawn in its place and plays. It pauses when it leaves the screen.
     With "reduce motion" on, the still stays until you press Play. */
  var motions = $$('[data-anim]');
  if (motions.length && window.GlanceAnim) {
    motions.forEach(function (box) {
      var name = box.getAttribute('data-anim');
      var poster = $('img', box);
      var bar = box.nextElementSibling && box.nextElementSibling.classList.contains('motion-bar') ? box.nextElementSibling : null;
      var player = null;
      var wanted = !calm.matches;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'motion-btn';
      var paint = function () {
        var on = !!player && player.playing();
        btn.textContent = on ? 'Pause' : 'Play';
        btn.setAttribute('aria-pressed', String(on));
      };
      var start = function () {
        if (!player) {
          var host = document.createElement('div');
          host.setAttribute('role', 'img');
          host.setAttribute('aria-label', poster ? poster.alt : '');
          box.appendChild(host);
          try { player = window.GlanceAnim.mount(host, name); } catch (e) { box.removeChild(host); return; }
          if (lines.length) { player.onstep = light; light(player.step()); }
          if (poster) poster.hidden = true;
        }
        player.play();
        paint();
      };
      var stop = function () { if (player) player.pause(); paint(); };

      /* A help guide's drawing acts out the numbered list named in data-steps-for.
         The step on screen lights up, and clicking a step jumps the drawing to it. */
      var list = box.hasAttribute('data-steps-for') ? document.getElementById(box.getAttribute('data-steps-for')) : null;
      var lines = list ? $$(':scope > li', list) : [];
      var light = function (i) { lines.forEach(function (li, j) { li.classList.toggle('is-now', j === i); }); };
      var jump = function (i) {
        if (!player) { start(); if (!player) return; if (!wanted) stop(); }
        player.onstep = light;
        var at = player.steps[i];
        if (at == null) return;
        player.seek(at + 0.3);
        light(i);
      };
      lines.forEach(function (li, i) {
        li.classList.add('is-jump');
        li.tabIndex = 0;
        li.addEventListener('click', function (e) { if (!e.target.closest('a')) jump(i); });
        li.addEventListener('keydown', function (e) {
          if (e.target !== li || (e.key !== 'Enter' && e.key !== ' ')) return;
          e.preventDefault();
          jump(i);
        });
      });
      btn.addEventListener('click', function () {
        wanted = !(player && player.playing());
        if (wanted) start(); else stop();
      });
      paint();
      if (bar) bar.insertBefore(btn, bar.firstChild);
      else box.parentNode.insertBefore(btn, box.nextSibling);
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting && wanted) start();
            else if (!entry.isIntersecting) stop();
          });
        }, { threshold: 0.15 }).observe(box);
      } else if (wanted) start();
    });
  }

  /* ---- Copy the build commands ---- */
  $$('[data-copy]').forEach(function (btn) {
    var label = $('[data-copy-label]', btn);
    var reset = null;
    var done = function (ok) {
      label.textContent = ok ? 'Copied' : 'Select and copy';
      btn.classList.toggle('is-done', ok);
      clearTimeout(reset);
      reset = setTimeout(function () { label.textContent = 'Copy'; btn.classList.remove('is-done'); }, 1800);
    };
    btn.addEventListener('click', function () {
      var source = document.getElementById(btn.getAttribute('data-copy'));
      if (!source) return;
      var text = source.textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
        return;
      }
      var range = document.createRange();
      range.selectNodeContents(source);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      done(ok);
    });
  });
})();
