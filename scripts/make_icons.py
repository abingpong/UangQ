"""Render the UangQ app icon (white Q mark on the indigo gradient) at every size the web app needs."""
import math
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageChops

root = Path(sys.argv[1])
font_path = root / 'node_modules/@expo-google-fonts/plus-jakarta-sans/800ExtraBold/PlusJakartaSans_800ExtraBold.ttf'
STOPS = [(0.0, (0x4F, 0x46, 0xE5)), (0.5, (0x6D, 0x4A, 0xEB)), (1.0, (0x8B, 0x5C, 0xF6))]
N = 2048  # supersampled canvas


def lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def gradient(n):
    img = Image.new('RGB', (n, n))
    px = img.load()
    row = []
    for k in range(2 * n - 1):
        t = k / (2 * n - 2)
        for (t0, c0), (t1, c1) in zip(STOPS, STOPS[1:]):
            if t <= t1:
                row.append(lerp(c0, c1, (t - t0) / (t1 - t0)))
                break
    for y in range(n):
        for x in range(n):
            px[x, y] = row[x + y]
    return img


def mark_alpha(n, mark_size, center, legend=True):
    """Alpha mask of the white mark. Grid is 100x100 (components/Logo.tsx); exact bbox center is (48.5, 48.5)."""
    s = mark_size / 100
    ox, oy = center[0] - 48.5 * s, center[1] - 48.5 * s
    P = lambda x, y: (ox + x * s, oy + y * s)
    m = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(m)

    def circle(cx, cy, r, fill=None, width=0, outline=None):
        x, y = P(cx, cy)
        d.ellipse([x - r * s, y - r * s, x + r * s, y + r * s], fill=fill, outline=outline, width=round(width * s) if width else 0)

    circle(44, 44, 31 + 7, fill=255)
    circle(44, 44, 31 - 7, fill=0)
    for i in range(40):  # dotted inner ring
        a = i / 40 * 2 * math.tau / 2
        circle(44 + 20.5 * math.cos(a), 44 + 20.5 * math.sin(a), 0.9, fill=255)
    circle(74, 74, 22, fill=0)  # gap between ring and coin
    circle(74, 74, 17, fill=255)
    circle(74, 74, 13.2, outline=int(255 * 0.3), width=1.1)
    if legend:
        font = ImageFont.truetype(str(font_path), round(12.5 * s * 1.05))
        x, y = P(74, 74)
        d.text((x, y + 0.4 * s), 'Rp', font=font, fill=0, anchor='mm')
    else:
        circle(74, 74, 4.2, fill=0)
    return m


def render(size, mark_ratio, out, corner=0.0):
    bg = gradient(N // 4).resize((N, N), Image.BICUBIC)
    alpha = mark_alpha(N, N * mark_ratio, (N / 2, N / 2), legend=True)
    white = Image.new('RGB', (N, N), (255, 255, 255))
    img = Image.composite(white, bg, alpha).convert('RGBA')
    if corner:
        mask = Image.new('L', (N, N), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, N - 1, N - 1], radius=N * corner, fill=255)
        img.putalpha(mask)
    img.resize((size, size), Image.LANCZOS).save(out, optimize=True)
    print('wrote', out)


def render_adaptive_bg(size, out):
    bg = gradient(N // 4).resize((size, size), Image.LANCZOS)
    bg.save(out, optimize=True)
    print('wrote', out)


def render_adaptive_fg(size, mark_ratio, out, legend=True):
    alpha = mark_alpha(N, N * mark_ratio, (N / 2, N / 2), legend=legend)
    img = Image.new('RGBA', (N, N), (255, 255, 255, 0))
    img.putalpha(alpha)
    img.resize((size, size), Image.LANCZOS).save(out, optimize=True)
    print('wrote', out)


pub = root / 'public' / 'icons'
pub.mkdir(parents=True, exist_ok=True)
# "any" icons: full-bleed square, mark large. Maskable: mark kept inside the 80% safe circle.
render(192, 0.66, pub / 'icon-192.png')
render(512, 0.66, pub / 'icon-512.png')
render(512, 0.52, pub / 'maskable-512.png')
render(180, 0.62, pub / 'apple-touch-icon.png')
render(1024, 0.62, root / 'assets' / 'icon.png')
render(48, 0.72, root / 'assets' / 'favicon.png', corner=0.24)
# Android adaptive icons: 108dp canvas with 66dp safe circle (~61.1% diameter -> ~313px max radius on 1024).
render_adaptive_bg(1024, root / 'assets' / 'android-icon-background.png')
render_adaptive_fg(1024, 0.54, root / 'assets' / 'android-icon-foreground.png', legend=True)
render_adaptive_fg(1024, 0.54, root / 'assets' / 'android-icon-monochrome.png', legend=False)
