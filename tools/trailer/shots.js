/* The cuts: shots, captions and chime times. Times in seconds.
   Shot types are built in trailer.js: hand, winp, pain, logo, anim, img, end.
   anim: scene from site/anim/scenes, played from `from` at `speed`.
   img: a demo screenshot, cropped from rect a to rect b ([x, y, w, h] in image pixels, 16:10).
   drawn: true shows the "Drawn to show how it works" corner note.
   audio.js reads `chimes` and `duration` from here too. */
window.CUTS = {
  main: {
    duration: 60,
    shots: [
      { at: 0, type: 'hand', drawn: true },
      { at: 3, type: 'winp', drawn: true },
      { at: 6, type: 'pain', drawn: true },
      { at: 9, type: 'logo' },
      { at: 12.5, type: 'anim', scene: 'tray', from: 0.3, speed: 1, drawn: true },
      { at: 19, type: 'anim', scene: 'map', from: 0.2, speed: 1.05, drawn: true },
      { at: 25, type: 'anim', scene: 'input', from: 0.2, speed: 1, drawn: true },
      { at: 31, type: 'img', src: '/docs/img/monitor.png', a: [250, 560, 640, 400], b: [270, 640, 560, 350] },
      { at: 35, type: 'anim', scene: 'cables', from: 0.3, speed: 1.15, drawn: true },
      { at: 40.5, type: 'img', src: '/docs/img/use-tv.png', a: [0, 0, 1240, 775], b: [280, 100, 960, 600], tag: 'Sony, next build' },
      { at: 45.5, type: 'anim', scene: 'devices', from: 0.3, speed: 1.6, drawn: true },
      { at: 50.5, type: 'anim', scene: 'keep', from: 3.0, speed: 0.8, drawn: true },
      { at: 55, type: 'end' }
    ],
    captions: [
      [0.15, 3, 'Reaching behind the monitor again?'],
      [3, 6, 'Win+P roulette.'],
      [6, 7.5, 'The TV on a long cable.'],
      [7.5, 9, 'Two computers, one monitor.'],
      [13, 19, 'Save a layout. Switch with one click.'],
      [19.3, 25, 'Drag it where it sits on your desk.'],
      [25.3, 31, 'Send a monitor to another computer.'],
      [31.3, 35, 'Behind a KVM? It tells you.'],
      [35.3, 40.5, 'Draw what plugs into what.'],
      [40.8, 45.5, 'The TV turns on with the scene.'],
      [45.8, 50.5, 'From your phone, a Stream Deck or the API.'],
      [50.8, 55, 'Goes black? It undoes itself.']
    ],
    chimes: []
  },
  short: {
    duration: 15,
    shots: [
      { at: 0, type: 'winp', drawn: true, fast: true },
      { at: 2, type: 'anim', scene: 'tray', from: 0.8, speed: 1.2, drawn: true },
      { at: 7, type: 'anim', scene: 'input', from: 1.2, speed: 1.3, drawn: true },
      { at: 10, type: 'anim', scene: 'phone', from: 1.0, speed: 1.6, drawn: true },
      { at: 12, type: 'end', short: true }
    ],
    captions: [
      [0, 2, 'Win+P roulette again?'],
      [2, 7, 'One click. Every screen.'],
      [7, 10, 'Monitors to other computers too.'],
      [10, 12, 'Or from your phone.']
    ],
    chimes: []
  }
};
