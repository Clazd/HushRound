"""
Original score for the HushRound demo, synthesised from scratch (no samples,
no licences). Cue points follow the scene table in src/theme.ts.

  python3 scripts/make-music.py   ->  public/music.wav + public/sfx.wav  (53 s, 44.1 kHz stereo)
  ffmpeg -i public/music.wav -b:a 192k public/music.mp3   (the video uses the mp3s; same for sfx)

Story:
  0-10 s   a quiet room: low B minor drone, a slow heartbeat, a thin shimmer
  10-24 s  the voice: a plucked arpeggio rises (Bm G D A), soft bells
  24 s     the logo: a soft boom and a warm D major swell with a chime
  29-44 s  the modes: a light beat, bass, whooshes at each mode
  44-53 s  the end: pad, chimes on "HushRound" and "stay unseen", fade
"""
import wave
from pathlib import Path

import numpy as np

SR = 44100
SCENES = [f / 30 for f in (168, 138, 192, 231, 129, 165, 147, 162, 270)]  # SCENES in theme.ts, in seconds
CUES = np.cumsum([0] + SCENES)  # 0 5.6 10.2 16.6 24.3 28.6 34.1 39.0 44.4 53.4
LENGTH = float(CUES[-1])
N = int(LENGTH * SR)
rng = np.random.default_rng(7)

L = np.zeros(N)
R = np.zeros(N)
# Sound effects get their own track (public/sfx.mp3) so they are not ducked under the voice.
SL = np.zeros(N)
SR_ = np.zeros(N)


def midi(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def add(sig: np.ndarray, start: float, gain: float = 1.0, pan: float = 0.0, bus: str = "music") -> None:
    i = int(max(0.0, start) * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    left = np.cos((pan + 1) * np.pi / 4)
    right = np.sin((pan + 1) * np.pi / 4)
    bl, br = (L, R) if bus == "music" else (SL, SR_)
    bl[i : i + len(sig)] += sig * gain * left
    br[i : i + len(sig)] += sig * gain * right


def t_axis(dur: float) -> np.ndarray:
    return np.arange(int(dur * SR)) / SR


def adsr(n: int, a: float, r: float) -> np.ndarray:
    env = np.ones(n)
    na, nr = int(a * SR), int(r * SR)
    if na:
        env[:na] = np.linspace(0, 1, na) ** 2
    if nr:
        env[-nr:] *= np.linspace(1, 0, nr) ** 2
    return env


def pad(notes, start, dur, gain=0.08, attack=1.5, release=1.5, bright=4):
    t = t_axis(dur)
    sig = np.zeros_like(t)
    for m in notes:
        f = midi(m)
        for det in (-0.12, 0.0, 0.12):  # slow chorus
            ff = f * 2 ** (det / 12 / 4)
            for k in range(1, bright + 1):
                sig += np.sin(2 * np.pi * ff * k * t + rng.uniform(0, 6)) / (k ** 1.6)
    sig *= adsr(len(t), attack, release) / (len(notes) * 3)
    add(sig, start, gain, pan=-0.2)
    add(sig, start + 0.011, gain, pan=0.2)


def pluck(m, start, gain=0.12, pan=0.0, decay=5.0):
    t = t_axis(1.6)
    f = midi(m)
    sig = (np.sin(2 * np.pi * f * t) + 0.45 * np.sin(4 * np.pi * f * t) + 0.18 * np.sin(6 * np.pi * f * t)) * np.exp(-t * decay)
    sig *= adsr(len(t), 0.004, 0.05)
    add(sig, start, gain, pan)


def bell(m, start, gain=0.1, pan=0.0, bus="music"):
    t = t_axis(4.0)
    f = midi(m)
    sig = sum(a * np.sin(2 * np.pi * f * p * t) * np.exp(-t * d) for p, a, d in [(1, 1, 1.1), (2.76, 0.45, 2.2), (5.4, 0.25, 3.5), (8.93, 0.1, 5)])
    sig *= adsr(len(t), 0.003, 0.3)
    add(sig, start, gain, pan, bus)


def kick(start, gain=0.5, bus="music"):
    t = t_axis(0.5)
    freq = 45 + 75 * np.exp(-t * 28)
    sig = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * 9)
    add(sig, start, gain, 0.0, bus)


def thump(start, gain=0.35, bus="music"):
    """A soft heartbeat: two low, round knocks."""
    for off, g in ((0, 1.0), (0.24, 0.6)):
        t = t_axis(0.4)
        freq = 40 + 30 * np.exp(-t * 20)
        sig = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * 12)
        add(sig, start + off, gain * g, 0.0, bus)


def lowpass(x: np.ndarray, cutoff: np.ndarray) -> np.ndarray:
    """One-pole low-pass with a cutoff that can change over time."""
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a[i]) * x[i] + a[i] * acc
        y[i] = acc
    return y


def hat(start, gain=0.05, pan=0.3):
    n = int(0.08 * SR)
    noise = rng.standard_normal(n)
    hp = noise - np.convolve(noise, np.ones(6) / 6, mode="same")
    add(hp * np.exp(-np.arange(n) / SR * 60), start, gain, pan)


def whoosh(start, dur=1.2, gain=0.22, rising=True, bus="music"):
    n = int(dur * SR)
    noise = rng.standard_normal(n)
    p = np.linspace(0, 1, n)
    cut = 300 + 5000 * (p if rising else 1 - p) ** 2
    sig = lowpass(noise, cut) * np.sin(np.pi * p) ** 2
    add(sig, start, gain, -0.4, bus)
    add(sig[::-1] * 0.6, start, gain, 0.4, bus)


def blip(start, f0, f1, dur=0.35, gain=0.1, bus="sfx"):
    """A short pitch slide, e.g. a question that gives up."""
    t = t_axis(dur)
    freq = f0 * (f1 / f0) ** (t / dur)
    add(np.sin(2 * np.pi * np.cumsum(freq) / SR) * adsr(len(t), 0.01, dur * 0.6), start, gain, 0.0, bus)


def boom(start, gain=0.6, bus="music"):
    t = t_axis(2.5)
    freq = 38 + 50 * np.exp(-t * 10)
    sig = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * 2.2)
    add(sig, start, gain, 0.0, bus)


# ------------------------------------------------------------------ the score
C0, C1, C2, C3, C4, C5, C6, C7, C8, C9 = CUES
BEAT = 60 / 96

# 1-2. A quiet room (0-13 s): low drone, heartbeat, a thin shimmer when the light comes on.
pad([35, 42, 47], 0, C2 + 1.5, gain=0.16, attack=3, release=2, bright=3)
for k in range(int(C2 / 1.6)):
    thump(0.8 + k * 1.6, gain=0.18 if k < 4 else 0.24)
pad([78, 83], C1 - 0.5, C2 - C1 + 1, gain=0.035, attack=2, release=1.5, bright=1)


# 3-4. The voice (13-31 s): Bm G D A, an arpeggio that climbs as the students gather.
prog = [[47, 50, 54], [43, 47, 50], [50, 54, 57], [45, 49, 52]]
bar = 4 * BEAT
t0 = C2
i = 0
while t0 + i * bar < C4 - 0.3:
    ch = prog[i % 4]
    s = t0 + i * bar
    pad([n - 12 for n in ch] + ch, s, bar + 1.2, gain=0.1, attack=0.6, release=1.0)
    pattern = [0, 1, 2, 1, 0, 2, 1, 2] if i < 4 else [0, 1, 2, 3, 2, 1, 2, 3]
    tones = ch + [ch[0] + 12]
    for j, p in enumerate(pattern):
        pluck(tones[p] + 12, s + j * BEAT / 2, gain=0.07 + 0.012 * min(i, 6), pan=-0.35 if j % 2 else 0.35)
    i += 1
for k, (m, s) in enumerate([(78, C3 + 2.1), (81, C3 + 2.45), (83, C3 + 2.8)]):  # three named voices
    bell(m, s, gain=0.05, pan=(-0.5, 0, 0.5)[k])
# 5. The logo: warm D major, a chime (the boom is on the effects track).
pad([38, 50, 54, 57, 62, 66], C4, C5 - C4 + 1.5, gain=0.22, attack=0.15, release=1.4, bright=5)
bell(86, C4 + 0.05, gain=0.12)
bell(81, C4 + 0.6, gain=0.06, pan=0.4)

# 6. The modes (38-59 s): D A Bm G with a light beat.
prog2 = [[50, 54, 57], [45, 49, 52], [47, 50, 54], [43, 47, 50]]
s = C5
i = 0
while s < C8 - 0.2:
    ch = prog2[i % 4]
    pad(ch, s, bar + 0.8, gain=0.075, attack=0.3, release=0.8)
    add(np.sin(2 * np.pi * midi(ch[0] - 24) * t_axis(bar)) * adsr(int(bar * SR), 0.02, 0.2), s, 0.12)
    for b in range(4):
        kick(s + b * BEAT, gain=0.32)
        hat(s + b * BEAT + BEAT / 2, gain=0.045, pan=0.3 if b % 2 else -0.3)
    for j, p in enumerate([0, 2, 1, 2, 0, 2, 1, 2]):
        pluck(ch[p] + 24, s + j * BEAT / 2, gain=0.045, pan=-0.3 if j % 2 else 0.3, decay=7)
    s += bar
    i += 1
for cue, m in ((C5 + 4.0, 81), (C6 + 2.6, 83), (C7 + 3.6, 86)):  # each mode's "arrival"
    bell(m, cue, gain=0.07)

# 7. The end (59-68 s).
pad([38, 50, 57, 62, 66, 69], C8, C9 - C8, gain=0.14, attack=0.4, release=4.5, bright=4)
bell(86, C8 + 0.2, gain=0.1)
bell(90, C8 + 0.9, gain=0.05, pan=0.4)
bell(74, C8 + 1.6, gain=0.05, pan=-0.4)
bell(86, C8 + 3.55, gain=0.08)  # "HushRound"
bell(93, C8 + 6.0, gain=0.06)  # "stay unseen"

# ------------------------------------------------------------------ effects (own track)
FPS = 30
def fr(scene_start: float, frame: int) -> float:
    return scene_start + frame / FPS

whoosh(0.0, dur=1.75, gain=0.45, bus="sfx")                      # flying into the round
boom(fr(C0, 46), gain=0.35, bus="sfx")                          # through the portal
bell(93, fr(C0, 47), gain=0.05, bus="sfx")
blip(fr(C0, 140), 880, 330, dur=0.5, gain=0.08)                # the question gives up
whoosh(fr(C1, 54), dur=0.5, gain=0.35, bus="sfx")              # 30 heads turn around
boom(fr(C1, 100), gain=0.55, bus="sfx")                         # At once
kick(fr(C1, 100), gain=0.35, bus="sfx")
whoosh(fr(C1, 106), dur=1.0, gain=0.28, rising=False, bus="sfx")  # pulled back out
def tick(start, gain=0.05, bright=4):
    """A short, dry click: a tap, a vote, a card."""
    n = int(0.03 * SR)
    noise = rng.standard_normal(n)
    hp = noise - np.convolve(noise, np.ones(bright) / bright, mode="same")
    add(hp * np.exp(-np.arange(n) / SR * 160), start, gain, rng.uniform(-0.4, 0.4), "sfx")


def hiss(start, dur=0.5, gain=0.08):
    """A short burn: the name tag going up in smoke."""
    n = int(dur * SR)
    noise = rng.standard_normal(n)
    hp = noise - np.convolve(noise, np.ones(3) / 3, mode="same")
    add(hp * np.sin(np.linspace(0, np.pi, n)) ** 2, start, gain, 0.2, "sfx")


# 3. Two people: open, the class, pan, the professor, the floor cracks, fold into the H.
whoosh(fr(C2, 0), dur=0.7, gain=0.18, bus="sfx")
bell(83, fr(C2, 38), gain=0.07, bus="sfx")
whoosh(fr(C2, 50), dur=1.1, gain=0.14, bus="sfx")
bell(86, fr(C2, 95), gain=0.07, bus="sfx")
for k in range(6):
    tick(fr(C2, 128) + k * 0.025, gain=0.12, bright=2)
boom(fr(C2, 132), gain=0.45, bus="sfx")
whoosh(fr(C2, 156), dur=0.9, gain=0.2, rising=False, bus="sfx")
thump(fr(C2, 184), gain=0.25, bus="sfx")

# 4. The voice: the gap closes, phones slide in, typing, comments fly, names burn, everything spirals in.
whoosh(fr(C3, 4), dur=1.0, gain=0.14, bus="sfx")
bell(88, fr(C3, 10), gain=0.06, bus="sfx")
boom(fr(C3, 34), gain=0.3, bus="sfx")
whoosh(fr(C3, 44), dur=0.8, gain=0.2, bus="sfx")
for k in range(16):
    tick(fr(C3, 72 + k * 2.2 + (k % 3)), gain=0.035)
whoosh(fr(C3, 110), dur=1.1, gain=0.2, bus="sfx")
for k in range(3):
    hiss(fr(C3, 166 + k * 7), dur=0.55, gain=0.09)
whoosh(fr(C3, 194), dur=1.0, gain=0.22, rising=False, bus="sfx")
thump(fr(C3, 222), gain=0.25, bus="sfx")

boom(C4, gain=0.6, bus="sfx")                                   # the logo
for cue in (C5, C6, C7, C8):                                    # diving through the round
    whoosh(cue - 0.62, dur=1.15, gain=0.32, bus="sfx")
# 6a. Live questions: questions pop, votes tick in, the losers drop, the winner lands on the screen.
for k in range(3):
    blip(fr(C5, 20 + k * 8), 520, 880, dur=0.14, gain=0.09)
for k in range(24):
    tick(fr(C5, 54 + k * 1.7 + (k % 4)), gain=0.03, bright=6)
for k in range(2):
    blip(fr(C5, 100 + k * 8), 700, 260, dur=0.2, gain=0.07)
whoosh(fr(C5, 102), dur=0.9, gain=0.2, bus="sfx")
bell(86, fr(C5, 132), gain=0.1, bus="sfx")

# 6b. After class: taps, cards into the deck, a riffle shuffle, all turn over at once, the magnifier.
for k in range(6):
    tick(fr(C6, 10 + k * 6), gain=0.09, bright=3)
    whoosh(fr(C6, 12 + k * 6), dur=0.35, gain=0.05, bus="sfx")
for k in range(14):
    tick(fr(C6, 48 + k * 2), gain=0.06, bright=2)
boom(fr(C6, 84), gain=0.4, bus="sfx")
bell(88, fr(C6, 86), gain=0.1, bus="sfx")
whoosh(fr(C6, 104), dur=1.1, gain=0.13, bus="sfx")
blip(fr(C6, 122), 620, 380, dur=0.3, gain=0.07)

# 6c. Presentations: stars rise, the envelope seals, flies, and opens on the presenter's phone.
for k in range(10):
    bell(93 + (k % 3) * 2, fr(C7, 44 + k * 3.4), gain=0.012, bus="sfx")
thump(fr(C7, 90), gain=0.28, bus="sfx")
tick(fr(C7, 96), gain=0.1, bright=2)
whoosh(fr(C7, 100), dur=0.8, gain=0.2, bus="sfx")
bell(88, fr(C7, 124), gain=0.1, bus="sfx")
for k in range(5):
    tick(fr(C7, 112 + k * 3), gain=0.05, bright=3)

for k in (128, 158, 179):                                       # Scan. Speak. Stay unseen
    kick(fr(C8, k), gain=0.32, bus="sfx")

# ------------------------------------------------------------------ space and master
def reverb(x: np.ndarray, seed: int) -> np.ndarray:
    r = np.random.default_rng(seed)
    ir_t = np.arange(int(2.4 * SR)) / SR
    ir = r.standard_normal(len(ir_t)) * np.exp(-ir_t * 2.6)
    ir[: int(0.012 * SR)] = 0
    n = 1 << int(np.ceil(np.log2(len(x) + len(ir))))
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[: len(x)]
    return y / np.max(np.abs(ir)) * 0.012


L, R = L + reverb(L, 1), R + reverb(R, 2)
fade = np.ones(N)
fade[: int(0.4 * SR)] = np.linspace(0, 1, int(0.4 * SR))
fade[-int(3 * SR) :] = np.linspace(1, 0, int(3 * SR)) ** 1.5
L, R = L * fade, R * fade
peak = max(np.max(np.abs(L)), np.max(np.abs(R)))
L, R = np.tanh(L / peak * 1.1) * 0.89, np.tanh(R / peak * 1.1) * 0.89

def write(name: str, left: np.ndarray, right: np.ndarray) -> None:
    out = Path(__file__).resolve().parent.parent / "public" / name
    pcm = (np.stack([left, right], axis=1) * 32767).astype(np.int16)
    with wave.open(str(out), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f"wrote {out} ({LENGTH:.0f} s)")


write("music.wav", L, R)
SL, SR_ = SL + reverb(SL, 3) * 0.6, SR_ + reverb(SR_, 4) * 0.6
speak = max(np.max(np.abs(SL)), np.max(np.abs(SR_)))
write("sfx.wav", np.tanh(SL / speak * 1.05) * 0.85, np.tanh(SR_ / speak * 1.05) * 0.85)
