#!/usr/bin/env python3
"""
Generates high-craft raster brand assets for Mosberg.GitHub.io:
- PWA & browser icons (icon-512.png, icon-192.png, apple-touch-icon.png, favicon.ico)
- Avatar emblem (assets/images/avatar-emblem.png)
- Hero cover banner (assets/images/hero-cover.png)
- Open Graph social card (assets/images/og-cover.png)
- Category cover banners (assets/images/covers/cover-{ai,modding,devtools,creative}.png)
"""

import math
import os
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
BRAND_DIR = ROOT / "assets" / "brand"
IMG_DIR = ROOT / "assets" / "images"
COVERS_DIR = IMG_DIR / "covers"

BG_DARK = (9, 11, 16)       # #090B10
BG_SLATE = (15, 19, 28)     # #0F131C
BG_CARD = (22, 27, 38)      # #161B26
AMBER = (245, 158, 11)      # #F59E0B
AMBER_LT = (251, 191, 36)   # #FBBF24
CYAN = (34, 211, 238)       # #22D3EE
CYAN_LT = (56, 189, 248)    # #38BDF8
TEXT_LIGHT = (241, 245, 249)
TEXT_MUTED = (148, 163, 184)


def load_font(size: int, bold: bool = False, mono: bool = False):
    candidates = []
    if mono:
        candidates = [
            "C:/Windows/Fonts/consolab.ttf" if bold else "C:/Windows/Fonts/consola.ttf",
            "C:/Windows/Fonts/lucon.ttf",
        ]
    else:
        candidates = [
            "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
            "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
        ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def add_radial_glow(base: Image.Image, center, radius: int, color, alpha: int):
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    cx, cy = center
    for step in range(12, 0, -1):
        r = int(radius * (step / 12))
        a = int(alpha * ((1 - (step - 1) / 12) ** 2))
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(*color, a))
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius=max(4, radius // 6)))
    return Image.alpha_composite(base.convert("RGBA"), overlay)


def draw_monogram(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: float):
    """Draws the octagonal shield + geometric M monogram + cyan spark."""
    s = size / 128.0
    ox = cx - 64 * s
    oy = cy - 64 * s

    def p(pts):
        return [(ox + x * s, oy + y * s) for x, y in pts]

    # Outer octagon
    shield = p([(38, 8), (90, 8), (120, 38), (120, 90), (90, 120), (38, 120), (8, 90), (8, 38)])
    draw.polygon(shield, fill=(17, 22, 34, 255), outline=(*CYAN, 190), width=max(2, int(3 * s)))

    # Inner subtle amber border
    inner = p([(42, 16), (86, 16), (112, 42), (112, 86), (86, 112), (42, 112), (16, 86), (16, 42)])
    draw.polygon(inner, outline=(*AMBER, 65), width=max(1, int(1.5 * s)))

    # Geometric M
    m_poly = p([
        (30, 92), (30, 38), (44, 38), (64, 66), (84, 38), (98, 38),
        (98, 92), (84, 92), (84, 59), (64, 86), (44, 59), (44, 92)
    ])
    draw.polygon(m_poly, fill=(*AMBER_LT, 255))

    # Right leg cyan accent bevel
    m_accent = p([(64, 66), (84, 38), (98, 38), (98, 92), (84, 92), (84, 59), (64, 86)])
    draw.polygon(m_accent, fill=(*AMBER, 255))

    # Top cyan spark diamond
    spark = p([(64, 23), (71, 32), (64, 41), (57, 32)])
    draw.polygon(spark, fill=(*CYAN, 255))


def generate_icons_and_emblem():
    BRAND_DIR.mkdir(parents=True, exist_ok=True)
    IMG_DIR.mkdir(parents=True, exist_ok=True)

    # Render at 1024x1024 then downsample for razor-sharp AA
    canvas = Image.new("RGBA", (1024, 1024), (*BG_DARK, 255))
    canvas = add_radial_glow(canvas, (360, 340), 420, AMBER, 48)
    canvas = add_radial_glow(canvas, (680, 680), 420, CYAN, 42)
    draw = ImageDraw.Draw(canvas)
    draw_monogram(draw, 512, 512, 820)

    emblem_512 = canvas.resize((512, 512), Image.Resampling.LANCZOS).convert("RGB")
    emblem_512.save(IMG_DIR / "avatar-emblem.png", "PNG", optimize=True)

    icon_512 = canvas.resize((512, 512), Image.Resampling.LANCZOS)
    icon_512.save(BRAND_DIR / "icon-512.png", "PNG", optimize=True)

    icon_192 = canvas.resize((192, 192), Image.Resampling.LANCZOS)
    icon_192.save(BRAND_DIR / "icon-192.png", "PNG", optimize=True)

    apple_icon = canvas.resize((180, 180), Image.Resampling.LANCZOS).convert("RGB")
    apple_icon.save(BRAND_DIR / "apple-touch-icon.png", "PNG", optimize=True)

    icon_512.save(ROOT / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])


def generate_hero_cover():
    w, h = 1600, 900
    img = Image.new("RGBA", (w, h), (*BG_DARK, 255))
    img = add_radial_glow(img, (1240, 260), 620, CYAN, 55)
    img = add_radial_glow(img, (980, 560), 580, AMBER, 50)
    img = add_radial_glow(img, (260, 720), 450, CYAN, 22)

    draw = ImageDraw.Draw(img)
    # Subtle architectural perspective grid on the right
    for i in range(0, 18):
        x = 620 + i * 64
        draw.line([(x, 0), (x - 260, h)], fill=(148, 163, 184, 16), width=1)
    for j in range(0, 14):
        y = j * 72
        draw.line([(480, y), (w, y)], fill=(148, 163, 184, 14), width=1)

    # Geometric facets on right side
    facets = [
        ([(1060, 120), (1440, 240), (1320, 520), (960, 380)], (22, 30, 46, 150), (*CYAN, 55)),
        ([(1180, 320), (1540, 440), (1420, 760), (1040, 620)], (18, 24, 36, 175), (*AMBER, 70)),
        ([(920, 480), (1240, 560), (1120, 820), (820, 700)], (15, 19, 28, 160), (*CYAN, 40)),
    ]
    for poly, fill, outline in facets:
        draw.polygon(poly, fill=fill, outline=outline, width=2)

    # Floating luminous nodes
    rng = random.Random(42)
    pts = [(rng.randint(820, 1520), rng.randint(100, 800)) for _ in range(18)]
    for i, (x1, y1) in enumerate(pts):
        for x2, y2 in pts[i + 1:]:
            if math.hypot(x2 - x1, y2 - y1) < 230:
                draw.line([(x1, y1), (x2, y2)], fill=(*CYAN, 45), width=1)
        col = AMBER_LT if i % 3 == 0 else CYAN
        draw.ellipse((x1 - 4, y1 - 4, x1 + 4, y1 + 4), fill=(*col, 210))

    img.convert("RGB").save(IMG_DIR / "hero-cover.png", "PNG", optimize=True)


def generate_og_cover():
    w, h = 1200, 630
    img = Image.new("RGBA", (w, h), (*BG_DARK, 255))
    img = add_radial_glow(img, (240, 315), 420, AMBER, 52)
    img = add_radial_glow(img, (980, 220), 460, CYAN, 54)

    draw = ImageDraw.Draw(img)
    # Subtle grid
    for x in range(0, w, 60):
        draw.line([(x, 0), (x, h)], fill=(148, 163, 184, 14), width=1)
    for y in range(0, h, 60):
        draw.line([(0, y), (w, y)], fill=(148, 163, 184, 14), width=1)

    # Outer frame border
    draw.rounded_rectangle((28, 28, w - 28, h - 28), radius=24, outline=(*CYAN, 70), width=2)

    # Monogram on left
    draw_monogram(draw, 200, 315, 220)

    # Typography on right
    font_title = load_font(74, bold=True)
    font_sub = load_font(28, bold=False)
    font_mono = load_font(22, bold=True, mono=True)

    draw.text((350, 190), "MOSBERG", font=font_title, fill=(*TEXT_LIGHT, 255))
    draw.text((354, 282), "Game Modding · Local AI · Developer Tools", font=font_sub, fill=(*TEXT_MUTED, 255))

    # Pill badges
    pills = [("AUTO-SYNCED", AMBER), ("OPEN SOURCE", CYAN), ("DENMARK", TEXT_MUTED)]
    px = 354
    for label, col in pills:
        tw = int(draw.textlength(label, font=font_mono))
        pw = tw + 34
        draw.rounded_rectangle((px, 355, px + pw, 403), radius=20, fill=(22, 27, 38, 230), outline=(*col, 140), width=2)
        draw.text((px + 17, 367), label, font=font_mono, fill=(*col, 255))
        px += pw + 16

    draw.text((354, 468), "https://mosberg.github.io", font=font_mono, fill=(*CYAN_LT, 255))
    img.convert("RGB").save(IMG_DIR / "og-cover.png", "PNG", optimize=True)


def generate_category_covers():
    COVERS_DIR.mkdir(parents=True, exist_ok=True)
    w, h = 800, 450

    # 1. AI Cover (Neural constellation)
    ai = Image.new("RGBA", (w, h), (*BG_SLATE, 255))
    ai = add_radial_glow(ai, (560, 180), 280, CYAN, 75)
    ai = add_radial_glow(ai, (260, 290), 260, AMBER, 68)
    d = ImageDraw.Draw(ai)
    rng = random.Random(101)
    nodes = [(rng.randint(80, 720), rng.randint(60, 390)) for _ in range(26)]
    for i, (x1, y1) in enumerate(nodes):
        for x2, y2 in nodes[i + 1:]:
            dist = math.hypot(x2 - x1, y2 - y1)
            if dist < 175:
                alpha = int(160 * (1 - dist / 175))
                d.line([(x1, y1), (x2, y2)], fill=(*CYAN, alpha), width=2)
    for i, (x, y) in enumerate(nodes):
        r = 7 if i % 4 == 0 else 4
        col = AMBER_LT if i % 4 == 0 else CYAN
        d.ellipse((x - r, y - r, x + r, y + r), fill=(*col, 240))
    ai.convert("RGB").save(COVERS_DIR / "cover-ai.png", "PNG", optimize=True)

    # 2. Modding Cover (Isometric voxel cubes)
    mod = Image.new("RGBA", (w, h), (*BG_SLATE, 255))
    mod = add_radial_glow(mod, (400, 225), 310, AMBER, 70)
    mod = add_radial_glow(mod, (600, 140), 240, CYAN, 60)
    d = ImageDraw.Draw(mod)

    def draw_iso_cube(cx, cy, s, top_c, left_c, right_c, edge_c):
        dx = s * 0.866
        dy = s * 0.5
        top = [(cx, cy - s), (cx + dx, cy - dy), (cx, cy), (cx - dx, cy - dy)]
        left = [(cx - dx, cy - dy), (cx, cy), (cx, cy + s), (cx - dx, cy + dy)]
        right = [(cx, cy), (cx + dx, cy - dy), (cx + dx, cy + dy), (cx, cy + s)]
        d.polygon(top, fill=top_c, outline=edge_c, width=2)
        d.polygon(left, fill=left_c, outline=edge_c, width=2)
        d.polygon(right, fill=right_c, outline=edge_c, width=2)

    cubes = [
        (240, 260, 56, (30, 41, 59, 230), (17, 24, 39, 240), (24, 33, 50, 240), (*CYAN, 140)),
        (540, 250, 52, (30, 41, 59, 230), (17, 24, 39, 240), (24, 33, 50, 240), (*CYAN, 140)),
        (390, 210, 74, (*AMBER, 220), (180, 100, 10, 230), (217, 119, 6, 230), (*AMBER_LT, 255)),
        (390, 120, 36, (*CYAN, 200), (14, 116, 144, 220), (8, 145, 178, 220), (*CYAN_LT, 255)),
    ]
    for c in cubes:
        draw_iso_cube(*c)
    mod.convert("RGB").save(COVERS_DIR / "cover-modding.png", "PNG", optimize=True)

    # 3. DevTools Cover (Code prism panes & brackets)
    dev = Image.new("RGBA", (w, h), (*BG_SLATE, 255))
    dev = add_radial_glow(dev, (240, 160), 270, CYAN, 65)
    dev = add_radial_glow(dev, (560, 300), 260, AMBER, 55)
    d = ImageDraw.Draw(dev)
    for x in range(0, w, 48):
        d.line([(x, 0), (x, h)], fill=(148, 163, 184, 16), width=1)
    for y in range(0, h, 48):
        d.line([(0, y), (w, y)], fill=(148, 163, 184, 16), width=1)
    d.rounded_rectangle((140, 90, 660, 360), radius=18, fill=(13, 18, 29, 235), outline=(*CYAN, 120), width=2)
    d.ellipse((166, 114, 178, 126), fill=(244, 63, 94, 220))
    d.ellipse((188, 114, 200, 126), fill=(*AMBER_LT, 220))
    d.ellipse((210, 114, 222, 126), fill=(34, 197, 94, 220))
    bars = [
        (175, 165, 320, AMBER_LT),
        (205, 198, 490, CYAN),
        (205, 231, 410, TEXT_MUTED),
        (235, 264, 540, AMBER),
        (175, 297, 360, CYAN_LT),
    ]
    for bx, by, bw, col in bars:
        d.rounded_rectangle((bx, by, bw, by + 14), radius=7, fill=(*col, 190))
    dev.convert("RGB").save(COVERS_DIR / "cover-devtools.png", "PNG", optimize=True)

    # 4. Creative Cover (Pixel mosaic & prism)
    cr = Image.new("RGBA", (w, h), (*BG_SLATE, 255))
    cr = add_radial_glow(cr, (400, 225), 320, CYAN, 65)
    cr = add_radial_glow(cr, (520, 260), 260, AMBER, 70)
    d = ImageDraw.Draw(cr)
    rng = random.Random(77)
    tile = 36
    for gx in range(120, 680, tile + 8):
        for gy in range(60, 390, tile + 8):
            dist = math.hypot(gx - 400, gy - 225)
            if dist < 240 and rng.random() > 0.25:
                choice = rng.choice([AMBER, AMBER_LT, CYAN, CYAN_LT, (51, 65, 85)])
                alpha = int(210 * (1 - dist / 280))
                d.rounded_rectangle((gx, gy, gx + tile, gy + tile), radius=6, fill=(*choice, max(40, alpha)))
    cr.convert("RGB").save(COVERS_DIR / "cover-creative.png", "PNG", optimize=True)


if __name__ == "__main__":
    generate_icons_and_emblem()
    generate_hero_cover()
    generate_og_cover()
    generate_category_covers()
    print("Generated all Mosberg brand icons, covers, OG card, and emblem.")
