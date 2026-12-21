"""A quiet synth bed for the trailer, made from sine waves, plus the two-note chime on switch moments.
No samples, nothing copyrighted.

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


def tone(freq, dur, amp, attack=0.01, release=None, harmonics=((1, 1),)):
    n = int(dur * SR)
    t = np.arange(n) / SR
    w = sum(a * np.sin(2 * np.pi * freq * h * t) for h, a in harmonics)
    return amp * w * env(n, attack, dur if release is None else release)


def add(buf, sig, at):
    i = int(at * SR)
    if i >= len(buf): return
    sig = sig[: len(buf) - i]
    buf[i:i + len(sig)] += sig


def midi(m): return 440 * 2 ** ((m - 69) / 12)


def main():
    dur = float(sys.argv[1]); out = sys.argv[2]
    chimes = [float(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 and sys.argv[3] else []
    buf = np.zeros(int(dur * SR))
    rng = np.random.default_rng(7)
    # C maj7, A min7, F maj7, G6: one chord a bar
    chords = [[48, 55, 59, 64], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 55, 59]]
    bar = 4 * BEAT
    music_end = dur - 1.2   # end on a moment of silence
    t = 0.0; b = 0
    while t < music_end:
        ch = chords[b % 4]
        for m in ch[1:]:
            add(buf, tone(midi(m + 12), bar, 0.035, attack=0.25, release=0.6, harmonics=((1, 1), (2, 0.25))), t)
        add(buf, tone(midi(ch[0] - 12), bar * 0.95, 0.10, attack=0.02, release=0.5, harmonics=((1, 1), (2, 0.3))), t)
        for k in range(8):   # plucked eighths
            m = ch[[1, 2, 3, 2][k % 4]] + 24
            add(buf, tone(midi(m), 0.32, 0.03, attack=0.004, release=0.3, harmonics=((1, 1), (3, 0.15))), t + k * BEAT / 2)
        for k in range(4):   # soft kick and a tick of hat
            kn = int(0.18 * SR); kt = np.arange(kn) / SR
            kick = 0.22 * np.sin(2 * np.pi * (50 + 60 * np.exp(-kt * 30)) * kt) * np.exp(-kt * 18)
            if k in (0, 2) or b % 2: add(buf, kick, t + k * BEAT)
            hn = int(0.04 * SR)
            hat = 0.025 * rng.standard_normal(hn) * np.exp(-np.arange(hn) / SR * 90)
            add(buf, np.diff(hat, prepend=0), t + k * BEAT + BEAT / 2)
        t += bar; b += 1
    # fade in, fade out before the end
    fi = int(0.4 * SR); buf[:fi] *= np.linspace(0, 1, fi)
    fo_start, fo_end = int((music_end - 2.5) * SR), int(music_end * SR)
    buf[fo_start:fo_end] *= np.linspace(1, 0, fo_end - fo_start) ** 1.5
    buf[fo_end:] = 0
    for c in chimes:   # the app's two-note chime: 784 Hz then 1175 Hz
        add(buf, tone(784, 0.35, 0.16, attack=0.005, release=0.32), c)
        add(buf, tone(1175, 0.5, 0.14, attack=0.005, release=0.45), c + 0.11)
    peak = np.max(np.abs(buf))
    buf *= 0.5 / peak   # peak about -6 dBFS
    data = (np.clip(buf, -1, 1) * 32767).astype('<i2')
    stereo = np.repeat(data[:, None], 2, axis=1)
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(stereo.tobytes())


if __name__ == '__main__':
    main()
