"""Original 94 s soundtrack for the DrishtiVani intro. 120 BPM, C major, every hit on the beat grid."""
import sys, wave
import numpy as np

SR = 44100
DUR = 94.0
BPM = 120
BEAT = 60 / BPM          # 0.5 s
BAR = 4 * BEAT           # 2 s
N = int(SR * (DUR + 3))  # tails
rng = np.random.default_rng(7)

def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def tvec(d): return np.arange(int(d * SR)) / SR

def fft_filter(x, lo=None, hi=None):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones_like(f)
    if lo: g *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: g *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * g, len(x))

def add(bus, sig, t0, gain=1.0, pan=0.0):
    i = int(round(t0 * SR)); j = min(N, i + len(sig))
    if j <= i: return
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    bus[0, i:j] += sig[: j - i] * gain * l * 1.414
    bus[1, i:j] += sig[: j - i] * gain * r * 1.414

# --- harmony: hook Am F G, then C G Am F loop ---
CH = {'C': [60, 64, 67, 72], 'G': [59, 62, 67, 71], 'Am': [57, 60, 64, 69], 'F': [57, 60, 65, 69]}
ROOT = {'C': 36, 'G': 43, 'Am': 45, 'F': 41}
NBARS = int(DUR / BAR)
def chord(b): return ['Am', 'F', 'G'][b] if b < 3 else ['C', 'G', 'Am', 'F'][(b - 3) % 4]

pad = np.zeros((2, N)); pluck = np.zeros((2, N)); bass = np.zeros((2, N)); drums = np.zeros((2, N)); fx = np.zeros((2, N))

# pad: soft detuned additive voices
for b in range(NBARS):
    d = BAR + 0.8; t = tvec(d)
    env = np.minimum(1, t / 0.35) * np.clip((d - t) / 0.8, 0, 1)
    for k, m in enumerate(CH[chord(b)]):
        f = mtof(m); s = np.zeros_like(t)
        for det, pn in ((-0.12, -0.5), (0.12, 0.5)):
            ff = f * 2 ** (det / 12 / 4)
            v = sum(np.sin(2 * np.pi * ff * n * t + n) / n * np.exp(-n * 0.45) for n in range(1, 7))
            add(pad, v * env * 0.06, b * BAR, pan=pn * 0.6)

# pluck arpeggio: 8ths; 16ths in the full section
def pluck_note(m, d=0.6):
    t = tvec(d); f = mtof(m)
    return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) + 0.08 * np.sin(6 * np.pi * f * t)) * np.exp(-t / 0.16) * np.minimum(1, t / 0.003)
PAT = [0, 1, 2, 3, 2, 1, 2, 3]
for b in range(NBARS):
    tones = [m + 12 for m in CH[chord(b)]]
    t0 = b * BAR
    full = 16 <= b < 44
    step = BEAT / 4 if full else BEAT / 2
    n = int(BAR / step)
    for i in range(n):
        if b < 3 and i % 2: continue  # sparse hook
        m = tones[PAT[i % 8]]
        g = 0.11 if i % 4 == 0 else 0.07
        add(pluck, pluck_note(m), t0 + i * step, g, pan=0.35 * np.sin(i * 1.3))
# ping-pong delay (dotted 8th) on pluck
dl = int(0.75 * BEAT * SR)
wet = np.zeros_like(pluck)
for k in range(1, 5):
    src = pluck[(k + 1) % 2] if k % 2 else pluck[k % 2]
    wet[k % 2, k * dl:] += src[: N - k * dl] * 0.32 ** k
pluck += wet

# bass
for b in range(3, NBARS):
    if b >= 44: break
    f = mtof(ROOT[chord(b)]); full = b >= 16
    hits = [0, 1, 2, 3, 4, 5, 6, 7] if full else [0, 3, 4, 6]
    for h in hits:
        t = tvec(0.45)
        s = (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)) * np.exp(-t / 0.22) * np.minimum(1, t / 0.01)
        add(bass, s, b * BAR + h * BEAT / 2, 0.22 if h % 2 == 0 else 0.15)

# drums
def kick():
    t = tvec(0.45); ph = 2 * np.pi * np.cumsum(48 + 95 * np.exp(-t * 32)) / SR
    return np.sin(ph) * np.exp(-t * 8) + 0.15 * rng.standard_normal(len(t)) * np.exp(-t * 200)
def clap():
    t = tvec(0.3); n = fft_filter(rng.standard_normal(len(t)), lo=900, hi=5000)
    e = np.exp(-t * 22) + 0.6 * np.exp(-np.maximum(t - 0.012, 0) * 30) * (t > 0.012)
    return n * e / np.max(np.abs(n))
def hat():
    t = tvec(0.08); n = fft_filter(rng.standard_normal(len(t)), lo=7000)
    return n * np.exp(-t * 70) / np.max(np.abs(n))
K, C, H = kick(), clap(), hat()
kicks = []
for b in range(3, 44):
    t0 = b * BAR; full = b >= 16
    for q in range(4):
        tq = t0 + q * BEAT
        if full or q in (0, 2):
            add(drums, K, tq, 0.42 if full else 0.32); kicks.append(tq)
        if full and q in (1, 3): add(drums, C, tq, 0.10, pan=0.05)
        for e in (1,) if not full else (1, 2, 3):
            add(drums, H, tq + e * BEAT / 4 if full else tq + BEAT / 2, 0.035 if full else 0.03, pan=0.3)
# a softer drum bar under the hand-off build (bars 44-45), then silence
for q in range(8):
    add(drums, H, 88 + q * BEAT / 2, 0.02, pan=0.3)

# sidechain pump on pad in the full section
env = np.ones(N); tt = np.arange(N) / SR
for k in kicks:
    if k < 32: continue
    i = int(k * SR); j = min(N, i + int(0.4 * SR)); x = tt[i:j] - k
    env[i:j] = np.minimum(env[i:j], 1 - 0.45 * np.exp(-x * 9))
pad *= env

# fx: whooshes on wipes, riser into the reveal, impact + chimes
def whoosh(d=1.0):
    t = tvec(d); n = rng.standard_normal(len(t))
    lo = fft_filter(n, lo=300, hi=1500); hi_ = fft_filter(n, lo=1500, hi=7000)
    p = t / d; e = np.sin(np.pi * p) ** 2
    return (lo * (1 - p) + hi_ * p) * e
for w in (16, 32, 48, 60, 80, 88):
    s = whoosh(); add(fx, s / np.max(np.abs(s)), w - 0.5, 0.05, pan=-0.2)
t = tvec(2.0); n = rng.standard_normal(len(t))
riser = sum(fft_filter(n, lo=200, hi=hc) * w for hc, w in ((800, 1), (3000, 0)))
riser = fft_filter(n, lo=200, hi=900) * (1 - t / 2) + fft_filter(n, lo=800, hi=6000) * (t / 2)
riser *= (t / 2) ** 2
add(fx, riser / np.max(np.abs(riser)), 30.0, 0.06)
def bell(m, d=2.5):
    t = tvec(d); f = mtof(m)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 1.6) + 0.4 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 3.5)
            + 0.15 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 7)) * np.minimum(1, t / 0.002)
t = tvec(2.5)
boom = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-t * 1.2) + 32) / SR) * np.exp(-t * 2.2)
add(fx, boom, 32.0, 0.30)
for m, dt in ((84, 0), (88, 0.25), (91, 0.5)):
    add(fx, bell(m), 32.0 + dt, 0.05, pan=(dt - 0.25) * 2)
for m, dt in ((79, 0), (84, 0.25)):
    add(fx, bell(m), 53.5 + dt, 0.045)
for m, dt in ((84, 0), (88, 0.25), (91, 0.5), (96, 0.75)):
    add(fx, bell(m), 92.0 + dt, 0.05, pan=(dt - 0.375) * 2)

# reverb on pad + pluck + fx (convolution with a synthetic 2.2 s tail)
def reverb(x, d=2.2, mix=0.22):
    t = tvec(d); out = np.zeros_like(x)
    for c in range(2):
        ir = rng.standard_normal(len(t)) * np.exp(-t * 3.2); ir = fft_filter(ir, hi=6000); ir /= np.sqrt(np.sum(ir ** 2))
        L = 1 << int(np.ceil(np.log2(x.shape[1] + len(ir))))
        y = np.fft.irfft(np.fft.rfft(x[c], L) * np.fft.rfft(ir, L), L)[: x.shape[1]]
        out[c] = y
    return x + out * mix
music = reverb(pad + pluck * 0.9 + fx * 1.0, mix=0.30) + bass + drums

# master: fades, soft clip, normalize
tt = np.arange(N) / SR
fade = np.minimum(1, tt / 0.25) * np.clip((DUR - tt) / 1.6, 0, 1)
music *= fade
music = np.tanh(music * 1.4) / 1.4
music = music[:, : int(DUR * SR)]
music *= 0.89 / np.max(np.abs(music))
pcm = (music.T * 32767).astype(np.int16)
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('wrote', sys.argv[1], music.shape[1] / SR, 's')
