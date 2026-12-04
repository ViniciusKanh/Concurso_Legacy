"""
Gerador das cenas em pixel art do Concurso Legacy (arte original, procedural e determinística).

Saídas (em src/assets/scenes/), desenhadas em resolução nativa e exibidas a 2x com image-rendering: pixelated:
  hud-landscape.png  — entardecer: floresta, grande árvore, penhasco (o herói do jogador é sobreposto na interface),
                       cachoeira, castelo e montanhas.
  hud-library.png    — biblioteca do reino: estantes, vitral, velas, o Oráculo lendo à mesa, globo e luneta.
  stone-tile.png     — pedra da moldura (sidebar).
  wall-tile.png      — muralha escura e sutil para o fundo do app.
  banners.png        — dois estandartes rubros com brasão dourado (rodapé da sidebar).
  scroll.png         — pergaminho com pontas enroladas (lema do cabeçalho).
  forge.png          — Forja do Conhecimento (fornalha, bigorna, estante, estandarte).

Uso: python3 scripts/art/scenes.py
"""
import json
import random
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[2] / 'src' / 'assets' / 'scenes'
OUT.mkdir(parents=True, exist_ok=True)
W, H = 600, 56


def hx(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


class Canvas:
    def __init__(self, w, h, bg=(0, 0, 0, 0)):
        self.img = Image.new('RGBA', (w, h), bg)
        self.px = self.img.load()
        self.w, self.h = w, h

    def put(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[x, y] = hx(c) if isinstance(c, str) else c

    def rect(self, x0, y0, x1, y1, c):
        for y in range(max(0, y0), min(self.h, y1 + 1)):
            for x in range(max(0, x0), min(self.w, x1 + 1)):
                self.put(x, y, c)

    def hline(self, x0, x1, y, c):
        self.rect(x0, y, x1, y, c)

    def vline(self, x, y0, y1, c):
        self.rect(x, y0, x, y1, c)

    def disc(self, cx, cy, r, c, ry=None):
        ry = ry or r
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - r) - 1, int(cx + r) + 2):
                if ((x - cx) / r) ** 2 + ((y - cy) / ry) ** 2 <= 1.0:
                    self.put(x, y, c)

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[x, y]
        return None


def dither_sky(cv, bands, y0=0, y1=None):
    """Céu em faixas com transição em xadrez (dithering clássico de 16 bits)."""
    y1 = y1 if y1 is not None else cv.h - 1
    n = len(bands)
    span = (y1 - y0 + 1) / n
    for y in range(y0, y1 + 1):
        t = (y - y0) / span
        i = min(n - 1, int(t))
        frac = t - i
        for x in range(cv.w):
            c = bands[i]
            if i + 1 < n and frac > 0.72 and (x + y) % 2 == 0:
                c = bands[i + 1]
            cv.put(x, y, c)


def ridge(cv, base, amp, freq, color, seed, top_color=None, jag=1):
    rnd = random.Random(seed)
    phase = [rnd.random() * 6.28 for _ in range(3)]
    import math
    for x in range(cv.w):
        hgt = base - (amp * (0.55 * math.sin(x * freq + phase[0]) + 0.3 * math.sin(x * freq * 2.3 + phase[1]) + 0.15 * math.sin(x * freq * 5.1 + phase[2])))
        hgt += rnd.randint(0, jag) if jag else 0
        top = int(hgt)
        for y in range(top, cv.h):
            cv.put(x, y, color)
        if top_color:
            cv.put(x, top, top_color)


def pine(cv, x, base, h, dark, mid, light=None):
    for i in range(h):
        y = base - i
        half = max(0, int((h - i) * 0.42))
        if i % 3 == 0 and i > 1:
            half += 1
        for dx in range(-half, half + 1):
            cv.put(x + dx, y, mid if dx < 0 else dark)
        if light and half > 1:
            cv.put(x - half + 1, y, light)
    cv.vline(x, base, base + 1, '#3b2a24')


def round_tree(cv, cx, cy, r, dark, mid, light, trunk=('#4a2f22', '#6b4530'), trunk_h=10, seed=1):
    rnd = random.Random(seed)
    tx = cx
    cv.rect(tx - 2, cy, tx + 2, cy + trunk_h, trunk[0])
    cv.rect(tx - 2, cy, tx - 1, cy + trunk_h, trunk[1])
    for (ox, oy, rr) in [(-r * 0.6, 2, r * 0.7), (r * 0.6, 2, r * 0.7), (0, -r * 0.35, r * 0.8), (0, 2, r)]:
        cv.disc(cx + ox, cy + oy - r * 0.4, rr, dark)
    for (ox, oy, rr) in [(-r * 0.55, 0, r * 0.55), (r * 0.15, -r * 0.55, r * 0.6), (-r * 0.1, -r * 0.1, r * 0.7)]:
        cv.disc(cx + ox - 1, cy + oy - r * 0.45 - 1, rr, mid)
    for _ in range(int(r * 3)):
        a = rnd.uniform(-r * 0.9, r * 0.3)
        b = rnd.uniform(-r * 1.2, -r * 0.2)
        cv.put(int(cx + a), int(cy + b - r * 0.3), light)


def flag(cv, x, y, c='#d96c68'):
    cv.vline(x, y, y + 5, '#2b2340')
    cv.rect(x + 1, y, x + 3, y + 1, c)
    cv.put(x + 4, y, c)


def tower(cv, x0, top, x1, base, wall='#c9c3dc', shade='#9e97bb', roof='#4f6fc0', roof_d='#36508f', win='#ffd46b', cone=True, flagc='#d96c68'):
    cv.rect(x0, top, x1, base, wall)
    cv.rect(x1 - 1, top, x1, base, shade)
    for x in range(x0, x1 + 1, 2):
        cv.put(x, top - 1, wall)
    if cone:
        w = (x1 - x0) // 2 + 2
        cx = (x0 + x1) // 2
        for i in range(w + 3):
            half = max(0, w - (i * w) // (w + 2))
            cv.hline(cx - half, cx, top - 1 - i, roof)
            cv.hline(cx + 1, cx + half, top - 1 - i, roof_d)
        flag(cv, cx, top - w - 9, flagc)
    for wy in range(top + 3, base - 2, 6):
        cv.rect((x0 + x1) // 2, wy, (x0 + x1) // 2, wy + 1, win)


def landscape():
    cv = Canvas(W, H)
    dither_sky(cv, ['#26306b', '#33397d', '#493f8c', '#664796', '#8a4f96', '#b85f8b', '#df7f78', '#f2a66f', '#f7c97f'], 0, 40)
    rnd = random.Random(7)
    for _ in range(70):
        x, y = rnd.randrange(W), rnd.randrange(0, 16)
        cv.put(x, y, '#fff3d6' if rnd.random() < 0.3 else '#c9c3ff')
    # nuvens finas no poente
    for cx, cy, ln in [(120, 18, 40), (260, 12, 30), (470, 20, 46), (560, 9, 24)]:
        cv.hline(cx, cx + ln, cy, '#f4b38a')
        cv.hline(cx + 6, cx + ln - 8, cy - 1, '#f9cf9f')
        cv.hline(cx + 4, cx + ln + 3, cy + 1, '#c9708b')
    # lua
    cv.disc(520, 8, 3.5, '#fff3d6')
    cv.disc(521, 7, 2.5, '#fffaf0')
    # montanhas
    ridge(cv, 30, 9, 0.035, '#5a4f99', 11, '#7468b5', 0)
    ridge(cv, 35, 6, 0.06, '#463f84', 12, None, 0)
    # castelo distante (centro-direita), sobre a colina
    ridge_y = 38
    cv.disc(420, 44, 34, '#3d3a7a', 9)
    cx = 395
    cv.rect(cx, 26, cx + 52, ridge_y, '#c9c3dc')
    cv.rect(cx + 50, 26, cx + 52, ridge_y, '#9e97bb')
    for x in range(cx, cx + 53, 3):
        cv.put(x, 25, '#c9c3dc')
    tower(cv, cx - 4, 20, cx + 5, ridge_y)
    tower(cv, cx + 47, 20, cx + 56, ridge_y)
    tower(cv, cx + 19, 12, cx + 31, ridge_y, flagc='#e9b95e')
    tower(cv, cx + 10, 22, cx + 16, 26, cone=True)
    tower(cv, cx + 35, 22, cx + 41, 26, cone=True)
    cv.rect(cx + 23, 31, cx + 27, ridge_y, '#5b3b2a')
    cv.hline(cx + 23, cx + 27, 31, '#3a2a40')
    for wx in (cx + 8, cx + 14, cx + 38, cx + 44):
        cv.rect(wx, 30, wx, 31, '#ffd46b')
    # floresta média
    ridge(cv, 40, 3, 0.12, '#2c4a5a', 13, None, 1)
    rnd = random.Random(21)
    for x in range(0, W, 4):
        if 388 <= x <= 452:
            continue
        pine(cv, x + rnd.randint(0, 2), 42 + rnd.randint(-1, 1), rnd.randint(8, 13), '#203a46', '#2c5160', '#3e6b72')
    # rio e cachoeira
    for y in range(46, H):
        for x in range(300, W):
            pass
    # chão principal (colina gramada à frente)
    ridge(cv, 49, 2, 0.05, '#2f6b45', 31, '#5fa863', 0)
    for x in range(0, W):
        for y in range(H):
            p = cv.get(x, y)
            if p == hx('#2f6b45') and y > 51 and (x * 7 + y * 3) % 11 == 0:
                cv.put(x, y, '#275a3b')
    # rio que desce da cachoeira e cruza a frente
    import math
    for x in range(330, W):
        yc = 50 + int(2 * math.sin(x * 0.04))
        for y in range(yc, min(H, yc + 4)):
            cv.put(x, y, '#5a8fd6' if (x + y) % 5 else '#a8d2ff')
        cv.hline(x, x, yc - 1, '#8fc0f0')
    # penhasco do herói (rocha), x 300..360
    rock = [(300, 56), (302, 34), (308, 30), (318, 28), (336, 28), (348, 31), (356, 36), (362, 56)]
    poly = Image.new('L', (W, H), 0)
    ImageDraw.Draw(poly).polygon(rock, fill=255)
    pm = poly.load()
    for y in range(H):
        for x in range(296, 366):
            if pm[x, y]:
                n = ((x * 73856093) ^ (y * 19349663)) % 100
                c = '#6d6487'
                if x > 346 or n < 14:
                    c = '#564e74'
                if y < 31 or (x < 308 and n > 55) or n > 93:
                    c = '#8a82a6'
                cv.put(x, y, c)
    for x in range(304, 352):
        cv.put(x, 28 if 308 <= x <= 346 else 30, '#5fa863')
        cv.put(x, 27 if 312 <= x <= 340 else 29, '#7cc46f')
    for (a, b) in [(310, 38), (322, 44), (340, 41), (330, 50), (316, 52)]:
        cv.hline(a, a + 5, b, '#463f60')
    # cachoeira saindo do penhasco à direita
    for y in range(34, 51):
        for x in range(362, 370):
            cv.put(x, y, '#e7f4ff' if (y * 3 + x) % 4 == 0 else ('#9cc9f2' if x % 2 else '#6ea5e3'))
    for x in range(358, 376):
        cv.put(x, 50, '#ffffff' if x % 2 else '#cfe8ff')
        cv.put(x, 49, '#e7f4ff' if x % 3 == 0 else cv.get(x, 49))
    # grande árvore à esquerda do penhasco
    round_tree(cv, 262, 32, 15, '#24543a', '#2f7a4a', '#7cc46f', trunk_h=17, seed=5)
    round_tree(cv, 238, 38, 9, '#1f4532', '#2b6743', '#68b36a', trunk_h=12, seed=6)
    # pinheiros e arbustos do primeiro plano
    rnd = random.Random(44)
    for x in list(range(0, 220, 9)) + list(range(470, W, 10)):
        pine(cv, x + rnd.randint(0, 3), 55, rnd.randint(11, 18), '#183a2b', '#22513a', '#3d7d55')
    for x in range(0, W, 7):
        cv.disc(x + rnd.randint(0, 3), 55, 3, '#1f4b33', 2)
    # flores
    for _ in range(40):
        x = rnd.randrange(370, W)
        y = rnd.randint(52, 55)
        if cv.get(x, y) and cv.get(x, y)[2] < 120:
            cv.put(x, y, rnd.choice(['#f7c97f', '#e9b95e', '#ffffff', '#d96c68']))
    return cv.img


def library():
    cv = Canvas(W, H, hx('#1a1530'))
    # parede de pedra escura
    for y in range(H):
        for x in range(W):
            row = y // 6
            off = 6 if row % 2 else 0
            mortar = y % 6 == 0 or (x + off) % 12 == 0
            cv.put(x, y, '#231c3d' if mortar else ('#2c2450' if (x // 12 + row) % 3 else '#30285a'))
    # arcos/colunas
    for cx in (90, 210, 390, 510):
        cv.rect(cx - 3, 0, cx + 3, H, '#3a3168')
        cv.vline(cx - 3, 0, H, '#4a3f80')
        cv.vline(cx + 3, 0, H, '#251e48')
    # estantes
    rnd = random.Random(3)
    book_cols = ['#9c3b3b', '#d96c68', '#3f6fa8', '#75a9df', '#2f7d55', '#65b987', '#6b4fb0', '#a48cd9', '#e9b95e', '#c98a3a', '#e7d6ae']

    def shelf(x0, x1, top, bottom):
        cv.rect(x0 - 2, top - 3, x1 + 2, bottom, '#4a2f22')
        cv.rect(x0 - 2, top - 3, x1 + 2, top - 2, '#7a4f33')
        cv.vline(x0 - 2, top - 3, bottom, '#6b4530')
        cv.vline(x1 + 2, top - 3, bottom, '#36231a')
        y = top
        while y + 9 <= bottom:
            x = x0
            while x < x1:
                bw = rnd.choice([2, 2, 3, 3, 4])
                bh = rnd.randint(6, 8)
                c = rnd.choice(book_cols)
                if rnd.random() < 0.06:
                    x += bw
                    continue
                cv.rect(x, y + 8 - bh, min(x1, x + bw - 1), y + 7, c)
                cv.put(x, y + 8 - bh + 1, '#ffe29a' if bw > 2 and rnd.random() < 0.5 else c)
                cv.vline(min(x1, x + bw - 1), y + 8 - bh, y + 7, '#1b1530')
                x += bw
            cv.rect(x0 - 2, y + 8, x1 + 2, y + 9, '#6b4530')
            cv.hline(x0 - 2, x1 + 2, y + 8, '#8a5a3a')
            y += 10

    shelf(4, 80, 6, 50)
    shelf(100, 200, 6, 50)
    shelf(400, 500, 6, 50)
    shelf(520, 596, 6, 50)
    # vitral central (arco) entre 220 e 380
    cx, top = 300, 3
    for y in range(top, 48):
        for x in range(232, 369):
            dx = (x - cx) / 68
            arch_top = top + int(22 * (1 - (1 - dx * dx) ** 0.5)) if abs(dx) <= 1 else 999
            if y >= arch_top:
                cell = ((x - 232) // 9 + (y // 7)) % 4
                c = ['#2c5fb3', '#4f8ae0', '#7ab8ff', '#3c74cf'][cell]
                if (x - 232) % 9 == 0 or y % 7 == 0:
                    c = '#1b1530'
                cv.put(x, y, c)
    for y in range(3, 48):
        for x in (231, 232, 368, 369):
            cv.put(x, y, '#4a3f80')
    cv.rect(226, 46, 374, 49, '#4a3f80')
    cv.hline(226, 374, 46, '#6a5fa6')
    # brilho do vitral
    cv.disc(300, 22, 8, '#1b1530')
    cv.disc(300, 22, 7, '#e9b95e')
    cv.disc(300, 22, 5, '#ffe29a')
    for a in range(8):
        import math
        cv.put(300 + round(6 * math.cos(a * 0.785)), 22 + round(6 * math.sin(a * 0.785)), '#9c3b3b')
    cv.disc(300, 22, 2, '#ffffff')
    # piso
    for y in range(49, H):
        for x in range(W):
            cv.put(x, y, '#3b2a24' if (x // 8 + y) % 2 else '#4a3428')
    cv.hline(0, W - 1, 49, '#6b4530')
    # velas e candelabros
    def candle(x, y, h=5):
        cv.rect(x, y - h, x + 1, y, '#f3e7c9')
        cv.put(x, y - h - 1, '#ffd46b')
        cv.put(x + 1, y - h - 2, '#ff9a3d')
        cv.put(x, y - h - 2, '#fff3d6')
        for dx in range(-3, 5):
            for dy in range(-4, 2):
                if dx * dx + dy * dy < 10:
                    p = cv.get(x + dx, y - h - 2 + dy)
                    if p and p[0] < 120:
                        cv.put(x + dx, y - h - 2 + dy, (min(255, p[0] + 40), min(255, p[1] + 25), p[2], 255))
    for x in (222, 378):
        cv.rect(x - 4, 40, x + 5, 41, '#9a6b25')
        cv.vline(x, 41, 48, '#9a6b25')
        candle(x - 3, 39, 4)
        candle(x + 3, 39, 5)
    # mesa do Oráculo
    cv.rect(320, 38, 372, 41, '#6b4530')
    cv.hline(320, 372, 38, '#8a5a3a')
    cv.rect(324, 42, 326, 48, '#4a2f22')
    cv.rect(366, 42, 368, 48, '#4a2f22')
    # livros sobre a mesa
    cv.rect(352, 34, 362, 37, '#9c3b3b')
    cv.hline(352, 362, 34, '#d96c68')
    cv.rect(354, 31, 361, 33, '#3f6fa8')
    candle(366, 37, 4)
    # Oráculo (mago) sentado lendo — originais deste projeto
    wiz = [
        "......VV......",
        ".....VVVV.....",
        "....VVVVVV....",
        "...VVVVVVVV...",
        "..YYYYYYYYYY..",
        "....SSSSSS....",
        "...SKSSSSKS...",
        "...WWWSSWWW...",
        "..VWWWWWWWWV..",
        ".VVVWWWWWWVVV.",
        ".VVVVWWWWVVVV.",
        "VVVVRRRRRRVVVV",
        "VVVSRrrrrRSVVV",
        "VVVVRRRRRRVVVV",
        "VVVVVVVVVVVVVV",
    ]
    pal = {'V': '#6b4fb0', 'Y': '#e9b95e', 'S': '#f2c7a0', 'K': '#1b1530', 'W': '#f3f0ff', 'R': '#9c3b3b', 'r': '#f3e7c9'}
    shade = {'V': '#4f3a8a'}
    for j, row in enumerate(wiz):
        for i, ch in enumerate(row):
            if ch in pal:
                c = shade[ch] if ch in shade and i > 9 else pal[ch]
                cv.put(330 + i, 24 + j, c)
    # contorno do mago
    base = cv.img.copy()
    bp = base.load()
    for j in range(len(wiz)):
        for i, ch in enumerate(wiz[j]):
            if ch == '.':
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ii, jj = i + dx, j + dy
                    if 0 <= jj < len(wiz) and 0 <= ii < len(wiz[0]) and wiz[jj][ii] != '.':
                        cv.put(330 + i, 24 + j, '#1b1530')
                        break
    # globo e luneta à direita
    cv.disc(470, 40, 5, '#3f6fa8')
    cv.disc(469, 39, 3, '#65b987')
    cv.rect(469, 45, 471, 48, '#9a6b25')
    cv.rect(465, 48, 475, 48, '#9a6b25')
    for i in range(14):
        cv.rect(530 + i, 30 - i // 2, 531 + i, 31 - i // 2, '#c98a3a')
    cv.vline(536, 28, 48, '#4a2f22')
    cv.line = None
    # vinheta suave nas bordas
    for y in range(H):
        for x in range(W):
            p = cv.get(x, y)
            d = min(x, W - 1 - x)
            if d < 14:
                k = 0.55 + 0.45 * d / 14
                cv.put(x, y, (int(p[0] * k), int(p[1] * k), int(p[2] * k), 255))
    return cv.img


def stone_tile():
    cv = Canvas(32, 32)
    rnd = random.Random(9)
    stones = ['#4b4868', '#555274', '#433f5f', '#5c5a7c']
    for y in range(32):
        for x in range(32):
            row = y // 8
            off = 8 if row % 2 else 0
            bx = (x + off) % 16
            by = y % 8
            if by == 7 or bx == 15:
                c = '#26233a'
            else:
                idx = ((x + off) // 16 + row * 3) % len(stones)
                c = stones[idx]
                if by == 0 or bx == 0:
                    c = '#6d6a8e'
                elif by == 6 or bx == 14:
                    c = '#36334f'
                elif rnd.random() < 0.06:
                    c = '#3c3957'
            cv.put(x, y, c)
    return cv.img


def wall_tile():
    cv = Canvas(32, 32)
    rnd = random.Random(10)
    for y in range(32):
        for x in range(32):
            row = y // 8
            off = 8 if row % 2 else 0
            bx = (x + off) % 16
            by = y % 8
            if by == 7 or bx == 15:
                c = '#14172a'
            else:
                c = '#191c30' if ((x + off) // 16 + row) % 2 else '#1a1e33'
                if by == 0:
                    c = '#1d2137'
                elif rnd.random() < 0.04:
                    c = '#171a2c'
            cv.put(x, y, c)
    return cv.img


def banners():
    cv = Canvas(64, 44)
    cv.rect(2, 1, 61, 2, '#9a6b25')
    cv.hline(2, 61, 1, '#ffe29a')
    cv.put(1, 1, '#e9b95e')
    cv.put(62, 1, '#e9b95e')
    for bx in (8, 38):
        w = 18
        for y in range(3, 40):
            tip = 0
            if y > 32:
                tip = y - 32
            for x in range(bx, bx + w):
                rel = x - bx
                if y > 32 and abs(rel - w // 2 + 0.5) < tip * 1.3 - 0:
                    continue
                c = '#9c3b3b'
                if rel in (0, w - 1):
                    c = '#e9b95e'
                elif rel in (1,):
                    c = '#d96c68'
                elif rel == w - 2:
                    c = '#7a2a2a'
                cv.put(x, y, c)
        for x in range(bx, bx + w):
            cv.put(x, 3, '#e9b95e')
            cv.put(x, 4, '#9a6b25')
        # brasão: escudo dourado com estrela
        cx = bx + w // 2
        for y in range(12, 25):
            half = 5 if y < 20 else 5 - (y - 19)
            for x in range(cx - half, cx + half):
                cv.put(x, y, '#e9b95e' if x < cx + half - 1 else '#9a6b25')
        for (x, y) in [(cx - 1, 14), (cx, 14), (cx - 3, 16), (cx - 2, 16), (cx - 1, 16), (cx, 16), (cx + 1, 16), (cx + 2, 16), (cx - 2, 17), (cx - 1, 17), (cx, 17), (cx + 1, 17), (cx - 1, 15), (cx, 15), (cx - 2, 18), (cx + 1, 18)]:
            cv.put(x, y, '#9c3b3b')
        cv.put(cx - 1, 11, '#ffe29a')
        cv.put(cx, 11, '#ffe29a')
    return cv.img


def scroll():
    w, h = 150, 22
    cv = Canvas(w, h)
    body = '#f3e7c9'
    for y in range(3, h - 3):
        for x in range(8, w - 8):
            c = body
            if y in (3, h - 4):
                c = '#d6c08e'
            elif (x * 13 + y * 7) % 37 == 0:
                c = '#e7d6ae'
            cv.put(x, y, c)
    # bordas rasgadas
    rnd = random.Random(4)
    for x in range(8, w - 8):
        if rnd.random() < 0.3:
            cv.put(x, 3, (0, 0, 0, 0))
        if rnd.random() < 0.3:
            cv.put(x, h - 4, (0, 0, 0, 0))
    # rolos nas pontas
    for side in (0, 1):
        x0 = 1 if side == 0 else w - 10
        for y in range(1, h - 1):
            for x in range(x0, x0 + 9):
                rel = x - x0
                c = '#e7d6ae'
                if rel in (0, 8) or y in (1, h - 2):
                    c = '#9a6b25'
                elif rel in (1, 2):
                    c = '#fff6dc' if side == 0 else '#d6c08e'
                elif rel in (6, 7):
                    c = '#b89a63'
                cv.put(x, y, c)
    # contorno
    base = cv.img.copy().load()
    for y in range(h):
        for x in range(w):
            if base[x, y][3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    xx, yy = x + dx, y + dy
                    if 0 <= xx < w and 0 <= yy < h and base[xx, yy][3] and base[xx, yy][:3] != (27, 21, 48):
                        cv.put(x, y, '#1b1530')
                        break
    return cv.img


def login_scene():
    """Cena de fundo das telas de acesso (480×270, 16:9): castelo no alto, caminho, cachoeira e floresta."""
    import math
    cv = Canvas(480, 270)
    dither_sky(cv, ['#1a1f52', '#232a66', '#33367a', '#4a3f8c', '#6a4796', '#8f5196', '#b8608c', '#df7f78', '#f2a66f', '#f7c97f'], 0, 175)
    rnd = random.Random(17)
    for _ in range(140):
        x, y = rnd.randrange(480), rnd.randrange(0, 90)
        cv.put(x, y, '#fff3d6' if rnd.random() < 0.25 else '#c9c3ff')
        if rnd.random() < 0.06:
            cv.put(x + 1, y, '#c9c3ff'); cv.put(x - 1, y, '#c9c3ff'); cv.put(x, y + 1, '#c9c3ff'); cv.put(x, y - 1, '#c9c3ff')
    cv.disc(398, 46, 13, '#f7e6b8')
    cv.disc(402, 43, 11, '#fff6dc')
    cv.disc(394, 50, 2, '#e8d29a'); cv.disc(404, 47, 1.5, '#e8d29a')
    for cx, cy, ln in [(40, 96, 70), (300, 70, 60), (150, 118, 54), (380, 112, 64)]:
        cv.hline(cx, cx + ln, cy, '#f4b38a'); cv.hline(cx + 8, cx + ln - 10, cy - 1, '#f9cf9f'); cv.hline(cx + 5, cx + ln + 4, cy + 1, '#c9708b')
    # montanhas em camadas
    sub = Canvas(480, 270)
    def ridge_full(base, amp, freq, color, seed, top=None):
        r = random.Random(seed); ph = [r.random() * 6.28 for _ in range(3)]
        for x in range(480):
            h = base - amp * (0.55 * math.sin(x * freq + ph[0]) + 0.3 * math.sin(x * freq * 2.3 + ph[1]) + 0.15 * math.sin(x * freq * 5.1 + ph[2]))
            t = int(h)
            for y in range(t, 270):
                cv.put(x, y, color)
            if top:
                cv.put(x, t, top)
    ridge_full(150, 26, 0.018, '#5a4f99', 3, '#7468b5')
    ridge_full(168, 16, 0.03, '#463f84', 4)
    # colina do castelo
    cv.disc(240, 236, 120, '#3d3a7a', 70)
    # castelo central
    cx = 196
    cv.rect(cx, 128, cx + 88, 176, '#c9c3dc'); cv.rect(cx + 84, 128, cx + 88, 176, '#9e97bb')
    for x in range(cx, cx + 89, 4):
        cv.rect(x, 125, x + 1, 127, '#c9c3dc')
    tower(cv, cx - 10, 112, cx + 6, 176)
    tower(cv, cx + 82, 112, cx + 98, 176)
    tower(cv, cx + 33, 92, cx + 55, 176, flagc='#e9b95e')
    tower(cv, cx + 16, 116, cx + 26, 128)
    tower(cv, cx + 62, 116, cx + 72, 128)
    cv.rect(cx + 38, 150, cx + 50, 176, '#5b3b2a'); cv.hline(cx + 38, cx + 50, 150, '#3a2a40')
    for x in range(cx + 39, cx + 50, 3):
        cv.vline(x, 152, 175, '#4a2f22')
    for wx, wy in [(cx + 12, 140), (cx + 24, 140), (cx + 64, 140), (cx + 76, 140), (cx + 44, 104), (cx + 44, 116)]:
        cv.rect(wx, wy, wx + 1, wy + 3, '#ffd46b')
    # floresta média
    rnd = random.Random(29)
    for x in range(0, 480, 5):
        if 170 <= x <= 310:
            continue
        pine(cv, x + rnd.randint(0, 3), 190 + rnd.randint(-3, 3), rnd.randint(14, 22), '#203a46', '#2c5160', '#3e6b72')
    # campo
    ridge_full(200, 6, 0.02, '#2f6b45', 31, '#5fa863')
    for y in range(201, 270):
        for x in range(480):
            if (x * 7 + y * 13) % 29 == 0 and cv.get(x, y)[:3] == (0x2f, 0x6b, 0x45):
                cv.put(x, y, '#275a3b')
    # caminho sinuoso até o portão
    for y in range(176, 270):
        t = (y - 176) / 94
        cxp = 240 + int(26 * math.sin(t * 3.2)) - int(10 * t)
        half = 3 + int(t * 16)
        for x in range(cxp - half, cxp + half + 1):
            c = '#c9a46a' if (x + y) % 7 else '#b08a52'
            if x in (cxp - half, cxp + half):
                c = '#8a6a3a'
            cv.put(x, y, c)
    # penhasco e cachoeira à esquerda
    rock = [(0, 270), (0, 150), (20, 140), (54, 146), (78, 160), (92, 182), (98, 270)]
    poly = Image.new('L', (480, 270), 0); ImageDraw.Draw(poly).polygon(rock, fill=255); pm = poly.load()
    for y in range(270):
        for x in range(0, 100):
            if pm[x, y]:
                n = ((x * 73856093) ^ (y * 19349663)) % 100
                c = '#6d6487'
                if x > 84 or n < 14: c = '#564e74'
                if n > 92: c = '#8a82a6'
                cv.put(x, y, c)
    for x in range(0, 70):
        cv.put(x, 140 + (x // 10) % 3 if x < 22 else 143 + (x - 22) // 6, '#7cc46f')
    for y in range(150, 236):
        for x in range(52, 64):
            cv.put(x, y, '#e7f4ff' if (y * 3 + x) % 5 == 0 else ('#9cc9f2' if x % 2 else '#6ea5e3'))
    for x in range(44, 74):
        cv.put(x, 236, '#ffffff' if x % 2 else '#cfe8ff'); cv.put(x, 237, '#cfe8ff')
    for x in range(40, 150):
        yc = 238 + int(4 * math.sin(x * 0.05))
        for y in range(yc, min(270, yc + 7)):
            cv.put(x, y, '#5a8fd6' if (x + y) % 6 else '#a8d2ff')
    # árvores grandes nas bordas
    round_tree(cv, 430, 200, 26, '#24543a', '#2f7a4a', '#7cc46f', trunk_h=30, seed=8)
    round_tree(cv, 120, 214, 18, '#1f4532', '#2b6743', '#68b36a', trunk_h=24, seed=9)
    rnd = random.Random(55)
    for x in list(range(0, 480, 11)):
        pine(cv, x + rnd.randint(0, 4), 269, rnd.randint(16, 26), '#183a2b', '#22513a', '#3d7d55')
    for _ in range(80):
        x = rnd.randrange(150, 470); y = rnd.randint(205, 262)
        p = cv.get(x, y)
        if p and p[1] > 90 and p[0] < 120:
            cv.put(x, y, rnd.choice(['#f7c97f', '#e9b95e', '#ffffff', '#d96c68', '#a48cd9']))
    return cv.img

JOURNEY_STOPS = [
    # (chave, x, y) — pontos do caminho, do início (sul) à aprovação (norte), em pixels da cena 480×270
    ('edital', 330, 236),
    ('plano', 236, 222),
    ('fundamentos', 120, 208),
    ('disciplinas', 168, 160),
    ('questoes', 300, 168),
    ('revisoes', 236, 128),
    ('simulados', 118, 98),
    ('reta_final', 360, 86),
    ('aprovacao', 240, 46),
]


def journey_map():
    """Mapa da Jornada (480×270): ilha com caminho pontilhado e marcos de cada etapa da preparação."""
    import math
    W2, H2 = 480, 270
    cv = Canvas(W2, H2)
    # mar com ondas
    for y in range(H2):
        for x in range(W2):
            c = '#2c5fb3' if (x // 3 + y // 2) % 9 else '#4f8ae0'
            if (x * 3 + y * 7) % 53 == 0:
                c = '#a8d2ff'
            cv.put(x, y, c)
    # ilha (forma orgânica)
    poly = Image.new('L', (W2, H2), 0)
    pts = []
    for a in range(0, 360, 6):
        r = math.radians(a)
        rad = 1 + 0.08 * math.sin(r * 3 + 1) + 0.05 * math.sin(r * 7 + 2)
        pts.append((240 + math.cos(r) * 228 * rad, 148 + math.sin(r) * 122 * rad))
    ImageDraw.Draw(poly).polygon(pts, fill=255)
    pm = poly.load()
    rnd = random.Random(101)
    for y in range(H2):
        for x in range(W2):
            if pm[x, y]:
                edge = not (pm[min(W2 - 1, x + 3), y] and pm[max(0, x - 3), y] and pm[x, min(H2 - 1, y + 3)] and pm[x, max(0, y - 3)])
                if edge:
                    cv.put(x, y, '#e8d29a')
                else:
                    cv.put(x, y, '#5fa863' if (x * 5 + y * 3) % 17 else '#4e9a62')
    # falésias ao sul
    for x in range(W2):
        for y in range(H2 - 1, 0, -1):
            if pm[x, y]:
                for k in range(1, 5):
                    if y + k < H2 and not pm[x, y + k]:
                        cv.put(x, y + k, '#7a6a8a' if k < 3 else '#564e74')
                break
    # montanhas ao norte/leste
    for (mx, my, w, h, c1, c2) in [(400, 70, 46, 40, '#6d6487', '#8a82a6'), (440, 100, 34, 30, '#564e74', '#8a82a6'), (330, 60, 30, 28, '#6d6487', '#9e97bb'), (60, 74, 34, 30, '#6d6487', '#9e97bb')]:
        for i in range(h):
            half = int(w * (i / h) / 2)
            cv.hline(mx - half, mx, my - h + i, c2)
            cv.hline(mx + 1, mx + half, my - h + i, c1)
        for i in range(6):
            half = int(w * (i / h) / 2)
            cv.hline(mx - half, mx + half, my - h + i, '#f3f0ff')
    # rio do norte ao sul
    for t in range(0, 400):
        u = t / 400
        x = int(420 - 160 * u + 22 * math.sin(u * 7))
        y = int(40 + 200 * u)
        for k in range(-2, 3):
            if pm[min(W2 - 1, max(0, x + k)), y]:
                cv.put(x + k, y, '#6ea5e3' if (x + y + k) % 4 else '#a8d2ff')
    # florestas
    rnd = random.Random(7)
    for _ in range(170):
        x, y = rnd.randrange(30, 450), rnd.randrange(40, 250)
        if pm[x, y] and all(abs(x - sx) > 26 or abs(y - sy) > 20 for _, sx, sy in JOURNEY_STOPS):
            pine(cv, x, y, rnd.randint(7, 11), '#183a2b', '#22513a', '#3d7d55')
    # caminho pontilhado entre as paradas
    stops = JOURNEY_STOPS
    for (a, b) in zip(stops, stops[1:]):
        (_, x0, y0), (_, x1, y1) = a, b
        steps = int(max(abs(x1 - x0), abs(y1 - y0)))
        for i in range(0, steps, 5):
            t = i / steps
            x = x0 + (x1 - x0) * t + 6 * math.sin(t * math.pi)
            y = y0 + (y1 - y0) * t
            cv.disc(x, y, 1.6, '#f3e7c9')
            cv.put(int(x) + 1, int(y) + 1, '#b08a52')
    # marcos (pequenas construções) em cada parada, desenhados um pouco acima do ponto
    def house(x, y, roof='#d96c68'):
        cv.rect(x - 4, y - 4, x + 4, y + 2, '#e7d6ae'); cv.rect(x + 3, y - 4, x + 4, y + 2, '#b8a070')
        for i in range(5):
            cv.hline(x - 5 + i, x + 5 - i, y - 5 - i, roof)
        cv.rect(x - 1, y - 1, x, y + 2, '#4a2f22')
    def mill(x, y):
        house(x, y, '#9c3b3b')
        for k in range(-7, 8):
            cv.put(x + k, y - 9 + k // 2, '#e7d6ae'); cv.put(x + k, y - 9 - k // 2, '#e7d6ae')
    lm = {s[0]: (s[1], s[2]) for s in stops}
    x, y = lm['edital']; house(x - 12, y - 8); mill(x + 12, y - 10); house(x + 2, y - 14, '#75a9df')
    x, y = lm['plano']
    cv.rect(x - 9, y - 22, x + 9, y - 6, '#8a82a6'); cv.rect(x - 5, y - 18, x + 5, y - 6, '#00e5ff'); cv.rect(x - 3, y - 16, x + 3, y - 6, '#9cf3ff')
    for i in range(9): cv.hline(x - 9 + i // 2, x + 9 - i // 2, y - 23 - i // 3, '#6d6487')
    x, y = lm['fundamentos']; tower(cv, x - 14, y - 26, x - 6, y - 8); tower(cv, x - 4, y - 32, x + 6, y - 8, roof='#3f6fa8'); tower(cv, x + 8, y - 24, x + 15, y - 8)
    x, y = lm['disciplinas']; tower(cv, x - 8, y - 26, x + 2, y - 8, roof='#6b4fb0'); tower(cv, x + 4, y - 20, x + 11, y - 8, roof='#6b4fb0')
    x, y = lm['questoes']
    cv.rect(x - 10, y - 18, x + 10, y - 8, '#9e97bb'); cv.rect(x - 2, y - 26, x + 2, y - 18, '#9e97bb')
    for i in range(4): cv.hline(x - 3 + i, x + 3 - i, y - 27 - i, '#3f6fa8')
    x, y = lm['revisoes']
    cv.rect(x - 14, y - 16, x + 14, y - 6, '#e7d6ae'); cv.disc(x, y - 18, 9, '#3f6fa8', 7); cv.disc(x - 2, y - 20, 4, '#75a9df', 3)
    for cx in range(x - 12, x + 13, 6): cv.vline(cx, y - 15, y - 7, '#b8a070')
    x, y = lm['simulados']
    for k in range(0, 26):
        cv.vline(x - 13 + k, y - 18 + abs(13 - k) // 4, y - 6, '#c9a46a' if k % 3 else '#8a6a3a')
    cv.disc(x, y - 12, 7, '#6b4530', 4)
    x, y = lm['reta_final']
    for i in range(22):
        half = int(16 * (i / 22))
        cv.hline(x - half, x + half, y - 30 + i, '#3a3060')
    tower(cv, x - 4, y - 34, x + 4, y - 12, wall='#5a4f7a', shade='#3a3060', roof='#9c3b3b', roof_d='#7a2a2a', win='#ff6b3d')
    x, y = lm['aprovacao']
    tower(cv, x - 22, y - 26, x - 12, y - 4); tower(cv, x + 12, y - 26, x + 22, y - 4)
    tower(cv, x - 7, y - 36, x + 7, y - 4, flagc='#e9b95e')
    cv.rect(x - 12, y - 16, x + 12, y - 4, '#c9c3dc'); cv.rect(x - 2, y - 10, x + 2, y - 4, '#5b3b2a')
    # barco e nuvens
    cv.rect(430, 236, 452, 240, '#6b4530'); cv.vline(440, 222, 236, '#4a2f22'); cv.rect(441, 223, 449, 233, '#f3f0ff')
    for cx, cy in [(40, 30), (150, 18), (440, 160), (20, 200)]:
        cv.disc(cx, cy, 10, '#f3f0ff', 4); cv.disc(cx + 9, cy - 2, 7, '#ffffff', 4)
    return cv.img


def skill_tree_bg():
    """Fundo da Árvore de Habilidades (320×240): árvore ancestral de copa lilás em floresta noturna."""
    import math
    W2, H2 = 320, 240
    cv = Canvas(W2, H2)
    dither_sky(cv, ['#10142c', '#161c3c', '#1d244c', '#252d5a', '#2d3566'], 0, H2 - 1)
    rnd = random.Random(31)
    for _ in range(60):
        cv.put(rnd.randrange(W2), rnd.randrange(0, 60), '#c9c3ff')
    for x in range(0, W2, 9):
        pine(cv, x + rnd.randint(0, 4), 238, rnd.randint(36, 70), '#0f1628', '#152036', None)
    for x in range(4, W2, 13):
        pine(cv, x + rnd.randint(0, 5), 238, rnd.randint(20, 34), '#14203a', '#1b2a48', None)
    # galhos (antes da copa, para ficarem por baixo)
    def limb(x0, y0, ang, ln, w):
        for i in range(ln):
            t = i / ln
            x = x0 + math.cos(ang) * i
            y = y0 - math.sin(ang) * i - 10 * t * t
            ww = max(1, int(w * (1 - t * 0.7)))
            cv.rect(int(x) - ww, int(y) - ww, int(x) + ww, int(y) + ww, '#4a2f22')
            cv.put(int(x) - ww, int(y), '#6b4530')
    for ang, ln in [(2.5, 70), (0.64, 70), (2.0, 55), (1.14, 55), (1.57, 40)]:
        limb(160, 118, ang, ln, 5)
    # copa em camadas: sombra, corpo, brilho e contorno
    blobs = []
    for _ in range(70):
        ang = rnd.uniform(0, math.pi)
        rad = rnd.uniform(0, 1) ** 0.6
        cx = 160 + math.cos(ang) * 118 * rad
        cy = 92 - math.sin(ang) * 66 * rad + rnd.uniform(-10, 10)
        blobs.append((cx, cy, rnd.uniform(9, 17)))
    canopy = Canvas(W2, H2)
    for cx, cy, r in blobs:
        canopy.disc(cx, cy + 3, r, '#3e2a78')
    for cx, cy, r in blobs:
        canopy.disc(cx, cy, r - 1, '#5d42a6')
    for cx, cy, r in blobs:
        canopy.disc(cx - r * 0.25, cy - r * 0.3, r * 0.55, '#7d5fc8')
    for cx, cy, r in blobs[::3]:
        canopy.disc(cx - r * 0.35, cy - r * 0.45, r * 0.25, '#a48cd9')
    cp = canopy.img.load()
    for y in range(H2):
        for x in range(W2):
            c = cp[x, y]
            if c[3]:
                cv.put(x, y, c)
            elif any(0 <= x + dx < W2 and 0 <= y + dy < H2 and cp[x + dx, y + dy][3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                cv.put(x, y, '#1b1530')
    for _ in range(200):
        x, y = rnd.randrange(W2), rnd.randrange(H2)
        if cp[x, y][3]:
            cv.put(x, y, rnd.choice(['#e9b0e0', '#f6d3ef', '#cbb8f2']))
    # tronco afunilado e levemente curvo, com raízes
    for y in range(104, 232):
        t = (y - 104) / 128
        w = 9 + int(t * 12) + (int((t - 0.82) * 90) if t > 0.82 else 0)
        cx = 160 + int(4 * math.sin(t * 3.0))
        for x in range(cx - w, cx + w + 1):
            rel = (x - (cx - w)) / (2 * w + 1)
            c = '#7a4f33' if rel < 0.28 else ('#3a2418' if rel > 0.74 else '#5a3a28')
            if (x * 7 + y * 3) % 19 == 0:
                c = '#3a2418'
            cv.put(x, y, c)
        cv.put(cx - w - 1, y, '#1b1530'); cv.put(cx + w + 1, y, '#1b1530')
    for (dx, ln) in [(-1, 46), (1, 46), (-0.55, 30), (0.55, 30)]:
        for i in range(ln):
            x = int(160 + dx * (22 + i)); y = int(224 + i * 0.16)
            cv.rect(x - 2, y, x + 2, y + 3, '#4a2f22'); cv.put(x, y, '#6b4530')
    # chão, pedra e vagalumes
    for y in range(232, H2):
        for x in range(W2):
            cv.put(x, y, '#1f3a2a' if (x + y) % 5 else '#2a4a35')
    cv.disc(205, 232, 8, '#6d6487', 5); cv.disc(203, 230, 4, '#8a82a6', 2)
    for _ in range(50):
        x, y = rnd.randrange(W2), rnd.randrange(30, 228)
        cv.put(x, y, '#ffe29a'); cv.put(x + 1, y, '#ffd46b')
    return cv.img

def forge_scene():
    """Forja do Conhecimento: sala de pedra, fornalha acesa, bigorna, estante e estandarte (o mago é sobreposto na interface)."""
    import math
    w, h = 168, 150
    cv = Canvas(w, h, hx('#1a1530'))
    for y in range(h):
        for x in range(w):
            row = y // 8
            off = 8 if row % 2 else 0
            mortar = y % 8 == 0 or (x + off) % 16 == 0
            cv.put(x, y, '#211a3a' if mortar else ('#2c2450' if (x // 16 + row) % 3 else '#332a5e'))
    # fornalha em arco (fundo à esquerda)
    fx0, fx1, ftop, fbase = 10, 74, 34, 116
    for y in range(ftop, fbase):
        for x in range(fx0, fx1):
            cx = (fx0 + fx1) / 2
            dx = (x - cx) / ((fx1 - fx0) / 2)
            arch = ftop + int(22 * (1 - math.sqrt(max(0, 1 - dx * dx))))
            if y >= arch:
                edge = abs(dx) > 0.86 or y < arch + 4
                cv.put(x, y, '#6a5f86' if edge else '#120d22')
    rnd = random.Random(11)
    for y in range(66, 113):
        for x in range(20, 65):
            d = abs(x - 42) / 22 + (112 - y) / 46 + rnd.random() * 0.25
            if d < 1:
                cv.put(x, y, '#ffe29a' if d < 0.4 else '#ff9a3d' if d < 0.7 else '#d96c68')
    for x in range(18, 67):
        cv.put(x, 112 + (x % 3 == 0), '#4a2f22')
    cv.rect(16, 113, 68, 116, '#3b2a24')
    # brilho quente da fornalha
    for y in range(20, h):
        for x in range(0, 110):
            d = math.hypot(x - 42, y - 96) / 70
            if d < 1:
                p = cv.get(x, y)
                k = (1 - d) * 0.35
                cv.put(x, y, (min(255, int(p[0] + 255 * k)), min(255, int(p[1] + 120 * k)), p[2], 255))
    # piso
    for y in range(124, h):
        for x in range(w):
            cv.put(x, y, '#3b2a24' if (x // 10 + y // 4) % 2 else '#4a3428')
    cv.hline(0, w - 1, 124, '#6b4530')
    # bigorna
    cv.rect(80, 104, 130, 109, '#1b1530')
    cv.rect(81, 105, 129, 108, '#8a90a8')
    cv.hline(81, 129, 105, '#c9cee0')
    cv.rect(122, 103, 136, 106, '#1b1530')
    cv.rect(123, 104, 135, 105, '#8a90a8')
    cv.rect(96, 110, 114, 116, '#1b1530')
    cv.rect(97, 110, 113, 115, '#5f6580')
    cv.rect(90, 117, 120, 123, '#1b1530')
    cv.rect(91, 117, 119, 122, '#5f6580')
    cv.hline(91, 119, 117, '#8a90a8')
    # livro brilhante sobre a bigorna
    cv.rect(94, 97, 118, 103, '#1b1530')
    cv.rect(95, 98, 105, 102, '#f3e7c9')
    cv.rect(107, 98, 117, 102, '#f3e7c9')
    cv.vline(106, 97, 103, '#9a6b25')
    for i in range(3):
        cv.hline(97, 103, 99 + i, '#cdb88a' if i % 2 else '#f3e7c9')
        cv.hline(109, 115, 99 + i, '#cdb88a' if i % 2 else '#f3e7c9')
    for a in range(10):
        r = 10 + (a % 2) * 4
        cv.put(106 + round(r * math.cos(a * 0.63)), 92 + round(r * 0.6 * math.sin(a * 0.63)), '#ffe29a')
    cv.put(106, 88, '#ffffff')
    # estante à direita
    cv.rect(138, 22, 166, 124, '#4a2f22')
    cv.vline(138, 22, 124, '#6b4530')
    cols = ['#9c3b3b', '#3f6fa8', '#2f7d55', '#6b4fb0', '#e9b95e', '#d96c68', '#75a9df']
    for sy in range(26, 118, 18):
        x = 141
        while x < 164:
            bw = rnd.choice([2, 3, 3, 4])
            bh = rnd.randint(11, 15)
            cv.rect(x, sy + 15 - bh, min(163, x + bw - 1), sy + 14, rnd.choice(cols))
            cv.vline(min(163, x + bw - 1), sy + 15 - bh, sy + 14, '#1b1530')
            x += bw
        cv.rect(139, sy + 15, 165, sy + 16, '#7a4f33')
    # estandarte rubro com balança dourada
    bx0, bx1 = 86, 112
    cv.rect(bx0 - 3, 6, bx1 + 3, 8, '#9a6b25')
    for y in range(9, 60):
        inset = max(0, y - 50)
        for x in range(bx0 + inset, bx1 - inset + 1):
            cv.put(x, y, '#9c3b3b' if x not in (bx0 + inset, bx1 - inset) else '#6e2626')
    cx = (bx0 + bx1) // 2
    cv.vline(cx, 20, 42, '#e9b95e')
    cv.hline(cx - 9, cx + 9, 22, '#e9b95e')
    for sx in (cx - 9, cx + 9):
        cv.vline(sx, 23, 28, '#e9b95e')
        cv.hline(sx - 4, sx + 4, 29, '#e9b95e')
        cv.hline(sx - 3, sx + 3, 30, '#ffe29a')
    cv.hline(cx - 5, cx + 5, 43, '#e9b95e')
    # tocha na parede
    cv.rect(124, 40, 126, 52, '#6b4530')
    cv.disc(125, 36, 3, '#ff9a3d', 4)
    cv.disc(125, 37, 2, '#ffe29a')
    return cv.img


def support_desk():
    """Central de Atendimento (200×96): sala do suporte com estante, lanterna, estandarte com fone,
    janela ao entardecer e um atendente de fone de ouvido à mesa com notebook."""
    cv = Canvas(200, 96, hx('#1e1938'))
    # parede de pedra
    for y in range(96):
        for x in range(200):
            row = y // 7
            off = 7 if row % 2 else 0
            mortar = y % 7 == 0 or (x + off) % 14 == 0
            cv.put(x, y, '#241e42' if mortar else ('#2e2754' if (x // 14 + row) % 3 else '#342c5e'))
    # estante à esquerda
    rnd = random.Random(11)
    book_cols = ['#9c3b3b', '#d96c68', '#3f6fa8', '#75a9df', '#2f7d55', '#65b987', '#6b4fb0', '#a48cd9', '#e9b95e', '#e7d6ae']
    cv.rect(2, 6, 52, 78, '#4a2f22')
    cv.rect(2, 6, 52, 8, '#7a4f33')
    cv.vline(2, 6, 78, '#6b4530'); cv.vline(52, 6, 78, '#36231a')
    y = 10
    while y + 12 <= 78:
        x = 5
        while x < 50:
            bw = rnd.choice([2, 3, 3, 4]); bh = rnd.randint(8, 11)
            c = rnd.choice(book_cols)
            if rnd.random() < 0.07:
                x += bw; continue
            cv.rect(x, y + 11 - bh, min(49, x + bw - 1), y + 10, c)
            cv.vline(min(49, x + bw - 1), y + 11 - bh, y + 10, '#1b1530')
            x += bw
        cv.rect(3, y + 11, 51, y + 12, '#6b4530'); cv.hline(3, 51, y + 11, '#8a5a3a')
        y += 13
    # pergaminho enrolado na prateleira de baixo
    cv.rect(8, 70, 20, 73, '#f3e7c9'); cv.vline(8, 69, 74, '#cdb88a'); cv.vline(20, 69, 74, '#cdb88a')
    # janela em arco à direita (entardecer + castelo)
    x0, x1, top, bot = 150, 190, 10, 58
    cx = (x0 + x1) / 2
    sky = ['#2a2d6e', '#3d3a85', '#6a4796', '#a3558f', '#d8727b', '#f2a66f', '#f7c97f']
    for yy in range(top, bot):
        for xx in range(x0, x1 + 1):
            dx = (xx - cx) / ((x1 - x0) / 2)
            if yy < top + 14 and (dx * dx + ((yy - (top + 14)) / 14) ** 2) > 1:
                continue
            band = int((yy - top) / (bot - top) * len(sky))
            cv.put(xx, yy, sky[min(band, len(sky) - 1)])
    cv.disc(178, 28, 4, '#fff1c2')
    # castelo distante
    for bx, bt in ((160, 40), (166, 36), (172, 42), (176, 38)):
        cv.rect(bx, bt, bx + 4, bot - 1, '#4a3f7a')
        cv.put(bx, bt - 1, '#4a3f7a'); cv.put(bx + 2, bt - 1, '#4a3f7a'); cv.put(bx + 4, bt - 1, '#4a3f7a')
    cv.put(168, 30, '#d96c68'); cv.vline(167, 30, 35, '#2a2350')
    cv.rect(150, 50, 190, 57, '#2c4a5c')
    # moldura da janela
    for yy in range(top - 2, bot + 2):
        for xx in range(x0 - 2, x1 + 3):
            inside = x0 <= xx <= x1 and top <= yy < bot
            dx = (xx - cx) / ((x1 - x0) / 2 + 2)
            arc_out = yy < top + 14 and (dx * dx + ((yy - (top + 14)) / 16) ** 2) > 1
            if not arc_out and not (inside and not (yy < top + 14 and (((xx - cx) / ((x1 - x0) / 2)) ** 2 + ((yy - (top + 14)) / 14) ** 2) > 1)):
                cv.put(xx, yy, '#6b4530')
    cv.vline(int(cx), top + 2, bot - 1, '#6b4530'); cv.hline(x0, x1, 34, '#6b4530')
    cv.rect(x0 - 4, bot, x1 + 4, bot + 3, '#8a5a3a'); cv.hline(x0 - 4, x1 + 4, bot, '#a8754a')
    # estandarte com emblema de fone
    bx0, bx1 = 104, 130
    cv.rect(bx0 - 3, 4, bx1 + 3, 6, '#8a5a3a')
    cv.rect(bx0, 7, bx1, 36, '#3f3690')
    cv.vline(bx0, 7, 36, '#e9b95e'); cv.vline(bx1, 7, 36, '#e9b95e')
    for i in range(0, 8):
        cv.hline(bx0 + i, bx1 - i, 36 + i, '#3f3690')
        cv.put(bx0 + i, 36 + i, '#e9b95e'); cv.put(bx1 - i, 36 + i, '#e9b95e')
    hc = (bx0 + bx1) // 2
    for a in range(0, 181, 6):
        import math
        r = 7
        cv.put(int(hc + r * math.cos(math.radians(180 + a))), int(24 + r * math.sin(math.radians(180 + a))), '#e9b95e')
    cv.rect(hc - 9, 23, hc - 6, 30, '#e9b95e'); cv.rect(hc + 6, 23, hc + 9, 30, '#e9b95e')
    cv.rect(hc - 8, 24, hc - 7, 29, '#ffe29a'); cv.rect(hc + 7, 24, hc + 8, 29, '#ffe29a')
    cv.disc(hc, 15, 2, '#e9b95e')
    # lanterna pendurada
    cv.vline(142, 0, 12, '#5f6580')
    cv.rect(138, 13, 146, 24, '#3b2a1e'); cv.rect(139, 14, 145, 23, '#ffc65a'); cv.rect(140, 16, 144, 21, '#fff1c2')
    cv.hline(137, 147, 12, '#5c3a1a'); cv.hline(137, 147, 25, '#5c3a1a')
    for r, col in ((14, '#4a3a5a'), (10, '#5a4660')):
        for yy in range(19 - r, 19 + r):
            for xx in range(142 - r, 142 + r):
                if (xx - 142) ** 2 + (yy - 19) ** 2 <= r * r and cv.get(xx, yy) in (hx('#2e2754'), hx('#342c5e')):
                    cv.put(xx, yy, col)
    # piso
    cv.rect(0, 79, 199, 95, '#3b2a1e')
    for yy in range(79, 96, 4):
        cv.hline(0, 199, yy, '#2b1e16')
    # mesa
    cv.rect(46, 66, 170, 70, '#8a5a3a'); cv.hline(46, 170, 66, '#b07a4c'); cv.rect(46, 71, 170, 73, '#5c3a1a')
    cv.rect(50, 74, 54, 95, '#5c3a1a'); cv.rect(162, 74, 166, 95, '#5c3a1a')
    # notebook com escudo
    cv.rect(108, 50, 136, 65, '#3a3f5c'); cv.rect(110, 52, 134, 63, '#5f6580')
    cv.rect(119, 54, 125, 61, '#e9b95e'); cv.rect(120, 55, 124, 59, '#b07f2c'); cv.put(122, 60, '#e9b95e')
    cv.rect(104, 64, 140, 65, '#9aa0b8')
    # pilha de livros e papéis
    cv.rect(140, 60, 156, 62, '#9c3b3b'); cv.rect(142, 57, 155, 59, '#3f6fa8'); cv.rect(141, 54, 153, 56, '#2f7d55')
    cv.rect(60, 62, 76, 65, '#f3e7c9'); cv.hline(62, 74, 63, '#cdb88a')
    # caneca
    cv.rect(94, 59, 99, 65, '#d96c68'); cv.vline(100, 60, 63, '#d96c68'); cv.hline(95, 98, 59, '#f3e7c9')
    # vaso com planta
    cv.rect(164, 58, 170, 65, '#8a5a3a')
    for (px, py) in ((164, 52), (167, 49), (170, 52), (166, 55), (169, 55), (162, 55), (172, 55)):
        cv.disc(px, py, 2, '#2f7d55'); cv.put(px, py - 1, '#65b987')
    # atendente (cabelos castanhos, fone de ouvido, túnica azul)
    ax = 80
    cv.rect(ax - 10, 52, ax + 10, 66, '#3f6fa8')  # tronco
    cv.rect(ax - 10, 52, ax + 10, 53, '#75a9df')
    cv.rect(ax - 2, 52, ax + 2, 58, '#f3e7c9')  # gola
    cv.rect(ax - 13, 56, ax - 9, 64, '#3f6fa8'); cv.rect(ax + 9, 56, ax + 13, 64, '#3f6fa8')
    cv.rect(ax - 13, 63, ax - 9, 66, '#f0c29a'); cv.rect(ax + 9, 63, ax + 13, 66, '#f0c29a')
    cv.disc(ax, 40, 10, '#f0c29a', 11)  # rosto
    cv.disc(ax, 33, 11, '#6b3f22', 7)  # cabelo
    cv.rect(ax - 11, 31, ax - 8, 44, '#6b3f22'); cv.rect(ax + 8, 31, ax + 11, 40, '#6b3f22')
    for hx_ in range(ax - 8, ax + 8, 3):
        cv.put(hx_, 37, '#6b3f22'); cv.put(hx_ + 1, 38, '#6b3f22')
    cv.rect(ax - 5, 41, ax - 3, 43, '#1b1530'); cv.rect(ax + 3, 41, ax + 5, 43, '#1b1530')
    cv.put(ax - 4, 41, '#ffffff'); cv.put(ax + 4, 41, '#ffffff')
    cv.hline(ax - 2, ax + 2, 47, '#c98f68')
    cv.put(ax - 7, 45, '#e8958a'); cv.put(ax + 7, 45, '#e8958a')
    # fone
    import math
    for a in range(0, 181, 5):
        cv.put(int(ax + 12 * math.cos(math.radians(180 + a))), int(36 + 12 * math.sin(math.radians(180 + a)) * 0.9), '#3a3f5c')
        cv.put(int(ax + 13 * math.cos(math.radians(180 + a))), int(36 + 13 * math.sin(math.radians(180 + a)) * 0.9), '#5f6580')
    cv.rect(ax - 14, 35, ax - 10, 44, '#3a3f5c'); cv.rect(ax - 13, 36, ax - 11, 43, '#75a9df')
    cv.rect(ax + 10, 35, ax + 14, 44, '#3a3f5c'); cv.rect(ax + 11, 36, ax + 13, 43, '#75a9df')
    cv.hline(ax - 11, ax - 4, 47, '#3a3f5c'); cv.rect(ax - 5, 46, ax - 3, 48, '#1b1530')
    return cv.img


def atlas_hall():
    """Atlas dos Concursos (200×96): salão de colunas (o 'concurso ativo') ao entardecer, com estandartes."""
    import math
    cv = Canvas(200, 96)
    dither_sky(cv, ['#1a1f52', '#2a2d6e', '#4a3f8c', '#8f5196', '#d8727b', '#f2a66f', '#f7c97f'], 0, 70)
    rnd = random.Random(5)
    for _ in range(40):
        cv.put(rnd.randrange(200), rnd.randrange(0, 30), '#fff3d6')
    cv.disc(160, 20, 7, '#fff1c2')
    # colinas e árvores
    for x in range(200):
        h = int(64 + 4 * math.sin(x / 13) + 3 * math.sin(x / 5.0))
        cv.vline(x, h, 95, '#2f5a4a')
        cv.put(x, h, '#4a8a5a')
    for tx in (6, 18, 182, 194, 30):
        pine(cv, tx, 80, 22, '#1e3d33', '#2f7d55', '#65b987')
    # escadaria
    for i in range(5):
        cv.rect(48 - i * 3, 80 + i * 3, 152 + i * 3, 82 + i * 3, '#b9b2cf' if i % 2 else '#d4cee6')
    # salão: base, colunas, frontão
    cv.rect(52, 74, 148, 80, '#cfc8e2'); cv.hline(52, 148, 74, '#eeeaf8')
    cv.rect(56, 44, 144, 74, '#3a3168')
    for cxx in range(60, 145, 14):
        cv.rect(cxx, 44, cxx + 6, 74, '#e8e2f4'); cv.vline(cxx, 44, 74, '#ffffff'); cv.vline(cxx + 6, 44, 74, '#b9b2cf')
        cv.rect(cxx - 1, 42, cxx + 7, 44, '#cfc8e2'); cv.rect(cxx - 1, 72, cxx + 7, 74, '#cfc8e2')
    cv.rect(50, 36, 150, 41, '#e8e2f4'); cv.hline(50, 150, 36, '#ffffff'); cv.hline(50, 150, 41, '#9e97bb')
    for i in range(0, 18):
        cv.hline(50 + i * 3, 150 - i * 3, 35 - i, '#e8e2f4')
        cv.put(50 + i * 3, 35 - i, '#ffffff'); cv.put(150 - i * 3, 35 - i, '#9e97bb')
    # medalhão dourado no frontão (livro aberto)
    cv.disc(100, 27, 6, '#e9b95e'); cv.disc(100, 27, 4, '#b07f2c')
    cv.rect(96, 26, 99, 29, '#f3e7c9'); cv.rect(101, 26, 104, 29, '#f3e7c9'); cv.vline(100, 25, 30, '#b07f2c')
    # portal iluminado
    cv.rect(94, 56, 106, 74, '#ffc65a'); cv.rect(96, 58, 104, 74, '#fff1c2')
    # estandartes
    for bx in (40, 156):
        cv.vline(bx + 2, 50, 82, '#5c3a1a')
        cv.rect(bx - 2, 52, bx + 6, 66, '#9c3b3b'); cv.rect(bx - 1, 53, bx + 5, 64, '#d96c68')
        cv.disc(bx + 2, 58, 2, '#e9b95e')
        cv.put(bx - 2, 67, '#9c3b3b'); cv.put(bx + 6, 67, '#9c3b3b')
    return cv.img


def study_hall():
    """Gabinete do Oráculo (220×110): estante, janela em arco com noite estrelada, estandarte com coroa,
    vela, globo e mesa com livros. O mago (Oráculo) é sobreposto pela interface."""
    import math
    cv = Canvas(220, 110, hx('#1e1938'))
    for y in range(110):
        for x in range(220):
            row = y // 7
            off = 7 if row % 2 else 0
            mortar = y % 7 == 0 or (x + off) % 14 == 0
            cv.put(x, y, '#241e42' if mortar else ('#2e2754' if (x // 14 + row) % 3 else '#342c5e'))
    rnd = random.Random(21)
    cols = ['#9c3b3b', '#d96c68', '#3f6fa8', '#75a9df', '#2f7d55', '#65b987', '#6b4fb0', '#a48cd9', '#e9b95e', '#e7d6ae']
    cv.rect(2, 4, 50, 86, '#4a2f22'); cv.rect(2, 4, 50, 6, '#7a4f33')
    cv.vline(2, 4, 86, '#6b4530'); cv.vline(50, 4, 86, '#36231a')
    y = 8
    while y + 12 <= 86:
        x = 5
        while x < 48:
            bw = rnd.choice([2, 3, 3, 4]); bh = rnd.randint(8, 11)
            if rnd.random() < 0.07:
                x += bw; continue
            cv.rect(x, y + 11 - bh, min(47, x + bw - 1), y + 10, rnd.choice(cols))
            cv.vline(min(47, x + bw - 1), y + 11 - bh, y + 10, '#1b1530')
            x += bw
        cv.rect(3, y + 11, 49, y + 12, '#6b4530'); cv.hline(3, 49, y + 11, '#8a5a3a')
        y += 13
    # janela em arco (noite)
    x0, x1, top, bot = 140, 190, 8, 72
    cx = (x0 + x1) / 2
    sky = ['#0f1640', '#16205a', '#1f2b6e', '#283a82', '#2f4690']
    for yy in range(top, bot):
        for xx in range(x0, x1 + 1):
            if yy < top + 18 and (((xx - cx) / ((x1 - x0) / 2)) ** 2 + ((yy - (top + 18)) / 18) ** 2) > 1:
                continue
            cv.put(xx, yy, sky[min(4, int((yy - top) / (bot - top) * 5))])
    for _ in range(26):
        sx, sy = rnd.randrange(x0 + 2, x1 - 2), rnd.randrange(top + 10, bot - 22)
        cv.put(sx, sy, '#fff3d6')
    cv.disc(176, 24, 5, '#fff1c2'); cv.disc(178, 22, 4, '#2f4690')
    for bx, bt in ((146, 54), (152, 48), (160, 52), (168, 46), (176, 50), (182, 55)):
        cv.rect(bx, bt, bx + 5, bot - 1, '#2a2350')
        cv.put(bx + 2, bt + 4, '#ffd46b')
    cv.vline(int(cx), top + 3, bot - 1, '#6b4530'); cv.hline(x0, x1, 40, '#6b4530')
    for yy in range(top - 2, bot + 1):
        for xx in range(x0 - 2, x1 + 3):
            inner = x0 <= xx <= x1 and top <= yy < bot and not (yy < top + 18 and (((xx - cx) / ((x1 - x0) / 2)) ** 2 + ((yy - (top + 18)) / 18) ** 2) > 1)
            outer = not (yy < top + 18 and (((xx - cx) / ((x1 - x0) / 2 + 2)) ** 2 + ((yy - (top + 18)) / 20) ** 2) > 1)
            if outer and not inner:
                cv.put(xx, yy, '#8a5a3a')
    cv.rect(x0 - 4, bot, x1 + 4, bot + 3, '#a8754a')
    # estandarte com coroa
    b0, b1 = 104, 128
    cv.rect(b0 - 3, 4, b1 + 3, 6, '#8a5a3a')
    cv.rect(b0, 7, b1, 34, '#6b4fb0')
    cv.vline(b0, 7, 34, '#e9b95e'); cv.vline(b1, 7, 34, '#e9b95e')
    for i in range(0, 8):
        cv.hline(b0 + i, b1 - i, 34 + i, '#6b4fb0'); cv.put(b0 + i, 34 + i, '#e9b95e'); cv.put(b1 - i, 34 + i, '#e9b95e')
    hc = (b0 + b1) // 2
    cv.rect(hc - 7, 20, hc + 7, 25, '#e9b95e')
    for dx in (-7, -3, 0, 3, 7):
        cv.vline(hc + dx, 15 if dx in (-7, 0, 7) else 17, 20, '#e9b95e')
    cv.put(hc, 22, '#d96c68'); cv.put(hc - 4, 22, '#75a9df'); cv.put(hc + 4, 22, '#75a9df')
    # piso e mesa
    cv.rect(0, 92, 219, 109, '#3b2a1e')
    for yy in range(92, 110, 4): cv.hline(0, 219, yy, '#2b1e16')
    cv.rect(56, 80, 210, 84, '#8a5a3a'); cv.hline(56, 210, 80, '#b07a4c'); cv.rect(56, 85, 210, 87, '#5c3a1a')
    cv.rect(60, 88, 64, 109, '#5c3a1a'); cv.rect(202, 88, 206, 109, '#5c3a1a')
    # globo
    cv.rect(66, 76, 76, 79, '#5c3a1a'); cv.vline(71, 70, 76, '#b07f2c')
    cv.disc(71, 64, 8, '#3f6fa8'); cv.disc(69, 62, 3, '#65b987'); cv.disc(74, 67, 2, '#65b987')
    for a in range(0, 360, 12):
        cv.put(int(71 + 9 * math.cos(math.radians(a))), int(64 + 9 * math.sin(math.radians(a))), '#e9b95e')
    # livros e vela
    cv.rect(150, 74, 170, 79, '#9c3b3b'); cv.rect(152, 69, 168, 73, '#2f7d55'); cv.rect(154, 64, 166, 68, '#3f6fa8')
    cv.rect(186, 70, 189, 79, '#f3e7c9'); cv.disc(187, 67, 2, '#ffc65a', 3); cv.put(187, 66, '#fff1c2')
    for r, col in ((12, '#4a3a5a'),):
        for yy in range(67 - r, 67 + r):
            for xx in range(187 - r, 187 + r):
                if (xx - 187) ** 2 + (yy - 67) ** 2 <= r * r and cv.get(xx, yy) in (hx('#2e2754'), hx('#342c5e')):
                    cv.put(xx, yy, col)
    # pena e tinteiro
    cv.rect(196, 74, 201, 79, '#1b1530'); cv.vline(200, 62, 74, '#f3e7c9'); cv.vline(201, 63, 70, '#cdb88a')
    return cv.img


if __name__ == '__main__':
    login_scene().save(OUT / 'login-scene.png', optimize=True)
    forge_scene().save(OUT / 'forge.png', optimize=True)
    journey_map().save(OUT / 'journey-map.png', optimize=True)
    skill_tree_bg().save(OUT / 'skill-tree.png', optimize=True)
    landscape().save(OUT / 'hud-landscape.png', optimize=True)
    library().save(OUT / 'hud-library.png', optimize=True)
    stone_tile().save(OUT / 'stone-tile.png', optimize=True)
    wall_tile().save(OUT / 'wall-tile.png', optimize=True)
    banners().save(OUT / 'banners.png', optimize=True)
    scroll().save(OUT / 'scroll.png', optimize=True)
    support_desk().save(OUT / 'support-desk.png', optimize=True)
    atlas_hall().save(OUT / 'atlas-hall.png', optimize=True)
    study_hall().save(OUT / 'study-hall.png', optimize=True)
    # Ponto de apoio do herói (em pixels da cena) para a interface sobrepor o avatar do jogador.
    (OUT / 'anchors.json').write_text(json.dumps({
        'landscape': {'heroCenterX': 326, 'heroBase': 28},
        'library': {'heroCenterX': 205, 'heroBase': 50},
        'journey': {'width': 480, 'height': 270, 'stops': {k: [x, y] for k, x, y in JOURNEY_STOPS}},
    }, indent=2) + '\n')
    print('cenas geradas em', OUT)
