# Media attribution

All video, audio and artwork in `content/media/` is **original and made
procedurally by this repository**. It contains no stock footage, no
third-party images and no sampled audio.

## How it's made

`scripts/media/generate_media.py` builds each piece of media from code:

1. **Frames.** It draws each 1280×720 frame with numpy and Pillow, using one
   of the 11 scene presets in `scripts/media/presets.py`: observatory,
   corridor, highway, contact, static, doorway, meadow, morning, sea,
   harbour and cabin. Each scene's `visual.seed` in `content/stories.json`
   makes the result reproducible.
2. **Text overlays.** It adds a title card, narration captions and, for
   endings, an ending card. The text comes from `content/stories.json`.
3. **Audio.** It synthesizes ambient sound with numpy: drones, filtered
   noise and signal tones.
4. **Encoding.** It pipes the frames to the FFmpeg binary from the
   `imageio-ffmpeg` Python package, so no system FFmpeg is installed. The
   output is H.264 High@4.0, yuv420p, CRF 21 capped at 2.5 Mbit/s, AAC
   128 kbit/s, with `+faststart` so playback can start before the download
   finishes.
5. **Artwork.** It renders posters (600×900) and backdrops (1280×720) the
   same way.
6. **Manifest.** It writes `content/media/manifest.json` with each file's
   duration, dimensions, size and SHA-256.

```bash
.venv/Scripts/python scripts/media/generate_media.py                 # everything (~30 min)
.venv/Scripts/python scripts/media/generate_media.py --only signal-01
.venv/Scripts/python scripts/media/generate_media.py --preview signal-02 --at 9   # one PNG frame
.venv/Scripts/python scripts/media/generate_media.py --posters-only
```

## Fonts

The captions and artwork use **Inter** and **Instrument Serif**, read from
the `@expo-google-fonts` packages. Both are licensed under the
[SIL Open Font License 1.1](https://openfontlicense.org), which permits
embedding the fonts in rendered images and video.

## License of the generated media

The generated videos, posters, backdrops and audio in `content/media/` are
licensed under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/)
(CC BY 4.0), as `manifest.json` records. The code is under the MIT License
(see [`LICENSE`](../LICENSE)).

## Budget

There are 11 scenes of 16–18 s each, between 0.97 MB and 4.9 MB per file,
about 20.5 MiB in total. Every file is well under Cloudflare Pages' 25 MiB
per-file limit, and `scripts/copy-media.mjs` enforces that limit when it
exports.
