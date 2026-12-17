#!/usr/bin/env python3
"""Sound: procedural ambient pad + sfx placed at the times in timing.json, ducked under the narration
(ffmpeg sidechaincompress), mixed and loudness-normalized to -16 LUFS. Trimmed to the timing duration.
usage: python3 eng/audio.py videos/<name>   -> build/bed.wav, build/mix.wav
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


def bandnoise(n, f_lo, f_hi):
    x = rng.standard_normal(n)
    F = np.fft.rfft(x); fr = np.fft.rfftfreq(n, 1 / SR)
    F[(fr < f_lo) | (fr > f_hi)] = 0
    y = np.fft.irfft(F, n)
    return y / (np.max(np.abs(y)) + 1e-9)


def pad(dur, root=55.0):
    n = int(dur * SR); t = np.arange(n) / SR; out = np.zeros(n)
    for k, m in enumerate([1, 1.5, 2, 2.4, 3, 4.5]):
        f = root * m
        for det in (-0.6, 0.6):
            lfo = 0.55 + 0.45 * np.sin(2 * np.pi * (0.03 + 0.011 * k) * t + rng.uniform(0, 6))
            out += np.sin(2 * np.pi * (f + det) * t + rng.uniform(0, 2 * np.pi)) * lfo / (1 + k * 0.6)
    noise = rng.standard_normal(n); F = np.fft.rfft(noise); fr = np.fft.rfftfreq(n, 1 / SR)
    F *= 1 / (1 + (fr / 900) ** 4); air = np.fft.irfft(F, n); air /= np.max(np.abs(air)) + 1e-9
    out = out / np.max(np.abs(out)) * 0.8 + air * 0.08
    return out * env(n, 2.5, 2.0)


def whoosh(d=1.1):
    n = int(d * SR); t = np.arange(n) / SR; p = t / d
    y = bandnoise(n, 200, 900) * (1 - p) + bandnoise(n, 900, 3000) * np.sin(np.pi * p) + bandnoise(n, 3000, 8000) * p * 0.6
    return y * np.sin(np.pi * np.clip(p, 0, 1)) ** 2 * 0.55


def tick():
    n = int(0.09 * SR); t = np.arange(n) / SR
    y = np.sin(2 * np.pi * 2200 * t) * np.exp(-t * 70) + 0.5 * np.sin(2 * np.pi * 3400 * t) * np.exp(-t * 110)
    return (y + bandnoise(n, 2000, 9000) * np.exp(-t * 200) * 0.4) * 0.5


def chime():
    n = int(2.6 * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for f, a, d in ((880, 1, 1.6), (1318.5, 0.6, 2.0), (1760, 0.35, 2.6), (2637, 0.15, 3.5)):
        y += a * np.sin(2 * np.pi * f * t) * np.exp(-t * d)
    return y * env(n, 0.004, 0.3) * 0.32


def sting():
    n = int(1.6 * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for st, f in [(0.0, 622.25), (0.16, 523.25), (0.32, 415.3)]:
        m = t >= st; tt = t[m] - st
        y[m] += (np.sin(2 * np.pi * f * tt) + 0.4 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt * (2.2 if st > 0.3 else 6))
    y += np.sin(2 * np.pi * 70 * t) * np.exp(-t * 6) * 0.9
    y *= env(n, 0.003, 0.4)
    return y / np.max(np.abs(y)) * 0.5


def pulse():
    n = int(0.25 * SR); t = np.arange(n) / SR
    f = 1500 * np.exp(-t * 4)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 18) * 0.3


def rise():
    """Soft rising swell (1.4 s), for a build-up before a reveal."""
    n = int(1.4 * SR); t = np.arange(n) / SR; p = t / 1.4
    f = 220 * 2 ** (p * 1.5)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.5 + bandnoise(n, 1500, 7000) * 0.25 * p
    return y * (p ** 2) * env(n, 0.01, 0.08) * 0.4


def thud():
    """Low soft impact, for something hitting a wall (singularity, horizon)."""
    n = int(0.9 * SR); t = np.arange(n) / SR
    y = np.sin(2 * np.pi * (55 + 40 * np.exp(-t * 12)) * t) * np.exp(-t * 5) + bandnoise(n, 60, 400) * np.exp(-t * 18) * 0.5
    return y * env(n, 0.003, 0.2) * 0.6


SFX = {"whoosh": whoosh, "tick": tick, "chime": chime, "sting": sting, "pulse": pulse, "rise": rise, "thud": thud}
GAIN = {"whoosh": 0.5, "tick": 0.8, "chime": 0.75, "sting": 0.85, "pulse": 0.5, "rise": 0.7, "thud": 0.9}


def main():
    vdir = os.path.abspath(sys.argv[1]); b = os.path.join(vdir, "build")
    timing = json.load(open(os.path.join(vdir, "timing.json")))
    script = json.load(open(os.path.join(vdir, "script.json")))
    dur = timing["duration"]; n = int(dur * SR)
    bed = pad(dur, root=script.get("padRoot", 55.0)) * 0.30
    sfx = np.zeros(n); cache = {}
    for c in timing["cues"]:
        name = c["sfx"]
        if name not in cache:
            cache[name] = SFX[name]()
        s = cache[name] * GAIN[name]
        i = int(max(0, c["t"]) * SR)
        if name == "whoosh":
            i = max(0, i - int(0.55 * SR))
        if name == "rise":
            i = max(0, i - len(s))  # ends on the cue
        j = min(n, i + len(s)); sfx[i:j] += s[: j - i]
    music = np.stack([bed + sfx * 0.9, bed * 0.97 + sfx], 1)
    music /= max(1.0, np.max(np.abs(music)) / 0.9)
    sf.write(os.path.join(b, "bed.wav"), music.astype(np.float32), SR, subtype="PCM_16")
    out = os.path.join(b, "mix.wav")
    fc = ("[0:a]aresample=48000,pan=stereo|c0=c0|c1=c0,asplit=2[nar][sc];"
          "[1:a][sc]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450:makeup=1[duck];"
          "[nar][duck]amix=inputs=2:normalize=0:weights=1 0.9,"
          f"atrim=0:{dur},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[out]")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(b, "narration.wav"), "-i", os.path.join(b, "bed.wav"),
                    "-filter_complex", fc, "-map", "[out]", "-ar", "48000", out], check=True)
    print(f"audio: {len(timing['cues'])} cues, mix -> {out}")


if __name__ == "__main__":
    main()
