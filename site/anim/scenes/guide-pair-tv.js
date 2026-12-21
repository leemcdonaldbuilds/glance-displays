/* Help guide, pair a Sony TV: open the TV's page, show a PIN on the TV, type it, pick the socket. */
GlanceAnim.scene('guide-pair-tv', {
  duration: 17.5,
  label: 'The TV is switched on. In Glance the pointer opens the Living room TV page and presses Show a PIN on the TV. The TV shows four digits, they are typed into Glance and Pair is pressed. The page says Paired with this TV. HDMI 2 is picked as the socket this computer uses, then Offer to switch it on.',
  steps: [[0, 'Switch the TV on'], [2.2, 'Open the TV\'s page in Glance'], [4.4, 'Press Show a PIN on the TV'], [7.2, 'Type the four digits and press Pair'], [11.4, 'Pick the HDMI socket this computer uses'], [14.2, 'Choose what Glance may do']],
  build: function (layer, A) {
    'use strict';
    var a = A.appWindow(layer, { scenes: ['Everyday', 'Couch'] });

    /* the scene's map, before the TV page is open */
    var mapView = a.view();
    A.el(mapView, 'div.ga-h', 'Everyday');
    var map = A.el(mapView, 'div.ga-map');
    map.style.width = '410px'; map.style.marginTop = '14px';
    A.desk(map).set(0);

    /* the TV's page */
    var tvView = a.view();
    A.el(tvView, 'div.ga-h', 'Living room TV');
    A.el(tvView, 'div.ga-p', 'Sony TV, found on your network');
    A.el(tvView, 'div.ga-h4', 'Switching it on and off');
    var pairRow = A.el(tvView, 'div.ga-card');
    pairRow.style.width = '300px'; /* clear of the TV drawing */
    var pairText = A.el(pairRow, 'div.ga-card-t');
    var pairLabel = A.el(pairText, 'b', 'Pair with this TV');
    var showPin = A.el(pairRow, 'div.ga-btn', 'Show a PIN on the TV');
    var pin = A.el(pairRow, 'div.ga-pin'); pin.setAttribute('data-hint', 'PIN');
    var pairBtn = A.el(pairRow, 'div.ga-btn', 'Pair');
    var forget = A.el(pairRow, 'div.ga-btn', 'Forget');
    var note = A.el(tvView, 'div.ga-p', '');
    var portRow = A.el(tvView, 'div.ga-card', '<div class="ga-card-t">This computer is plugged into the TV\'s</div>');
    var select = A.el(portRow, 'div.ga-select', '<span>Not sure</span>' + A.icon('down', 12));
    var selText = select.firstChild;
    A.el(tvView, 'div.ga-h4', 'When a scene needs the TV');
    var choices = A.el(tvView, 'div.ga-choices');
    var remote = A.el(choices, 'div.ga-choice.is-on', '<b>I\'ll use the remote</b><small>Glance never switches it</small>');
    var offer = A.el(choices, 'div.ga-choice', '<b>Offer to switch it on</b><small>Asks, then wakes it</small>');
    A.el(choices, 'div.ga-choice', '<b>On and off</b><small>Also switches it off</small>');
    var list = A.el(tvView, 'div.ga-list');
    var opts = ['Not sure', 'HDMI 1', 'HDMI 2', 'HDMI 3', 'HDMI 4'].map(function (n) { return A.el(list, 'div.ga-opt', n); });

    /* the TV itself */
    var tv = A.el(layer, 'div.ga-tv');
    var tvFace = A.el(tv, 'div.ga-tv-face');
    var tvPin = A.el(tv, 'div.ga-tv-pin', 'Enter this PIN on the device<div class="ga-tv-digits">5281</div>');
    var tvCap = A.el(layer, 'div.ga-tv-cap', 'Living room TV');
    var toast = A.el(layer, 'div.ga-toast', '<b>Paired with Living room TV</b>');

    /* lay the hidden parts out so their spots can be measured */
    A.show(tvView, 1);
    A.show(pin, 1); A.show(pairBtn, 1);
    var sel = A.at(select, 0.5, 0.5), sr = A.rect(select), pr = A.rect(tvView);
    list.style.left = (sr[0] - pr[0]) + 'px'; list.style.top = (sr[3] - pr[1] + 3) + 'px';
    var hd2 = A.at(opts[2], 0.4, 0.5);
    var tvItem = A.at(a.screens['Living room TV'], 0.45, 0.5);
    var showAt = A.at(showPin, 0.5, 0.5);
    var pairAt = A.at(pairBtn, 0.5, 0.5);
    var offerAt = A.at(offer, 0.5, 0.45);

    var cur = A.cursor(layer, {
      keys: [[0, 330, 300], [2.2, 330, 300], [2.9, tvItem[0], tvItem[1]], [3.3, tvItem[0], tvItem[1]], [4.6, showAt[0], showAt[1]], [5.6, showAt[0], showAt[1]],
        [7.0, showAt[0], showAt[1] + 40], [8.9, pairAt[0], pairAt[1]], [10.2, pairAt[0], pairAt[1]], [12.0, sel[0], sel[1]], [12.4, sel[0], sel[1]],
        [12.9, hd2[0], hd2[1]], [13.5, hd2[0], hd2[1]], [14.8, offerAt[0], offerAt[1]], [16.4, offerAt[0], offerAt[1] + 30]],
      clicks: [3.0, 5.2, 9.4, 12.2, 13.1, 15.1]
    });

    return function (t) {
      A.show(tvFace, A.seg(t, 0.6, 1.3));
      A.text(tvCap, t < 1 ? 'Living room TV, off' : 'Living room TV');
      var open = A.seg(t, 3.1, 3.4);
      A.show(mapView, 1 - open);
      A.show(tvView, open);
      A.cls(a.screens['Living room TV'], 'is-hot', t > 2.8 && t < 3.1);
      a.pick(t >= 3.1 ? a.screens['Living room TV'] : a.scenes.Everyday);

      var asked = t >= 5.25, paired = t >= 9.5;
      A.show(showPin, asked ? 0 : 1);
      A.cls(showPin, 'is-hot', t > 4.9 && t < 5.3);
      A.show(pin, asked && !paired ? 1 : 0);
      A.show(pairBtn, asked && !paired ? 1 : 0);
      A.cls(pairBtn, 'is-hot', t > 9.0 && t < 9.5);
      A.show(forget, paired ? 1 : 0);
      A.typed(pin, '5281', A.seg(t, 7.6, 8.7));
      A.text(pairLabel, paired ? 'Paired with this TV' : 'Pair with this TV');
      A.text(note, paired ? 'The TV now takes switching on, switching off and input changes from Glance.'
        : asked ? 'Type the four digits the TV is showing.' : 'Switch the TV on first. It shows four digits, you type them here once.');
      A.show(tvPin, A.seg(t, 5.5, 5.8) * (1 - A.seg(t, 9.5, 9.8)));
      A.show(toast, A.seg(t, 9.6, 9.9) * (1 - A.seg(t, 11.0, 11.3)));

      var listOpen = A.seg(t, 12.25, 12.4) * (1 - A.seg(t, 13.15, 13.3));
      A.show(list, listOpen);
      A.cls(select, 'is-lit', listOpen > 0);
      A.cls(opts[2], 'is-hot', t > 12.8 && t < 13.2);
      A.cls(opts[0], 'is-on', t < 13.1);
      A.cls(opts[2], 'is-on', t >= 13.1);
      A.text(selText, t >= 13.1 ? 'HDMI 2' : 'Not sure');

      A.cls(remote, 'is-on', t < 15.1);
      A.cls(offer, 'is-on', t >= 15.1);
      A.cls(offer, 'is-hot', t > 14.7 && t < 15.1);
      cur(t);
    };
  }
});
