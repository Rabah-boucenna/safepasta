"""Draws every benchmark sample as a screenshot, hides it with the real tool and
checks the pixels: is each secret under a black bar from end to end?
Windows, needs Pillow. Usage: python bench/screenshots.py"""
import json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
js = """import('./bench/corpus.js').then(c => console.log(JSON.stringify({
  hide: c.mustHide.filter(([, t]) => !t.includes('\\n') && /^[\\x20-\\x7e]+$/.test(t)).concat([
    ['email after =', 'ADMIN_EMAIL=sara.k@acme.io', 'sara.k@acme.io'],
    ['email in JSON', '{"email": "john_doe@gmail.com"}', 'john_doe@gmail.com'],
    ['email in a table', '| 14 | Sara | sara99@example.org | active |', 'sara99@example.org']]),
  keep: c.mustKeep.filter(t => /^[\\x20-\\x7e]+$/.test(t)) })))"""
data = json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, check=True).stdout)
STYLES = [("light", "white", "black", "consola.ttf", 19), ("dark", "#1e1e1e", "#d4d4d4", "consola.ttf", 15),
          ("dark large", "#0f1117", "#7ee787", "cour.ttf", 22), ("chat", "white", "#222222", "segoeui.ttf", 17)]

ORDINARY = """The meeting moved to Tuesday, see the notes for details
Total revenue grew 12% in 2024 to $4.2 million
Click Save, then close the window
Error: cannot read properties of undefined (reading 'map')
function add(a, b) { return a + b; }
File  Edit  View  Help
Your order will arrive tomorrow between 9 and 11
import React from "react";
<div class="card">Hello world</div>
npm run build && npm test
SELECT name, price FROM products ORDER BY price
Chapter 3: How plants use light
if (count > 10) break;
Thanks for the quick reply! See you soon.
Build finished in 4.2 seconds with 3 warnings
for item in basket: total += item.price""".split("\n")

def run(job):
    (style, bg, fg, face, size), part, rows, tmp = job
    font = ImageFont.truetype(os.path.join(r"C:\Windows\Fonts", face), size)
    im = Image.new("RGB", (1750, 40 + 48 * len(rows)), bg)
    d = ImageDraw.Draw(im)
    for i, (_, text, _) in enumerate(rows):
        d.text((20, 20 + 48 * i), text, font=font, fill=fg)
    a, b = (os.path.join(tmp, f"{style}-{part}-{x}.png") for x in "ab")
    im.save(a)
    subprocess.run(["node", os.path.join(ROOT, "bin", "safepasta.js"), "image", a, b], capture_output=True, check=True, env={**os.environ, "SAFEPASTA_HOME": tmp})
    out = Image.open(b).convert("RGB")
    bad = []
    for i, (name, text, secret) in enumerate(rows):
        y = 20 + 48 * i
        if secret is None:  # harmless line: count it if anything was covered
            box = (0, y - 6, im.width, y + 36)
            if out.crop(box).tobytes() != im.crop(box).tobytes(): bad.append((name, style))
            continue
        x0 = 20 + d.textlength(text[:text.index(secret)], font=font)
        x1 = x0 + d.textlength(secret, font=font)
        mid = y + size * 0.62
        shown = sum(out.getpixel((x, int(mid))) != (0, 0, 0) for x in range(int(x0) + 2, int(x1) - 1))
        if shown: bad.append((name, style, f"{100 * shown / (x1 - x0):.0f}% visible"))
    return len(rows), bad

with tempfile.TemporaryDirectory() as tmp:
    for title, rows in [("Hidden", data["hide"]), ("Ordinary lines left alone", [[t, t, None] for t in ORDINARY]), ("Lookalikes left alone", [[t, t, None] for t in data["keep"]])]:
        parts = [rows[i:i + 24] for i in range(0, len(rows), 24)]
        jobs = [(s, n, p, tmp) for s in STYLES for n, p in enumerate(parts)]
        with ThreadPoolExecutor(4) as pool: results = list(pool.map(run, jobs))
        total, bad = sum(n for n, _ in results), [b for _, bs in results for b in bs]
        print(f"{title}: {total - len(bad)} / {total}")
        if "-v" in sys.argv or not title.startswith("Look"):
            for b in bad: print("  ", *b, sep=" | ")
