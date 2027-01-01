"""Bake the hologram's coastline mask: public/vibes/land.png (white land, black sea).
  python3 tools/vibes/bake_land.py <earth_specular_2048.jpg>

Source: three.js's examples/textures/planets/earth_specular_2048.jpg (MIT repository),
an equirectangular map whose oceans are bright. Crops to the latitudes in
src/home/vibes-geo.js. Needs numpy, and macOS `sips` to decode the JPEG.
"""
import os
import struct
import subprocess
import sys
import tempfile
import zlib

import numpy as np

WIDTH, NORTH, SOUTH = 720, 84, -58  # keep in step with src/home/vibes-geo.js

with tempfile.TemporaryDirectory() as tmp:
    bmp = os.path.join(tmp, "earth.bmp")
    subprocess.run(["sips", "-s", "format", "bmp", sys.argv[1], "--out", bmp], check=True, capture_output=True)
    data = open(bmp, "rb").read()
offset, w, h, bits = struct.unpack_from("<I", data, 10)[0], *struct.unpack_from("<ii", data, 18), struct.unpack_from("<H", data, 28)[0]
stride = (w * bits // 8 + 3) // 4 * 4
rows = np.frombuffer(data, np.uint8, stride * abs(h), offset).reshape(abs(h), stride)[:, : w * bits // 8].reshape(abs(h), w, bits // 8)
sea = (rows[::-1] if h > 0 else rows)[:, :, 0].astype(float)
land = (sea < 110).astype(float)

# Blur a little, then shrink: the shader draws the coast where this crosses one half,
# so it needs a slope there, not a step.
kernel = np.array([1, 4, 6, 4, 1]) / 16
for axis in (0, 1):
    land = sum(k * np.roll(land, i - 2, axis) for i, k in enumerate(kernel))
land = land[int((90 - NORTH) / 180 * abs(h)) : int((90 - SOUTH) / 180 * abs(h))]
height = round(WIDTH * (NORTH - SOUTH) / 360)
cols, lines = (np.arange(WIDTH + 1) * w // WIDTH), (np.arange(height + 1) * land.shape[0] // height)
small = np.add.reduceat(np.add.reduceat(land, lines[:-1], 0), cols[:-1], 1) / np.outer(np.diff(lines), np.diff(cols))
grey = (np.round(small * 15) * 17).astype(np.uint8)  # 16 levels compress far better

raw = b"".join(b"\0" + row.tobytes() for row in grey)
chunk = lambda kind, body: struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))
out = os.path.join(os.path.dirname(__file__), "../../public/vibes/land.png")
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, "wb") as f:
    f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", WIDTH, height, 8, 0, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))
# Known places, so a flipped or shifted map cannot pass.
at = lambda lat, lon: grey[int((NORTH - lat) / (NORTH - SOUTH) * height), int((lon + 180) / 360 * WIDTH)] > 127
assert all(at(*p) for p in [(39, -98), (-10, -55), (20, 10), (55, 90), (-25, 134), (47, 2)]), "land is missing"
assert not any(at(*p) for p in [(0, -30), (0, -140), (-30, 80), (30, -45)]), "sea reads as land"
print(f"wrote public/vibes/land.png {WIDTH}x{height}, {os.path.getsize(out)} bytes, {(grey > 127).mean():.0%} land")
