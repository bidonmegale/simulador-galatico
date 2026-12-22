"""Pair the original render and the selected render for every catalog entry."""

import json
from pathlib import Path
import sys
from PIL import Image, ImageDraw, ImageFont

out, winner = Path(sys.argv[1]), sys.argv[2]
names = json.loads((out / "baseline/catalogo.json").read_text())
font = ImageFont.truetype("DejaVuSans.ttf", 18)
title = ImageFont.truetype("DejaVuSans.ttf", 32)
subtitle = ImageFont.truetype("DejaVuSans.ttf", 17)
tile, gap, cols = 212, 22, 3
group_width = 2 * tile + gap
row_height = tile + 74
sheet = Image.new(
    "RGB",
    (cols * group_width + gap, 85 + ((len(names) + cols - 1) // cols) * row_height),
    "#101622",
)
draw = ImageDraw.Draw(sheet)
draw.text(
    (gap, 12), "Galaxy Simulator  |  Evolução gráfica dos planetas", font=title, fill="#f5f7fb"
)
draw.text(
    (gap, 56),
    f"Baseline e {winner.replace('-', ' ')}   ·   Mesma câmera, rotação e escala em cada par",
    font=subtitle,
    fill="#b8c9df",
)
resampling = getattr(Image, "Resampling", Image)
for i, name in enumerate(names):
    x, y = gap + i % cols * group_width, 90 + i // cols * row_height
    draw.text((x, y), name, font=font, fill="#eef4fb")
    for j, (folder, label) in enumerate([("baseline", "Inicial"), (winner, "Final validada")]):
        with Image.open(out / folder / (name + ".png")) as image:
            image.thumbnail((tile, tile), resampling.LANCZOS)
            sheet.paste(image, (x + j * tile + (tile - image.width) // 2, y + 31), image)
        draw.text((x + j * tile, y + tile + 32), label, font=subtitle, fill="#b8c9df")
sheet.save(out / "antes-e-depois.png")
