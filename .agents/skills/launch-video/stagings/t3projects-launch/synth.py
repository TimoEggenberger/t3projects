#!/usr/bin/env python3
"""Synthesizes the launch video's soundtrack from cues.js: a 120 BPM bed in D minor plus hits,
whooshes, ticks and chimes on the picture's cues. Pure numpy; writes a 48 kHz stereo WAV.
Usage: synth.py <cues.js> <out.wav>"""
import json
import re
import sys
import wave

import numpy as np

SR = 48000
cues = json.loads(re.search(r"\{[\s\S]*\}", open(sys.argv[1]).read()).group(0))
LENGTH = cues["length"]
N = int(LENGTH * SR)
rng = np.random.default_rng(3)

bed = np.zeros((2, N))  # music, ducked by the kick and by slams
sfx = np.zeros((2, N))
verb = np.zeros((2, N))  # reverb send


def tvec(dur):
    return np.arange(int(dur * SR)) / SR


def add(bus, sig, t, gain=1.0, pan=0.0, send=0.0):
    """Adds a mono or stereo signal at time t with equal-power pan; `send` feeds the reverb."""
    i = int(round(t * SR))
    if i >= N:
        return
    if sig.ndim == 1:
        a = (pan + 1) * np.pi / 4
        sig = np.stack([sig * np.cos(a), sig * np.sin(a)])
    n = min(sig.shape[1], N - max(i, 0))
    if i < 0:
        sig = sig[:, -i:]
        i = 0
        n = min(sig.shape[1], N)
    bus[:, i : i + n] += gain * sig[:, :n]
    if send:
        verb[:, i : i + n] += gain * send * sig[:, :n]


def fft_filter(x, lo=None, hi=None, order=2):
    """Static zero-phase low/high/band-pass by shaping the spectrum."""
    n = len(x)
    X = np.fft.rfft(x, n * 2)
    f = np.fft.rfftfreq(n * 2, 1 / SR)
    H = np.ones_like(f)
    if hi:
        H /= np.sqrt(1 + (f / hi) ** (2 * order))
    if lo:
        H *= 1 - 1 / np.sqrt(1 + (f / lo) ** (2 * order))
    return np.fft.irfft(X * H)[:n]


def env_ad(n, attack, decay, curve=1.0):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    d = np.exp(-np.maximum(t - attack, 0) / max(decay, 1e-4)) ** curve
    return a * d


def saw(freq, dur, detune=0.0):
    t = tvec(dur)
    f = freq * (1 + detune)
    ph = (f * t + rng.random()) % 1.0
    dt = f / SR
    blep = np.where(
        ph < dt,
        (ph / dt) * 2 - (ph / dt) ** 2 - 1,
        np.where(ph > 1 - dt, ((ph - 1) / dt) ** 2 + 2 * (ph - 1) / dt + 1, 0),
    )
    return 2 * ph - 1 - blep


def noise(dur):
    return rng.standard_normal(int(dur * SR))


def sine_sweep(f0, f1, dur, curve="exp"):
    t = tvec(dur)
    if curve == "exp":
        f = f0 * (f1 / f0) ** (t / dur)
    else:
        f = f0 + (f1 - f0) * t / dur
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


# ------------------------------------------------------------------ instruments
def kick(gain=1.0, length=0.45):
    t = tvec(length)
    f = 45 + 115 * np.exp(-t / 0.03)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.16)
    click = fft_filter(noise(length), lo=2000, hi=8000) * np.exp(-t / 0.004) * 0.25
    return np.tanh((body + click) * 1.6) * gain


def boom(length=2.4):
    t = tvec(length)
    f = 32 + 90 * np.exp(-t / 0.12)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.7)
    crack = fft_filter(noise(length), lo=300, hi=5000) * np.exp(-t / 0.05) * 0.6
    rumble = fft_filter(noise(length), hi=180) * np.exp(-t / 0.9) * 1.2
    return np.tanh((sub * 1.2 + crack + rumble) * 1.3)


def slam():
    t = tvec(0.6)
    f = 50 + 140 * np.exp(-t / 0.025)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.13)
    snap = fft_filter(noise(0.6), lo=900, hi=7000) * np.exp(-t / 0.035) * 0.7
    tom = np.sin(2 * np.pi * 95 * t) * np.exp(-t / 0.09) * 0.4
    return np.tanh((body + snap + tom) * 1.8)


def clap():
    t = tvec(0.35)
    n = fft_filter(noise(0.35), lo=900, hi=5000)
    e = np.zeros_like(t)
    for d in (0, 0.011, 0.022):
        e += np.where(t >= d, np.exp(-(t - d) / 0.012), 0)
    e += np.where(t >= 0.03, np.exp(-(t - 0.03) / 0.09), 0) * 0.8
    return n * e * 0.55


def hat(open_=False):
    length = 0.25 if open_ else 0.05
    t = tvec(length)
    return fft_filter(noise(length), lo=7000, hi=16000) * np.exp(-t / (0.07 if open_ else 0.012)) * 0.3


def tick(freq=3200, gain=1.0):
    t = tvec(0.03)
    return (np.sin(2 * np.pi * freq * t) * 0.5 + fft_filter(noise(0.03), lo=3000) * 0.5) * np.exp(-t / 0.004) * gain


def whoosh(dur, up=True):
    n = noise(dur + 0.3)
    t = tvec(dur + 0.3)
    # Sweep a band by crossfading three static bands.
    bands = [fft_filter(n, lo=lo, hi=hi) for lo, hi in ((150, 600), (600, 2500), (2500, 9000))]
    x = t / dur
    w = [np.clip(1 - np.abs(x - c) * 2.2, 0, 1) for c in ((0.0, 0.5, 1.0) if up else (1.0, 0.5, 0.0))]
    sig = sum(b * ww for b, ww in zip(bands, w))
    e = np.sin(np.pi * np.clip(x, 0, 1)) ** 1.5 * np.where(x > 1, np.exp(-(t - dur) / 0.08), 1)
    return sig * e * 0.9


def riser(dur):
    t = tvec(dur)
    x = t / dur
    tone = sine_sweep(180, 1800, dur) * 0.25 + sine_sweep(181.5, 1815, dur) * 0.25
    hiss = fft_filter(noise(dur), lo=1500, hi=12000) * 0.6
    return (tone + hiss * x) * x**2.2


def bell(freq, length=1.2, gain=1.0):
    t = tvec(length)
    partials = [(1, 1), (2.0, 0.5), (3.01, 0.25), (4.2, 0.12)]
    s = sum(np.sin(2 * np.pi * freq * m * t) * a * np.exp(-t / (0.5 / m**0.5)) for m, a in partials)
    return s * env_ad(len(t), 0.002, 0.6) * gain


def pluck(freq, length=0.3, bright=2500):
    x = saw(freq, length) * 0.6 + saw(freq, length, 0.004) * 0.4
    x = fft_filter(x, hi=bright)
    return x * env_ad(len(x), 0.003, 0.09)


def pad(freqs, dur, bright=1400):
    x = np.zeros(int(dur * SR))
    for f in freqs:
        for d in (-0.006, 0.0, 0.007):
            x += saw(f, dur, d)
    x = fft_filter(x / (3 * len(freqs)), hi=bright)
    n = len(x)
    a = np.clip(np.arange(n) / (0.06 * SR), 0, 1)
    r = np.clip((n - np.arange(n)) / (0.06 * SR), 0, 1)
    return x * a * r


def bass_note(freq, dur, bright=500):
    x = saw(freq, dur) * 0.7 + np.sin(2 * np.pi * freq * tvec(dur)) * 0.6
    dark = fft_filter(x, hi=bright * 0.4)
    lit = fft_filter(x, hi=bright)
    e = env_ad(len(x), 0.004, dur * 0.55)
    f_env = np.exp(-np.arange(len(x)) / (0.06 * SR))
    return (lit * f_env + dark * (1 - f_env)) * e


# ------------------------------------------------------------------ the bed
D = {"Dm": ([146.83, 174.61, 220.0], 73.42), "Bb": ([116.54, 146.83, 174.61], 58.27),
     "F": ([174.61, 220.0, 261.63], 87.31), "C": ([130.81, 164.81, 196.0], 65.41),
     "A": ([138.59, 164.81, 220.0], 55.0), "DM": ([146.83, 185.0, 220.0, 293.66], 73.42)}
# (start, end, chord, section)
BARS = [
    (0, 2, "Dm", "intro"), (2, 4, "Bb", "intro"), (4, 6, "A", "build"),
    (6, 8, "Dm", "full"), (8, 10, "Bb", "full"), (10, 12, "F", "full"), (12, 14, "C", "arp"),
    (14, 16, "Dm", "arp"), (16, 18, "Bb", "arp"), (18, 18.5, "C", "arp"),
    (19, 21, "Dm", "arp"), (21, 23, "Bb", "arp"), (23, 24.6, "F", "arp"), (24.6, 25, "A", "gap"),
    (25, 27, "Dm", "half"), (27, 29, "Bb", "half"), (29, 30.6, "C", "half"),
    (31, LENGTH, "DM", "outro"),
]
kicks = []
for start, end, chord, sec in BARS:
    notes, root = D[chord]
    dur = end - start
    if sec in ("intro", "build", "full", "arp", "half"):
        add(bed, pad(notes, dur, 900 if sec in ("intro", "build", "half") else 1900), start, 0.5 if sec in ("full", "arp") else 0.38, 0, send=0.3)
        # A low drone keeps the floor up between hits.
        add(bed, np.sin(2 * np.pi * root * tvec(dur)) * np.clip(np.arange(int(dur * SR)) / (0.1 * SR), 0, 1) * np.clip((int(dur * SR) - np.arange(int(dur * SR))) / (0.1 * SR), 0, 1), start, 0.18)
    if sec in ("full", "arp"):
        # Offbeat chord stabs drive the groove.
        for t0 in np.arange(start + 0.25, end - 1e-6, 0.5):
            stab = sum(pluck(f * 2, 0.22, 3200) for f in notes) / len(notes)
            add(bed, stab, t0, 0.42, 0, send=0.2)
    if sec == "outro":
        add(bed, pad(notes + [notes[0] * 2], 7.5, 2200), start, 0.5, 0, send=0.6)
        add(bed, bass_note(root / 2, 6.0, 300), start, 0.9)
    # Bass in 8ths.
    if sec in ("intro", "build", "full", "arp"):
        steps = np.arange(start, end - 1e-6, 0.25)
        for i, t0 in enumerate(steps):
            f = root * (2 if (i % 4 == 3 and sec != "intro") else 1)
            bright = 260 if sec == "intro" else (420 if sec == "build" else 900)
            add(bed, bass_note(f, 0.23, bright), t0, 0.75 if sec != "intro" else 0.55)
    if sec == "half":
        add(bed, bass_note(root, dur * 0.9, 700), start, 0.8)
    # Drums.
    if sec in ("full", "arp"):
        for t0 in np.arange(start, end - 1e-6, 0.5):
            kicks.append(t0)
            add(bed, kick(), t0, 0.85)
            add(bed, hat(True), t0 + 0.25, 0.5, 0.25)
            if int(round(t0 * 2)) % 4 == 2:
                add(bed, clap(), t0, 0.7, 0, send=0.25)
        for t0 in np.arange(start, end - 1e-6, 0.125):
            add(bed, hat(), t0, 0.25 if (t0 * 8) % 2 else 0.4, -0.3)
    if sec in ("intro",):
        for t0 in np.arange(start, end - 1e-6, 0.125):
            add(bed, hat(), t0, 0.12 + 0.08 * ((t0 * 8) % 2 == 0), -0.2)
    if sec == "build":
        # Snare roll that tightens into the drop.
        t0 = start
        while t0 < end - 0.02:
            x = (t0 - start) / dur
            add(bed, clap(), t0, 0.15 + 0.45 * x, 0.1)
            t0 += 0.25 if x < 0.5 else (0.125 if x < 0.8 else 0.0625)
    if sec == "half":
        for t0 in (start, start + 0.5, start + 1.25):
            if t0 < end:
                kicks.append(t0)
                add(bed, kick(1.1, 0.6), t0, 1.0)
        add(bed, clap(), start + 1.0, 0.9, 0, send=0.5)
        for t0 in np.arange(start, end - 1e-6, 0.25):
            add(bed, hat(), t0, 0.22, 0.3)
    # Plucked 16th arpeggio while the workers work.
    if sec == "arp":
        seq = [0, 1, 2, 1, 2, 0, 1, 2] if len(notes) == 3 else [0, 1, 2, 3]
        for i, t0 in enumerate(np.arange(start, end - 1e-6, 0.125)):
            f = notes[seq[i % len(seq)]] * 2
            add(bed, pluck(f, 0.25, 2600 + 800 * ((i % 4) == 0)), t0, 0.22, 0.35 * np.sin(i * 0.7), send=0.35)

# Outro: a slow pulse under the logo.
for t0 in np.arange(31.0, 37.0, 1.0):
    add(bed, pluck(146.83 * 2, 0.6, 1800), t0, 0.18 * (1 - (t0 - 31) / 7), 0, send=0.6)

# ------------------------------------------------------------------ cues from the picture
slams = []
for w in cues["words"]:
    t = w["t"]
    if w["in"] == "slam":
        slams.append(t)
        add(sfx, slam(), t, 0.95, 0, send=0.25)
        add(sfx, kick(1.0), t, 0.6)
    else:
        letters = [c for c in w["text"] if c != " "]
        for i, _ in enumerate(letters):
            add(sfx, tick(2400 + 140 * i, 0.5), t + 0.06 + i * 0.028, 0.55, 0.5 * np.sin(i), send=0.15)
        add(sfx, kick(0.6, 0.3), t, 0.5)
    add(sfx, whoosh(0.28, up=False), w["out"] - 0.05, 0.35, 0.2 if w["y"] < 300 else -0.2)

for c in cues["sfx"]:
    t, kind = c["t"], c["type"]
    if kind == "boom":
        add(sfx, boom(), t, 1.0, 0, send=0.4)
    elif kind == "swarm":
        dur = c.get("dur", 1.0)
        for i in range(22):
            tt = t + rng.random() * dur
            add(sfx, whoosh(0.18 + rng.random() * 0.2), tt, 0.12, rng.uniform(-0.9, 0.9), send=0.2)
    elif kind == "riser":
        add(sfx, riser(c["dur"]), t, 0.55, 0, send=0.3)
    elif kind == "whoosh":
        add(sfx, whoosh(c["dur"]), t, 0.8, 0.0, send=0.2)
    elif kind == "snap":
        add(sfx, tick(1800, 1.0), t, 0.7, rng.uniform(-0.5, 0.5))
        add(sfx, bell(880 * 2 ** (rng.integers(0, 3) * 2 / 12), 0.25, 0.25), t, 0.6, 0, send=0.3)
    elif kind == "ping":
        add(sfx, bell(1174.66, 0.9, 0.35), t, 0.7, 0.2, send=0.5)
    elif kind == "click":
        add(sfx, tick(2000, 1.2), t, 0.9)
        add(sfx, tick(900, 0.8), t + 0.004, 0.6)
    elif kind == "typing":
        tt = t
        while tt < t + c["dur"]:
            add(sfx, tick(rng.uniform(1800, 3400), rng.uniform(0.35, 0.7)), tt, 0.7, rng.uniform(-0.3, 0.3))
            tt += rng.uniform(0.028, 0.06)
    elif kind == "pop":
        i = round((t - 14.0) / 0.1)
        add(sfx, bell([587.33, 698.46, 880.0, 1174.66][i % 4], 0.35, 0.45), t, 0.8, -0.3 + 0.2 * i, send=0.35)
        add(sfx, tick(1500, 0.6), t, 0.5)
    elif kind == "lift":
        add(sfx, whoosh(0.4), t, 0.45, 0.3, send=0.3)
        add(sfx, sine_sweep(400, 900, 0.35) * env_ad(int(0.35 * SR), 0.01, 0.12) * 0.25, t, 0.6, -0.2, send=0.4)
    elif kind == "flip":
        n = c["n"]
        add(sfx, whoosh(0.2), t - 0.05, 0.35, 0.1)
        base = [587.33, 659.25, 739.99, 880.0][n - 1]
        add(sfx, bell(base, 0.9, 0.4), t + 0.12, 0.8, -0.2, send=0.5)
        add(sfx, bell(base * 1.5, 0.9, 0.3), t + 0.2, 0.7, 0.2, send=0.5)
        add(sfx, tick(2600, 0.8), t + 0.1, 0.6)
    elif kind == "logo":
        add(sfx, boom(3.5), t, 1.2, 0, send=0.6)
        add(sfx, fft_filter(noise(3.0), lo=3000, hi=14000) * np.exp(-tvec(3.0) / 0.8) * 0.35, t, 1.0, 0, send=0.5)
        for f in (293.66, 369.99, 440.0, 587.33):
            add(sfx, bell(f, 3.0, 0.25), t + 0.02, 0.7, 0, send=0.7)
    elif kind == "shimmer":
        for i, f in enumerate((1174.66, 1479.98, 1760.0, 2349.32, 2959.96)):
            add(sfx, bell(f, 1.2, 0.18), t + i * 0.06, 0.7, -0.6 + 0.3 * i, send=0.8)

def crash(length=2.5):
    t = tvec(length)
    return fft_filter(noise(length), lo=4000, hi=15000) * np.exp(-t / 0.7) * 0.5


for t0 in (6.0, 19.0, 25.0):
    add(sfx, crash(), t0, 0.8, 0, send=0.4)
    add(sfx, boom(1.6), t0, 0.7, 0, send=0.3)

# Pre-drop silences: cut the bed right before the drops.
for a, b in ((5.92, 6.0), (18.5, 19.0), (30.6, 31.0)):
    i, j = int(a * SR), int(b * SR)
    fade = np.linspace(1, 0, min(int(0.03 * SR), j - i))
    bed[:, i : i + len(fade)] *= fade
    bed[:, i + len(fade) : j] = 0

# Sidechain: the bed ducks under every kick and harder under slams.
duck = np.ones(N)
t = np.arange(N) / SR
for tk in kicks:
    i = int(tk * SR)
    seg = np.arange(0, min(int(0.3 * SR), N - i)) / SR
    duck[i : i + len(seg)] = np.minimum(duck[i : i + len(seg)], 1 - 0.55 * np.exp(-seg / 0.09))
for ts in slams + [0.0, 31.0]:
    i = int(ts * SR)
    seg = np.arange(0, min(int(0.5 * SR), N - i)) / SR
    duck[i : i + len(seg)] = np.minimum(duck[i : i + len(seg)], 1 - 0.7 * np.exp(-seg / 0.18))
bed *= duck

# Reverb: convolve the send with decaying stereo noise.
ir_len = int(2.4 * SR)
ir_t = np.arange(ir_len) / SR
irs = [fft_filter(rng.standard_normal(ir_len), hi=6000) * np.exp(-ir_t / 0.55) for _ in range(2)]
wet = np.zeros_like(verb)
L = N + ir_len
for ch in range(2):
    wet[ch] = np.fft.irfft(np.fft.rfft(verb[ch], L) * np.fft.rfft(irs[ch], L), L)[:N]
wet /= np.max(np.abs(wet)) + 1e-9

mix = bed * 0.8 + sfx * 0.75 + wet * 0.22


def master_eq(x):
    """High-pass the rumble, tame the sub, lift the mids phones play."""
    n = x.shape[1]
    f = np.fft.rfftfreq(n, 1 / SR)
    db = -6 * np.exp(-((np.log2(np.maximum(f, 1) / 45)) ** 2) / 0.8)  # sub shelf
    db += 5 * np.exp(-((np.log2(np.maximum(f, 1) / 900)) ** 2) / 2.5)  # mid presence
    db += 2 * np.exp(-((np.log2(np.maximum(f, 1) / 5000)) ** 2) / 1.0)  # air
    H = 10 ** (db / 20) * (1 - 1 / np.sqrt(1 + (f / 32) ** 4))
    return np.stack([np.fft.irfft(np.fft.rfft(ch) * H, n) for ch in x])


mix = master_eq(mix)
# Fade out the tail.
tail = int(0.9 * SR)
mix[:, -tail:] *= np.linspace(1, 0, tail) ** 2
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix /= np.max(np.abs(mix)) + 1e-9
mix *= 0.89

pcm = (mix.T * 32767).astype("<i2")
with wave.open(sys.argv[2], "wb") as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes(pcm.tobytes())
print(f"wrote {sys.argv[2]}: {N / SR:.1f}s")
