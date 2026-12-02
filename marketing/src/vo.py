# SPDX-License-Identifier: GPL-3.0-only
# Voices one video's script with Piper and mixes it over the sound-effects track.
import json, sys, subprocess, tempfile, os, numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
meta_p, sfx_p, model, out_p = sys.argv[1:5]
SR = 48000
meta = json.load(open(meta_p)); sr0, sfx = wavfile.read(sfx_p); sfx = sfx.astype(np.float64) / 32767
voice = np.zeros(len(sfx))
def say(text, scale):
    text = text.replace('’', "'").replace('MyPrepstock', 'My Prep Stock')
    f = tempfile.mktemp(suffix='.wav')
    subprocess.run([sys.executable, '-m', 'piper', '-m', model, '-f', f, '--length-scale', str(scale), '--sentence-silence', '0.22'], input=text.encode(), check=True, capture_output=True)
    r, x = wavfile.read(f); os.remove(f); x = x.astype(np.float64) / 32767
    x = resample_poly(x, SR, r); nz = np.where(np.abs(x) > 0.01)[0]
    return x[max(0, nz[0] - 400):nz[-1] + 2400] if len(nz) else x
report = []
script = meta['script']
for i, e in enumerate(script):
    nxt = script[i + 1]['t0'] if i + 1 < len(script) else meta['dur']
    start = e['t0'] + (0.0 if e.get('voOnly') else 0.12); room = nxt + 0.1 - start
    scale = 1.0; x = say(e['s'], scale)
    while len(x) / SR > room and scale > 0.82: scale -= 0.06; x = say(e['s'], scale)
    a = int(start * SR); n = min(len(x), len(voice) - a); voice[a:a + n] += x[:n]
    report.append((round(start, 2), round(len(x) / SR, 2), round(room, 2), round(scale, 2), 'OVER' if len(x) / SR > room else 'ok'))
voice *= 0.75 / (np.abs(voice).max() + 1e-9)
mix = sfx * 0.55 + voice[:, None]
mix = np.tanh(mix * 1.1) / 1.1
wavfile.write(out_p, SR, (mix * 32767).astype(np.int16))
for r in report: print(*r)
