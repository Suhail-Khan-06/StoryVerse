"""Small drawing toolkit for procedural, resolution-independent frames.

Frames are float32 numpy arrays shaped (H, W, 3) holding linear-ish RGB in
[0, 1+]. Crisp shapes are drawn with Pillow; glows are drawn at reduced
resolution, blurred and upscaled, which is much cheaper than full-res blur.
"""
from __future__ import annotations

import math
from typing import Callable, Iterable

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RGB = tuple[float, float, float]


def hex_rgb(value: str) -> RGB:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) / 255 for i in (0, 2, 4))  # type: ignore[return-value]


def to255(color: RGB, k: float = 1.0) -> tuple[int, int, int]:
    return tuple(int(max(0, min(255, round(c * k * 255)))) for c in color)  # type: ignore[return-value]


def smoothstep(e0: float, e1: float, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def ease(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


class Canvas:
    """Holds per-resolution precomputed grids shared by all presets."""

    def __init__(self, width: int, height: int):
        self.w = width
        self.h = height
        self.s = height / 720.0  # stroke scale relative to the 720p reference
        ys, xs = np.mgrid[0:height, 0:width].astype(np.float32)
        self.u = xs / width  # 0..1 horizontally
        self.v = ys / height  # 0..1 vertically
        self.aspect = width / height
        # vignette is applied once in post
        dx = (self.u - 0.5) * self.aspect
        dy = self.v - 0.5
        d = np.sqrt(dx * dx + dy * dy)
        self.vignette = (1.0 - 0.55 * smoothstep(0.35, 1.05, d))[..., None].astype(np.float32)

    # ---- coordinates -------------------------------------------------
    def px(self, x: float, y: float) -> tuple[float, float]:
        return x * self.w, y * self.h

    # ---- fills ---------------------------------------------------------
    def vgradient(self, stops: list[tuple[float, str]]) -> np.ndarray:
        """Vertical multi-stop gradient. stops = [(position 0..1, '#hex')]."""
        positions = np.array([p for p, _ in stops], dtype=np.float32)
        colors = np.array([hex_rgb(c) for _, c in stops], dtype=np.float32)
        col = np.stack(
            [np.interp(self.v[:, 0], positions, colors[:, i]) for i in range(3)], axis=-1
        )
        return np.repeat(col[:, None, :], self.w, axis=1).astype(np.float32)

    def radial(self, cx: float, cy: float, radius: float, color: RGB, k: float = 1.0) -> np.ndarray:
        """Gaussian-like radial glow (radius as fraction of height)."""
        dx = (self.u - cx) * self.aspect
        dy = self.v - cy
        falloff = np.exp(-(dx * dx + dy * dy) / (radius * radius))
        return falloff[..., None] * (np.array(color, dtype=np.float32) * k)

    # ---- layers ------------------------------------------------------------
    def crisp(self, draw_fn: Callable[[ImageDraw.ImageDraw, "Canvas"], None], soften: float = 0.6) -> np.ndarray:
        img = Image.new("RGB", (self.w, self.h))
        draw_fn(ImageDraw.Draw(img), self)
        if soften > 0:
            img = img.filter(ImageFilter.GaussianBlur(soften * self.s))
        return np.asarray(img, dtype=np.float32) / 255.0

    def mask(self, draw_fn: Callable[[ImageDraw.ImageDraw, "Canvas"], None], soften: float = 0.6) -> np.ndarray:
        img = Image.new("L", (self.w, self.h))
        draw_fn(ImageDraw.Draw(img), self)
        if soften > 0:
            img = img.filter(ImageFilter.GaussianBlur(soften * self.s))
        return (np.asarray(img, dtype=np.float32) / 255.0)[..., None]

    def glow(self, draw_fn: Callable[[ImageDraw.ImageDraw, "LowRes"], None], blur: float, scale: int = 4) -> np.ndarray:
        lw, lh = max(1, self.w // scale), max(1, self.h // scale)
        img = Image.new("RGB", (lw, lh))
        draw_fn(ImageDraw.Draw(img), LowRes(lw, lh, self.s / scale))
        img = img.filter(ImageFilter.GaussianBlur(blur * self.s / scale))
        img = img.resize((self.w, self.h), Image.BILINEAR)
        return np.asarray(img, dtype=np.float32) / 255.0


class LowRes:
    """Coordinate helper passed to glow draw functions."""

    def __init__(self, w: int, h: int, s: float):
        self.w, self.h, self.s = w, h, s

    def px(self, x: float, y: float) -> tuple[float, float]:
        return x * self.w, y * self.h


def composite(frame: np.ndarray, mask: np.ndarray, color: RGB) -> np.ndarray:
    return frame * (1.0 - mask) + mask * np.array(color, dtype=np.float32)


def dot(draw: ImageDraw.ImageDraw, x: float, y: float, r: float, fill) -> None:
    draw.ellipse((x - r, y - r, x + r, y + r), fill=fill)


def polyline(draw: ImageDraw.ImageDraw, points: Iterable[tuple[float, float]], fill, width: int) -> None:
    draw.line(list(points), fill=fill, width=max(1, int(round(width))), joint="curve")


def ridge(n: int, rng: np.random.Generator, octaves: int = 4, base: float = 0.0) -> np.ndarray:
    """Smooth 1D height profile in [0, 1] built from random sine octaves."""
    x = np.linspace(0, 1, n)
    y = np.full(n, base, dtype=np.float64)
    amp = 1.0
    for o in range(octaves):
        freq = (o + 1) * 1.7 + rng.random() * 1.3
        y += amp * np.sin(2 * math.pi * (x * freq + rng.random()))
        amp *= 0.5
    y = (y - y.min()) / (y.max() - y.min() + 1e-9)
    return y
