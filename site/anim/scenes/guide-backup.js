/* Help guide, back up: Settings, Backup, save a backup into Documents\Glance backups,
   then restore an older one, which saves the current setup first. */
GlanceAnim.scene('guide-backup', {
  duration: 10.5,
  label: 'In Glance Settings the Backups tab is opened and Save backup is pressed. A new file appears in the Glance backups folder in Documents and at the top of Your backups. Then Restore is pressed on an older backup and Replace my setup confirms it. Glance first saves the current setup, listed as Saved before a restore.',
  steps: [[0, 'Open Settings, then Backups'], [2.2, 'Press Save backup'], [5.6, 'To restore, pick a backup from the list']],
  build: function (layer, A) {
    'use strict';
    var a = A.appWindow(layer, { scenes: ['Everyday', 'Couch'] });
    var map = a.view();
    A.el(map, 'div.ga-h', 'Everyday');
    var desk = A.desk(A.el(A.el(map, 'div.ga-sizer'), 'div.ga-map'));
    desk.set(0);

    var set = a.view();
    A.el(set, 'div.ga-h', 'Settings');
    var tabs = A.el(set, 'div.ga-tabs');
    var tab = {};
    ['General', 'Your desk', 'Sound', 'Backups', 'About'].forEach(function (n) { tab[n] = A.el(tabs, 'div.ga-tab', n); });
    var bk = A.el(set, 'div');
    var save = A.el(A.el(bk, 'div.ga-card', '<span class="ga-card-i">' + A.icon('tick', 14) + '</span><div class="ga-card-t"><b>Save a backup now</b><small>Scenes, names, cables and settings, in one file</small></div>'), 'div.ga-btn', 'Save backup');
    A.el(bk, 'div.ga-card', '<span class="ga-card-i">' + A.icon('down', 14) + '</span><div class="ga-card-t"><b>Where backups are kept</b><small>Documents, in a folder called Glance backups</small></div><div class="ga-btn">Open folder</div>');
    A.el(bk, 'div.ga-h4', 'Your backups');
    function row(when, kind) {
      var r = A.el(bk, 'div.ga-card', '<div class="ga-card-t"><b>' + when + '</b><small>' + kind + '</small></div>');
      r.style.minHeight = '38px'; r.style.padding = '4px 10px';
      return r;
    }
    var before = row('Sat 14 Mar, 09:43', 'Saved before a restore');
    var mine = row('Sat 14 Mar, 09:41', 'Saved by you');
    var old = row('Thu 12 Mar, 18:05', 'Saved by you');
    var restore = A.el(old, 'div.ga-btn', 'Restore');
    var cancel = A.el(old, 'div.ga-btn', 'Cancel');
    var replace = A.el(old, 'div.ga-btn.is-danger', 'Replace my setup');
    [before, mine].forEach(function (r) { A.el(r, 'div.ga-btn', 'Restore'); });

    var folder = A.el(layer, 'div.ga-folder');
    A.el(folder, 'div.ga-folder-bar', 'Documents <span aria-hidden="true">›</span> <b>Glance backups</b>');
    var fresh = A.el(folder, 'div.ga-file.is-new', '<i></i>glance-backup-2026-03-14-094102.json<small>Just now</small>');
    A.el(folder, 'div.ga-file', '<i></i>glance-backup-2026-03-12-180511.json<small>Thu</small>');

    /* measure the list as it is when the pointer gets there */
    before.style.display = 'none';
    cancel.style.display = replace.style.display = 'none';
    var P = { gear: A.at(a.gear, 0.5, 0.5), tab: A.at(tab.Backups, 0.5, 0.5), save: A.at(save, 0.5, 0.5), restore: A.at(restore, 0.5, 0.5) };
    restore.style.display = 'none';
    cancel.style.display = replace.style.display = '';
    P.replace = A.at(replace, 0.5, 0.5);
    var cur = A.cursor(layer, {
      keys: [[0, 420, 320], [0.2, 420, 320], [0.5, P.gear[0], P.gear[1]], [0.8, P.gear[0], P.gear[1]], [1.2, P.tab[0], P.tab[1]], [1.6, P.tab[0], P.tab[1]], [2.6, P.save[0], P.save[1]],
        [3.2, P.save[0], P.save[1]], [5.9, P.restore[0], P.restore[1]], [6.5, P.restore[0], P.restore[1]], [7.0, P.replace[0], P.replace[1]], [7.6, P.replace[0], P.replace[1]], [8.6, P.replace[0] + 40, P.replace[1] + 50]],
      clicks: [0.6, 1.4, 2.8, 6.2, 7.2]
    });

    return function (t) {
      var inSet = t >= 0.7;
      A.show(set, inSet ? 1 : 0);
      A.show(map, inSet ? 0 : 1);
      a.pick(inSet ? null : a.scenes.Everyday);
      A.cls(a.gear, 'is-hot', t > 0.35 && t < 0.7);
      A.cls(tab.General, 'is-on', t < 1.45);
      A.cls(tab.Backups, 'is-on', t >= 1.45);
      A.show(bk, t >= 1.45 ? 1 : 0);
      A.cls(save, 'is-hot', t > 2.5 && t < 2.85);
      var saved = t >= 2.9;
      mine.style.display = saved ? '' : 'none';
      A.show(folder, A.seg(t, 3.0, 3.3) * (1 - A.seg(t, 5.0, 5.3)));
      folder.style.transform = 'translateY(' + ((1 - A.out(A.seg(t, 3.0, 3.3))) * 12).toFixed(1) + 'px)';
      A.show(fresh, A.seg(t, 3.4, 3.7));
      var asking = t >= 6.25, done = t >= 7.3;
      A.show(restore, asking ? 0 : 1);
      restore.style.display = asking ? 'none' : '';
      cancel.style.display = replace.style.display = asking && !done ? '' : 'none';
      A.cls(restore, 'is-hot', t > 5.9 && t < 6.25);
      A.cls(replace, 'is-hot', t > 6.9 && t < 7.3);
      if (done) restore.style.display = '';
      before.style.display = done ? '' : 'none';
      A.show(before, A.seg(t, 7.3, 7.6));
      cur(t);
    };
  }
});
