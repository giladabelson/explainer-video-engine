#!/usr/bin/env python3
"""Sound: procedural ambient pad + sfx (whoosh / tick / chime / sting) placed at the
times in timing.json, ducked under the narration (ffmpeg sidechaincompress), mixed and
loudness-normalized to -16 LUFS. No silent tail: output is trimmed to timing duration.

Silent mode (timing.json "voice": "none"): no narration and no ducking; the bed
(pad, or the "soft" music when script.json "music": "soft") + sfx are mixed and
normalized to -16 LUFS directly.

usage: python3 eng/audio.py videos/<name>
writes videos/<name>/build/{bed.wav, mix.wav}
"""
import json, os, subprocess, sys
import numpy as np
import soundfile as sf

SR = 48000
rng = np.random.default_rng(7)


def env(n, a, r):
    e = np.ones(n)
    na, nr = int(a * SR), int(r * SR)
    if na: e[:na] = np.linspace(0, 1, na)
    if nr: e[-nr:] *= np.linspace(1, 0, nr)
    return e


def lowpass(x, alpha):
    # one-pole, alpha in (0,1]; vectorised via lfilter-free cumulative trick is unstable, loop in chunks
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += alpha * (x[i] - acc)
        y[i] = acc
    return y


def pad(dur, root=55.0, key_changes=()):
    """Slow ambient pad: detuned sines on a minor-9 chord with slow swells + filtered noise air."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    chord = [1, 1.5, 2, 2.4, 3, 4.5]  # root, fifth, octave, minor tenth-ish, 12th, ninth up
    for k, m in enumerate(chord):
        f = root * m
        for det in (-0.6, 0.6):
            ph = rng.uniform(0, 2 * np.pi)
            lfo = 0.55 + 0.45 * np.sin(2 * np.pi * (0.03 + 0.011 * k) * t + rng.uniform(0, 6))
            out += np.sin(2 * np.pi * (f + det) * t + ph) * lfo / (1 + k * 0.6)
    noise = rng.standard_normal(n)
    # cheap smoothing of noise via FFT lowpass (vectorised)
    F = np.fft.rfft(noise)
    fr = np.fft.rfftfreq(n, 1 / SR)
    F *= 1 / (1 + (fr / 900) ** 4)
    air = np.fft.irfft(F, n)
    air /= np.max(np.abs(air)) + 1e-9
    out = out / np.max(np.abs(out)) * 0.8 + air * 0.08
    out *= env(n, 2.5, 2.0)
    return out


def bandnoise(n, f_lo, f_hi):
    x = rng.standard_normal(n)
    F = np.fft.rfft(x)
    fr = np.fft.rfftfreq(n, 1 / SR)
    F[(fr < f_lo) | (fr > f_hi)] = 0
    y = np.fft.irfft(F, n)
    return y / (np.max(np.abs(y)) + 1e-9)


def whoosh(d=1.1):
    n = int(d * SR)
    t = np.arange(n) / SR
    x = rng.standard_normal(n)
    # sweeping band via short-time FFT-free approach: mix of bands weighted over time
    lo = bandnoise(n, 200, 900); mid = bandnoise(n, 900, 3000); hi = bandnoise(n, 3000, 8000)
    p = t / d
    y = lo * (1 - p) + mid * np.sin(np.pi * p) + hi * p * 0.6
    e = np.sin(np.pi * np.clip(p, 0, 1)) ** 2
    return y * e * 0.55


def tick():
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * 2200 * t) * np.exp(-t * 70) + 0.5 * np.sin(2 * np.pi * 3400 * t) * np.exp(-t * 110)
    y += bandnoise(n, 2000, 9000) * np.exp(-t * 200) * 0.4
    return y * 0.5


def chime():
    n = int(2.6 * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f, a, dcy in ((880, 1, 1.6), (1318.5, 0.6, 2.0), (1760, 0.35, 2.6), (2637, 0.15, 3.5)):
        y += a * np.sin(2 * np.pi * f * t) * np.exp(-t * dcy)
    y *= env(n, 0.004, 0.3)
    return y * 0.32


def sting():
    """Descending minor sting for the exam trap."""
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    notes = [(0.0, 622.25), (0.16, 523.25), (0.32, 415.3)]
    for st, f in notes:
        m = t >= st
        tt = t[m] - st
        tone = np.sin(2 * np.pi * f * tt) + 0.4 * np.sin(2 * np.pi * 2 * f * tt) + 0.2 * np.sin(2 * np.pi * 3 * f * tt)
        y[m] += tone * np.exp(-tt * (2.2 if st > 0.3 else 6))
    # low thud
    y += np.sin(2 * np.pi * 70 * t) * np.exp(-t * 6) * 0.9
    y *= env(n, 0.003, 0.4)
    return y / np.max(np.abs(y)) * 0.5


def pulse():
    """Soft blip, for light-pulse bounces."""
    n = int(0.25 * SR)
    t = np.arange(n) / SR
    f = 1500 * np.exp(-t * 4)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 18)
    return y * 0.3


def soft_music(dur, root=110.0, bpm=64, seed=11):
    """Calm, unobtrusive bed for text-only videos: slow major-seventh chord changes on a
    warm pad, a soft felt-piano arpeggio, no drums. Deterministic."""
    r = np.random.default_rng(seed)
    n = int(dur * SR); t = np.arange(n) / SR; out = np.zeros(n)
    beat = 60.0 / bpm; bar = beat * 4
    # I - vi - IV - V (semitones from root), two bars each
    prog = [(0, 4, 7, 11), (-3, 0, 4, 7), (-7, -3, 0, 4), (-5, -1, 2, 5)]
    st = lambda k: 2 ** (k / 12)
    # pad: chord tones, crossfaded per chord
    seg = 2 * bar
    for ci in range(int(dur / seg) + 2):
        ch = prog[ci % len(prog)]; a = ci * seg
        m = (t >= a - 1.5) & (t < a + seg + 1.5)
        tt = t[m] - a
        e = np.clip((tt + 1.5) / 3.0, 0, 1) * np.clip((seg + 1.5 - tt) / 3.0, 0, 1)
        e = np.sin(e * np.pi / 2) ** 2
        y = np.zeros(m.sum())
        for k in ch:
            f = root * st(k)
            for det in (-0.4, 0.4):
                y += np.sin(2 * np.pi * (f + det) * tt + r.uniform(0, 6)) * 0.22
        out[m] += y * e
    # felt piano: one note per beat walking up/down the chord, an octave up
    pat = [0, 1, 2, 3, 2, 1, 2, 3]
    nb = int(dur / beat)
    for i in range(nb):
        ch = prog[int(i * beat / seg) % len(prog)]
        k = ch[pat[i % len(pat)]] + 12
        f = root * st(k); a = i * beat; L = min(n - int(a * SR), int(2.4 * SR))
        if L <= 0: break
        tt = np.arange(L) / SR
        y = (np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(4 * np.pi * f * tt) + 0.1 * np.sin(6 * np.pi * f * tt))
        y *= np.exp(-tt * 2.4) * (1 - np.exp(-tt * 300)) * (0.55 if i % 2 else 0.75)
        s0 = int(a * SR); out[s0:s0 + L] += y * 0.32
    F = np.fft.rfft(out); fr = np.fft.rfftfreq(n, 1 / SR); F *= 1 / (1 + (fr / 2600) ** 2); out = np.fft.irfft(F, n)
    out /= np.max(np.abs(out)) + 1e-9
    out *= env(n, 2.0, 1.2)
    return out


# ---------- product-video sfx (own RNG so the original sfx stay bit-identical) ----------
_r2 = np.random.default_rng(23)


def _noise(n, lo, hi):
    x = _r2.standard_normal(n); F = np.fft.rfft(x); fr = np.fft.rfftfreq(n, 1 / SR)
    F[(fr < lo) | (fr > hi)] = 0; y = np.fft.irfft(F, n); return y / (np.max(np.abs(y)) + 1e-9)


def click():
    """UI click: short bright transient + body."""
    n = int(0.06 * SR); t = np.arange(n) / SR
    y = _noise(n, 2500, 9000) * np.exp(-t * 260) * 0.7 + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 120) * 0.5
    return y * 0.8


def typing(d=2.0, rate=11.0):
    """A burst of soft keystrokes, uneven rhythm, about `rate` keys per second."""
    n = int(d * SR); y = np.zeros(n); t0 = 0.0
    while t0 < d - 0.05:
        k = click() * (0.35 + 0.3 * _r2.random())
        i = int(t0 * SR); j = min(n, i + len(k)); y[i:j] += k[: j - i]
        t0 += (0.6 + 0.8 * _r2.random()) / rate
    return y


def pop():
    """Soft bubbly pop for UI elements appearing."""
    n = int(0.18 * SR); t = np.arange(n) / SR
    f = 520 + 900 * np.exp(-t * 40)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 26) * 0.55


def riser(d=2.1):
    """Filtered noise + rising tone that peaks at its end (place the cue d seconds before the hit)."""
    n = int(d * SR); t = np.arange(n) / SR; p = t / d
    f = 180 * 2 ** (p * 3); tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.25
    y = (_noise(n, 1500, 8000) * 0.6 + tone) * p ** 2.2
    return y * env(n, 0.05, 0.02) * 0.7


def hit():
    """Impact: sub thump + bright noise burst + shimmer tail."""
    n = int(2.2 * SR); t = np.arange(n) / SR
    sub = np.sin(2 * np.pi * np.cumsum(90 * np.exp(-t * 8) + 42) / SR) * np.exp(-t * 4.5)
    burst = _noise(n, 800, 10000) * np.exp(-t * 18) * 0.5
    shim = sum(np.sin(2 * np.pi * f * t) * a for f, a in ((1046.5, .12), (1568, .08), (2093, .05))) * np.exp(-t * 1.6)
    return (sub + burst + shim) * 0.8


def swoosh():
    """Short, punchy whoosh for snappy transitions (peaks at about 0.18 s)."""
    n = int(0.45 * SR); t = np.arange(n) / SR; p = t / 0.45
    y = _noise(n, 600, 7000) * np.sin(np.pi * np.clip(p * 1.3, 0, 1)) ** 2
    return y * 0.5


SFX = {"whoosh": whoosh, "tick": tick, "chime": chime, "sting": sting, "pulse": pulse,
       "click": click, "typing": typing, "pop": pop, "riser": riser, "hit": hit, "swoosh": swoosh}
GAIN = {"whoosh": 0.55, "tick": 0.8, "chime": 0.75, "sting": 0.85, "pulse": 0.5,
        "click": 0.7, "typing": 0.6, "pop": 0.6, "riser": 0.55, "hit": 0.9, "swoosh": 0.55}


def upbeat_music(dur, bpm=112, root=130.81, drop_at=0.0, breaks=(), seed=5):
    """Bright, modern product-video bed: four-on-the-floor kick, claps on 2 and 4, offbeat hats,
    plucky major-key chord stabs (I-V-vi-IV), a moving bass, and a 16th-note pluck arpeggio.
    Before `drop_at` only pluck + hats play (intro); `breaks` = [(a, b)] seconds with no kick/bass."""
    r = np.random.default_rng(seed)
    n = int(dur * SR); t = np.arange(n) / SR; out = np.zeros(n); drums = np.zeros(n)
    B = 60.0 / bpm; bar = 4 * B
    st = lambda k: 2 ** (k / 12)
    prog = [(0, 4, 7), (7, 11, 14), (9, 12, 16), (5, 9, 12)]       # I V vi IV
    bassn = [0, 7, 9, 5]
    inbreak = lambda x: any(a <= x < b for a, b in breaks)
    def put(buf, x, y):
        i = int(x * SR)
        if i >= n: return
        j = min(n, i + len(y)); buf[i:j] += y[: j - i]
    # one-shot sounds
    L = int(0.35 * SR); tt = np.arange(L) / SR
    kick = np.sin(2 * np.pi * np.cumsum(110 * np.exp(-tt * 28) + 48) / SR) * np.exp(-tt * 9) * 1.0
    def nz(m, lo, hi):
        x = r.standard_normal(m); F = np.fft.rfft(x); fr = np.fft.rfftfreq(m, 1 / SR); F[(fr < lo) | (fr > hi)] = 0
        y = np.fft.irfft(F, m); return y / (np.max(np.abs(y)) + 1e-9)
    Lc = int(0.25 * SR); tc = np.arange(Lc) / SR
    clap = nz(Lc, 900, 5000) * (np.exp(-tc * 30) + 0.5 * np.exp(-np.maximum(tc - 0.012, 0) * 30) * (tc > 0.012)) * 0.45
    Lh = int(0.06 * SR); th = np.arange(Lh) / SR
    hat = nz(Lh, 7000, 14000) * np.exp(-th * 70) * 0.22
    def pluck(f, d=0.5, bright=1.0):
        m = int(d * SR); u = np.arange(m) / SR
        y = sum(np.sin(2 * np.pi * f * h * u) / h * np.exp(-u * (5 + 6 * h / bright)) for h in range(1, 7))
        return y * (1 - np.exp(-u * 600)) * 0.3
    nb = int(dur / B) + 1
    for i in range(nb):
        x = i * B; b = int(x / bar); ch = prog[b % 4]
        full = x >= drop_at - 1e-6 and not inbreak(x)
        if full:
            put(drums, x, kick)
            if i % 4 in (1, 3): put(drums, x, clap)
            put(out, x, np.sin(2 * np.pi * root / 2 * st(bassn[b % 4]) * np.arange(int(B * SR * 0.9)) / SR)
                * np.exp(-np.arange(int(B * SR * 0.9)) / SR * 3) * 0.35)
        put(drums, x + B / 2, hat * (1.0 if full else 0.45))
        if full and i % 2 == 1:   # offbeat chord stab
            for k in ch: put(out, x + B / 2, pluck(root * st(k), 0.45) * 0.55)
    # 16th arpeggio (soft) throughout
    for i in range(int(dur / (B / 4))):
        x = i * B / 4; b = int(x / bar); ch = prog[b % 4]
        k = ch[[0, 1, 2, 1][i % 4]] + 12 * (1 + (i // 8) % 2)
        put(out, x, pluck(root * st(k), 0.3, bright=0.8) * (0.3 if x < drop_at else 0.36 if inbreak(x) else 0.2))
    # warm pad: carries the intro and the break, sits low under the full groove
    for b in range(int(dur / bar) + 1):
        a0 = b * bar; m = int(min(bar + 0.4, dur - a0) * SR)
        if m <= 0: break
        u = np.arange(m) / SR; e = np.clip(u / 0.35, 0, 1) * np.clip((bar + 0.4 - u) / 0.4, 0, 1)
        pad = sum(np.sin(2 * np.pi * root * st(k) * u) + 0.3 * np.sin(4 * np.pi * root * st(k) * u) for k in prog[b % 4])
        g = 0.16 if (a0 < drop_at or inbreak(a0)) else 0.05
        put(out, a0, pad * e * g)
    y = out + drums
    y /= np.max(np.abs(y)) + 1e-9
    return y * env(n, 0.02, 1.2)


# ======================================================================================
# Studio styles (added 2026-11 for the Labot product video): "felt", "analog", "ambient".
# Stereo, mid-tempo, minor/dorian, fitted to the video's structure:
#   intro (0 .. musicDrop) -> body1 (first beat after the drop) -> body2 (second beat, a breath)
#   -> body3 (the rest) -> outro (from the last "summary" beat, or musicEnd): cadence lands there.
# The tempo is nudged (a few BPM at most) so the drop and the outro both fall on a downbeat.
# Every random draw uses its own Generator, so the older styles and sfx stay bit-identical.
# script.json: "music": "felt" | "analog" | "ambient", optional "musicBpm", "musicRoot" (Hz of
# the tonic), "musicDrop", "musicEnd"; "sfxSet": "soft" swaps pop/hit/riser for tap/thud/swell.
# ======================================================================================

def _filt(x, lo=None, hi=None, order=2):
    """Zero-phase Butterworth-shaped magnitude filter (FFT, along axis 0)."""
    n = x.shape[0]; fr = np.fft.rfftfreq(n, 1 / SR); g = np.ones_like(fr)
    if hi: g = g / np.sqrt(1 + (fr / hi) ** (2 * order))
    if lo: g = g / np.sqrt(1 + (lo / np.maximum(fr, 1e-3)) ** (2 * order))
    if x.ndim == 2: g = g[:, None]
    return np.fft.irfft(np.fft.rfft(x, axis=0) * g, n, axis=0)


def _put(buf, t0, y):
    i = int(round(t0 * SR))
    if i < 0: y = y[-i:]; i = 0
    if i >= len(buf) or len(y) == 0: return
    j = min(len(buf), i + len(y)); buf[i:j] += y[: j - i]


def _pan(y, p):
    a = (p + 1) * np.pi / 4
    return np.stack([y * np.cos(a), y * np.sin(a)], 1)


def _hz(root, k): return root * 2 ** (k / 12)


def _piano(f, hold, vel, r):
    """Felt piano: slightly inharmonic partials, two detuned strings, felt-damped highs
    (softer touch = darker), soft hammer thump, damper at `hold`."""
    L = int((hold + 1.2) * SR); t = np.arange(L) / SR; y = np.zeros(L)
    t60 = float(np.clip(7.5 * (261.6 / f) ** 0.55, 1.5, 10.0))
    bright = 900 + 2800 * vel
    for h in range(1, 13):
        fh = f * h * np.sqrt(1 + 0.0004 * h * h)
        if fh > 8000: break
        a = h ** -1.25 / (1 + (fh / bright) ** 2.4)
        d = 6.9 / t60 * (1 + 0.5 * (h - 1))
        for det in (-0.0007, 0.0007):
            y += a * np.sin(2 * np.pi * fh * (1 + det) * t + r.uniform(0, 6.283)) * np.exp(-d * t)
    y *= (1 - np.exp(-t / 0.004))
    y *= np.where(t > hold, np.exp(-(t - hold) * 8.0), 1.0)
    m = int(0.06 * SR); th = _filt(r.standard_normal(m), lo=60, hi=600) * np.exp(-np.arange(m) / SR * 70)
    y[:m] += th / (np.max(np.abs(th)) + 1e-9) * 0.10
    return y * vel * 0.5


def _pluck(f, hold, bright, r, odd=False, decay=2.0):
    """Analog-style pluck: detuned saw (or hollow square) whose filter envelope closes fast."""
    L = int((hold + 0.3) * SR); t = np.arange(L) / SR; y = np.zeros(L)
    for h in range(1, 48):
        fh = f * h
        if fh > min(9000, bright * 5): break
        a = (1 / h) if (not odd or h % 2) else (0.2 / h)
        a /= (1 + (fh / bright) ** 2)
        d = decay + 16.0 * fh / bright
        for det in (-0.0022, 0.0022):
            y += a * np.sin(2 * np.pi * fh * (1 + det) * t + r.uniform(0, 6.283)) * np.exp(-d * t)
    y *= (1 - np.exp(-t / 0.0025))
    y *= np.where(t > hold, np.exp(-(t - hold) * 28.0), 1.0)
    return y * 0.5


def _sub(f, hold, r, harm=0.18):
    """Round sub: sine + a little 2nd harmonic so it reads on laptop speakers."""
    L = int((hold + 0.25) * SR); t = np.arange(L) / SR; ph = r.uniform(0, 6.283)
    y = np.sin(2 * np.pi * f * t + ph) + harm * np.sin(4 * np.pi * f * t + 2 * ph)
    return y * (1 - np.exp(-t / 0.012)) * np.where(t > hold, np.exp(-(t - hold) * 18.0), 1.0)


def _pad_chord(freqs, L, cutoff, r, width=0.8, voices=3, spread=0.004):
    """Warm detuned-saw pad, band-limited additively (no aliasing), spread in stereo."""
    t = np.arange(L) / SR; out = np.zeros((L, 2))
    for f in freqs:
        for v in range(voices):
            p = (v / (voices - 1) * 2 - 1) if voices > 1 else 0.0
            fv = f * (1 + spread * p); y = np.zeros(L)
            lfo = 1 + 0.12 * np.sin(2 * np.pi * r.uniform(0.07, 0.16) * t + r.uniform(0, 6.283))
            for h in range(1, 40):
                fh = fv * h; a = (1 / h) / np.sqrt(1 + (fh / cutoff) ** 4)
                if a < 0.003 or fh > 9000: break
                y += a * np.sin(2 * np.pi * fh * t + r.uniform(0, 6.283))
            out += _pan(y * lfo, p * width)
    return out / max(1, len(freqs))


def _bell(f, r, dec=1.4, index=0.8, ratio=3.5):
    """Glassy FM pluck (mod index falls fast, so it settles into a near-sine)."""
    L = int(2.4 * SR); t = np.arange(L) / SR
    I = index * np.exp(-t * 9)
    y = np.sin(2 * np.pi * f * t + I * np.sin(2 * np.pi * ratio * f * t)) + 0.18 * np.sin(4 * np.pi * f * t) * np.exp(-t * 3)
    return y * np.exp(-t * dec) * (1 - np.exp(-t / 0.002)) * 0.5


def _kick_soft(r):
    L = int(0.45 * SR); t = np.arange(L) / SR
    f = 47 + 75 * np.exp(-t * 32)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5) * (1 - np.exp(-t / 0.0015))
    y += _filt(r.standard_normal(L), lo=400, hi=1800) * np.exp(-t * 260) * 0.05
    return y


def _shaker(r):
    L = int(0.12 * SR); t = np.arange(L) / SR
    y = _filt(r.standard_normal(L), lo=4200, hi=8000, order=3) * (1 - np.exp(-t / 0.007)) * np.exp(-t * 45)
    return y / (np.max(np.abs(y)) + 1e-9)


def _echo(x, d, fb, taps=6, hi=3200, lo=250):
    """Ping-pong echo of a mono signal (wet only, stereo), each repeat darker."""
    n = len(x); w = np.zeros((n, 2)); s = int(d * SR)
    for k in range(1, taps + 1):
        o = k * s
        if o >= n: break
        w[o:, k % 2] += x[: n - o] * fb ** k
    return _filt(w, lo=lo, hi=hi)


def _reverb(x, rt=2.0, seed=31, mix=0.25, pre=0.02, damp=4500):
    """Stereo convolution reverb: decorrelated noise IR, highs decay faster than lows."""
    r = np.random.default_rng(seed); Lr = int(rt * 1.4 * SR); t = np.arange(Lr) / SR
    ir = r.standard_normal((Lr, 2)); lo = _filt(ir, hi=damp); hi_ = ir - lo
    ir = lo * np.exp(-6.9 * t / rt)[:, None] + hi_ * np.exp(-6.9 * t / (rt * 0.35))[:, None] * 0.4
    ir *= (1 - np.exp(-t / 0.006))[:, None]
    ir = np.concatenate([np.zeros((int(pre * SR), 2)), ir]); ir /= np.sqrt(np.sum(ir ** 2, 0))
    n = x.shape[0]; N = 1 << (n + len(ir) - 1).bit_length()
    wet = np.fft.irfft(np.fft.rfft(x, N, axis=0) * np.fft.rfft(ir, N, axis=0), N, axis=0)[:n]
    return wet * mix


class _Plan:
    """Shared structure: tempo-fitted bar grid + section of any time + chord of any bar."""
    def __init__(self, dur, bpm, drop, end_at, marks, prog, cadence, final):
        self.dur, self.drop = dur, drop
        if end_at is None or end_at <= drop + 2: end_at = max(drop + 2, dur - 4.0)
        self.end_at = end_at
        bar0 = 240.0 / bpm
        self.N = max(2, int(round((end_at - drop) / bar0)))
        self.bar = (end_at - drop) / self.N; self.beat = self.bar / 4
        self.bpm = 240.0 / self.bar
        q = lambda x: drop + round((x - drop) / self.beat) * self.beat
        self.s2 = q(marks[0]) if len(marks) > 0 else None
        self.s3 = q(marks[1]) if len(marks) > 1 else None
        self.prog, self.cadence, self.final = prog, cadence, final
        self.b_first = -int(np.ceil(drop / self.bar - 1e-9))

    def t(self, b, beat=0.0): return self.drop + b * self.bar + beat * self.beat

    def sec(self, x):
        if x < self.drop - 1e-6: return 0
        if x >= self.end_at - 1e-6: return 4
        if self.s3 is not None and x >= self.s3 - 1e-6: return 3
        if self.s2 is not None and x >= self.s2 - 1e-6: return 2
        return 1

    def chord(self, b):
        if b >= self.N: return self.final
        k = self.N - b
        if k <= len(self.cadence): return self.cadence[len(self.cadence) - k]
        return self.prog[b % len(self.prog)]


def _mel(chord, anchor, deg, lo=6, hi=40):
    """Pitch `deg` chord-tone steps from the chord tone nearest `anchor` (semitones from root)."""
    P = [p for p in range(lo, hi + 1) if p % 12 in chord[2]]
    i0 = min(range(len(P)), key=lambda i: abs(P[i] - anchor))
    return P[max(0, min(len(P) - 1, i0 + deg))]


def _pads(plan, root, r, oct_, cut, gain, width=0.8, att=0.7):
    """Pad layer, one crossfaded chord per bar (same chord on consecutive bars is held)."""
    n = int(plan.dur * SR); out = np.zeros((n, 2)); b = plan.b_first
    while plan.t(b) < plan.dur:
        ch = plan.chord(b); b2 = b + 1
        while plan.t(b2) < plan.dur and plan.chord(b2) is ch and b2 < plan.N: b2 += 1
        if b >= plan.N: b2 = 10 ** 6
        a = max(0.0, plan.t(b) - 0.25); e = min(plan.dur, plan.t(b2) + 0.6) if b2 < 10 ** 6 else plan.dur
        L = int((e - a) * SR)
        if L > 0:
            s = plan.sec(plan.t(b) + 0.01)
            y = _pad_chord([_hz(root, k + oct_) for k in ch[1]], L, cut[s], r, width)
            u = np.arange(L) / SR
            ev = np.clip(u / att, 0, 1) ** 2 * np.clip((e - a - u) / 0.6, 0, 1) if b2 < 10 ** 6 else np.clip(u / att, 0, 1) ** 2
            out[int(a * SR): int(a * SR) + L] += y * (ev * gain[s])[:, None]
        b = b2
    return out


def _outro_env(plan, n, hold=2.2, floor=0.10):
    """1 until end_at + hold, then an exponential settle to `floor` at the last sample."""
    t = np.arange(n) / SR; a = plan.end_at + hold; D = max(0.3, plan.dur - a)
    e = np.where(t < a, 1.0, np.exp(np.log(floor) * np.clip((t - a) / D, 0, 1)))
    e[-int(0.08 * SR):] *= np.linspace(1, 0, int(0.08 * SR)) ** 0.5
    return e


def _eq(x, bell_f=280, bell_db=-3.0, shelf_f=3500, shelf_db=6.0):
    """Master tone: a broad dip in the low mids (de-mud) and a soft high shelf (presence, air)."""
    n = x.shape[0]; fr = np.fft.rfftfreq(n, 1 / SR)
    lf = np.log2(np.maximum(fr, 1) / bell_f)
    g = 10 ** ((bell_db * np.exp(-0.5 * (lf / 0.7) ** 2)) / 20)
    w = (fr / shelf_f) ** 2; g *= 10 ** (shelf_db * (w / (1 + w)) / 20)
    if x.ndim == 2: g = g[:, None]
    return np.fft.irfft(np.fft.rfft(x, axis=0) * g, n, axis=0)


def _finish(dry, wet_send, rt, mix, plan, n, sat=1.4, shelf_db=6.0):
    y = dry + _reverb(wet_send, rt=rt, mix=mix)
    y = _eq(_filt(y, lo=32, hi=15000, order=2), shelf_db=shelf_db)
    y *= _outro_env(plan, n)[:, None]
    y /= np.max(np.abs(y)) + 1e-9
    y = np.tanh(sat * y) / np.tanh(sat)          # gentle glue, lowers the crest factor a little
    y *= np.clip(np.arange(n) / SR / 0.04, 0, 1)[:, None]
    return y / (np.max(np.abs(y)) + 1e-9)


# chord = (bass semitone, pad voicing, pitch classes for melody/arp), all relative to the tonic
def _felt_music(dur, bpm, root, drop, end_at, marks, seed=101):
    """A: minimal pulse + felt-piano motif, D dorian. Dm9 - Bbmaj9 - Fmaj9 - G6/9, cadence
    Bbmaj9 - C6/9 -> Dm6/9 on the logo."""
    r = np.random.default_rng(seed); n = int(dur * SR)
    Dm9 = (-12, [3, 7, 10, 14], {0, 2, 3, 7, 10}); Bb = (-16, [3, 7, 10, 12], {8, 10, 0, 3, 7})
    F = (-9, [7, 10, 14, 17], {3, 7, 10, 2, 5}); G = (-7, [7, 9, 12, 14], {5, 9, 0, 2, 7})
    C = (-14, [5, 7, 12, 14], {10, 2, 5, 7, 0}); Dfin = (-12, [3, 7, 9, 14], {0, 3, 7, 9, 2})
    P = _Plan(dur, bpm, drop, end_at, marks, [Dm9, Bb, F, G], [Bb, C], Dfin)
    dry = np.zeros((n, 2)); send = np.zeros((n, 2))
    # pad (warm, dark; opens a little at the drop and in the last body section)
    pad = _filt(_pads(P, root, r, 0, cut=[900, 1300, 1100, 1600, 1300], gain=[0.5, 0.36, 0.38, 0.38, 0.5], att=1.2), lo=150)
    air = _pads(P, root, r, 12, cut=[2600, 2800, 2600, 3400, 3000], gain=[0.05, 0.06, 0.05, 0.10, 0.08], width=1.0)
    dry += pad + air; send += (pad + air) * 0.8
    piano = np.zeros(n); pianoR = np.zeros(n)
    M1 = [(0, 0, 1.4, .62), (1.5, 1, 0.45, .45), (2, 2, 1.9, .55), (4, 1, 1.4, .55), (5.5, 0, 0.45, .42), (6, -1, 1.9, .5)]
    M2 = [(0, 0, 0.9, .6), (1, 1, 0.9, .48), (2, 3, 1.4, .58), (3.5, 2, 0.45, .45), (4, 1, 3.6, .52)]
    for b in range(P.b_first, P.N):
        s = P.sec(P.t(b) + 0.01); ch = P.chord(b)
        # motif: two-bar call / answer, rests in the breath section, an octave up in body3
        if b % 2 == 0 and s != 2:
            M = M1 if (b // 2) % 2 == 0 else M2
            anchor = 24 if s == 3 else 19
            for bt, dg, du, v in M:
                x = P.t(b, bt)
                if x < 0.05 or x >= P.end_at - 0.05: continue
                ch2 = P.chord(b + int(bt // 4))
                _put(piano, x, _piano(_hz(root, _mel(ch2, anchor, dg)), du * P.beat, v * (0.8 if s == 3 else 1.0), r))
        # 8th-note piano arpeggio under the motif in body2/body3 (low register, quiet)
        if s in (2, 3):
            for i, dg in enumerate([0, 2, 1, 3, 2, 4, 3, 1]):
                x = P.t(b, i * 0.5)
                if x >= P.end_at - 0.05: continue
                _put(pianoR, x, _piano(_hz(root, _mel(ch, 12, dg)), 0.45 * P.beat, (0.42 if i % 2 == 0 else 0.34) * (1.0 if s == 2 else 0.85), r))
    # final: rolled Dm6/9 + D5 on top, right on the logo
    for i, k in enumerate([0, 7, 15, 21, 26]):
        _put(piano, P.end_at + i * 0.045, _piano(_hz(root, k), 5.0, 0.55 - 0.03 * i, r))
    _put(piano, P.end_at + 0.32, _piano(_hz(root, 24), 5.0, 0.5, r))
    pp = _pan(piano, 0.12) + _pan(pianoR, -0.25)
    dry += pp; send += pp * 0.9
    # muted pulse: 8ths on bass+12, dark, accented; silent in the intro and on the last beat before the logo
    pulse = np.zeros(n); sub = np.zeros(n)
    acc = [1.0, .5, .75, .5, .9, .5, .75, .55]
    for b in range(0, P.N):
        ch = P.chord(b); s = P.sec(P.t(b) + 0.01)
        for i in range(8):
            x = P.t(b, i * 0.5)
            if b == P.N - 1 and i >= 6: continue
            g = acc[i] * (0.8 if s == 2 else 1.0)
            _put(pulse, x, _pluck(_hz(root, ch[0] + 12), 0.16, 520, r, odd=True, decay=6) * g)
        _put(sub, P.t(b), _sub(_hz(root, ch[0]), P.bar - 0.03 if b < P.N - 1 else P.bar * 0.75, r) * (0.8 if s == 2 else 1.0))
    _put(sub, P.end_at, _sub(_hz(root, -12), 6.0, r) * np.exp(-np.arange(int(6.25 * SR)) / SR * 0.55))
    pulse = _filt(pulse, lo=110)
    dry += _pan(pulse, 0.0) * 0.48 + _pan(_filt(sub, hi=140), 0.0) * 0.42
    send += _pan(pulse, 0.0) * 0.15
    return _finish(dry, send, rt=2.2, mix=0.32, plan=P, n=n), P


def _analog_music(dur, bpm, root, drop, end_at, marks, seed=202):
    """B: warm analog 16th arpeggio + sub, A aeolian/dorian. Am9 - Em7 - Fmaj9 - D6/9, cadence
    Fmaj9 - G6 -> Am6/9. The arp filter opens section by section (the lift)."""
    r = np.random.default_rng(seed); n = int(dur * SR)
    Am = (-12, [15, 19, 22, 26], {0, 2, 3, 7, 10}); Em = (-5, [19, 22, 26, 29], {7, 10, 2, 5, 9})
    Fm = (-4, [15, 19, 22, 24], {8, 0, 3, 7, 10}); D = (-7, [14, 17, 21, 24], {5, 9, 0, 2, 7})
    G = (-2, [14, 17, 19, 22], {10, 2, 5, 7}); Afin = (-12, [15, 19, 21, 26], {0, 3, 7, 9, 2})
    P = _Plan(dur, bpm, drop, end_at, marks, [Am, Em, Fm, D], [Fm, G], Afin)
    dry = np.zeros((n, 2)); send = np.zeros((n, 2))
    pad = _filt(_pads(P, root, r, 0, cut=[1200, 1500, 1300, 2000, 1600], gain=[0.42, 0.32, 0.36, 0.34, 0.5], width=1.0, att=1.0), lo=150)
    dry += pad; send += pad * 0.7
    arp = np.zeros(n); arp_hi = np.zeros(n)
    pat = [0, 2, 4, 2, 1, 3, 5, 3]
    bright = [800, 1600, 1250, 2200, 0]
    for b in range(P.b_first, P.N):
        ch = P.chord(b)
        for i in range(16):
            x = P.t(b, i * 0.25)
            if x < 0 or x >= P.end_at - 0.02: continue
            s = P.sec(x)
            if s == 2 and i % 2: continue                       # breath: 8ths only
            if s == 0 and x < 0.6: continue
            k = _mel(ch, 12, pat[i % 8]); acc = 1.0 if i % 4 == 0 else 0.72 if i % 2 == 0 else 0.6
            ramp = 1.0 if s else 0.55 + 0.45 * np.clip(x / max(P.drop, 0.1), 0, 1)
            _put(arp, x, _pluck(_hz(root, k), P.beat * 0.22, bright[s], r) * acc * ramp)
            if s == 3 and i % 2 == 0:
                _put(arp_hi, x, _pluck(_hz(root, k + 12), P.beat * 0.2, 1900, r) * acc * 0.35)
    arp_st = _pan(arp, -0.1) + _pan(arp_hi, 0.35)
    echo = _echo(arp + arp_hi * 0.5, P.beat * 0.75, 0.38, taps=5, hi=2600)
    dry += arp_st * 0.75 + echo * 0.3; send += arp_st * 0.35
    # bass: sub sine on the root + a soft rounded 8th-note synth bass (pumping envelope)
    sub = np.zeros(n); bass = np.zeros(n)
    for b in range(0, P.N):
        ch = P.chord(b); s = P.sec(P.t(b) + 0.01)
        last = b == P.N - 1
        _put(sub, P.t(b), _sub(_hz(root, ch[0]), P.bar * (0.72 if last else 1) - 0.03, r, harm=0.25))
        for i in range(8):
            if s == 2 and i % 4: continue
            if last and i >= 6: continue
            x = P.t(b, i * 0.5); g = (0.9 if i % 2 == 0 else 0.65)
            _put(bass, x, _pluck(_hz(root, ch[0] + 12), (P.beat * (1.8 if s == 2 else 0.4)), 380, r, decay=5) * g)
    _put(sub, P.end_at, _sub(_hz(root, -12), 6.0, r, harm=0.25) * np.exp(-np.arange(int(6.25 * SR)) / SR * 0.6))
    # body3: very soft offbeat shaker
    shk = np.zeros(n); S = _shaker(r)
    for b in range(0, P.N):
        for i in range(16):
            x = P.t(b, i * 0.25)
            if P.sec(x) == 3 and i % 2 == 1: _put(shk, x, S * (0.5 if i % 4 == 3 else 0.32))
    dry += _pan(_filt(sub, hi=130), 0) * 0.36 + _pan(_filt(bass, lo=70), 0) * 0.25 + _pan(shk, 0.25) * 0.05
    # final: Am6/9 strum + a held top note
    fin = np.zeros(n)
    for i, k in enumerate([0, 7, 12, 15, 21, 26]):
        _put(fin, P.end_at + i * 0.05, _pluck(_hz(root, k + 12), 3.5, 1100, r, decay=0.6) * (0.8 - 0.05 * i))
    fp = _pan(fin, 0.0); dry += fp * 0.7; send += fp * 0.5
    return _finish(dry, send, rt=2.4, mix=0.30, plan=P, n=n), P


def _ambient_music(dur, bpm, root, drop, end_at, marks, seed=303):
    """C: ambient-tech, E dorian. Glass FM plucks with dotted-8th echo over a wide pad; a soft
    kick (1 and 3) with gentle sidechain from the drop. Em9 - A6/9 - Cmaj9 - D6/9, cadence
    Cmaj9 - D6/9 -> Em6/9."""
    r = np.random.default_rng(seed); n = int(dur * SR)
    Em = (0, [15, 19, 22, 26], {0, 2, 3, 7, 10}); A = (5, [14, 19, 21, 24], {5, 9, 0, 2, 7})
    Cm = (-4, [15, 19, 22, 24], {8, 0, 3, 7, 10}); D = (-2, [14, 17, 19, 24], {10, 2, 5, 7, 0})
    Efin = (0, [15, 19, 21, 26], {0, 3, 7, 9, 2})
    P = _Plan(dur, bpm, drop, end_at, marks, [Em, A, Cm, D], [Cm, D], Efin)
    dry = np.zeros((n, 2)); send = np.zeros((n, 2))
    # kick times + sidechain envelope
    kicks = []
    for b in range(0, P.N):
        s = P.sec(P.t(b) + 0.01)
        for bt in ((0,) if s == 2 else (0, 2)):
            kicks.append(P.t(b, bt))
        if s == 3 and b % 2 == 1: kicks.append(P.t(b, 3.5))
    t = np.arange(n) / SR; duck = np.ones(n)
    for k in kicks:
        i = int(k * SR); m = min(n - i, int(0.5 * SR))
        if m > 0: duck[i:i + m] *= 1 - 0.28 * np.exp(-np.arange(m) / SR / 0.11)
    pad = _filt(_pads(P, root, r, 0, cut=[1300, 1500, 1300, 2000, 1600], gain=[0.45, 0.34, 0.36, 0.34, 0.5], width=1.0, att=1.4), lo=150)
    air = _pads(P, root, r, 12, cut=[2600, 2600, 2600, 3200, 3000], gain=[0.10, 0.06, 0.08, 0.10, 0.10], width=1.0, att=1.5)
    dry += (pad + air) * duck[:, None]; send += (pad + air) * 0.9
    # glass plucks: 3-3-2 sixteenth grouping, chord tones above E4
    gl = np.zeros(n)
    hits = [0, 3, 6, 8, 11, 14]; degs = [0, 2, 1, 3, 2, 4]
    for b in range(P.b_first, P.N):
        ch = P.chord(b)
        for hi_, dg in zip(hits, degs):
            x = P.t(b, hi_ * 0.25)
            if x < 0.3 or x >= P.end_at - 0.02: continue
            s = P.sec(x)
            if s == 0 and hi_ not in (0, 6, 11): continue      # sparse intro
            if s == 2 and hi_ in (3, 14): continue
            v = (0.9 if hi_ in (0, 8) else 0.6) * (0.85 if s == 0 else 1.0)
            _put(gl, x, _bell(_hz(root, _mel(ch, 24 if s != 3 else 29, dg)), r, dec=2.2, index=0.7) * v)
    dry += _pan(gl, 0.15) * 0.42 + _echo(gl, P.beat * 0.75, 0.42, taps=6, hi=3000) * 0.32
    send += _pan(gl, 0.0) * 0.5
    # kick, sub (ducked), body3 16th shaker
    kb = np.zeros(n); K = _kick_soft(r)
    for k in kicks: _put(kb, k, K)
    sub = np.zeros(n)
    for b in range(0, P.N):
        ch = P.chord(b); s = P.sec(P.t(b) + 0.01); last = b == P.N - 1
        _put(sub, P.t(b), _sub(_hz(root, ch[0]), P.bar * (0.72 if last else 1) - 0.03, r, harm=0.22) * (0.8 if s == 2 else 1))
    _put(sub, P.end_at, _sub(_hz(root, 0), 6.0, r, harm=0.22) * np.exp(-np.arange(int(6.25 * SR)) / SR * 0.6))
    sub = _filt(sub, hi=130) * duck
    shk = np.zeros(n); S = _shaker(r)
    for b in range(0, P.N):
        for i in range(16):
            x = P.t(b, i * 0.25)
            if P.sec(x) == 3: _put(shk, x, S * (0.45 if i % 4 == 2 else 0.18))
    dry += _pan(kb, 0) * 0.34 + _pan(sub, 0) * 0.30 + _pan(shk, -0.3) * 0.06
    # final: Em6/9 bell chord, rolled, + low E
    fin = np.zeros(n)
    for i, k in enumerate([12, 19, 24, 27, 33, 38]):
        _put(fin, P.end_at + i * 0.06, _bell(_hz(root, k), r, dec=0.9, index=0.5) * (0.75 - 0.05 * i))
    fp = _pan(fin, 0.0); dry += fp * 0.5; send += fp * 0.6
    return _finish(dry, send, rt=2.8, mix=0.34, plan=P, n=n), P


STUDIO = {"felt": (_felt_music, 100, 146.83), "analog": (_analog_music, 102, 110.0), "ambient": (_ambient_music, 108, 82.41)}


def studio_music(style, dur, timing, script):
    fn, bpm0, root0 = STUDIO[style]
    drop = float(script.get("musicDrop", 0.0))
    beats = timing.get("beats", [])
    end_at = script.get("musicEnd")
    if end_at is None:
        summ = [b["start"] for b in beats if b.get("kind") == "summary"]
        end_at = summ[-1] if summ else None
    marks = [b["start"] for b in beats if b["start"] > drop + 0.5 and (end_at is None or b["start"] < end_at - 0.5)]
    y, plan = fn(dur, script.get("musicBpm", bpm0), script.get("musicRoot", root0), drop, end_at, marks)
    print(f"audio: style {style}, {plan.bpm:.1f} BPM (fitted), {plan.N} bars from {plan.drop:.2f} s to {plan.end_at:.2f} s, "
          f"sections at {plan.s2} / {plan.s3}")
    return y


# ---- soft sfx set (script.json "sfxSet": "soft"): tactile, lower, tuned to the music key ----
def _tap(root, seed=41):
    """Muted wood/felt tap on the key's fifth near A4: replaces the bubbly pop."""
    r = np.random.default_rng(seed); f = root * 1.5
    while f < 300: f *= 2
    while f > 600: f /= 2
    n = int(0.22 * SR); t = np.arange(n) / SR
    y = np.sin(2 * np.pi * f * t) * np.exp(-t * 28) + 0.22 * np.sin(2 * np.pi * 3.9 * f * t) * np.exp(-t * 70)
    y += _filt(r.standard_normal(n), lo=300, hi=2200) * np.exp(-t * 220) * 0.12
    return y * (1 - np.exp(-t / 0.0015)) * 0.5


def _thud(root, seed=42):
    """Soft low thump with a dark breath: replaces the bright impact (no burst, no shimmer)."""
    r = np.random.default_rng(seed)
    n = int(1.0 * SR); t = np.arange(n) / SR
    f = 44 + 50 * np.exp(-t * 18)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5.5) * (1 - np.exp(-t / 0.004))
    y += _filt(r.standard_normal(n), lo=80, hi=650) * np.exp(-t * 14) * (1 - np.exp(-t / 0.01)) * 0.18
    return y * 0.7


def _swell(root, d=2.1, seed=43):
    """Reversed felt-piano dyad (tonic + fifth): a tonal swell that peaks at its end, in key."""
    r = np.random.default_rng(seed); f = root
    while f < 200: f *= 2
    y = _piano(f, 3.0, 0.6, r)[: int(3.0 * SR)] + _piano(f * 1.5, 3.0, 0.5, r)[: int(3.0 * SR)]
    y = y[::-1][-int(d * SR):]
    y = _filt(y, hi=1800) * np.linspace(0, 1, len(y)) ** 1.5
    y[-int(0.03 * SR):] *= np.linspace(1, 0, int(0.03 * SR))
    return y / (np.max(np.abs(y)) + 1e-9) * 0.45


SOFT_SFX = {"pop": _tap, "hit": _thud, "riser": _swell}
SOFT_GAIN = {"pop": 0.30, "hit": 0.55, "riser": 0.30}


def main():
    vdir = os.path.abspath(sys.argv[1])
    b = os.path.join(vdir, "build")
    timing = json.load(open(os.path.join(vdir, "timing.json")))
    script = json.load(open(os.path.join(vdir, "script.json")))
    dur = timing["duration"]
    n = int(dur * SR)
    is_silent = timing.get("voice") == "none"
    if script.get("music") == "upbeat":
        bed = upbeat_music(dur, bpm=script.get("musicBpm", 112), root=script.get("musicRoot", 130.81),
                           drop_at=script.get("musicDrop", 0.0), breaks=[tuple(x) for x in script.get("musicBreaks", [])]) * 0.30
    elif script.get("music") == "soft":
        bed = soft_music(dur, root=script.get("musicRoot", 110.0), bpm=script.get("musicBpm", 64)) * 0.30
    elif script.get("music") in STUDIO:
        bed = studio_music(script["music"], dur, timing, script) * 0.30      # stereo (n, 2)
    else:
        bed = pad(dur, root=script.get("padRoot", 55.0)) * 0.30
    sfx = np.zeros(n)
    cache = {}
    soft = script.get("sfxSet") == "soft"
    for c in timing["cues"]:
        name = c["sfx"]
        if soft and name in SOFT_SFX:
            key = "soft:" + name
            if key not in cache:
                cache[key] = SOFT_SFX[name](float(script.get("musicRoot", STUDIO.get(script.get("music"), (0, 0, 130.81))[2])))
            s = cache[key] * SOFT_GAIN[name]
            i = int(max(0, c["t"]) * SR); j = min(n, i + len(s))
            sfx[i:j] += s[: j - i]
            continue
        if name not in SFX:
            print("audio: unknown sfx", name); sys.exit(1)
        if name not in cache:
            cache[name] = SFX[name]()
        s = cache[name] * GAIN[name]
        i = int(max(0, c["t"]) * SR)
        if name == "whoosh":
            i = max(0, i - int(0.55 * SR))  # whoosh peaks at the cut
        j = min(n, i + len(s))
        sfx[i:j] += s[: j - i]
    if bed.ndim == 2:      # stereo studio bed
        music = np.stack([bed[:, 0] + sfx * 0.9, bed[:, 1] + sfx], 1)
    else:
        music = np.stack([bed + sfx * 0.9, bed * 0.97 + sfx], 1)
    music /= max(1.0, np.max(np.abs(music)) / 0.9)
    sf.write(os.path.join(b, "bed.wav"), music.astype(np.float32), SR, subtype="PCM_16")
    out = os.path.join(b, "mix.wav")
    if is_silent:
        # no voiceover: nothing to duck under; normalize the music + sfx bed directly
        gain = float(script.get("sfxGain", 1.0))
        if gain != 1.0:
            if bed.ndim == 2:
                music = np.stack([bed[:, 0] + sfx * 0.9 * gain, bed[:, 1] + sfx * gain], 1)
            else:
                music = np.stack([bed + sfx * 0.9 * gain, bed * 0.97 + sfx * gain], 1)
            music /= max(1.0, np.max(np.abs(music)) / 0.9)
            sf.write(os.path.join(b, "bed.wav"), music.astype(np.float32), SR, subtype="PCM_16")
        cmd = ["ffmpeg", "-v", "error", "-y", "-i", os.path.join(b, "bed.wav"), "-af",
               f"atrim=0:{dur},aresample=48000", "-ar", "48000", out]   # linear: keep the music's build and drop
        subprocess.run(cmd, check=True)
        # music-only beds are dynamic (quiet intro, drop): one-pass loudnorm lands short of the target,
        # so measure and correct with a plain gain + limiter (second pass)
        import re as _re
        m = subprocess.run(["ffmpeg", "-v", "info", "-i", out, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
        I = float(_re.findall(r"I:\s+(-?[\d.]+) LUFS", m)[-1])
        for _ in range(3):
            if abs(I + 16) <= 0.3:
                break
            tmp = out + ".tmp.wav"; os.replace(out, tmp)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp, "-af", f"volume={-16 - I:.2f}dB,alimiter=limit=0.84:level=false",
                            "-ar", "48000", out], check=True)
            os.remove(tmp)
            print(f"audio (silent): loudness {I:.1f} LUFS, gain {-16 - I:+.1f} dB (linear + limiter)")
            m = subprocess.run(["ffmpeg", "-v", "info", "-i", out, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
            I = float(_re.findall(r"I:\s+(-?[\d.]+) LUFS", m)[-1])
        print(f"audio (silent): {len(timing['cues'])} cues, mix -> {out}")
        return
    fc = ("[0:a]aresample=48000,pan=stereo|c0=c0|c1=c0,asplit=2[nar][sc];"
          "[1:a][sc]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450:makeup=1[duck];"
          "[nar][duck]amix=inputs=2:normalize=0:weights=1 0.9,"
          f"atrim=0:{dur},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[out]")
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", os.path.join(b, "narration.wav"), "-i", os.path.join(b, "bed.wav"),
           "-filter_complex", fc, "-map", "[out]", "-ar", "48000", out]
    subprocess.run(cmd, check=True)
    print(f"audio: {len(timing['cues'])} cues, mix -> {out}")


if __name__ == "__main__":
    main()
