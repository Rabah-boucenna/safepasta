"""Draws docs/demo.gif, and the two pictures on the web page, from the tool's
real output. The chat window is a drawing: any AI chat works the same way.
Windows, needs Pillow."""
import os, re, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = tempfile.mkdtemp()
ENV = {**os.environ, "SAFEPASTA_HOME": TMP}
W, H = 960, 560
GROUND, PASTA, INK, QUIET, RULE = "#efe9e6", "#ffc533", "#1f1516", "#7a6a69", "#ddd2ce"
F = r"C:\Windows\Fonts\\"
font = lambda name, size: ImageFont.truetype(F + name, size)
mono, title, small, bold = font("consola.ttf", 17), font("seguibl.ttf", 34), font("segoeui.ttf", 15), font("seguisb.ttf", 19)

def tool(*args, text=None):
    r = subprocess.run(["node", os.path.join(ROOT, "bin", "safepasta.js"), *args], input=text and text.encode(), capture_output=True, env=ENV, check=True)
    return r.stdout.decode()

# --- Real output -----------------------------------------------------------
raw = """DB_HOST=10.20.30.40
DB_USER=shop
DB_PASSWORD=hunter2
ADMIN_EMAIL=sara@acme.io
API_TOKEN=9f8e7d6c5b4a3928

Why can't the shop log in?"""
safe = tool("cloak", text=raw)
answer = "[IP_1] rejects [PASSWORD_1] because it is too short. Set a longer password there, restart the shop, then tell [EMAIL_1] to try again."
real = tool("restore", text=answer)
TOKEN = r"\[[A-Z_]+_\d+\]"
VALUES = "|".join(map(re.escape, ["10.20.30.40", "hunter2", "sara@acme.io", "9f8e7d6c5b4a3928"]))
assert len(re.findall(TOKEN, safe)) == 4 and not re.search(VALUES, safe) and len(re.findall(VALUES, real)) == 3

shot = Image.new("RGB", (900, 430), "#1e1e1e")
d = ImageDraw.Draw(shot)
for i, line in enumerate(["$ cat .env", "OPENAI_API_KEY=sk-proj-abcDEF1234567890abcdefGHIJKL", "ADMIN_EMAIL=sara.k@acme.io", "PASSWORD=Tr0ub4dor-99", "PORT=3000", "$ npm start", "Server is running"]):
    d.text((32, 32 + i * 54), line, font=font("consola.ttf", 24), fill="#d4d4d4")
before, after = (os.path.join(ROOT, "docs", f"shot-{x}.png") for x in ("before", "after"))
shot.save(before, optimize=True)
tool("image", before, after)
subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", os.path.join(ROOT, "docs", "draw-cards.ps1"), TMP], check=True)

# --- Drawing ---------------------------------------------------------------
def wrap(d, text, width):
    out = []
    for line in text.split("\n"):
        now = ""
        for word in line.split(" "):
            if now and d.textlength(now + " " + word, font=mono) > width:
                out.append(now); now = word
            else:
                now = f"{now} {word}" if now else word
        out.append(now)
    return out

def write(d, x, y, text, width, pattern=None, fill=INK, ink=PASTA, picked=False, step=27):
    """Text with highlighted parts. Returns the y below it."""
    for line in wrap(d, text, width):
        at = x
        if picked and line:
            d.rectangle((x - 3, y - 3, x + d.textlength(line, font=mono) + 3, y + step - 4), fill="#bcd7ff")
        for part in re.split(f"({pattern})", line) if pattern else [line]:
            w = d.textlength(part, font=mono)
            hit = pattern and re.fullmatch(pattern, part)
            if hit:
                d.rounded_rectangle((at - 2, y - 2, at + w + 2, y + 21), 5, fill=fill)
            d.text((at, y), part, font=mono, fill=ink if hit else INK)
            at += w
        y += step
    return y

def window(d, x, w, name):
    d.rounded_rectangle((x, 92, x + w, 478), 14, fill="white", outline=RULE)
    d.rounded_rectangle((x + 1, 93, x + w - 1, 128), 13, fill="#f7f3f1")
    d.rectangle((x + 1, 114, x + w - 1, 128), fill="#f7f3f1")
    d.line((x, 128, x + w, 128), fill=RULE)
    d.text((x + 16, 100), name, font=small, fill=QUIET)

def keys(d, names):
    x = 28
    for i, name in enumerate(names):
        if i:
            d.text((x, 508), "+", font=bold, fill=QUIET); x += 20
        w = d.textlength(name, font=bold) + 30
        d.rounded_rectangle((x, 501, x + w, 542), 9, fill="#c9bcb7")
        d.rounded_rectangle((x, 497, x + w, 537), 9, fill="white", outline="#c9bcb7")
        d.text((x + 15, 504), name, font=bold, fill=INK)
        x += w + 9

def frame(caption, chat=None, reply="", picked=None, pressed=(), card=None, final=False, slide=0):
    im = Image.new("RGB", (W, H), GROUND)
    d = ImageDraw.Draw(im)
    d.text((28, 24), caption, font=title, fill=INK)
    window(d, 28, 420, "notes.txt" if final else "config.env")
    if final:
        write(d, 46, 146, real, 384, VALUES, PASTA, INK)
    else:
        write(d, 46, 146, raw, 384, VALUES, "#ffe0db", "#a01609", picked == "raw")
    window(d, 468, 464, "Your AI chat")
    if chat:
        d.rounded_rectangle((500, 142, 916, 142 + 27 * 7 + 16), 14, fill="#f1ebe8")
        write(d, 514, 152, safe, 390, TOKEN)
    if reply:
        write(d, 486, 364, reply, 430, TOKEN, picked=picked == "reply")
    if pressed:
        keys(d, pressed)
    if card:
        c = Image.open(os.path.join(TMP, card + ".png")).convert("RGB")
        c = c.resize((360, round(c.height * 360 / c.width)), Image.Resampling.LANCZOS)
        x, y = W - 360 - 20 + slide, H - c.height - 16
        mask = Image.new("L", c.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, c.width - 1, c.height - 1), 12, fill=255)
        d.rounded_rectangle((x - 3, y - 3, x + 363, y + c.height + 3), 14, fill="white")
        im.paste(c, (x, y), mask)
    return im

frames = []
add = lambda ms, *a, **k: frames.append((frame(*a, **k), ms))
def pop(card, caption, pressed, **k):
    for s in (240, 90, 20):
        add(70, caption, card=card, pressed=pressed, slide=s, **k)
    add(2100, caption, card=card, pressed=pressed, **k)

add(1700, "Your file has secrets in it")
add(1300, "Copy it", picked="raw", pressed=("Ctrl", "C"))
pop("hidden", "Hide the secrets", ("Ctrl", "Alt", "M"), picked="raw")
add(2300, "Paste into any AI", chat=True, pressed=("Ctrl", "V"))
words = answer.split(" ")
for n in range(2, len(words), 3):
    add(110, "It answers without seeing them", chat=True, reply=" ".join(words[:n]))
add(1700, "It answers without seeing them", chat=True, reply=answer)
add(1100, "Copy the answer", chat=True, reply=answer, picked="reply", pressed=("Ctrl", "C"))
pop("restored", "Bring the real values back", ("Ctrl", "Alt", "U"), chat=True, reply=answer, picked="reply")
add(3600, "Paste. Your real values are back", chat=True, reply=answer, final=True, pressed=("Ctrl", "V"))

# One palette for all frames, so nothing flickers.
strip = Image.new("RGB", (W, H * 4))
for i, n in enumerate((0, 5, 7, len(frames) - 2)):
    strip.paste(frames[n][0], (0, H * i))
palette = strip.quantize(128, dither=Image.Dither.NONE)
images = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f, _ in frames]
images[0].save(os.path.join(ROOT, "docs", "demo.gif"), save_all=True, append_images=images[1:], duration=[t for _, t in frames], loop=0, optimize=False)
print(f"{len(frames)} frames, {sum(t for _, t in frames) / 1000:.1f} seconds, {os.path.getsize(os.path.join(ROOT, 'docs', 'demo.gif')) // 1000} KB")

if os.environ.get("SHEET"):  # an overview, for checking by eye
    show = [0, 1, 5, 6, len(frames) - 6, len(frames) - 1]
    sheet = Image.new("RGB", (W * 2, H * 3))
    for i, n in enumerate(show):
        sheet.paste(images[n].convert("RGB"), ((i % 2) * W, (i // 2) * H))
    sheet.resize((W * 5 // 4, H * 15 // 8)).save(os.environ["SHEET"])
for name in os.listdir(TMP):
    os.remove(os.path.join(TMP, name))
os.rmdir(TMP)
