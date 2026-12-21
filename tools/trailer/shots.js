/* The cuts: shots and captions, timed to R4's lines in docs/launch/voiceover.md. Times in seconds.
   pix:      a PixelLab scene from art/, at a whole-number scale `k` (wide frames; half that on
             square and vertical), panned from centre `a` to centre `b` (source pixels). shake: small jolts.
   dissolve: art `src` to art `to`, block by block.
   clip:     a recording of the real interface from capture/<name>, played from `from` seconds,
             cropped from `a` to `b` ([x, y, width] in recording pixels, 1920 by 1200 at full size).
   phone:    the phone page recording, held up in front of a scene.
   end:      the end card.
   Chime times for the sound are in build.py. */
window.CUTS = {
  main: {
    duration: 55,
    shots: [
      { at: 0, type: 'pix', src: 'desk', k: 6, a: [150, 98], b: [182, 96] },
      { at: 4, type: 'pix', src: 'reach', k: 6, a: [176, 98], b: [170, 94], shake: 1 },
      { at: 8, type: 'pix', src: 'tug', k: 6, a: [168, 96], b: [176, 96], shake: 2 },
      { at: 12, type: 'pix', src: 'desk', k: 10, a: [250, 112], b: [284, 100] },
      { at: 15, type: 'dissolve', src: 'desk', to: 'tidy', k: 6, logo: true },
      { at: 18, type: 'clip', name: 'tray', from: 0.4, a: [480, 0, 1440], b: [560, 40, 1300] },
      { at: 20.3, type: 'clip', name: 'switch', from: 1.6, a: [0, 0, 1920], b: [140, 40, 1700] },
      { at: 24, type: 'clip', name: 'send', from: 0.8, a: [0, 0, 1400], b: [200, 250, 1250] },
      { at: 30, type: 'clip', name: 'send', from: 6.4, a: [200, 250, 1250], b: [440, 420, 1040] },
      { at: 35, type: 'clip', name: 'cables', from: 0.6, a: [0, 0, 1920], b: [60, 60, 1720] },
      { at: 40, type: 'pix', src: 'sofa', k: 6, a: [160, 96], b: [180, 96] },
      { at: 42.5, type: 'clip', name: 'tv', from: 2.9, a: [0, 0, 1920], b: [240, 60, 1680], tag: 'Sony TVs. Next build' },
      { at: 45, type: 'phone', name: 'phone', from: 0.3, bg: 'tidy' },
      { at: 50, type: 'end' }
    ],
    captions: [
      [0.1, 4, 'This is a desk. Allegedly.'],
      [4, 8, 'Reaching behind a monitor, hoping.'],
      [8, 12, 'Two computers. One screen. Badly.'],
      [12, 15, 'And the TV. On a twelve metre cable.'],
      [15.6, 18, 'So. Glance.'],
      [18.2, 24, 'Save a layout. Switch with one click.'],
      [24.2, 30, 'Send a monitor to the other computer.'],
      [30.2, 35, 'Got a KVM? It tells you.'],
      [35.2, 40, 'Draw what plugs into what.'],
      [40.1, 42.5, 'It can even switch the TV on.'],
      [42.6, 45, 'Sony only, for now.'],
      [45.2, 50, 'From your phone, or anything on your network.']
    ]
  },
  short: {
    duration: 15,
    shots: [
      { at: 0, type: 'pix', src: 'desk', k: 6, a: [150, 98], b: [180, 96] },
      { at: 3, type: 'pix', src: 'reach', k: 6, a: [176, 98], b: [172, 95], shake: 1 },
      { at: 5, type: 'dissolve', src: 'desk', to: 'tidy', k: 6 },
      { at: 7.5, type: 'clip', name: 'switch', from: 1.9, a: [0, 0, 1920], b: [140, 40, 1700] },
      { at: 11, type: 'pix', src: 'sofa', k: 6, a: [170, 96], b: [180, 96] },
      { at: 12.5, type: 'end', short: true }
    ],
    captions: [
      [0, 3, 'Your desk is a mess.'],
      [3, 5, "Glance can't fix you."],
      [5, 7.5, 'It can fix the screens.'],
      [7.5, 11, 'One click. Every screen.'],
      [11, 12.5, 'No crawling.']
    ]
  }
};
