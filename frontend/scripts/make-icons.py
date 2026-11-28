"""Draw the PNG app icons with the standard library only (no Pillow needed).

Run:  python scripts/make-icons.py
"""
import struct
import zlib
from pathlib import Path

TEAL, IVORY, GOLD = (15, 95, 92), (250, 246, 240), (244, 183, 64)


def pixel(x: float, y: float) -> tuple[int, int, int]:
    """Colour at a point in a 0..1 square: an ivory ring with a gold centre on teal."""
    distance = ((x - 0.5) ** 2 + (y - 0.5) ** 2) ** 0.5
    if distance < 0.075:
        return GOLD
    if 0.21 < distance < 0.29:
        return IVORY
    return TEAL


def png(size: int) -> bytes:
    rows = b"".join(
        b"\x00" + bytes(c for x in range(size) for c in pixel((x + 0.5) / size, (y + 0.5) / size))
        for y in range(size)
    )

    def chunk(kind: bytes, data: bytes) -> bytes:
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")


out = Path(__file__).resolve().parent.parent / "public" / "icons"
for size in (192, 512):
    (out / f"icon-{size}.png").write_bytes(png(size))
    print(f"wrote icon-{size}.png")
