"""Generate StoryVerse's original demo media from content/stories.json.

Usage (from repo root, inside the project venv):
    python scripts/media/generate_media.py                 # all scenes + posters
    python scripts/media/generate_media.py --only signal-01
    python scripts/media/generate_media.py --preview signal-01 --at 6.5   # one PNG frame
    python scripts/media/generate_media.py --posters-only

Everything is generated procedurally (numpy + Pillow frames, numpy-synthesised
audio) and encoded with the FFmpeg binary bundled by the imageio-ffmpeg wheel.
No third-party footage, images or music are used. Typography uses Inter and
Instrument Serif (SIL Open Font License 1.1) loaded from the app's npm packages.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import subprocess
import sys
import time
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
from canvas import Canvas, ease  # noqa: E402
from presets import PRESETS  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "content"
MEDIA = CONTENT / "media"
CACHE = MEDIA / ".cache"
FONTS = ROOT / "mobile" / "node_modules" / "@expo-google-fonts"
FPS = 24
W, H = 1280, 720
SR = 44100

FONT_FILES = {
    "serif": FONTS / "instrument-serif" / "400Regular" / "InstrumentSerif_400Regular.ttf",
    "serif_italic": FONTS / "instrument-serif" / "400Regular_Italic" / "InstrumentSerif_400Regular_Italic.ttf",
    "sans": FONTS / "inter" / "400Regular" / "Inter_400Regular.ttf",
    "sans_medium": FONTS / "inter" / "500Medium" / "Inter_500Medium.ttf",
    "sans_semibold": FONTS / "inter" / "600SemiBold" / "Inter_600SemiBold.ttf",
}


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    path = FONT_FILES[name]
    if not path.exists():
        raise SystemExit(f"Font not found: {path}. Run `npm ci` in mobile/ first.")
    return ImageFont.truetype(str(path), size)


# ---------------------------------------------------------------------------
# Typography overlays (pre-rendered RGBA sprites composited with opacity)
# ---------------------------------------------------------------------------
class Sprite:
    def __init__(self, img: Image.Image, x: int, y: int):
        arr = np.asarray(img, dtype=np.float32) / 255.0
        self.rgb = arr[..., :3]
        self.a = arr[..., 3:4]
        self.x, self.y = x, y

    def draw(self, frame: np.ndarray, opacity: float) -> None:
        if opacity <= 0.001:
            return
        h, w = self.a.shape[:2]
        x0, y0 = max(0, self.x), max(0, self.y)
        x1, y1 = min(frame.shape[1], self.x + w), min(frame.shape[0], self.y + h)
        if x1 <= x0 or y1 <= y0:
            return
        sx, sy = x0 - self.x, y0 - self.y
        a = self.a[sy : sy + (y1 - y0), sx : sx + (x1 - x0)] * opacity
        region = frame[y0:y1, x0:x1]
        frame[y0:y1, x0:x1] = region * (1 - a) + self.rgb[sy : sy + (y1 - y0), sx : sx + (x1 - x0)] * a


def text_sprite(lines: list[tuple[str, ImageFont.FreeTypeFont, tuple[int, int, int], int]], width: int, align: str, pad: int, shadow: float) -> Image.Image:
    """lines: (text, font, rgb, tracking_px). Returns an RGBA image with soft shadow."""
    heights = []
    for text, fnt, _, _ in lines:
        bbox = fnt.getbbox("Hg")
        heights.append(bbox[3] - bbox[1])
    gap = int(heights[0] * 0.45) if heights else 0
    total = sum(heights) + gap * (len(lines) - 1) + pad * 2
    img = Image.new("RGBA", (width, total), (0, 0, 0, 0))
    mask_img = Image.new("L", (width, total), 0)
    draw = ImageDraw.Draw(img)
    mdraw = ImageDraw.Draw(mask_img)
    y = pad
    for (text, fnt, rgb, tracking), lh in zip(lines, heights):
        chars_w = sum(fnt.getlength(ch) for ch in text) + tracking * max(0, len(text) - 1)
        if align == "center":
            x = (width - chars_w) / 2
        else:
            x = pad
        top_offset = fnt.getbbox("Hg")[1]
        cx = x
        for ch in text:
            draw.text((cx, y - top_offset), ch, font=fnt, fill=(*rgb, 255))
            mdraw.text((cx, y - top_offset), ch, font=fnt, fill=255)
            cx += fnt.getlength(ch) + tracking
        y += lh + gap
    if shadow > 0:
        sh = mask_img.filter(ImageFilter.GaussianBlur(10)).point(lambda v: int(v * shadow))
        base = Image.new("RGBA", (width, total), (0, 0, 0, 0))
        base.putalpha(sh)
        base = Image.alpha_composite(base, img)
        return base
    return img


def window(t: float, start: float, end: float, fade: float = 0.45) -> float:
    if t < start or t > end:
        return 0.0
    return min(ease((t - start) / fade), ease((end - t) / fade))


class Timeline:
    """Title card, timed narration captions and (for endings) an ending card."""

    def __init__(self, story: dict, scene: dict, duration: float, width: int, height: int):
        s = height / 720
        self.items: list[tuple[Sprite, float, float]] = []
        white = (245, 243, 255)
        muted = (200, 196, 220)
        violet = (196, 181, 253)
        # opening title card
        title = text_sprite(
            [
                (story["title"].upper(), font("sans_semibold", int(17 * s)), violet, int(5 * s)),
                (scene["title"], font("serif", int(78 * s)), white, 0),
            ],
            width,
            "center",
            int(24 * s),
            shadow=0.85,
        )
        self.items.append((Sprite(title, 0, int(height * 0.5 - title.height / 2)), 0.25, 3.3))
        lines = list(scene["narration"])
        ending_label = None
        if scene["isEnding"] and lines and lines[-1].lower().startswith("ending:"):
            ending_label = lines.pop().split(":", 1)[1].strip()
        start = 3.6
        end = duration - (4.6 if scene["isEnding"] else 1.6)
        seg = (end - start) / max(1, len(lines))
        cap_font = font("sans_medium", int(30 * s))
        for i, line in enumerate(lines):
            spr = text_sprite([(line, cap_font, white, 0)], width, "center", int(20 * s), shadow=0.95)
            self.items.append((Sprite(spr, 0, int(height * 0.82 - spr.height / 2)), start + i * seg, start + (i + 1) * seg - 0.15))
        if ending_label:
            card = text_sprite(
                [
                    ("ENDING", font("sans_semibold", int(18 * s)), violet, int(7 * s)),
                    (ending_label, font("serif_italic", int(86 * s)), white, 0),
                ],
                width,
                "center",
                int(24 * s),
                shadow=0.9,
            )
            self.items.append((Sprite(card, 0, int(height * 0.5 - card.height / 2)), duration - 4.3, duration + 1))
        self.dim_until = 3.3

    def apply(self, frame: np.ndarray, t: float) -> None:
        for sprite, a, b in self.items:
            sprite.draw(frame, window(t, a, b))


# ---------------------------------------------------------------------------
# Audio synthesis
# ---------------------------------------------------------------------------
AUDIO = {
    "observatory": dict(chord=[55.0, 82.41, 110.0, 164.81], noise=0.05, beeps=[(p, 880.0) for p in (1.2, 1.55, 1.9, 12.2, 12.55, 12.9)]),
    "corridor": dict(chord=[49.0, 73.42, 98.0, 146.83], noise=0.04, hum=120.0, clicks=[1.0 + i * 1.1 for i in range(10)]),
    "highway": dict(chord=[41.2, 61.74, 82.41], noise=0.18, rumble=True, beeps=[(p, 660.0) for p in (6.0, 6.35, 6.7)]),
    "contact": dict(chord=[65.41, 98.0, 130.81, 196.0, 261.63, 329.63], noise=0.02, swell=True),
    "static": dict(chord=[46.25, 69.3], noise=0.0, static=True),
    "doorway": dict(chord=[58.27, 87.31, 116.54, 174.61], noise=0.03, call=13.0),
    "meadow": dict(chord=[87.31, 130.81, 174.61, 220.0, 261.63], noise=0.02),
    "morning": dict(chord=[130.81, 196.0, 261.63, 329.63], noise=0.015),
    "sea": dict(chord=[43.65, 65.41, 87.31], noise=0.12, waves=True, horn=2.0),
    "harbour": dict(chord=[73.42, 110.0, 146.83, 185.0, 220.0], noise=0.08, waves=True),
    "cabin": dict(chord=[51.91, 77.78, 103.83], noise=0.16, rain=True),
}


def lowpass_noise(rng: np.random.Generator, n: int, cutoff_hz: float) -> np.ndarray:
    spec = np.fft.rfft(rng.standard_normal(n))
    freqs = np.fft.rfftfreq(n, 1 / SR)
    spec *= 1 / (1 + (freqs / cutoff_hz) ** 4)
    out = np.fft.irfft(spec, n)
    return out / (np.abs(out).max() + 1e-9)


def synth_audio(preset: str, duration: float, seed: int, path: Path) -> None:
    rng = np.random.default_rng(seed + 7)
    cfg = AUDIO[preset]
    n = int(duration * SR)
    t = np.arange(n) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    for i, f0 in enumerate(cfg["chord"]):
        amp = 0.16 / (1 + i * 0.6)
        lfo = 0.75 + 0.25 * np.sin(2 * math.pi * (0.07 + i * 0.03) * t + i)
        if cfg.get("swell"):
            lfo = lfo * (0.25 + 0.75 * np.clip(t / (duration * 0.75), 0, 1))
        left += amp * lfo * np.sin(2 * math.pi * f0 * t + i)
        right += amp * lfo * np.sin(2 * math.pi * f0 * 1.003 * t + i * 1.7)
    if cfg.get("noise"):
        bed = lowpass_noise(rng, n, 900) * cfg["noise"]
        left += bed
        right += np.roll(bed, 4410)
    if cfg.get("rumble"):
        r = lowpass_noise(rng, n, 120) * 0.35
        left += r
        right += r
    if cfg.get("waves"):
        w = lowpass_noise(rng, n, 1500) * 0.25 * (0.55 + 0.45 * np.sin(2 * math.pi * t / 4.3))
        left += w
        right += np.roll(w, 9000)
    if cfg.get("rain"):
        hp = rng.standard_normal(n)
        hp = hp - lowpass_noise(rng, n, 2500) * 0.5
        hp = hp / np.abs(hp).max() * 0.07
        left += hp
        right += np.roll(hp, 300)
    if cfg.get("static"):
        env = 0.05 + 0.6 * (1 - np.clip(t / 9.5, 0, 1))
        s = rng.standard_normal(n) * 0.18 * env
        tone = 0.07 * np.sin(2 * math.pi * 1000 * t) * np.clip((t - 9) / 1.0, 0, 1) * np.clip((duration - 2.5 - t) / 1.0, 0, 1)
        left += s + tone
        right += s + tone
    if cfg.get("hum"):
        hum = 0.03 * np.sin(2 * math.pi * cfg["hum"] * t) * np.clip((t - 1) / 3, 0, 1)
        left += hum
        right += hum
    for start in cfg.get("clicks", []):
        i0 = int(start * SR)
        k = min(n - i0, int(0.04 * SR))
        if k > 0:
            click = rng.standard_normal(k) * np.exp(-np.arange(k) / (0.006 * SR)) * 0.25
            left[i0 : i0 + k] += click
            right[i0 : i0 + k] += click
    for start, freq in cfg.get("beeps", []):
        i0 = int(start * SR)
        k = min(n - i0, int(0.16 * SR))
        if k > 0:
            env = np.sin(np.linspace(0, math.pi, k)) ** 2
            tone = 0.18 * env * np.sin(2 * math.pi * freq * np.arange(k) / SR)
            left[i0 : i0 + k] += tone
            right[i0 : i0 + k] += tone
    if cfg.get("horn"):
        i0 = int(cfg["horn"] * SR)
        k = min(n - i0, int(2.2 * SR))
        tt = np.arange(k) / SR
        env = np.clip(tt / 0.2, 0, 1) * np.clip((2.2 - tt) / 0.6, 0, 1)
        horn = sum(0.12 / h * np.sin(2 * math.pi * 92.5 * h * tt) for h in (1, 2, 3, 4))
        left[i0 : i0 + k] += horn * env
        right[i0 : i0 + k] += horn * env
    if cfg.get("call"):
        i0 = int(cfg["call"] * SR)
        k = min(n - i0, int(1.4 * SR))
        tt = np.arange(k) / SR
        env = np.sin(np.linspace(0, math.pi, k)) ** 2
        call = 0.12 * env * (np.sin(2 * math.pi * 392 * tt) + 0.5 * np.sin(2 * math.pi * 523.25 * tt + 0.4))
        left[i0 : i0 + k] += call
        right[i0 : i0 + k] += call
    fade = np.clip(t / 0.6, 0, 1) * np.clip((duration - t) / 0.9, 0, 1)
    left *= fade
    right *= fade
    peak = max(np.abs(left).max(), np.abs(right).max(), 1e-9)
    gain = 0.5 / peak
    stereo = np.stack([left * gain, right * gain], axis=1)
    pcm = (stereo * 32767).astype("<i2")
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


# ---------------------------------------------------------------------------
# Rendering & encoding
# ---------------------------------------------------------------------------
def finish(frame: np.ndarray, canvas: Canvas) -> np.ndarray:
    frame = frame * canvas.vignette
    # gentle filmic shoulder so additive glows roll off instead of clipping hard
    frame = frame / (1 + np.maximum(frame - 0.85, 0) * 0.9)
    return frame


def render_frame(preset, timeline: Timeline | None, canvas: Canvas, t: float) -> np.ndarray:
    frame = finish(preset.render(t), canvas)
    if timeline is not None:
        timeline.apply(frame, t)
    return (np.clip(frame, 0, 1) * 255 + 0.5).astype(np.uint8)


def encode_scene(story: dict, scene: dict) -> Path:
    duration = float(scene["durationSeconds"])
    canvas = Canvas(W, H)
    preset = PRESETS[scene["visual"]["preset"]](canvas, scene["visual"]["seed"], duration)
    timeline = Timeline(story, scene, duration, W, H)
    out = CONTENT / scene["videoUrl"]
    out.parent.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    wav = CACHE / f"{scene['id']}.wav"
    synth_audio(scene["visual"]["preset"], duration, scene["visual"]["seed"], wav)
    cmd = [
        imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", str(wav),
        "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-maxrate", "2500k", "-bufsize", "5000k",
        "-profile:v", "high", "-level:v", "4.0", "-pix_fmt", "yuv420p", "-g", str(FPS * 2),
        "-c:a", "aac", "-b:a", "128k", "-ar", str(SR), "-ac", "2",
        "-movflags", "+faststart", "-shortest",
        "-metadata", f"title={story['title']} - {scene['title']}",
        "-metadata", "comment=Original procedural media generated for StoryVerse",
        str(out),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    total = int(round(duration * FPS))
    started = time.time()
    assert proc.stdin is not None
    for i in range(total):
        proc.stdin.write(render_frame(preset, timeline, canvas, i / FPS).tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise SystemExit(f"ffmpeg failed for {scene['id']}")
    print(f"  {scene['id']}: {total} frames in {time.time() - started:.1f}s -> {out.relative_to(ROOT)} ({out.stat().st_size / 1e6:.2f} MB)")
    return out


POSTER_TIME = {"observatory": 2.6, "doorway": 11.0, "sea": 5.0}


def render_artwork(story: dict) -> None:
    start = next(s for s in story["scenes"] if s["id"] == story["startSceneId"])
    preset_name = start["visual"]["preset"]
    t = POSTER_TIME.get(preset_name, 6.0)
    # backdrop 16:9, no typography (the app renders titles as live text)
    c = Canvas(1280, 720)
    p = PRESETS[preset_name](c, start["visual"]["seed"], float(start["durationSeconds"]))
    img = Image.fromarray(render_frame(p, None, c, t))
    img.save(CONTENT / story["backdropUrl"], quality=84, optimize=True, progressive=True)
    # poster 2:3 with title typography
    pw, ph = 600, 900
    c = Canvas(pw, ph)
    p = PRESETS[preset_name](c, start["visual"]["seed"], float(start["durationSeconds"]))
    frame = finish(p.render(t), c)
    shade = np.clip((c.v - 0.45) / 0.55, 0, 1)[..., None] ** 1.3 * 0.85
    frame = frame * (1 - shade)
    s = ph / 900
    title_lines = wrap(story["title"], font("serif", int(88 * s)), pw - 80)
    rows = [(line, font("serif", int(88 * s)), (245, 243, 255), 0) for line in title_lines]
    rows.append((story["tagline"], font("sans_medium", int(19 * s)), (200, 196, 220), 0))
    spr = text_sprite(rows, pw, "left", int(36 * s), shadow=0.7)
    Sprite(spr, 0, ph - spr.height - int(30 * s)).draw(frame, 1.0)
    Image.fromarray((np.clip(frame, 0, 1) * 255 + 0.5).astype(np.uint8)).save(CONTENT / story["posterUrl"], quality=84, optimize=True, progressive=True)
    print(f"  artwork: {story['posterUrl']}, {story['backdropUrl']}")


def wrap(text: str, fnt: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = f"{cur} {w}".strip()
        if fnt.getlength(trial) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def write_manifest(data: dict) -> None:
    entries = []
    for story in data["stories"]:
        for key in ("posterUrl", "backdropUrl"):
            p = CONTENT / story[key]
            if p.exists():
                with Image.open(p) as im:
                    size = im.size
                entries.append({"path": story[key], "kind": "image", "storyId": story["id"], "width": size[0], "height": size[1], "bytes": p.stat().st_size, "sha256": sha256(p)})
        for scene in story["scenes"]:
            p = CONTENT / scene["videoUrl"]
            if not p.exists():
                continue
            frames, secs = imageio_ffmpeg.count_frames_and_secs(str(p))
            entries.append({
                "path": scene["videoUrl"], "kind": "video", "storyId": story["id"], "sceneId": scene["id"],
                "durationSeconds": round(secs, 3), "frames": frames, "width": W, "height": H, "fps": FPS,
                "videoCodec": "H.264 High@4.0 yuv420p", "audioCodec": "AAC-LC 128 kb/s 44.1 kHz stereo", "faststart": True,
                "bytes": p.stat().st_size, "sha256": sha256(p),
            })
    manifest = {
        "generator": "scripts/media/generate_media.py",
        "source": "Original procedural media created for StoryVerse (no third-party footage, images or audio).",
        "license": "CC BY 4.0 (StoryVerse project). Fonts rendered into media: Inter and Instrument Serif, SIL OFL 1.1.",
        "files": entries,
    }
    (MEDIA / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"manifest: {len(entries)} files")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="scene id to render")
    ap.add_argument("--preview", help="scene id: write one PNG frame to content/media/.cache")
    ap.add_argument("--at", type=float, default=6.0)
    ap.add_argument("--posters-only", action="store_true")
    ap.add_argument("--manifest-only", action="store_true")
    args = ap.parse_args()
    data = json.loads((CONTENT / "stories.json").read_text(encoding="utf-8"))
    scenes = [(st, sc) for st in data["stories"] for sc in st["scenes"]]

    if args.preview:
        st, sc = next((a, b) for a, b in scenes if b["id"] == args.preview)
        c = Canvas(W, H)
        p = PRESETS[sc["visual"]["preset"]](c, sc["visual"]["seed"], float(sc["durationSeconds"]))
        tl = Timeline(st, sc, float(sc["durationSeconds"]), W, H)
        CACHE.mkdir(parents=True, exist_ok=True)
        out = CACHE / f"preview-{sc['id']}-{args.at:.1f}.png"
        Image.fromarray(render_frame(p, tl, c, args.at)).save(out)
        print(out)
        return
    if args.manifest_only:
        write_manifest(data)
        return
    if not args.posters_only:
        for st, sc in scenes:
            if args.only and sc["id"] != args.only:
                continue
            encode_scene(st, sc)
    if not args.only:
        for st in data["stories"]:
            render_artwork(st)
    write_manifest(data)


if __name__ == "__main__":
    main()
