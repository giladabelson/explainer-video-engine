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
    else:
        bed = pad(dur, root=script.get("padRoot", 55.0)) * 0.30
    sfx = np.zeros(n)
    cache = {}
    for c in timing["cues"]:
        name = c["sfx"]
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
    music = np.stack([bed + sfx * 0.9, bed * 0.97 + sfx], 1)
    music /= max(1.0, np.max(np.abs(music)) / 0.9)
    sf.write(os.path.join(b, "bed.wav"), music.astype(np.float32), SR, subtype="PCM_16")
    out = os.path.join(b, "mix.wav")
    if is_silent:
        # no voiceover: nothing to duck under; normalize the music + sfx bed directly
        gain = float(script.get("sfxGain", 1.0))
        if gain != 1.0:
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
