"""Draws docs/demo.gif from the tool's real output. Windows, needs Pillow."""
import os, re, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = tempfile.mkdtemp()
ENV = {**os.environ, "SAFEPASTA_HOME": TMP}
W, H = 960, 560
BLUE, WHEAT, INK, PANEL, BAR = "#1d3a8a", "#f2b632", "#14192b", "#ffffff", "#0b0d14"
F = r"C:\Windows\Fonts\\"
mono = ImageFont.truetype(F + "consola.ttf", 21)
bold = ImageFont.truetype(F + "seguisb.ttf", 38)

def tool(*args, text=None):
    r = subprocess.run(["node", os.path.join(ROOT, "bin", "safepasta.js"), *args], input=text and text.encode(), capture_output=True, env=ENV, check=True)
    return r.stdout.decode()

def base(title):
    im = Image.new("RGB", (W, H), BLUE)
    d = ImageDraw.Draw(im)
    d.text((40, 26), title, font=bold, fill="white")
    d.rounded_rectangle((40, 98, W - 40, H - 36), 12, fill=PANEL)
    return im, d

def scene(title, text, marks=(), bg=BAR, fg="white"):
    im, d = base(title)
    y = 124
    for line in text.split("\n"):
        x = 66
        parts = re.split("(" + "|".join(map(re.escape, marks)) + ")", line) if marks else [line]
        for p in parts:
            w = d.textlength(p, font=mono)
            if p in marks:
                d.rounded_rectangle((x - 1, y - 3, x + w + 1, y + 26), 4, fill=bg)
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

shot = Image.new("RGB", (860, 390), "#1e1e1e")
d = ImageDraw.Draw(shot)
for i, line in enumerate(["$ cat .env", "OPENAI_API_KEY=sk-proj-abcDEF1234567890abcdefGHIJKL", "ADMIN_EMAIL=sara.k@acme.io", "PASSWORD=Tr0ub4dor-99", "PORT=3000", "$ npm start", "Server is running"]):
    d.text((24, 22 + i * 50), line, font=mono, fill="#d4d4d4")
before, after = os.path.join(TMP, "a.png"), os.path.join(TMP, "b.png")
shot.save(before)
tool("image", before, after)

def picture(title, path):
    im, _ = base(title)
    im.paste(Image.open(path).convert("RGB"), (50, 116))
    return im

frames = [
    (scene("Copy anything", raw), 2600),
    (scene("Ctrl+Alt+M hides your secrets", safe, tokens), 3400),
    (scene("Paste it into any AI", answer, tokens), 3000),
    (scene("Ctrl+Alt+U puts the real values back", real, ["sara.k@acme.io", "10.20.30.40", "hunter2"], WHEAT, INK), 3400),
    (picture("Screenshots too", before), 2200),
    (picture("Screenshots too", after), 3600),
]
images = [f.quantize(64, dither=Image.Dither.NONE) for f, _ in frames]
images[0].save(os.path.join(ROOT, "docs", "demo.gif"), save_all=True, append_images=images[1:], duration=[t for _, t in frames], loop=0, optimize=True)
sheet = Image.new("RGB", (W * 2, H * 3))
for i, (f, _) in enumerate(frames):
    sheet.paste(f, ((i % 2) * W, (i // 2) * H))
sheet.resize((W, H * 3 // 2)).save(os.path.join(tempfile.gettempdir(), "safepasta-sheet.png"))
for name in os.listdir(TMP):
    os.remove(os.path.join(TMP, name))
os.rmdir(TMP)
