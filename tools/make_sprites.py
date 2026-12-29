"""Draws every sprite the game uses into one sheet, written to ../sprites.js.

Usage: pip install pillow && python tools/make_sprites.py
"""
import base64
import json
import math
import random
from io import BytesIO
from pathlib import Path

from PIL import Image

import creatures as cast
from pixel import Layer, font

OUT = Path(__file__).resolve().parent.parent / "sprites.js"
INK = "#060914"
RUNNER = {"#1b2648": "#2a5c8a", "#a8cbea": "#e3fbff", "#6f8fce": "#8fd8f2", "#93a8d6": "#d6f4ff"}
CHARRED = {"#1b2648": "#4a1a22", "#a8cbea": "#ffc94a", "#6f8fce": "#ff8c2a", "#93a8d6": "#e0481f",
           "#d6f4ff": "#fff6c8", "#8ffcff": "#ffffff", "#202c4c": "#4a1a22", "#45598a": "#e0481f",
           "#121a30": "#2b1018", "#2a395f": "#6e2130", "#5a70a3": "#ff8c2a", "#1a2443": "#3a0f18",
           "#141d36": "#3a0f18", "#93b8dc": "#ffc94a", "#8fd8f2": "#ff8c2a", "#e3fbff": "#fff6c8",
           "#4a8fc0": "#e0481f", "#dcecff": "#ffd45e", "#b9d6f2": "#ffc94a"}
# Daenerys's dragons in their book colours: the same drake with every ember shade swapped, in this order
EMBER = ("#8a2b33", "#d4663f", "#521a2c", "#6e2130", "#c9593c", "#f0a060", "#c4573b", "#a9403a", "#7a2b36", "#e58a4c",
         "#54203a", "#6b293e", "#3b1530", "#38132a", "#63263a", "#4a1a2e", "#ffd08a", "#e6a35c", "#a9653c")
DRAGONS = {
    "drogon": ("#2a2230", "#b0333d", "#17111c", "#3d2936", "#bd2832", "#f25d4c", "#bd2832", "#541723", "#300c16",
               "#dc454e", "#2e0f1a", "#421524", "#1e0a12", "#1a0b13", "#451725", "#201521", "#912d33", "#6d1e27",
               "#44121c"),
    "rhaegal": ("#2f6e4c", "#9ccf6e", "#1a4334", "#285a40", "#c48b3c", "#f2c574", "#b57c32", "#4b8a55", "#336b45",
                "#d9a854", "#1e4a3b", "#2a5c47", "#143529", "#123023", "#2f5e45", "#173728", "#ebc57d", "#c9964a",
                "#8f652d"),
    "viserion": ("#d8cdaa", "#fff7dd", "#a2906a", "#c3b388", "#e2ae42", "#ffe08c", "#d29d38", "#e0bd68", "#bf9448",
                 "#fff0b0", "#96784a", "#ad8d55", "#76592f", "#66502c", "#b6955a", "#8b774f", "#fff3c8", "#efd586",
                 "#c6a55c"),
}
GOLD_HORNS = {"#f0e3c4": "#f6c24a", "#a8917a": "#b6862a", "#d8c8a6": "#e5b44a", "#776455": "#8c6420"}


def dragon(pose):
    g = Layer(cast.DW, cast.DH)
    for part in (cast.drake_wing(pose, False), cast.drake_body(), cast.drake_wing(pose)):
        g.paste(part)
    return g


def giant(step):
    g = cast.revenant(step)
    g.paste(cast.revenant_glow())
    return g


def backdrop(w, h):
    g = cast.sky(w, h, [(0, "#070a17"), (30, "#0c1226"), (62, "#121b35"), (94, "#1a2848"), (122, "#24365c"),
                        (144, "#304670")])
    rnd = random.Random(8)
    for _ in range(130):
        g.dot(rnd.randrange(w), rnd.randrange(110), rnd.choice(("#5c6f9e", "#8fa3cf", "#dfe8ff")))
    moon = cast.moon(15)
    g.paste(moon, 258, 34)
    g.paste(cast.ridge(w, h, [(0, 122), (34, 96), (66, 124), (104, 86), (140, 126), (180, 104), (214, 130),
                              (256, 90), (292, 122), (319, 108)], 3, "#1f2d50", "#8398c2", "#50638f", 9))
    g.paste(cast.ridge(w, h, [(0, 142), (48, 128), (92, 146), (150, 132), (196, 150), (248, 134), (296, 148),
                              (319, 140)], 6, "#172341"))
    for x in (52, 61, 74, 118, 127, 172, 181, 193, 236, 268, 279, 309):
        cast.pine(g, x, 162 + rnd.randrange(3), rnd.randrange(16, 30))
    g.paste(cast.snowfield(w, h, 160, 2))
    return g


def wall(damage):
    """The Wall, seen at its edge. damage runs from 0 (whole) to 3 (about to fall)."""
    g = Layer(40, 150)
    rnd = random.Random(40)
    g.rect(0, 8, 34, 142, "#3f6a9c")
    for row, y in enumerate(range(9, 150, 10)):
        for x in range(-(row % 2) * 8, 34, 16):
            left, right = max(0, x), min(34, x + 15)
            g.rect(left, y, right - left, 9, rnd.choice(("#6fa6d2", "#79b0d8", "#639ac8")))
            g.rect(left, y, right - left, 2, "#b8e2f6")
            g.rect(left, y + 7, right - left, 2, "#4f82b4")
    g.rect(29, 8, 5, 142, "#2f5a8c")
    g.rect(32, 8, 2, 142, "#1e3f68")
    for x in (0, 12, 24):
        g.rect(x, 0, 8, 9, "#79b0d8")
        g.rect(x, 0, 8, 3, "#f4f8ff")
    g.rect(0, 8, 34, 2, "#f4f8ff")
    for x in (3, 9, 17, 22, 28):
        g.rect(x, 10, 1, rnd.randrange(3, 8), "#e3fbff")
    for i in range(damage * 4):
        x, y = rnd.randrange(8, 34), 20 + (i * 37) % 120
        for _ in range(rnd.randrange(9, 18)):
            g.dot(x, y, "#0e1c38")
            g.dot(x + 1, y, "#d9f4ff")
            x += rnd.choice((-1, -1, 0, 1))
            y += 1
    holes = [(34, 118, 9), (34, 52, 7), (30, 140, 10), (34, 86, 10)]
    for cx, cy, r in holes[:max(0, damage - 1) * 2]:
        for y in range(cy - r - 2, cy + r + 2):
            for x in range(cx - r - 2, min(40, cx + r + 2)):
                d = math.hypot(x - cx, y - cy) + rnd.uniform(-1.2, 1.2)
                if d < r:
                    g.im.putpixel((max(0, min(39, x)), max(0, min(149, y))), (0, 0, 0, 0))
                elif d < r + 2 and 0 <= x < 34 and 0 <= y < 150:
                    g.dot(x, y, "#16305a")
    if damage >= 3:
        g.d.polygon([(10, 0), (40, 0), (40, 34), (30, 26), (24, 38), (18, 14)], fill=(0, 0, 0, 0))
    return g


def title(text, size, weight):
    fnt = font("Cinzel:wght@%d" % weight, size)
    g = Layer(320, size + 14)
    width = g.text(6, 5, text, fnt, "#f8faff", spacing=1, outline=INK, fade="#a9c4ec")
    out = Layer(width + 12, size + 14)
    out.im.paste(g.im.crop((0, 0, width + 12, size + 14)))
    return out


def glyphs(family):
    """White glyphs for printable ASCII; the game tints them as it needs."""
    fnt = font(family, 8)
    top = min(fnt.getbbox(c)[1] for c in "AHjg|(")
    height = max(fnt.getbbox(c)[3] for c in "AHjg|(") - top
    chars = [chr(i) for i in range(32, 127)]
    widths = [max(1, round(fnt.getlength(c))) for c in chars]
    g = Layer(sum(w + 1 for w in widths), height)
    table, x = {}, 0
    for c, w in zip(chars, widths):
        cell = Layer(w + 1, height)
        cell.d.fontmode = "1"
        cell.d.text((0, -top), c, font=fnt, fill=(255, 255, 255, 255))
        g.paste(cell, x, 0)
        table[c] = [x, w]
        x += w + 1
    return g, table, height


def main():
    sprites = {}
    for i, pose in enumerate(("up", "mid", "down")):
        ember = dragon(pose)
        for name, colours in DRAGONS.items():
            own = cast.recolour(ember, dict(zip(EMBER, colours), **(GOLD_HORNS if name == "viserion" else {})))
            sprites["%s%d" % (name, i)] = own
            sprites["%sR%d" % (name, i)] = own.flipped()
    for step in (0, 1):
        walk, big = cast.walker(step), giant(step)
        sprites["walker%d" % step] = walk.flipped()
        sprites["runner%d" % step] = cast.recolour(walk, RUNNER).flipped()
        sprites["giant%d" % step] = big.flipped()
        sprites["walkerHot%d" % step] = cast.recolour(walk, CHARRED).flipped()
        sprites["runnerHot%d" % step] = cast.recolour(cast.recolour(walk, RUNNER), dict(
            CHARRED, **{v: CHARRED[k] for k, v in RUNNER.items()})).flipped()
        sprites["giantHot%d" % step] = cast.recolour(big, CHARRED).flipped()
    for i, pose in enumerate(("up", "mid", "down")):
        sprites["raven%d" % i] = cast.raven(pose)
    for damage in range(4):
        sprites["wall%d" % damage] = wall(damage)
    sprites["backdrop"] = backdrop(320, 180)
    sprites["title"] = title("Defend the Wall", 24, 900)
    sprites["fallen"] = title("The Wall has fallen", 18, 700)
    fonts = {}
    for key, family in (("small", "Tiny5"), ("caps", "Silkscreen")):
        sprites["font_" + key], table, height = glyphs(family)
        fonts[key] = {"sheet": "font_" + key, "height": height, "glyphs": table}

    # shelf packing, tallest first
    boxes, x, y, shelf, width = {}, 0, 0, 0, 1024
    for name, layer in sorted(sprites.items(), key=lambda kv: -kv[1].h):
        if x + layer.w > width:
            x, y, shelf = 0, y + shelf + 1, 0
        boxes[name] = [x, y, layer.w, layer.h]
        x, shelf = x + layer.w + 1, max(shelf, layer.h)
    sheet = Image.new("RGBA", (width, y + shelf), (0, 0, 0, 0))
    for name, (bx, by, _, _) in boxes.items():
        sheet.paste(sprites[name].im, (bx, by))
    buffer = BytesIO()
    sheet.save(buffer, "PNG", optimize=True)
    OUT.write_text(
        "// Generated by tools/make_sprites.py. Do not edit.\n"
        "window.ATLAS = 'data:image/png;base64,%s';\nwindow.SPRITES = %s;\nwindow.FONTS = %s;\n"
        % (base64.b64encode(buffer.getvalue()).decode(), json.dumps(boxes, sort_keys=True),
           json.dumps(fonts, sort_keys=True)), encoding="utf-8", newline="\n")
    print("sprites.js %.1f KB, sheet %dx%d, %d sprites" % (OUT.stat().st_size / 1024, sheet.width, sheet.height, len(boxes)))


if __name__ == "__main__":
    main()
