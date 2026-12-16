"""Draws Slideline's mark and everything made from it:

    python3 tools/logo.py

public/icon.png (512), public/icon-192.png, public/icon-maskable.png (512, on the night, for
launchers that crop to a circle), public/favicon.png (32), public/apple-touch-icon.png (180),
public/og.png (1200x630, the preview chat apps unfurl), assets/banner.webp (the README header, the
front slide changing) and assets/banner.png (the same banner, still, for reduced motion).

The mark is 32x32 pixel art, Deskline's and Sightline's sibling: a deck of three slides fanned
back to front with a dark outline, and on the front one the dusk from luannzin.com's dither strip
(violet, plum, ember, gold) as a sunset, the sun sitting on the horizon line, in a 4x4 Bayer
ordered dither. Pixels are placed one by one and scaled up with nearest-neighbour, so every size
stays crisp.

The banner and the preview are the same world at their sizes: a field of dots on a grid dithered
from the night down to a dusk glow, the mark, and the name in a 5x7 pixel face drawn here.
"""

import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(HERE, "..", "public")
ASSETS = os.path.join(HERE, "..", "assets")


def rgb(h):
    return tuple(int(h[i : i + 2], 16) for i in (1, 3, 5)) + (255,)


NIGHT = rgb("#110d24")
DUSK = [rgb("#3a2a6b"), rgb("#7a3361"), rgb("#e0703f"), rgb("#ffd180")]
VIOLET, PLUM, EMBER, GOLD = DUSK
LINE = rgb("#1a1424")  # outlines
WHITE = rgb("#e8e4f0")
WHITE_LIT = rgb("#ffffff")
WHITE_SHADE = rgb("#b4acc8")
WHITE_DIM = rgb("#8e86a8")  # the slides further back
INK = rgb("#f5f5f5")
MUTED = rgb("#b2b2b2")
CLEAR = (0, 0, 0, 0)
BAYER = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))


def dither(ramp, t, x, y):
    """Colour of cell (x, y) at position t (0..1) along `ramp`, ordered-dithered."""
    step = t * (len(ramp) - 1) + BAYER[y % 4][x % 4] / 16 - 0.5
    return ramp[max(0, min(len(ramp) - 1, round(step)))]


# A slide is 21x14 with its outline; what's on it is 17x10, inside a 2px frame.
W, H = 21, 14
ART_W, ART_H = 17, 10
# back to front, each 3px further down and left
CARDS = ((8, 6), (5, 9), (2, 12))


def sunset(x, y):
    """The dusk over the water, the sun half down on the horizon: the line."""
    if y < 6:
        if (x + 0.5 - 8.5) ** 2 + (y + 0.5 - 6) ** 2 < 3.6**2:
            return GOLD
        return dither([VIOLET, PLUM, EMBER], y / 5, x, y)
    if y == 6:
        return GOLD if abs(x + 0.5 - 8.5) < 4.5 else EMBER
    # the sun's reflection narrows down the water, which darkens to the night
    half = {7: 3.0, 8: 2.0, 9: 1.0}[y]
    if abs(x + 0.5 - 8.5) < half:
        return GOLD if y == 7 else EMBER
    return (VIOLET, VIOLET, NIGHT)[y - 7]


def chart(x, y):
    """Four bars climbing through the dusk."""
    if y == 9:
        return WHITE_SHADE
    for i, (height, colour) in enumerate(zip((3, 5, 6, 8), DUSK)):
        if 1 + 4 * i <= x <= 3 + 4 * i and y >= 9 - height:
            return colour
    return NIGHT


def title(x, y):
    """A title, a subtitle and two points."""
    if y in (2, 3) and 1 <= x <= 11:
        return WHITE
    if y == 5 and 1 <= x <= 8:
        return WHITE_SHADE
    if y in (7, 9):
        if x == 1:
            return GOLD
        if 3 <= x <= (12 if y == 7 else 9):
            return WHITE_DIM
    return NIGHT


SLIDES = (sunset, chart, title)


def mark(front=sunset, after=None, wipe=None):
    """The 32x32 mark. With `after` and `wipe`, the front slide is changing: columns right of
    `wipe` already show `after`, and a bright line sits at `wipe`."""
    img = Image.new("RGBA", (32, 32), CLEAR)
    px = img.load()
    for n, (x0, y0) in enumerate(CARDS):
        face = WHITE if n == 2 else (WHITE_SHADE if n == 1 else WHITE_DIM)
        for y in range(y0, y0 + H):
            for x in range(x0, x0 + W):
                edge = x in (x0, x0 + W - 1) or y in (y0, y0 + H - 1)
                px[x, y] = LINE if edge else face
        if n < 2:
            continue
        # lit from the upper left: the front slide's frame shades along its right and bottom
        for y in range(y0 + 1, y0 + H - 1):
            px[x0 + W - 2, y] = WHITE_SHADE
        for x in range(x0 + 1, x0 + W - 1):
            px[x, y0 + H - 2] = WHITE_SHADE
        for y in range(ART_H):
            for x in range(ART_W):
                if wipe is not None and x == wipe:
                    c = WHITE_LIT
                elif wipe is not None and x > wipe:
                    c = after(x, y)
                else:
                    c = front(x, y)
                px[x0 + 2 + x, y0 + 2 + y] = c
    return img


def scaled(img, size):
    """Nearest-neighbour up to a multiple, then down to `size` with a box filter so odd sizes
    stay sharp-edged without uneven pixels."""
    k = max(1, -(-size // img.width))
    big = img.resize((img.width * k, img.height * k), Image.NEAREST)
    return big if big.width == size else big.resize((size, size), Image.BOX)


# 5x7 pixel face: one string of 35 cells per glyph, rows top to bottom.
FONT = {
    "A": ".###.#...##...#######...##...##...#",
    "B": "####.#...##...#####.#...##...#####.",
    "C": ".###.#...##....#....#....#...#.###.",
    "D": "####.#...##...##...##...##...#####.",
    "E": "######....#....####.#....#....#####",
    "F": "######....#....####.#....#....#....",
    "H": "#...##...##...#######...##...##...#",
    "I": ".###...#....#....#....#....#...###.",
    "K": "#...##..#.#.#..##...#.#..#..#.#...#",
    "L": "#....#....#....#....#....#....#####",
    "M": "#...###.###.#.##...##...##...##...#",
    "N": "#...###..##.#.##..###...##...##...#",
    "O": ".###.#...##...##...##...##...#.###.",
    "P": "####.#...##...#####.#....#....#....",
    "R": "####.#...##...#####.#.#..#..#.#...#",
    "S": ".#####....#.....###.....#....#####.",
    "T": "#####..#....#....#....#....#....#..",
    "U": "#...##...##...##...##...##...#.###.",
    "V": "#...##...##...##...##...#.#.#...#..",
    "W": "#...##...##...##.#.##.#.##.#.#.#.#.",
    "Y": "#...##...#.#.#...#....#....#....#..",
    "·": "." * 17 + "#" + "." * 17,
    " ": "." * 35,
}


def text(img, s, x, y, scale, color):
    """Draw `s` in the 5x7 face, `scale` image pixels per font pixel, 1 font pixel between
    letters."""
    px = img.load()
    for ch in s.upper():
        for i, c in enumerate(FONT[ch]):
            if c == "#":
                gx, gy = x + (i % 5) * scale, y + (i // 5) * scale
                for yy in range(gy, gy + scale):
                    for xx in range(gx, gx + scale):
                        px[xx, yy] = color
        x += 6 * scale


def field(w, h, glow, reach, cell=4):
    """A field of dots on a grid, night at the top dithering down to the dusk glow at `glow`."""
    img = Image.new("RGBA", (w, h), NIGHT)
    px = img.load()
    ramp = [NIGHT] + DUSK
    for y in range(0, h, cell):
        for x in range(0, w, cell):
            near = max(0.0, 1 - ((x - glow[0]) ** 2 + ((y - glow[1]) * 1.6) ** 2) ** 0.5 / reach)
            t = max(near**1.6, 0.08 + 0.25 * (y / h) ** 2)
            c = dither(ramp, t, x // cell, y // cell)
            if c != NIGHT:
                for yy in range(y, min(h, y + cell - 1)):  # a dot, with a 1px gap: the grid shows
                    for xx in range(x, min(w, x + cell - 1)):
                        px[xx, yy] = c
    return img


BANNER_MARK = (1172, 82)


def banner(art=None):
    """1600x420: the field with the glow at the bottom right, where the mark sits."""
    img = field(1600, 420, (1300, 330), 900)
    img.alpha_composite(scaled(art or mark(), 256), BANNER_MARK)
    text(img, "SLIDELINE", 110, 120, 14, INK)
    text(img, "ANY DECK FULL SCREEN IN THE BROWSER", 112, 260, 4, INK)
    text(img, "TURNED FROM YOUR PHONE · NO ACCOUNT · NO SERVER TO RUN", 112, 310, 3, MUTED)
    return img


def banner_loop():
    """The banner as frames with durations: the front slide rests, then a line sweeps across it
    right to left, one art pixel a frame with no easing, the way pixel art would, and the next
    slide is up behind it. Three slides, then back to the sunset."""
    base = banner()
    under = field(1600, 420, (1300, 330), 900).crop((*BANNER_MARK, BANNER_MARK[0] + 256, BANNER_MARK[1] + 256))
    frames = []
    for i, now in enumerate(SLIDES):
        nxt = SLIDES[(i + 1) % len(SLIDES)]
        frames.append((mark(now), 1800 if now is sunset else 1300))
        for col in range(ART_W - 1, -2, -1):
            frames.append((mark(now, nxt, col), 40))
    out = []
    for art, ms in frames:
        img = base.copy()
        img.paste(under, BANNER_MARK)
        img.alpha_composite(scaled(art, 256), BANNER_MARK)
        out.append((img, ms))
    return out


def preview():
    """1200x630, what Discord and friends show under a pasted link."""
    img = field(1200, 630, (600, 700), 820)
    img.alpha_composite(scaled(mark(), 224), ((1200 - 224) // 2, 96))
    name = "SLIDELINE"
    w = len(name) * 6 * 10 - 10
    text(img, name, (1200 - w) // 2, 360, 10, INK)
    line = "ANY DECK FULL SCREEN"
    w = len(line) * 6 * 4 - 4
    text(img, line, (1200 - w) // 2, 470, 4, INK)
    return img


def on_night(art, size, inner):
    """The mark at `inner` px, centred on a night square of `size`."""
    tile = Image.new("RGBA", (size, size), NIGHT)
    tile.alpha_composite(scaled(art, inner), ((size - inner) // 2, (size - inner) // 2))
    return tile


def main():
    os.makedirs(PUBLIC, exist_ok=True)
    os.makedirs(ASSETS, exist_ok=True)
    art = mark()
    scaled(art, 512).save(os.path.join(PUBLIC, "icon.png"))
    scaled(art, 192).save(os.path.join(PUBLIC, "icon-192.png"))
    # a launcher may crop to a circle 80% wide: 288 (9x) keeps the slides inside it
    on_night(art, 512, 288).save(os.path.join(PUBLIC, "icon-maskable.png"))
    art.save(os.path.join(PUBLIC, "favicon.png"))
    # iOS puts the touch icon on a white tile: give it the night instead
    on_night(art, 180, 160).save(os.path.join(PUBLIC, "apple-touch-icon.png"))
    preview().convert("RGB").save(os.path.join(PUBLIC, "og.png"), optimize=True)
    banner().save(os.path.join(ASSETS, "banner.png"), optimize=True)
    # The README shows this one; banner.png stays for prefers-reduced-motion.
    loop = banner_loop()
    loop[0][0].save(
        os.path.join(ASSETS, "banner.webp"),
        save_all=True,
        append_images=[f for f, _ in loop[1:]],
        duration=[ms for _, ms in loop],
        loop=0,
        lossless=True,
        method=6,
    )
    print("wrote", ", ".join(sorted(os.listdir(PUBLIC) + os.listdir(ASSETS))))


if __name__ == "__main__":
    main()
