"""Draws docs/demo.gif from the tool's real output. Windows, needs Pillow."""
import os, re, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = tempfile.mkdtemp()
ENV = {**os.environ, "SAFEPASTA_HOME": TMP}
W, H = 960, 560
GROUND, WHEAT, INK, PANEL, BAR = "#efe9e6", "#ffc533", "#1f1516", "#ffffff", "#1f1516"
F = r"C:\Windows\Fonts\\"
mono = ImageFont.truetype(F + "consola.ttf", 21)
bold = ImageFont.truetype(F + "seguibl.ttf", 40)

def tool(*args, text=None):
    r = subprocess.run(["node", os.path.join(ROOT, "bin", "safepasta.js"), *args], input=text and text.encode(), capture_output=True, env=ENV, check=True)
    return r.stdout.decode()

def base(title):
    im = Image.new("RGB", (W, H), GROUND)
    d = ImageDraw.Draw(im)
    d.text((40, 24), title, font=bold, fill=INK)
    d.rounded_rectangle((40, 98, W - 40, H - 36), 20, fill=PANEL)
    return im, d

def scene(title, text, marks=(), bg=BAR, fg=WHEAT):
    im, d = base(title)
    y = 124
    for line in text.split("\n"):
        x = 66
        parts = re.split("(" + "|".join(map(re.escape, marks)) + ")", line) if marks else [line]
        for p in parts:
            w = d.textlength(p, font=mono)
            if p in marks:
                d.rounded_rectangle((x - 2, y - 4, x + w + 2, y + 27), 7, fill=bg)
            d.text((x, y), p, font=mono, fill=fg if p in marks else INK)
            x += w
        y += 37
    return im

raw = """Hi, login fails for sara.k@acme.io (+213 555 12 34 56).

DATABASE_URL=postgres://admin:S3cr3tPw@10.20.30.40/shop
password: hunter2

Error at C:\\Users\\sara.k\\shop\\login.js:42
Can you write her a reply and fix the config?"""
safe = tool("cloak", text=raw)
answer = """Hi! I've written to [EMAIL_1] about the login problem.

In your config for [IP_1], the password
[PASSWORD_2] is too weak. Set a stronger one,
then restart the shop."""
real = tool("restore", text=answer)
tokens = sorted(set(re.findall(r"\[[A-Z_]+_\d+\]", safe)))

shot = Image.new("RGB", (900, 430), "#1e1e1e")
d = ImageDraw.Draw(shot)
big = ImageFont.truetype(F + "consola.ttf", 24)
for i, line in enumerate(["$ cat .env", "OPENAI_API_KEY=sk-proj-abcDEF1234567890abcdefGHIJKL", "ADMIN_EMAIL=sara.k@acme.io", "PASSWORD=Tr0ub4dor-99", "PORT=3000", "$ npm start", "Server is running"]):
    d.text((32, 32 + i * 54), line, font=big, fill="#d4d4d4")
before, after = (os.path.join(ROOT, "docs", f"shot-{x}.png") for x in ("before", "after"))
shot.save(before, optimize=True)
tool("image", before, after)
subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", os.path.join(ROOT, "docs", "draw-cards.ps1"), TMP], check=True)

def with_card(im, name):
    """The app's own card, in the corner where it appears."""
    card = Image.open(os.path.join(TMP, name + ".png")).convert("RGB")
    card = card.resize((380, round(card.height * 380 / card.width)), Image.Resampling.LANCZOS)
    x, y = W - 380 - 22, H - card.height - 18
    mask = Image.new("L", card.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, card.width - 1, card.height - 1), 10, fill=255)
    ImageDraw.Draw(im).rounded_rectangle((x - 4, y - 4, x + 384, y + card.height + 4), 14, fill="#ffffff")
    im.paste(card, (x, y), mask)
    return im

def picture(title, path):
    im, _ = base(title)
    im.paste(Image.open(path).convert("RGB").resize((860, 411)), (50, 106))
    return im

frames = [
    (scene("Copy anything", raw), 2600),
    (with_card(scene("Press a key: secrets hidden", safe, tokens), "hidden"), 3600),
    (scene("Paste it into any AI", answer, tokens), 3000),
    (with_card(scene("Press a key: real values back", real, ["sara.k@acme.io", "10.20.30.40", "hunter2"], WHEAT, INK), "restored"), 3600),
    (picture("Screenshots too", before), 2200),
    (picture("Covered", after), 3600),
]
images = [f.quantize(96, dither=Image.Dither.NONE) for f, _ in frames]
images[0].save(os.path.join(ROOT, "docs", "demo.gif"), save_all=True, append_images=images[1:], duration=[t for _, t in frames], loop=0, optimize=True)
sheet = Image.new("RGB", (W * 2, H * 3))
for i, (f, _) in enumerate(frames):
    sheet.paste(f, ((i % 2) * W, (i // 2) * H))
sheet.resize((W, H * 3 // 2)).save(os.path.join(tempfile.gettempdir(), "safepasta-sheet.png"))
for name in os.listdir(TMP):
    os.remove(os.path.join(TMP, name))
os.rmdir(TMP)
