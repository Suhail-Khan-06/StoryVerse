"""Eleven original procedural scenes. Each preset is resolution independent.

Every preset exposes render(t) -> float32 (H, W, 3) frame for t in seconds.
Visual identity per scene is intentionally different (composition, motion,
palette) so that each story branch is a distinct video, not re-captioned
footage.
"""
from __future__ import annotations

import math

import numpy as np
from PIL import ImageDraw

from canvas import Canvas, LowRes, composite, dot, ease, hex_rgb, polyline, ridge, smoothstep, to255

VIOLET = hex_rgb("#A78BFA")


class Preset:
    def __init__(self, c: Canvas, seed: int, duration: float):
        self.c = c
        self.rng = np.random.default_rng(seed)
        self.d = duration
        self.setup()

    def setup(self) -> None:  # pragma: no cover - overridden
        pass

    def render(self, t: float) -> np.ndarray:  # pragma: no cover - overridden
        raise NotImplementedError


# ---------------------------------------------------------------------------
# The Signal
# ---------------------------------------------------------------------------
class Observatory(Preset):
    """Night plateau, radio dishes, expanding signal rings from one star."""

    PULSES = [1.2, 1.55, 1.9, 12.2, 12.55, 12.9]

    def setup(self):
        c, rng = self.c, self.rng
        self.sky = c.vgradient([(0, "#04050c"), (0.45, "#0d0b22"), (0.7, "#231642"), (1, "#0a0812")])
        n = 420
        self.stars = np.stack(
            [rng.random(n) * 1.1, rng.random(n) ** 1.4 * 0.7, rng.random(n), rng.random(n) * 6.28], axis=1
        )
        self.nebula = c.radial(0.66, 0.28, 0.32, hex_rgb("#3b2a7a"), 0.35) + c.radial(
            0.25, 0.4, 0.28, hex_rgb("#1d2f6b"), 0.25
        )
        prof = ridge(200, rng, 4)
        dishes = [(0.17, 0.62, 1.0), (0.46, 0.665, 0.75), (0.8, 0.64, 1.15)]
        self.dish_tops = []

        def ground(d: ImageDraw.ImageDraw, cv: Canvas):
            pts = [(i / 199 * cv.w, (0.7 + prof[i] * 0.07) * cv.h) for i in range(200)]
            d.polygon(pts + [(cv.w, cv.h), (0, cv.h)], fill=255)
            for x, y, k in dishes:
                cx, cy = cv.px(x, y)
                r = 46 * cv.s * k
                d.rectangle((cx - 4 * cv.s * k, cy, cx + 4 * cv.s * k, cy + 120 * cv.s), fill=255)
                d.polygon([(cx - 26 * cv.s * k, cy + 120 * cv.s), (cx, cy + 10 * cv.s), (cx + 26 * cv.s * k, cy + 120 * cv.s)], fill=255)
                # dish bowl tilted toward the source
                d.chord((cx - r, cy - r * 1.25, cx + r, cy + r * 0.55), 160, 340, fill=255)
                d.line((cx, cy - r * 0.3, cx + r * 0.55, cy - r * 1.05), fill=255, width=int(3 * cv.s))
                self.dish_tops.append((x + 0.55 * r / cv.w, y - 1.05 * r / cv.h))

        self.ground = c.mask(ground)
        self.dish_tops = self.dish_tops[:3]
        self.source = (0.64, 0.27)

    def render(self, t):
        c = self.c
        f = self.sky + self.nebula * (0.9 + 0.1 * math.sin(t * 0.4))
        drift = t * 0.0035

        def stars(d: ImageDraw.ImageDraw, cv: Canvas):
            for x, y, b, ph in self.stars:
                tw = 0.55 + 0.45 * math.sin(ph + t * (1.5 + b * 2))
                v = (0.25 + 0.75 * b) * tw
                sx = ((x - drift) % 1.1) * cv.w
                dot(d, sx, y * cv.h, (0.6 + b * 1.1) * cv.s, to255((0.85, 0.87, 1.0), v))

        f = f + c.crisp(stars, soften=0.35)
        sx, sy = self.source
        beat = sum(math.exp(-((t - p) ** 2) / 0.01) for p in self.PULSES)
        f = f + c.radial(sx, sy, 0.035 + 0.02 * beat, VIOLET, 0.9 + 1.6 * beat)

        def rings(d: ImageDraw.ImageDraw, cv):
            for p in self.PULSES:
                age = t - p
                if 0 < age < 5.5:
                    r = age * 0.16 * cv.h
                    a = max(0.0, 1 - age / 5.5)
                    x0, y0 = cv.px(sx, sy)
                    d.ellipse((x0 - r, y0 - r, x0 + r, y0 + r), outline=to255(VIOLET, a), width=max(1, int(3 * cv.s)))

        f = f + c.glow(rings, blur=6) * 1.6 + c.crisp(rings, soften=0.5) * 0.8
        f = composite(f, self.ground, hex_rgb("#040409"))
        blink = 1.0 if (t % 1.6) < 0.18 else 0.0
        for x, y in self.dish_tops:
            f = f + c.radial(x, y, 0.008, hex_rgb("#ff4d5e"), 1.4 * blink)
        return f


class Corridor(Preset):
    """Relay station corridor; lights switch on one by one toward a console."""

    N = 10

    def setup(self):
        c = self.c
        self.bg = c.vgradient([(0, "#060a0c"), (0.5, "#0b1519"), (1, "#05080a")])
        self.vp = (0.5, 0.47)
        self.on_times = [1.0 + i * 1.1 for i in range(self.N)]
        self.flicker = self.rng.random((self.N, 64))

    def rect(self, z: float) -> tuple[float, float, float, float]:
        """Corridor cross-section at depth z, aligned with the corner rays."""
        vx, vy = self.vp
        k = 0.9 / z
        return vx - k * vx, vy - k * vy, vx + k * (1 - vx), vy + k * (1 - vy)

    def render(self, t):
        c = self.c
        f = self.bg.copy()
        vx, vy = self.vp
        speed = 0.22
        teal = hex_rgb("#6cc6c4")
        console = ease((t - 6.5) / 6.0)
        f = f + c.radial(vx, vy + 0.02, 0.09 + 0.05 * console, hex_rgb("#ffb347"), 0.25 + 1.2 * console)

        frames = []
        for i in range(self.N):
            z = (i + 1.0 - (t * speed) % 1.0)  # depth, 1..N
            frames.append((i, z))

        def geometry(d: ImageDraw.ImageDraw, cv):
            for i, z in frames:
                left, top, right, bottom = self.rect(z)
                fog = max(0.0, 1 - z / self.N)
                col = to255(teal, 0.55 * fog)
                d.rectangle((left * cv.w, top * cv.h, right * cv.w, bottom * cv.h), outline=col, width=max(1, int(2 * cv.s / max(1, z * 0.5))))
            cx, cy = cv.px(vx, vy)
            for ex, ey in ((0, 0), (cv.w, 0), (0, cv.h), (cv.w, cv.h)):
                d.line((ex, ey, cx, cy), fill=to255(teal, 0.25), width=max(1, int(2 * cv.s)))

        f = f + c.crisp(geometry, soften=0.6)

        def lights(d: ImageDraw.ImageDraw, cv):
            cx, cy = cv.px(vx, vy)
            for i, z in frames:
                on_at = self.on_times[min(i, self.N - 1)]
                if t < on_at:
                    continue
                fl = self.flicker[i, int(t * 12) % 64]
                level = 1.0 if (t - on_at) > 0.6 or fl > 0.45 else 0.15
                left, top, right, _ = self.rect(z)
                hw = (right - left) * 0.17 * cv.w
                top = top * cv.h
                fog = max(0.0, 1 - z / self.N)
                d.rectangle((cx - hw, top + 2, cx + hw, top + 2 + 12 * cv.s / max(z * 0.5, 0.5)), fill=to255(hex_rgb("#dff6ff"), level * fog))

        g = c.glow(lights, blur=10)
        f = f + g * 2.2 + c.crisp(lights, soften=0.8) * 0.9
        # floor reflection of the lights
        f = f + np.flip(g, axis=0) * 0.35 * (c.v[..., None] > vy)
        return f


class Highway(Preset):
    """Night drive away from the ridge; the ridge behind lights up."""

    def setup(self):
        c, rng = self.c, self.rng
        self.sky = c.vgradient([(0, "#07050a"), (0.42, "#1c0b10"), (0.56, "#3a1414"), (0.58, "#0a0708"), (1, "#050405")])
        prof = ridge(240, rng, 5)
        self.horizon = 0.56

        def mountains(d, cv):
            pts = [(i / 239 * cv.w, (0.39 + prof[i] * 0.17) * cv.h) for i in range(240)]
            d.polygon(pts + [(cv.w, cv.h), (0, cv.h)], fill=255)

        self.mountains = c.mask(mountains)

        def road(d, cv):
            d.polygon([cv.px(0.47, self.horizon), cv.px(0.53, self.horizon), cv.px(1.15, 1.0), cv.px(-0.15, 1.0)], fill=255)

        self.road = c.mask(road, soften=1.0)
        self.stars = rng.random((90, 3))

    def render(self, t):
        c = self.c
        p = t / self.d
        f = self.sky.copy()
        pulse = 0.5 + 0.5 * math.sin(t * 2.2)
        glow_k = 0.3 + 1.1 * ease(p * 1.3)
        f = f + c.radial(0.22, 0.47, 0.16, hex_rgb("#ff3b3b"), glow_k * (0.6 + 0.4 * pulse))

        def stars(d, cv):
            for x, y, b in self.stars:
                dot(d, x * cv.w, y * 0.38 * cv.h, 0.9 * cv.s, to255((1, 0.9, 0.9), 0.25 + 0.5 * b))

        f = f + c.crisp(stars, soften=0.3)
        f = composite(f, self.mountains, hex_rgb("#08060a"))
        f = composite(f, self.road, hex_rgb("#121014"))
        hz = self.horizon

        def markings(d, cv):
            # perspective dashes: depth z from 1 (near) to 30 (far)
            for k in range(26):
                z0 = 1 + ((k * 1.2 - t * 6.0) % 31)
                z1 = z0 + 0.6
                for side in (0.0,):
                    y0 = hz + (1 - hz) / z0
                    y1 = hz + (1 - hz) / z1
                    w0 = 0.012 / z0 * 8
                    w1 = 0.012 / z1 * 8
                    xm = 0.5 + side
                    d.polygon([cv.px(xm - w0, y0), cv.px(xm + w0, y0), cv.px(xm + w1, y1), cv.px(xm - w1, y1)], fill=to255(hex_rgb("#f2d6a2"), min(1, 2.5 / z0)))
            # reflector posts on both sides
            for k in range(14):
                z = 1 + ((k * 2.3 - t * 6.0) % 32)
                y = hz + (1 - hz) / z
                for sgn in (-1, 1):
                    x = 0.5 + sgn * (0.62 / z) * 1.0
                    h = 0.06 / z * 6
                    d.rectangle((*cv.px(x - 0.002 * 6 / z, y - h), *cv.px(x + 0.002 * 6 / z, y)), fill=to255(hex_rgb("#ff6a4d"), min(1, 3 / z)))

        f = f + c.crisp(markings, soften=0.7)
        f = f + c.radial(0.5, 1.05, 0.38, hex_rgb("#ffe7c2"), 0.22)
        return f


class Contact(Preset):
    """Particles converge into a rotating structure, then bloom to white."""

    def setup(self):
        rng = self.rng
        n = 900
        ang = rng.random(n) * 2 * math.pi
        rad = 0.7 + rng.random(n) * 0.6
        self.start = np.stack([0.5 + np.cos(ang) * rad * 0.8, 0.5 + np.sin(ang) * rad], axis=1)
        ring = rng.integers(0, 5, n)
        self.ring_r = 0.07 + ring * 0.055
        self.ring_spd = (1 - 2 * (ring % 2)) * (0.25 + 0.12 * ring)
        self.ring_phase = rng.random(n) * 2 * math.pi
        self.bright = 0.4 + rng.random(n) * 0.6
        self.bg = self.c.vgradient([(0, "#07040f"), (0.5, "#120a26"), (1, "#05030a")])

    def render(self, t):
        c = self.c
        p = t / self.d
        conv = ease(t / 7.0)
        a = self.ring_phase + t * self.ring_spd
        tx = 0.5 + np.cos(a) * self.ring_r / c.aspect * 1.0
        ty = 0.47 + np.sin(a) * self.ring_r
        x = self.start[:, 0] * (1 - conv) + tx * conv
        y = self.start[:, 1] * (1 - conv) + ty * conv
        f = self.bg + c.radial(0.5, 0.47, 0.12 + 0.1 * conv, VIOLET, 0.3 + 1.3 * conv)

        def particles(d, cv):
            for xi, yi, b in zip(x, y, self.bright):
                dot(d, xi * cv.w, yi * cv.h, 1.3 * cv.s, to255((0.85, 0.8, 1.0), b))

        f = f + c.glow(particles, blur=5) * 2.0 + c.crisp(particles, soften=0.4)

        def lines(d, cv):
            for k in range(6):
                r = (0.07 + k * 0.055) * cv.h
                rot = t * (0.2 + k * 0.07) * (1 if k % 2 else -1)
                pts = []
                sides = 6 + k
                for j in range(sides + 1):
                    th = rot + j / sides * 2 * math.pi
                    pts.append((cv.w * 0.5 + math.cos(th) * r, cv.h * 0.47 + math.sin(th) * r))
                polyline(d, pts, to255(VIOLET, 0.6 * conv), 1.5 * cv.s)

        f = f + c.crisp(lines, soften=0.5)
        bloom = ease((t - (self.d - 4.0)) / 2.5)
        f = f + bloom * 1.4 * (c.radial(0.5, 0.47, 0.9, (1, 0.96, 1), 1.0))
        return f


class Static(Preset):
    """Broadcast static collapsing into a red flatline, then black."""

    def setup(self):
        c = self.c
        self.scan = (0.82 + 0.18 * (np.arange(c.h) % 3 != 0)).astype(np.float32)[:, None, None]
        self.noise_seed = self.rng.integers(0, 2**31)

    def render(self, t):
        c = self.c
        rng = np.random.default_rng(self.noise_seed + int(t * 24))
        level = 0.75 * (1 - ease(t / 9.5)) + 0.05
        hh, hw = c.h // 3, c.w // 3
        n = rng.random((hh, hw)).astype(np.float32)
        n = np.repeat(np.repeat(n, 3, axis=0), 3, axis=1)[: c.h, : c.w]
        if n.shape != (c.h, c.w):
            n = np.pad(n, ((0, c.h - n.shape[0]), (0, c.w - n.shape[1])), mode="edge")
        f = np.repeat(n[..., None], 3, axis=2) * level * np.array([0.8, 0.82, 0.9], np.float32)
        # glitch bands
        if rng.random() < 0.35 * level / 0.8:
            y0 = int(rng.random() * c.h * 0.9)
            band = slice(y0, y0 + int(c.h * 0.06))
            f[band] = np.roll(f[band], int((rng.random() - 0.5) * c.w * 0.2), axis=1)
        amp = 0.12 * (1 - ease(t / 10)) + 0.002
        red = hex_rgb("#ff4d5e")

        def wave(d, cv):
            pts = []
            for i in range(161):
                x = i / 160
                y = 0.5 + amp * math.sin(x * 38 + t * 9) * math.sin(x * 7 - t * 2) * (0.6 + 0.4 * rng.random())
                pts.append(cv.px(x, y))
            polyline(d, pts, to255(red, 1.0), 2.5 * cv.s)

        f = f + c.glow(wave, blur=8) * 1.4 + c.crisp(wave, soften=0.5)
        f = f * self.scan
        f = f * (1 - ease((t - (self.d - 3.0)) / 2.5))
        return f


# ---------------------------------------------------------------------------
# Beyond the Door
# ---------------------------------------------------------------------------
class Doorway(Preset):
    """A door in a hallway wall, warm light leaking underneath; slow push-in."""

    def setup(self):
        c, rng = self.c, self.rng
        self.wall = c.vgradient([(0, "#0c0907"), (0.55, "#1c1510"), (0.78, "#140f0c"), (0.781, "#0a0807"), (1, "#060504")])
        tex = rng.random((c.h // 8 + 1, c.w // 8 + 1)).astype(np.float32)
        tex = np.repeat(np.repeat(tex, 8, 0), 8, 1)[: c.h, : c.w]
        self.texture = (0.94 + 0.06 * tex)[..., None]
        self.motes = rng.random((140, 4))

    def render(self, t):
        c = self.c
        p = t / self.d
        z = 1 + 0.1 * ease(p)
        warm = hex_rgb("#ffb35c")
        inten = 0.55 + 0.45 * ease((t - 2) / 10) + 0.1 * math.sin(t * 3.1) * math.sin(t * 1.3)
        cx, floor = 0.5, 0.78
        dw, dh = 0.105 * z, 0.5 * z
        x0, x1 = cx - dw, cx + dw
        y1 = floor + (z - 1) * 0.05
        y0 = y1 - dh
        f = self.wall * self.texture
        f = f + c.radial(cx, y1 + 0.03, 0.14 * z, warm, 0.55 * inten)

        def door(d, cv):
            d.rectangle((*cv.px(x0, y0), *cv.px(x1, y1)), fill=255)

        dm = c.mask(door, soften=0.8)
        f = composite(f, dm, hex_rgb("#0d0a08"))

        def panels(d, cv):
            col = to255(hex_rgb("#2a2018"), 1)
            m = 0.018 * z
            mid = y0 + dh * 0.45
            d.rectangle((*cv.px(x0 + m, y0 + m * 1.6), *cv.px(x1 - m, mid - m * 0.6)), outline=col, width=max(1, int(2 * cv.s)))
            d.rectangle((*cv.px(x0 + m, mid + m * 0.6), *cv.px(x1 - m, y1 - m * 1.6)), outline=col, width=max(1, int(2 * cv.s)))
            dot(d, *cv.px(x1 - m * 1.8, y0 + dh * 0.52), 5 * cv.s * z, to255(hex_rgb("#6b5236"), 1))

        f = f + c.crisp(panels, soften=0.5) * 0.9

        def leak(d, cv):
            d.rectangle((*cv.px(x0, y1 - 0.004), *cv.px(x1, y1 + 0.003)), fill=to255(warm, inten))
            d.rectangle((*cv.px(x1, y0), *cv.px(x1 + 0.0025, y1)), fill=to255(warm, inten * 0.45))
            d.rectangle((*cv.px(x0 - 0.0025, y0), *cv.px(x0, y1)), fill=to255(warm, inten * 0.3))

        f = f + c.glow(leak, blur=14) * 2.4 + c.crisp(leak, soften=0.6)

        def motes(d, cv):
            for mx, my, sp, b in self.motes:
                yy = (my - t * 0.01 * (0.4 + sp)) % 1.0
                xx = cx + (mx - 0.5) * 0.5 + 0.01 * math.sin(t * (0.5 + sp) + b * 6)
                yy = y1 - yy * 0.45
                near = math.exp(-(((xx - cx) * 3.2) ** 2)) * math.exp(-(((y1 - yy) * 5) ** 2))
                dot(d, xx * cv.w, yy * cv.h, (0.8 + b) * cv.s, to255(warm, near * (0.4 + 0.6 * b) * inten))

        f = f + c.crisp(motes, soften=0.5) * 1.5
        return f


class Meadow(Preset):
    """A field at golden hour beyond the door; lanterns rise."""

    def setup(self):
        c, rng = self.c, self.rng
        self.sky = c.vgradient([(0, "#2a1838"), (0.35, "#7a3a52"), (0.58, "#e07a5f"), (0.7, "#f6c177"), (1, "#f6c177")])
        self.layers = []
        for k, (base, height, col) in enumerate([(0.62, 0.06, "#8a4a52"), (0.68, 0.08, "#4a2638"), (0.76, 0.1, "#1d1220")]):
            prof = ridge(220, rng, 3)
            self.layers.append((base, height, hex_rgb(col), prof, 0.004 * (k + 1)))
        self.lanterns = rng.random((80, 4))

    def render(self, t):
        c = self.c
        f = self.sky + c.radial(0.6, 0.64, 0.2, hex_rgb("#fff1c9"), 0.9) + c.radial(0.6, 0.64, 0.05, (1, 1, 0.95), 1.2)
        for base, height, col, prof, spd in self.layers:
            shift = t * spd

            def hill(d, cv, prof=prof, base=base, height=height, shift=shift):
                pts = []
                for i in range(220):
                    x = i / 219
                    j = int(((x + shift) % 1.0) * 219)
                    pts.append((x * cv.w, (base + (1 - prof[j]) * height) * cv.h))
                d.polygon(pts + [(cv.w, cv.h), (0, cv.h)], fill=255)

            f = composite(f, c.mask(hill, soften=0.8), col)
        lantern = hex_rgb("#ffcf7a")

        def lanterns(d, cv):
            for lx, ly, depth, ph in self.lanterns:
                rise = (ly + t * (0.012 + 0.02 * depth)) % 1.1
                y = 1.0 - rise
                x = lx + 0.012 * math.sin(t * 0.8 + ph * 6)
                size = (1.5 + depth * 4) * cv.s
                dot(d, x * cv.w, y * cv.h, size, to255(lantern, 0.5 + 0.5 * depth))

        f = f + c.glow(lanterns, blur=8) * 1.8 + c.crisp(lanterns, soften=0.6)
        return f


class Morning(Preset):
    """Quiet morning: window-blind light sweeping across a pale wall."""

    def setup(self):
        c = self.c
        self.wall = c.vgradient([(0, "#4e5d70"), (0.6, "#6d7d90"), (1, "#566476")])
        self.motes = self.rng.random((90, 3))

    def render(self, t):
        c = self.c
        p = t / self.d
        shift = 0.18 + 0.12 * p
        ang = math.radians(28)
        proj = c.u * math.cos(ang) * c.aspect + c.v * math.sin(ang)
        stripes = smoothstep(-0.2, 0.8, np.sin(proj * 46 + 1.3))
        win = (smoothstep(shift - 0.02, shift + 0.02, c.u - c.v * 0.35) * (1 - smoothstep(shift + 0.42, shift + 0.46, c.u - c.v * 0.35))
               * smoothstep(0.08, 0.12, c.v) * (1 - smoothstep(0.86, 0.9, c.v)))
        light = (stripes * win)[..., None] * np.array(hex_rgb("#fff4dc"), np.float32) * (0.3 + 0.2 * ease(p * 2))
        f = self.wall * (0.78 + 0.22 * ease(p * 1.5)) + light
        # cross shadow of the window frame
        frame_x = shift + 0.21
        bar = np.exp(-(((c.u - c.v * 0.35) - frame_x) * 140) ** 2)
        f = f * (1 - 0.25 * bar[..., None] * win[..., None])

        def motes(d, cv):
            for mx, my, b in self.motes:
                x = (mx + t * 0.004) % 1
                y = (my + 0.01 * math.sin(t * 0.7 + b * 9)) % 1
                dot(d, x * cv.w, y * cv.h, (0.7 + b) * cv.s, to255((1, 1, 1), 0.35 * b))

        f = f + c.crisp(motes, soften=0.6)
        return f


# ---------------------------------------------------------------------------
# The Last Ferry
# ---------------------------------------------------------------------------
class Sea(Preset):
    """Black sea at night, moonlight, a ferry whose lights begin to fail."""

    def setup(self):
        c, rng = self.c, self.rng
        self.hz = 0.52
        self.bg = c.vgradient([(0, "#02040a"), (0.5, "#0b1630"), (0.52, "#050b18"), (1, "#020409")])
        self.moon = c.radial(0.74, 0.2, 0.025, (0.95, 0.96, 1.0), 2.0) + c.radial(0.74, 0.2, 0.18, hex_rgb("#5a77b8"), 0.35)
        self.glints = rng.random((260, 3))
        self.light_fail = rng.random((12, 3))

    def render(self, t):
        c = self.c
        hz = self.hz
        f = self.bg + self.moon

        def waves(d, cv):
            for j in range(34):
                q = (j + 1) / 34
                y = hz + q * q * (1 - hz)
                pts = []
                for i in range(97):
                    x = i / 96
                    yy = y + 0.004 * q * math.sin(x * 40 / (q + 0.2) + t * (1 + q) + j)
                    pts.append(cv.px(x, yy))
                polyline(d, pts, to255(hex_rgb("#2b4a7a"), 0.25 + 0.4 * q), 1.2 * cv.s)

        f = f + c.crisp(waves, soften=0.6)

        def glints(d, cv):
            for gx, gy, ph in self.glints:
                y = hz + gy ** 1.6 * (1 - hz)
                x = 0.74 + (gx - 0.5) * (0.04 + 0.25 * (y - hz))
                if math.sin(t * 6 + ph * 40) > 0.3:
                    w = (3 + 18 * (y - hz)) * cv.s
                    d.line((x * cv.w - w, y * cv.h, x * cv.w + w, y * cv.h), fill=to255((0.85, 0.9, 1.0), 0.8), width=max(1, int(1.5 * cv.s)))

        f = f + c.crisp(glints, soften=0.5)
        fx = 0.42 - t * 0.006

        def ferry(d, cv):
            base = hz + 0.01
            pts = [(fx - 0.11, base - 0.03), (fx + 0.13, base - 0.03), (fx + 0.1, base + 0.012), (fx - 0.09, base + 0.012)]
            d.polygon([cv.px(*p) for p in pts], fill=255)
            d.rectangle((*cv.px(fx - 0.06, base - 0.062), *cv.px(fx + 0.07, base - 0.03)), fill=255)
            d.rectangle((*cv.px(fx - 0.02, base - 0.09), *cv.px(fx + 0.02, base - 0.062)), fill=255)

        f = composite(f, c.mask(ferry, soften=0.7), hex_rgb("#03050a"))
        fail = ease((t - 6) / 8)

        def windows(d, cv):
            base = hz + 0.01
            for k, (a, b, ph) in enumerate(self.light_fail):
                on = 1.0
                if a < fail:
                    on = 0.15 if math.sin(t * 25 * (b + 0.3) + ph * 10) > -0.2 else 0.9
                    if a < fail - 0.3:
                        on = 0.0
                x = fx - 0.05 + k * 0.0105
                d.rectangle((*cv.px(x, base - 0.052), *cv.px(x + 0.005, base - 0.042)), fill=to255(hex_rgb("#ffd08a"), on))

        g = windows
        f = f + c.glow(g, blur=4, scale=2) * 1.6 + c.crisp(g, soften=0.4)
        return f


class Harbour(Preset):
    """Harbour lights approach as bokeh, reflections shimmer on the water."""

    def setup(self):
        c, rng = self.c, self.rng
        self.bg = c.vgradient([(0, "#03050b"), (0.55, "#0a1222"), (0.6, "#04070d"), (1, "#020306")])
        n = 70
        palette = [hex_rgb(h) for h in ("#ffc46b", "#ffe2b0", "#9fc6ff", "#ff6b5e", "#ffd28a")]
        self.lights = [(rng.random(), 0.48 + rng.random() * 0.1, palette[rng.integers(0, 5)], rng.random(), rng.random()) for _ in range(n)]

    def render(self, t):
        c = self.c
        p = t / self.d
        approach = 1 + 1.6 * ease(p)
        f = self.bg * (0.8 + 0.4 * ease(p))

        def bokeh(d, cv):
            for x, y, col, sz, ph in self.lights:
                xx = 0.5 + (x - 0.5) * approach
                r = (4 + sz * 10) * approach * cv.s
                a = 0.4 + 0.3 * math.sin(t * 1.2 + ph * 6)
                dot(d, xx * cv.w, y * cv.h, r, to255(col, a))

        f = f + c.glow(bokeh, blur=3, scale=2) * 1.3

        def reflections(d, cv):
            for x, y, col, sz, ph in self.lights:
                xx = 0.5 + (x - 0.5) * approach
                for k in range(7):
                    ry = 0.62 + k * 0.05 + 0.01 * math.sin(t * 2 + ph * 10 + k)
                    wob = 0.006 * math.sin(t * 3 + k + ph * 5)
                    w = (2 + sz * 5) * approach * cv.s
                    d.line(((xx + wob) * cv.w - w, ry * cv.h, (xx + wob) * cv.w + w, ry * cv.h), fill=to255(col, 0.5 * (1 - k / 7)), width=max(1, int(2 * cv.s)))

        f = f + c.glow(reflections, blur=3) * 1.4

        def dock(d, cv):
            d.rectangle((*cv.px(0, 0.585), *cv.px(1, 0.61)), fill=255)
            for k in range(9):
                x = (k / 8)
                d.rectangle((*cv.px(x - 0.003, 0.5), *cv.px(x + 0.003, 0.61)), fill=255)

        f = composite(f, c.mask(dock, soften=0.8) * (1 - 0.6 * ease(p)), hex_rgb("#020306"))
        return f


class Cabin(Preset):
    """A swinging lamp in an empty cabin; rain against the porthole."""

    def setup(self):
        c, rng = self.c, self.rng
        self.bg = c.vgradient([(0, "#05090a"), (0.6, "#0b1515"), (1, "#060a0a")])
        self.rain = rng.random((120, 3))
        self.port = (0.76, 0.36, 0.11)

        def port_mask(d, cv):
            px, py, r = self.port
            cx, cy = cv.px(px, py)
            rr = r * cv.h
            d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=255)

        self.port_mask = c.mask(port_mask, soften=1.0)

        def bunk(d, cv):
            d.rectangle((*cv.px(0.0, 0.72), *cv.px(0.38, 0.8)), fill=255)
            d.rectangle((*cv.px(0.0, 0.8), *cv.px(0.36, 1.0)), fill=255)
            d.rectangle((*cv.px(0.0, 0.0), *cv.px(1.0, 0.035)), fill=255)

        self.bunk = c.mask(bunk, soften=0.8)

    def render(self, t):
        c = self.c
        swing = 0.42 * math.sin(2 * math.pi * t / 3.4) * (0.6 + 0.4 * math.exp(-t / 9))
        pivot = (0.42, 0.035)
        L = 0.3
        lx = pivot[0] + math.sin(swing) * L / c.aspect
        ly = pivot[1] + math.cos(swing) * L
        lamp = hex_rgb("#f2e3b3")
        f = self.bg.copy()
        lightning = 1.0 if any(abs(t - s) < 0.08 for s in (5.3, 5.5, 11.8)) else 0.0
        px, py, r = self.port
        f = f + self.port_mask * (np.array(hex_rgb("#1d3140"), np.float32) * (1 + 3 * lightning))

        def rain(d, cv):
            for rx, ry, sp in self.rain:
                x = px + (rx - 0.5) * 2 * r / c.aspect * 1.0
                y = py - r + ((ry + t * (0.6 + sp)) % 1.0) * 2 * r
                d.line((x * cv.w, y * cv.h, (x - 0.006) * cv.w, (y + 0.03) * cv.h), fill=to255((0.7, 0.8, 0.9), 0.6), width=max(1, int(1.2 * cv.s)))

        f = f + c.crisp(rain, soften=0.5) * self.port_mask

        def ring(d, cv):
            cx, cy = cv.px(px, py)
            rr = r * cv.h
            d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), outline=to255(hex_rgb("#3d4b4f"), 1), width=max(1, int(9 * cv.s)))

        f = f + c.crisp(ring, soften=0.6)
        # light cone from the lamp
        dx = (c.u - lx) * c.aspect
        dy = c.v - ly
        dirx, diry = math.sin(swing), math.cos(swing)
        along = dx * dirx + dy * diry
        across = np.abs(dx * diry - dy * dirx)
        cone = np.exp(-((across / (0.08 + np.abs(along) * 0.55)) ** 2) * 2) * np.exp(-np.abs(along) * 1.2) * smoothstep(-0.02, 0.08, along)
        f = f + cone[..., None] * np.array(lamp, np.float32) * 0.6
        f = f + c.radial(lx, ly, 0.03, lamp, 1.6)
        f = composite(f, self.bunk, hex_rgb("#040707"))

        def cord(d, cv):
            d.line((*cv.px(*pivot), *cv.px(lx, ly)), fill=to255(hex_rgb("#2d3436"), 1), width=max(1, int(2 * cv.s)))

        f = f + c.crisp(cord, soften=0.5)
        return f


PRESETS: dict[str, type[Preset]] = {
    "observatory": Observatory,
    "corridor": Corridor,
    "highway": Highway,
    "contact": Contact,
    "static": Static,
    "doorway": Doorway,
    "meadow": Meadow,
    "morning": Morning,
    "sea": Sea,
    "harbour": Harbour,
    "cabin": Cabin,
}
