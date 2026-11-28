"""
Dibuja el icono de Rubik Kids (cubo de Rubik brillante en un cielo de estrellas con un planeta) y lo guarda en PNG
para Android/iPhone (192, 512, 180 y versión "maskable") en public/. Uso: python scripts/make-icon.py
"""
import math, random
from PIL import Image, ImageDraw, ImageFilter

S = 2048  # se dibuja grande y se reduce (bordes suaves)
k = S / 512

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def background(size):
    img = Image.new('RGB', (size, size))
    px = img.load()
    top, mid, bot = (10, 14, 48), (28, 22, 92), (58, 22, 96)
    for y in range(size):
        t = y / size
        c = lerp(top, mid, t / 0.6) if t < 0.6 else lerp(mid, bot, (t - 0.6) / 0.4)
        for x in range(size): px[x, y] = c
    return img

def glow(img, center, radius, color, alpha, blur):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy = center
    d.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=color + (alpha,))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    img.alpha_composite(layer)

def draw_icon(safe=1.0):
    img = background(S).convert('RGBA')
    # nebulosas
    glow(img, (int(120 * k), int(110 * k)), int(170 * k), (126, 87, 255), 120, 60 * k)
    glow(img, (int(430 * k), int(380 * k)), int(160 * k), (255, 79, 216), 90, 60 * k)
    # estrellas
    rnd = random.Random(7)
    d = ImageDraw.Draw(img)
    for _ in range(70):
        x, y, r = rnd.uniform(0, S), rnd.uniform(0, S), rnd.uniform(1.2, 3.2) * k
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, rnd.randint(120, 255)))
    for (x, y, r) in [(80, 400, 9), (440, 90, 11), (400, 470, 7)]:  # destellos de 4 puntas
        x, y, r = x * k, y * k, r * k
        d.polygon([(x, y - 2.6 * r), (x + 0.5 * r, y - 0.5 * r), (x + 2.6 * r, y), (x + 0.5 * r, y + 0.5 * r),
                   (x, y + 2.6 * r), (x - 0.5 * r, y + 0.5 * r), (x - 2.6 * r, y), (x - 0.5 * r, y - 0.5 * r)], fill=(255, 246, 200, 255))
    # planeta con anillo (arriba a la derecha)
    px_, py_, pr = 405 * k, 118 * k, 44 * k
    ring = Image.new('RGBA', img.size, (0, 0, 0, 0)); rd = ImageDraw.Draw(ring)
    rd.ellipse([px_ - pr * 1.9, py_ - pr * 0.55, px_ + pr * 1.9, py_ + pr * 0.55], outline=(255, 226, 170, 230), width=int(7 * k))
    ring = ring.rotate(18, center=(px_, py_))
    back = ring.crop((0, 0, S, int(py_))); front = ring.crop((0, int(py_), S, S))
    img.alpha_composite(back, (0, 0))
    glow(img, (int(px_), int(py_)), int(pr * 1.3), (255, 140, 120), 110, 18 * k)
    planet = Image.new('RGBA', img.size, (0, 0, 0, 0)); pd = ImageDraw.Draw(planet)
    for i in range(40):  # degradado esférico
        t = i / 40; rr = pr * (1 - t)
        c = lerp((107, 42, 143), (255, 190, 140), t)
        ox, oy = -pr * 0.35 * t, -pr * 0.35 * t
        pd.ellipse([px_ + ox - rr, py_ + oy - rr, px_ + ox + rr, py_ + oy + rr], fill=c + (255,))
    img.alpha_composite(planet)
    img.alpha_composite(front, (0, int(py_)))

    # cubo isométrico
    C = (256 * k, (285 + (1 - safe) * 0) * k)
    sc = 1.0 * safe
    u = (-138 * k * sc, -80 * k * sc); v = (138 * k * sc, -80 * k * sc); w = (0, 160 * k * sc)
    C = (256 * k, 256 * k + 62 * k * sc)
    add = lambda p, q, a=1, b=1: (p[0] + a * q[0], p[1] + a * q[1]) if b == 1 else None
    def pt(o, e1, e2, a, b): return (o[0] + e1[0] * a + e2[0] * b, o[1] + e1[1] * a + e2[1] * b)
    glow(img, (int(C[0]), int(C[1] - 20 * k)), int(190 * k * sc), (140, 160, 255), 110, 40 * k)
    body = [pt(C, u, v, 0, 0), pt(C, u, v, 1, 0), pt(C, u, v, 1, 1), pt(C, u, v, 0, 1)]
    d = ImageDraw.Draw(img)
    outline = [C, pt(C, u, (0, 0), 1, 0), pt(C, u, v, 1, 1), pt(C, v, (0, 0), 1, 0), pt(C, v, w, 1, 1), pt(C, w, (0, 0), 1, 0), pt(C, u, w, 1, 1)]
    d.polygon([pt(C, u, (0, 0), 1, 0), pt(C, u, v, 1, 1), pt(C, v, (0, 0), 1, 0), pt(C, v, w, 1, 1), pt(C, w, (0, 0), 1, 0), pt(C, u, w, 1, 1)], fill=(22, 24, 38, 255))
    faces = [
        (C, u, v, [(255, 214, 10)] * 9, 1.0),            # arriba: amarillo
        (C, u, w, [(230, 57, 70), (230, 57, 70), (255, 140, 0), (230, 57, 70), (230, 57, 70), (230, 57, 70), (46, 204, 113), (230, 57, 70), (230, 57, 70)], 0.88),  # izquierda: rojo (con un par de despistes)
        (C, v, w, [(37, 99, 235)] * 9, 0.78),            # derecha: azul
    ]
    faces[2][3][2] = (255, 214, 10)
    g = 0.07
    for (o, e1, e2, cols, shade) in faces:
        for a in range(3):
            for b in range(3):
                c = cols[a * 3 + b]
                c = tuple(int(x * shade) for x in c)
                p = [pt(o, e1, e2, (a + g) / 3, (b + g) / 3), pt(o, e1, e2, (a + 1 - g) / 3, (b + g) / 3),
                     pt(o, e1, e2, (a + 1 - g) / 3, (b + 1 - g) / 3), pt(o, e1, e2, (a + g) / 3, (b + 1 - g) / 3)]
                d.polygon(p, fill=c + (255,))
                # brillo en la esquina de cada pegatina
                hl = [pt(o, e1, e2, (a + g + 0.03) / 3, (b + g + 0.03) / 3), pt(o, e1, e2, (a + 0.36) / 3, (b + g + 0.03) / 3), pt(o, e1, e2, (a + g + 0.03) / 3, (b + 0.36) / 3)]
                d.polygon(hl, fill=(255, 255, 255, 45))
    # borde luminoso del cubo
    d.line(outline + [outline[1]], fill=(170, 190, 255, 160), width=int(5 * k), joint='curve')
    return img

def save(img, size, path, rounded=False):
    out = img.resize((size, size), Image.LANCZOS)
    out.convert('RGB').save(path, optimize=True)

full = draw_icon()
save(full, 512, 'public/icon-512.png')
save(full, 192, 'public/icon-192.png')
save(full, 180, 'public/apple-touch-icon.png')
mask = draw_icon(safe=0.82)  # versión con margen para iconos recortados en círculo (Android)
save(mask, 512, 'public/icon-maskable-512.png')
print('ok')
