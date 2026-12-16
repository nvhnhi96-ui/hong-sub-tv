"""Render game-like subtitle / screen-text images with known text, degraded like a PS Remote Play stream.
Usage: render.py <corpus.json> <outdir>  ->  <outdir>/img/<id>.png (the subtitle area or the screen-text box, at stream
resolution) and <outdir>/truth.json. Backgrounds are drawn here (no game pictures)."""
import json, random, io, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

random.seed(20261216)
CORPUS, ODIR = sys.argv[1], sys.argv[2]
OUT = os.path.join(ODIR, 'img'); os.makedirs(OUT, exist_ok=True)
WANT = {'DejaVuSans.ttf': 'sans', 'DejaVuSans-Bold.ttf': 'sans', 'LiberationSans-Regular.ttf': 'sans',
        'LiberationSans-Bold.ttf': 'sans', 'Carlito-Regular.ttf': 'sans', 'Carlito-Bold.ttf': 'sans',
        'Roboto-Regular.ttf': 'sans', 'Roboto-Medium.ttf': 'sans', 'Roboto-Bold.ttf': 'sans',
        'OpenSans-Regular.ttf': 'sans', 'OpenSans-SemiBold.ttf': 'sans', 'OpenSans-Bold.ttf': 'sans',
        'Lato-Regular.ttf': 'sans', 'Lato-Bold.ttf': 'sans', 'NotoSans-Regular.ttf': 'sans', 'NotoSans-SemiBold.ttf': 'sans',
        'NotoSans-Bold.ttf': 'sans', 'NotoSerif-Regular.ttf': 'serif', 'Caladea-Regular.ttf': 'serif', 'Caladea-Bold.ttf': 'serif'}
FONTS = {}
for dp, dn, fn in os.walk('/usr/share/fonts'):
    for f in fn:
        if f in WANT and f not in FONTS: FONTS[f] = (os.path.join(dp, f), None, WANT[f])
FONTS = [FONTS[k] for k in sorted(FONTS)]
print('fonts', len(FONTS), [os.path.basename(f[0]) for f in FONTS])

corpus = json.load(open(CORPUS))


def proc_bg():
    """a plain or bright background: the hard case of white letters on a light scene"""
    W, H = 1920, 1080
    kind = random.choice(['grad', 'bright', 'noise', 'dark'])
    if kind == 'dark':
        c = tuple(random.randint(0, 50) for _ in range(3)); im = Image.new('RGB', (W, H), c)
    elif kind == 'bright':
        c = tuple(random.randint(170, 240) for _ in range(3)); im = Image.new('RGB', (W, H), c)
    else:
        a = [random.randint(0, 255) for _ in range(3)]; b = [random.randint(0, 255) for _ in range(3)]
        g = Image.linear_gradient('L').resize((W, H)).rotate(random.choice([0, 90, 180, 270]), expand=False).resize((W, H))
        im = Image.composite(Image.new('RGB', (W, H), tuple(a)), Image.new('RGB', (W, H), tuple(b)), g)
    if kind in ('noise', 'grad'):
        n = Image.effect_noise((W // 8, H // 8), random.randint(20, 60)).resize((W, H)).convert('RGB')
        im = Image.blend(im, n, 0.25)
    return im, 'proc-' + kind


def scene():
    """a made-up scene: blurred shapes of many colours over a sky/ground gradient, like an out-of-focus game picture"""
    W, H = 960, 540
    top = [random.randint(0, 255) for _ in range(3)]; bot = [random.randint(0, 200) for _ in range(3)]
    g = Image.linear_gradient('L').resize((W, H))
    im = Image.composite(Image.new('RGB', (W, H), tuple(bot)), Image.new('RGB', (W, H), tuple(top)), g)
    d = ImageDraw.Draw(im, 'RGBA')
    for _ in range(random.randint(15, 60)):
        x, y = random.randint(-100, W), random.randint(-100, H); w, h = random.randint(20, 400), random.randint(20, 400)
        c = tuple(random.randint(0, 255) for _ in range(3)) + (random.randint(80, 255),)
        (d.ellipse if random.random() < 0.5 else d.rectangle)([x, y, x + w, y + h], fill=c)
    im = im.filter(ImageFilter.GaussianBlur(random.uniform(1, 10)))
    n = Image.effect_noise((W // 4, H // 4), random.randint(10, 40)).resize((W, H)).convert('RGB')
    im = Image.blend(im, n, random.uniform(0.05, 0.2))
    return im.resize((1920, 1080), Image.BILINEAR), 'scene'


def get_bg():
    if random.random() < 0.7: return scene()
    return proc_bg()


def font(path, px):
    f = ImageFont.truetype(path, px)
    try:
        axes = f.get_variation_axes()
        if axes:
            vals = []
            for a in axes:
                nm = a.get('name', b'')
                nm = nm.decode() if isinstance(nm, bytes) else str(nm)
                if 'eight' in nm.lower() or nm.lower() == 'wght': vals.append(random.choice([400, 500, 600, 700]))
                else: vals.append(a.get('default', a['minimum']))
            f.set_variation_by_axes(vals)
    except Exception:
        pass
    return f


def wrap(draw, text, f, maxw):
    words = text.split(' '); lines = []; cur = ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=f) <= maxw or not cur: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines


def draw_text(im, lines, f, cx, y0, lh, style, color, speaker_color):
    d = ImageDraw.Draw(im, 'RGBA')
    boxes = []
    for i, ln in enumerate(lines):
        w = d.textlength(ln, font=f); x = cx - w / 2; y = y0 + i * lh
        boxes.append((x, y, w))
    if style == 'box':  # translucent black band behind the text, like many games' subtitle background
        a = random.randint(110, 200); pad = lh * 0.25
        for x, y, w in boxes:
            d.rectangle([x - pad, y - pad * 0.4, x + w + pad, y + lh * 0.95], fill=(0, 0, 0, a))
    for (x, y, w), ln in zip(boxes, lines):
        kw = {}
        if style == 'outline': kw = dict(stroke_width=max(1, round(f.size / 18)), stroke_fill=(0, 0, 0))
        if style == 'shadow':
            o = max(1, round(f.size / 16)); d.text((x + o, y + o), ln, font=f, fill=(0, 0, 0, 200))
        if speaker_color and ':' in ln[:24] and ln is lines[0]:
            nm = ln[:ln.index(':') + 1]; rest = ln[len(nm):]
            d.text((x, y), nm, font=f, fill=speaker_color, **kw)
            d.text((x + d.textlength(nm, font=f), y), rest, font=f, fill=color, **kw)
        else:
            d.text((x, y), ln, font=f, fill=color, **kw)
    return boxes


def degrade(im, res):
    """the PS stream: the frame scaled to the stream size, then compressed"""
    if res != 1080: im = im.resize((1280, 720) if res == 720 else (1920, 1080), Image.BILINEAR)
    if random.random() < 0.4: im = im.filter(ImageFilter.GaussianBlur(random.uniform(0.3, 0.8)))
    q = random.randint(45, 88); b = io.BytesIO(); im.save(b, 'JPEG', quality=q); b.seek(0)
    return Image.open(b).convert('RGB'), q


truth = []

def make_sub(i, text):
    im, bg = get_bg()
    pth, _, kind = random.choice(FONTS)
    px = random.choice([26, 30, 34, 38, 42, 46]) if random.random() < 0.85 else random.choice([22, 24, 52])
    f = font(pth, px)
    d = ImageDraw.Draw(im)
    lines = wrap(d, text, f, random.uniform(0.5, 0.66) * 1920)[:3]
    lh = round(px * 1.3)
    style = random.choices(['outline', 'shadow', 'box', 'plain'], [0.35, 0.3, 0.2, 0.15])[0]
    color = random.choices([(255, 255, 255), (255, 236, 120), (235, 235, 235)], [0.8, 0.1, 0.1])[0]
    spk = random.choice([(255, 210, 60), (120, 200, 255), (255, 150, 60)]) if random.random() < 0.4 else None
    y0 = 1080 * random.uniform(0.80, 0.86) - lh * len(lines)
    draw_text(im, lines, f, 960, y0, lh, style, color, spk)
    res = random.choice([1080, 720])
    im, q = degrade(im, res)
    k = 1 if res == 1080 else 2 / 3
    zx0, zx1 = 1920 * random.uniform(0.1, 0.2), 1920 * random.uniform(0.8, 0.9)
    zy0 = y0 - random.uniform(10, 70); zy1 = y0 + lh * len(lines) + random.uniform(8, 50)
    z = im.crop((round(zx0 * k), round(zy0 * k), round(zx1 * k), round(min(1080, zy1) * k)))
    nm = f'sub{i:04d}'; z.save(f'{OUT}/{nm}.png')
    truth.append(dict(id=nm, set='sub', text=' '.join(lines), lines=lines, res=res, q=q, px=px,
                      font=os.path.basename(pth), kind=kind, style=style, bg=bg, speaker=bool(spk)))


def make_screen(i, text):
    """screen text (menus, prompts): one label on a panel or over the scene, read as its own box"""
    im, bg = get_bg()
    pth, _, kind = random.choice(FONTS)
    px = random.choice([20, 24, 28, 32, 36])
    if random.random() < 0.35: text_r = text.upper()
    else: text_r = text
    f = font(pth, px); d = ImageDraw.Draw(im, 'RGBA')
    w = d.textlength(text_r, font=f)
    x0 = random.uniform(80, max(81, 1840 - w)); y0 = random.uniform(80, 980)
    style = random.choices(['panel', 'outline', 'plain'], [0.5, 0.25, 0.25])[0]
    if style == 'panel':
        d.rectangle([x0 - 20, y0 - 12, x0 + w + 20, y0 + px * 1.35 + 12], fill=(10, 10, 10, random.randint(150, 230)))
    kw = dict(stroke_width=max(1, round(px / 18)), stroke_fill=(0, 0, 0)) if style == 'outline' else {}
    d.text((x0, y0), text_r, font=f, fill=random.choice([(255, 255, 255), (230, 230, 230), (255, 220, 120)]), **kw)
    res = random.choice([1080, 720])
    im, q = degrade(im, res)
    k = 1 if res == 1080 else 2 / 3
    m = px * random.uniform(0.6, 1.5)
    z = im.crop((round(max(0, x0 - m - 25) * k), round(max(0, y0 - m - 15) * k), round(min(1920, x0 + w + m + 25) * k), round(min(1080, y0 + px * 1.4 + m + 15) * k)))
    nm = f'scr{i:04d}'; z.save(f'{OUT}/{nm}.png')
    truth.append(dict(id=nm, set='screen', text=text_r, lines=[text_r], res=res, q=q, px=px,
                      font=os.path.basename(pth), kind=kind, style=style, bg=bg, speaker=False))


NS, NC = 400, 200
for i, t in enumerate(corpus['subs'][:NS]): make_sub(i, t)
for i, t in enumerate(corpus['screen'][:NC]): make_screen(i, t)
json.dump(truth, open(os.path.join(ODIR, 'truth.json'), 'w'), ensure_ascii=False, indent=0)
print(len(truth), 'images')
