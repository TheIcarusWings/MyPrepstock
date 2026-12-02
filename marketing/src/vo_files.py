# SPDX-License-Identifier: GPL-3.0-only
# Mixes pre-generated voice-over lines (one audio file per script line) over the sound-effects track.
# Usage: python3 vo_files.py out/meta-<v>-en.json out/sfx-<v>-en.wav tts/<voice>/index.json <mix>.wav
# index.json maps the spoken text to {file, words:[{text,start,end}]}. A script line that has no file
# of its own is cut out of a longer take that contains it (JOINED), at the quietest point between words.
import json, sys, subprocess, re, numpy as np
from scipy.io import wavfile
meta_p, sfx_p, index_p, out_p = sys.argv[1:5]
SR = 48000
JOINED = ["An app that knows what's in your house... should keep it to itself.", 'No account. No tracking. Works offline.']
norm = lambda s: s.replace('’', "'").replace('MyPrepstock', 'My Prep Stock')
key = lambda s: re.sub(r'[^a-z0-9 ]', '', s.lower()).split()
index = json.load(open(index_p))
def load(path, tempo=1.0):
    af = ['-af', f'atempo={tempo:.3f}'] if tempo != 1.0 else []
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, *af, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)
def rms(x, a, b): return np.sqrt(np.mean(x[a:b] ** 2) + 1e-12)
def quiet(x, t0, t1):  # sample index of the quietest 20 ms between two times
    a, b, w = int(t0 * SR), max(int(t1 * SR), int(t0 * SR) + 1), int(0.02 * SR)
    return min(range(a, b, 96), key=lambda i: rms(x, max(0, i - w // 2), i + w // 2))
def take(text):
    t = norm(text)
    if t in index: return load(index[t]['file']), index[t]['file']
    for j in JOINED:
        e = index[j]; words = [w for w in e['words'] if key(w['text'])]; kw = [key(w['text'])[0] for w in words]; k = key(t)
        for i in range(len(kw) - len(k) + 1):
            if kw[i:i + len(k)] == k:
                x = load(e['file']); n = i + len(k)
                a = quiet(x, words[i - 1]['end'], words[i]['start']) if i else 0
                b = quiet(x, words[n - 1]['end'], words[n]['start']) if n < len(words) else len(x)
                return x[a:b], e['file']
    raise SystemExit(f'no audio for: {t}')
def trim(x):
    nz = np.where(np.abs(x) > 0.01)[0]
    if not len(nz): return x
    x = x[max(0, nz[0] - 400):nz[-1] + 2400].copy(); f = 240
    x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
    return x
def level(x):  # every line to the same loudness (RMS of its loud part)
    loud = x[np.abs(x) > 0.02]
    return x * (0.12 / (np.sqrt(np.mean(loud ** 2)) if len(loud) else 1.0))
meta = json.load(open(meta_p)); sr0, sfx = wavfile.read(sfx_p); sfx = sfx.astype(np.float64) / 32767
assert sr0 == SR
voice = np.zeros(len(sfx)); script = meta['script']; over = 0
for i, e in enumerate(script):
    nxt = script[i + 1]['t0'] if i + 1 < len(script) else meta['dur']
    start = e['t0'] + (0.0 if e.get('voOnly') else 0.12); room = nxt + 0.1 - start
    x, src = take(e['s']); x = trim(x); tempo = 1.0
    if len(x) / SR > room:
        tempo = min(1.12, len(x) / SR / room + 0.01)
        tmp = out_p + '.line.wav'; wavfile.write(tmp, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16)); x = trim(load(tmp, tempo)); subprocess.run(['rm', '-f', tmp])
    x = level(x); a = int(start * SR); n = min(len(x), len(voice) - a); voice[a:a + n] += x[:n]
    flag = 'OVER' if len(x) / SR > room else 'ok'; over += flag == 'OVER'
    print(f"{start:6.2f} len {len(x) / SR:4.2f} room {room:4.2f} tempo {tempo:4.2f} {flag:4} {e['s']}")
voice *= 0.75 / (np.abs(voice).max() + 1e-9)
mix = sfx * 0.55 + voice[:, None]
mix = np.tanh(mix * 1.1) / 1.1
wavfile.write(out_p, SR, (mix * 32767).astype(np.int16))
sys.exit(1 if over else 0)
