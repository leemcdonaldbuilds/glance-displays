"""A quiet chiptune bed for the trailer (square-wave melody, triangle bass, noise drums) and the
app's two-note chime on switch moments. Made from plain waveforms: no samples, nothing copyrighted.
Mixed low so a voice can sit on top.

    python audio.py <seconds> <out.wav> [chime times, comma separated]
"""
import sys
import wave
import numpy as np

SR = 48000
BPM = 110
BEAT = 60 / BPM


def env(n, attack, release):
    e = np.ones(n)
    a = min(n, int(attack * SR))
    r = min(n - a, int(release * SR))
    if a: e[:a] = np.linspace(0, 1, a)
    if r: e[n - r:] = np.linspace(1, 0, r) ** 2
    return e


def osc(kind, freq, dur):
    t = np.arange(int(dur * SR)) / SR
    ph = (freq * t) % 1.0
    if kind == 'square': return np.where(ph < 0.25, 1.0, -1.0) * 0.6  # 25% pulse
    if kind == 'tri': return 4 * np.abs(ph - 0.5) - 1
    return np.sin(2 * np.pi * freq * t)


def note(kind, freq, dur, amp, attack=0.005, release=0.08):
    s = osc(kind, freq, dur)
    return amp * s * env(len(s), attack, release)


def add(buf, sig, at):
    i = int(at * SR)
    if i >= len(buf): return
    sig = sig[: len(buf) - i]
    buf[i:i + len(sig)] += sig


def midi(m): return 440 * 2 ** ((m - 69) / 12)


def lowpass(x, n=6):
    return np.convolve(x, np.ones(n) / n, mode='same')


def main():
    dur = float(sys.argv[1]); out = sys.argv[2]
    chimes = [float(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 and sys.argv[3] else []
    buf = np.zeros(int(dur * SR))
    rng = np.random.default_rng(3)
    # I - vi - IV - V in C, a bar each
    roots = [48, 45, 41, 43]
    chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]
    # an eight-bar tune in eighths (0 = rest), over the four chords twice
    tune = [[72, 0, 76, 79, 76, 0, 74, 72], [69, 0, 72, 76, 74, 72, 0, 0], [69, 0, 72, 77, 76, 74, 72, 0], [71, 0, 74, 79, 77, 74, 0, 0],
            [72, 76, 79, 0, 81, 79, 76, 0], [76, 0, 72, 69, 72, 0, 76, 0], [77, 0, 76, 74, 72, 0, 69, 72], [71, 74, 0, 79, 74, 0, 0, 0]]
    bar = 4 * BEAT
    music_end = dur - 1.2
    t = 0.0; b = 0
    while t < music_end:
        ch, root = chords[b % 4], roots[b % 4]
        for k in range(8):   # triangle bass in eighths, root and fifth
            m = root + (7 if k % 4 == 2 else 0) - 12 * (k % 2 == 1 and 0)
            add(buf, note('tri', midi(m), BEAT / 2 * 0.9, 0.16, release=0.03), t + k * BEAT / 2)
        for k in range(16):  # soft arpeggio in sixteenths, quiet
            add(buf, note('square', midi(ch[k % 3] + 12), BEAT / 4 * 0.7, 0.018, release=0.03), t + k * BEAT / 4)
        if b >= 2:           # tune comes in after two bars
            for k, m in enumerate(tune[(b - 2) % 8]):
                if m: add(buf, note('square', midi(m), BEAT / 2 * 0.85, 0.05, release=0.06), t + k * BEAT / 2)
        for k in range(4):   # drums: soft kick on 1 and 3, noise snare on 2 and 4, hats on the offbeats
            if k in (0, 2):
                kn = int(0.12 * SR); kt = np.arange(kn) / SR
                add(buf, 0.22 * np.sin(2 * np.pi * (45 + 90 * np.exp(-kt * 40)) * kt) * np.exp(-kt * 22), t + k * BEAT)
            else:
                sn = int(0.09 * SR)
                add(buf, 0.05 * rng.standard_normal(sn) * np.exp(-np.arange(sn) / SR * 40), t + k * BEAT)
            hn = int(0.03 * SR)
            add(buf, np.diff(0.03 * rng.standard_normal(hn) * np.exp(-np.arange(hn) / SR * 120), prepend=0), t + k * BEAT + BEAT / 2)
        t += bar; b += 1
    buf = lowpass(buf)  # take the fizz off the square waves
    fi = int(0.3 * SR); buf[:fi] *= np.linspace(0, 1, fi)
    fo_start, fo_end = int((music_end - 2.5) * SR), int(music_end * SR)
    buf[fo_start:fo_end] *= np.linspace(1, 0, fo_end - fo_start) ** 1.5
    buf[fo_end:] = 0
    buf *= 0.32 / np.max(np.abs(buf))   # the bed peaks about -10 dBFS: room for a voice
    for c in chimes:   # the app's two-note chime: 784 Hz then 1175 Hz
        add(buf, note('sine', 784, 0.35, 0.16, release=0.32), c)
        add(buf, note('sine', 1175, 0.5, 0.14, release=0.45), c + 0.11)
    data = (np.clip(buf, -1, 1) * 32767).astype('<i2')
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(np.repeat(data[:, None], 2, axis=1).tobytes())


if __name__ == '__main__':
    main()
