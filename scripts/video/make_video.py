"""Builds the Release Day demo video from real screenshots of the live testnet app.

Each scene: a phone-framed screenshot on the right, a caption on the left.
Frames are 1280x720 PNGs; ffmpeg stitches them with crossfades.
"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).parent
SHOTS = ROOT / "shots"
OUT = ROOT / "frames"
OUT.mkdir(exist_ok=True)

W, H = 1280, 720
BG = (14, 42, 30)
CREAM = (247, 242, 232)
MINT = (167, 224, 196)
GOLD = (240, 196, 110)
FONT = "/usr/share/fonts/opentype/inter/"


def font(weight, size):
    return ImageFont.truetype(FONT + f"Inter-{weight}.otf", size)


def wrap(draw, text, fnt, width):
    lines, line = [], ""
    for word in text.split():
        trial = (line + " " + word).strip()
        if draw.textlength(trial, font=fnt) <= width:
            line = trial
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


def phone(shot, height=640, masks=()):
    img = Image.open(SHOTS / shot).convert("RGB")
    d = ImageDraw.Draw(img)
    for box in masks:  # hide anything that should not be on screen (PIN digits)
        x0, y0, x1, y1 = box
        d.rectangle(box, fill=(255, 253, 245))
        cy = (y0 + y1) // 2
        for i in range(6):
            cx = x0 + (x1 - x0) // 2 - 75 + i * 30
            d.ellipse((cx - 7, cy - 7, cx + 7, cy + 7), fill=(20, 40, 30))
    scale = (height - 28) / img.height
    img = img.resize((int(img.width * scale), height - 28), Image.LANCZOS)
    frame = Image.new("RGBA", (img.width + 28, height), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame)
    fd.rounded_rectangle((0, 0, frame.width - 1, height - 1), radius=38, fill=(8, 20, 14))
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.width - 1, img.height - 1), radius=26, fill=255)
    frame.paste(img, (14, 14), mask)
    return frame


def scene(name, shot, kicker, title, body, masks=(), tag=None):
    canvas = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(canvas)
    # soft glow behind the phone
    glow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(glow).ellipse((760, 80, 1240, 680), fill=90)
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    canvas.paste(Image.new("RGB", (W, H), (30, 92, 64)), (0, 0), glow)
    d = ImageDraw.Draw(canvas)

    x = 80
    d.text((x, 92), kicker.upper(), font=font("SemiBold", 22), fill=MINT)
    y = 132
    for line in wrap(d, title, font("Bold", 50), 600):
        d.text((x, y), line, font=font("Bold", 50), fill=CREAM)
        y += 62
    y += 18
    for line in wrap(d, body, font("Regular", 26), 590):
        d.text((x, y), line, font=font("Regular", 26), fill=(214, 226, 218))
        y += 38
    if tag:
        y += 24
        tf = font("Medium", 20)
        tw = d.textlength(tag, font=tf)
        d.rounded_rectangle((x, y, x + tw + 32, y + 40), radius=20, fill=(32, 70, 52))
        d.text((x + 16, y + 9), tag, font=tf, fill=GOLD)

    d.text((x, H - 58), "Release Day  ·  Stellar testnet demo  ·  test money only", font=font("Medium", 18), fill=(130, 170, 150))

    p = phone(shot, masks=masks)
    canvas.paste(p, (1000 - p.width // 2, (H - p.height) // 2), p)
    canvas.save(OUT / f"{name}.png")


def title_card(name, lines, small):
    canvas = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(canvas)
    y = 250 - 34 * (len(lines) - 1)
    for line in lines:
        f = font("Bold", 64)
        d.text(((W - d.textlength(line, font=f)) / 2, y), line, font=f, fill=CREAM)
        y += 80
    y += 20
    for line in small:
        f = font("Regular", 28)
        d.text(((W - d.textlength(line, font=f)) / 2, y), line, font=f, fill=MINT)
        y += 42
    canvas.save(OUT / f"{name}.png")


def build(plan_file):
    plan = json.loads(Path(plan_file).read_text())
    for s in plan:
        if s["kind"] == "title":
            title_card(s["name"], s["lines"], s.get("small", []))
        else:
            scene(s["name"], s["shot"], s["kicker"], s["title"], s["body"],
                  [tuple(m) for m in s.get("masks", [])], s.get("tag"))
    return plan


def stitch(plan, out):
    fade = 0.5
    inputs, filters = [], []
    for i, s in enumerate(plan):
        inputs += ["-loop", "1", "-t", str(s["secs"]), "-i", str(OUT / f"{s['name']}.png")]
    # chain xfades
    prev = "[0:v]"
    offset = 0.0
    for i in range(1, len(plan)):
        offset += plan[i - 1]["secs"] - fade
        label = f"[v{i}]"
        filters.append(f"{prev}[{i}:v]xfade=transition=fade:duration={fade}:offset={offset:.2f}{label}")
        prev = label
    filters.append(f"{prev}format=yuv420p[out]")
    cmd = ["ffmpeg", "-y", *inputs, "-filter_complex", ";".join(filters), "-map", "[out]",
           "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-movflags", "+faststart", out]
    subprocess.run(cmd, check=True, capture_output=True)


if __name__ == "__main__":
    plan = build(sys.argv[1])
    stitch(plan, sys.argv[2])
    total = sum(s["secs"] for s in plan) - 0.5 * (len(plan) - 1)
    print(f"wrote {sys.argv[2]} ({total:.1f}s)")
