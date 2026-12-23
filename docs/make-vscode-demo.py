"""Draws docs/vscode-demo.gif, the picture on the VS Code Marketplace, from what
the extension really copies, pastes and says. The windows are drawings.
Windows, needs Pillow."""
import json, os, re, subprocess
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 960, 560
BG, SIDE, BAR, LINE, TEXT, DIM = "#1e1e1e", "#181818", "#252526", "#3c3c3c", "#d4d4d4", "#9a9a9a"
PASTA, INK, RED = "#ffc533", "#1f1516", "#f14c4c"
font = lambda name, size: ImageFont.truetype("C:/Windows/Fonts/" + name, size)
mono, ui, uib, title = font("consola.ttf", 19), font("segoeui.ttf", 16), font("seguisb.ttf", 18), font("seguibl.ttf", 30)

file = "DB_HOST=10.20.30.40\nDB_USER=shop\nDB_PASSWORD=hunter2\nADMIN_EMAIL=sara@acme.io\nAPI_TOKEN=9f8e7d6c5b4a3928"
answer = "[IP_1] rejects [PASSWORD_1] because it is too short. Set a longer one, then tell [EMAIL_1] to try again."
data = json.loads(subprocess.run(["node", "docs/vscode-demo-data.mjs", json.dumps([file, answer])], cwd=ROOT, capture_output=True, check=True).stdout)
safe, real, (found, copied, restored) = data["copied"], data["pasted"], data["said"]
TOKEN = r"\[[A-Z_]+_\d+\]"
VALUES = "|".join(re.escape(file[m["a"]:m["b"]]) for m in data["marks"])
assert len(data["marks"]) == 4 and not re.search(VALUES, safe) and not re.search(TOKEN, real)

def wrap(d, text, f, width):
    out = []
    for para in text.split("\n"):
        now = ""
        for word in para.split(" "):
            t = f"{now} {word}" if now else word
            if now and d.textlength(t, font=f) > width: out.append(now); now = word
            else: now = t
        out.append(now)
    return out

def body(d, x, y, text, width, pattern=None, fill=None, ink=None, picked=False, squiggle=False, numbers=False):
    for n, line in enumerate(wrap(d, text, mono, width)):
        if numbers: d.text((x - 20, y), str(n + 1), font=mono, fill="#6e7681", anchor="ra")
        if picked: d.rectangle((x - 2, y - 4, x + d.textlength(line, font=mono) + 6, y + 25), fill="#264f78")
        at = x
        for part in re.split(f"({pattern})", line) if pattern else [line]:
            w = d.textlength(part, font=mono); hit = bool(part and pattern and re.fullmatch(pattern, part))
            if hit and fill: d.rounded_rectangle((at - 2, y - 2, at + w + 2, y + 23), 5, fill=fill)
            d.text((at, y), part, font=mono, fill=(ink or TEXT) if hit else TEXT)
            if hit and squiggle:
                d.line([(at + i, y + 24 + (i // 3 % 2) * 3) for i in range(0, int(w), 3)], fill="#cca700", width=2)
            at += w
        y += 31
    return y

def toast(d, text):
    lines = wrap(d, text, ui, 372); h = 34 + 22 * len(lines); x, y = W - 446, H - 30 - h
    d.rounded_rectangle((x, y, W - 22, y + h), 7, fill="#2b2b2b", outline="#4a4a4a")
    d.ellipse((x + 15, y + 17, x + 33, y + 35), fill="#3794ff"); d.text((x + 24, y + 26), "i", font=uib, fill="white", anchor="mm")
    for i, l in enumerate(lines): d.text((x + 46, y + 14 + i * 22), l, font=ui, fill="#e6e6e6")

def keys(d, names):
    x = 24
    for i, name in enumerate(names):
        if i: d.text((x, H - 40), "+", font=uib, fill=DIM, anchor="mm"); x += 14
        w = d.textlength(name, font=uib) + 26
        d.rounded_rectangle((x, H - 58, x + w, H - 18), 8, fill="#8c8c8c"); d.rounded_rectangle((x, H - 62, x + w, H - 24), 8, fill="#f3f3f3")
        d.text((x + w / 2, H - 43), name, font=uib, fill=INK, anchor="mm"); x += w + 14

def frame(caption, tab, draw, pressed=(), say=None, chat=False):
    im = Image.new("RGB", (W, H), BG); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 66), fill=PASTA); d.text((24, 33), caption, font=title, fill=INK, anchor="lm")
    if chat:
        d.rectangle((0, 66, W, 104), fill=BAR); d.text((24, 85), "Your AI chat", font=ui, fill=DIM, anchor="lm")
    else:
        d.rectangle((0, 66, 48, H), fill=SIDE)
        for i in range(4): d.rounded_rectangle((15, 122 + i * 50, 33, 140 + i * 50), 4, outline="#6a6a6a", width=2)
        d.rectangle((48, 66, W, 104), fill=BAR); w = d.textlength(tab, font=ui) + 44
        d.rectangle((48, 66, 48 + w, 104), fill=BG); d.line((48, 67, 48 + w, 67), fill="#3794ff", width=2); d.text((70, 85), tab, font=ui, fill="#ffffff", anchor="lm")
    draw(d)
    if pressed: d.rectangle((0, H - 78, sum(d.textlength(n, font=uib) + 54 for n in pressed), H), fill=BG); keys(d, pressed)
    if say: toast(d, say)
    return im

editor = lambda **k: (lambda d: body(d, 116, 128, file, 800, VALUES, numbers=True, **k))
def chat(reply):
    def draw(d):
        d.rounded_rectangle((300, 124, 936, 124 + 31 * 5 + 24), 14, fill="#303030"); body(d, 320, 138, safe, 600, TOKEN, PASTA, INK)
        if reply: body(d, 24, 330, reply, 820, TOKEN, PASTA, INK)
    return draw
notes = lambda text: (lambda d: body(d, 116, 128, text, 780, VALUES, PASTA, INK, numbers=True))

frames = [(frame("Your file has secrets in it", ".env", editor(fill="#5a1d1d", ink="#ffb3ab")), 1800),
          (frame("Copy it for AI", ".env", editor(picked=True), ("Ctrl", "Alt", "Shift", "M")), 1100),
          (frame("Copy it for AI", ".env", editor(picked=True), ("Ctrl", "Alt", "Shift", "M"), copied), 3000),
          (frame("Paste. The AI sees placeholders", "", chat(""), ("Ctrl", "V"), chat=True), 2200)]
words = answer.split(" ")
frames += [(frame("Paste. The AI sees placeholders", "", chat(" ".join(words[:n])), chat=True), 110) for n in range(3, len(words), 3)]
frames += [(frame("Copy its answer", "", chat(answer), ("Ctrl", "C"), chat=True), 1900),
           (frame("Paste it back", "notes.md", notes(""), ("Ctrl", "Alt", "Shift", "U")), 900),
           (frame("Your real values are back", "notes.md", notes(real), ("Ctrl", "Alt", "Shift", "U"), restored), 3800),
           (frame("It can check a file for secrets, too", ".env", editor(squiggle=True), say=found), 3400)]
strip = Image.new("RGB", (W, H * 4))
for i, n in enumerate((0, 2, len(frames) - 4, len(frames) - 2)): strip.paste(frames[n][0], (0, H * i))
palette = strip.quantize(128, dither=Image.Dither.NONE)
images = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f, _ in frames]
path = os.path.join(ROOT, "docs", "vscode-demo.gif")
images[0].save(path, save_all=True, append_images=images[1:], duration=[t for _, t in frames], loop=0, optimize=False)
print(f"{len(frames)} frames, {sum(t for _, t in frames) / 1000:.1f} seconds, {os.path.getsize(path) // 1000} KB")
print(found, copied, restored, sep="\n")
if os.environ.get("SHEET"):
    show = [0, 2, 3, len(frames) - 4, len(frames) - 2, len(frames) - 1]; sheet = Image.new("RGB", (W * 2 + 10, H * 3 + 20), "#888")
    for i, n in enumerate(show): sheet.paste(images[n].convert("RGB"), ((i % 2) * (W + 10), (i // 2) * (H + 10)))
    sheet.resize((1200, 1060)).save(os.environ["SHEET"])
