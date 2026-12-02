# SPDX-License-Identifier: GPL-3.0-only
# Synthesises the sound-effects track for one video from its event list (no samples, no third-party audio).
import json, sys, numpy as np
from scipy.io import wavfile
from scipy.signal import butter, lfilter
SR = 48000
meta = json.load(open(sys.argv[1])); D = meta['dur'] + 0.3
out = np.zeros((int(D * SR), 2))
rng = np.random.default_rng(7)
def env(n, a, r): t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-np.maximum(0, t - a) / r)
def bp(x, lo, hi): b, a = butter(2, [lo / (SR / 2), hi / (SR / 2)], btype='band'); return lfilter(b, a, x)
def add(sig, t, gain, pan=0.0):
    i = int(t * SR); n = min(len(sig), len(out) - i)
    if n <= 0 or i < 0: return
    out[i:i + n, 0] += sig[:n] * gain * (1 - max(0, pan)); out[i:i + n, 1] += sig[:n] * gain * (1 + min(0, pan))
def whoosh(d=0.42, lo=500, hi=3200, up=True):
    n = int(d * SR); x = rng.standard_normal(n); t = np.linspace(0, 1, n)
    k = t if up else 1 - t; seg = np.zeros(n); bands = 6
    for j in range(bands):
        c = lo * (hi / lo) ** (j / (bands - 1)); w = np.exp(-((k - j / (bands - 1)) ** 2) / 0.05)
        seg += bp(x, c * 0.7, min(c * 1.4, SR / 2 - 100)) * w
    return seg * np.sin(np.pi * t) ** 1.5 / (np.abs(seg).max() + 1e-9)
def tick():
    n = int(0.16 * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 1320 * t) + 0.5 * np.sin(2 * np.pi * 1980 * t)) * np.exp(-t / 0.035) * np.minimum(1, t / 0.002)
def bell(f, d=1.6):
    n = int(d * SR); t = np.arange(n) / SR
    return sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / (0.55 / m ** 0.6)) for m, a in [(1, 1), (2.0, 0.35), (3.01, 0.15), (4.2, 0.06)]) * np.minimum(1, t / 0.004)
def rise():
    n = int(0.7 * SR); t = np.arange(n) / SR; f = 180 + 240 * (t / 0.7) ** 2
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / 0.7) ** 2 * 0.6 + whoosh(0.7, 300, 1800) * 0.5
for i, e in enumerate(meta['sfx']):
    t, k = e['t'], e['type']; pan = ((i % 3) - 1) * 0.25
    if k == 'whoosh': add(whoosh(), t - 0.12, 0.10, pan)
    elif k == 'tick': add(tick(), t, 0.14, pan)
    elif k == 'rise': add(rise(), t, 0.11)
    elif k == 'sweep': add(whoosh(0.8, 250, 2400), t - 0.05, 0.16)
    elif k == 'chime': add(bell(783.99), t, 0.13, -0.2); add(bell(1046.5), t + 0.16, 0.12, 0.2); add(bell(1318.5), t + 0.32, 0.09)
out = np.tanh(out * 1.2) / 1.2
wavfile.write(sys.argv[2], SR, (out * 32767).astype(np.int16))
