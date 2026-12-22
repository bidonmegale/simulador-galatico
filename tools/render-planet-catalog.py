"""Render the fixed planet gallery using the game's uniforms and native GLSL."""

import base64
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(["node", "tests/gpu-render.cjs", "planet-catalog", tmp], cwd=root, check=True)
    subprocess.run(
        ["bash", "tools/gles-render.sh", f"{tmp}/input.json", f"{tmp}/output.json"],
        cwd=root,
        check=True,
    )
    result = json.loads(Path(tmp, "output.json").read_text())

frames = result["frames"]
sheet = Image.new("RGB", (4 * 256, ((len(frames) + 3) // 4) * 282), "#101622")
draw = ImageDraw.Draw(sheet)
font = ImageFont.truetype("DejaVuSans.ttf", 16)
transpose = getattr(Image, "Transpose", Image)
resampling = getattr(Image, "Resampling", Image)
for index, frame in enumerate(frames):
    edge = frame["size"]
    image = Image.frombytes("RGBA", (edge, edge), base64.b64decode(frame["pixels"])).transpose(
        transpose.FLIP_TOP_BOTTOM
    )
    if not image.getchannel("A").getbbox():
        raise ValueError(f"Empty frame {frame['name']}")
    image.save(out / f"{frame['name']}.png")
    image.thumbnail((256, 256), resampling.LANCZOS)
    x, y = index % 4 * 256, index // 4 * 282
    sheet.paste(image, (x + (256 - image.width) // 2, y + (256 - image.height) // 2), image)
    draw.text((x + 8, y + 257), frame["name"], font=font, fill="white")
sheet.save(out / "galeria.png")
(out / "catalogo.json").write_text(
    json.dumps([f["name"] for f in frames], ensure_ascii=False, indent=2)
)
