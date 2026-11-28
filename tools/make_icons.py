import math
import os
import struct
import zlib

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'icons')

TOP = (0x18, 0x24, 0x3B)
BOTTOM = (0x0B, 0x0D, 0x12)
PLATE = (0x4A, 0x6F, 0xA5)
GLYPH = (0xD4, 0xE4, 0xF7)
SS = 3


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def rounded_rect(x, y, left, top, right, bottom, radius):
    if left + radius <= x <= right - radius and top <= y <= bottom:
        return True
    if left <= x <= right and top + radius <= y <= bottom - radius:
        return True
    for cx, cy in (
        (left + radius, top + radius),
        (right - radius, top + radius),
        (left + radius, bottom - radius),
        (right - radius, bottom - radius),
    ):
        if (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2:
            return True
    return False


def segment_distance(x, y, ax, ay, bx, by):
    dx = bx - ax
    dy = by - ay
    length_squared = dx * dx + dy * dy
    if length_squared == 0:
        return math.hypot(x - ax, y - ay)
    t = ((x - ax) * dx + (y - ay) * dy) / length_squared
    t = max(0.0, min(1.0, t))
    return math.hypot(x - (ax + t * dx), y - (ay + t * dy))


def glyph_inside(x, y, size):
    width = size * 0.052

    # A bold T.
    if segment_distance(x, y, size * 0.255, size * 0.345, size * 0.455, size * 0.345) <= width:
        return True
    if segment_distance(x, y, size * 0.355, size * 0.345, size * 0.355, size * 0.665) <= width:
        return True

    # A bold Y.
    if segment_distance(x, y, size * 0.545, size * 0.345, size * 0.645, size * 0.495) <= width:
        return True
    if segment_distance(x, y, size * 0.745, size * 0.345, size * 0.645, size * 0.495) <= width:
        return True
    if segment_distance(x, y, size * 0.645, size * 0.495, size * 0.645, size * 0.665) <= width:
        return True

    # Three split bars under the wordmark, widening left to right.
    if segment_distance(x, y, size * 0.255, size * 0.745, size * 0.745, size * 0.745) <= size * 0.022:
        return True
    if segment_distance(x, y, size * 0.255, size * 0.795, size * 0.585, size * 0.795) <= size * 0.022:
        return True

    return False


def sample(u, v, size, maskable):
    background = lerp(TOP, BOTTOM, v / size)

    if maskable:
        left = size * 0.22
        right = size * 0.78
        top = size * 0.22
        bottom = size * 0.78
        radius = size * 0.11
    else:
        left = size * 0.135
        right = size * 0.865
        top = size * 0.135
        bottom = size * 0.865
        radius = size * 0.18

    if rounded_rect(u, v, left, top, right, bottom, radius):
        if glyph_inside(u, v, size):
            return GLYPH
        return PLATE

    return background


def render(size, maskable):
    rows = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r = g = b = 0
            for sy in range(SS):
                for sx in range(SS):
                    px = x + (sx + 0.5) / SS
                    py = y + (sy + 0.5) / SS
                    pr, pg, pb = sample(px, py, size, maskable)
                    r += pr
                    g += pg
                    b += pb
            count = SS * SS
            row += bytes((r // count, g // count, b // count))
        rows.append(bytes(row))
    return rows


def chunk(tag, data):
    return (
        struct.pack('>I', len(data))
        + tag
        + data
        + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
    )


def write_png(path, size, rows):
    raw = b''.join(b'\x00' + row for row in rows)
    header = struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)
    png = (
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', header)
        + chunk(b'IDAT', zlib.compress(raw, 9))
        + chunk(b'IEND', b'')
    )
    with open(path, 'wb') as handle:
        handle.write(png)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    targets = [(180, 'icon-180.png', False), (192, 'icon-192.png', False),
               (512, 'icon-512.png', False), (512, 'icon-512-maskable.png', True)]
    for size, name, maskable in targets:
        path = os.path.join(OUT_DIR, name)
        write_png(path, size, render(size, maskable))
        print('wrote', path)


if __name__ == '__main__':
    main()
