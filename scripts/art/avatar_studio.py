"""Estúdio do avatar (pixel art original): máscaras por material -> camadas sombreadas.
Uso: python3 scripts/art/avatar_studio.py  (gera src/assets/sprites/avatar-layers.json)"""
import json, itertools
W, H = 32, 40

def canvas(): return [['.'] * W for _ in range(H)]

def put(c, r0, c0, rows, ch=None):
    for i, row in enumerate(rows):
        for j, x in enumerate(row):
            if x != '.' and 0 <= r0 + i < H and 0 <= c0 + j < W:
                c[r0 + i][c0 + j] = ch or x

def rect(c, r0, c0, r1, c1, ch):
    for r in range(r0, r1 + 1):
        for cc in range(c0, c1 + 1):
            if 0 <= r < H and 0 <= cc < W: c[r][cc] = ch

def mirror(rows):  # metade esquerda -> linha completa
    return [x + x[::-1] for x in rows]

# Materiais: letra da máscara -> (claro, base, escuro)
MAT = {
    'K': (None, 'K', 'k'),   # pele
    'h': ('H', 'h', 'j'),    # cabelo
    'P': ('A', 'P', 'p'),    # cor principal (capa/manto)
    'S': ('T', 'S', 's'),    # cor secundária (roupa)
    'M': ('Y', 'M', 'm'),    # metal
    'g': ('y', 'g', 'G'),    # ouro
    'D': (None, 'D', 'd'),   # madeira/couro
    'n': (None, 'n', 'N'),   # botas
    'L': (None, 'L', 'l'),   # calça
    'f': (None, 'f', 'F'),   # folhas
    'c': ('x', 'c', 'C'),    # cristal
}

def shade(c):
    out = [row[:] for row in c]
    for r in range(H):
        for cc in range(W):
            m = c[r][cc]
            if m not in MAT: continue
            light, base, dark = MAT[m]
            up = c[r-1][cc] if r > 0 else '.'
            down = c[r+1][cc] if r < H-1 else '.'
            right = c[r][cc+1] if cc < W-1 else '.'
            if down != m or right != m: out[r][cc] = dark
            elif light and up != m: out[r][cc] = light
            else: out[r][cc] = base
    return out

L = {}  # nome -> grade final (strings)
def done(name, c, do_shade=True):
    g = shade(c) if do_shade else c
    L[name] = [''.join(row) for row in g]

# ---------------- CORPO ----------------
body = canvas()
put(body, 6, 8, [
    "....KKKKKKKK....",
    "..KKKKKKKKKKKK..",
    ".KKKKKKKKKKKKKK.",
    ".KKKKKKKKKKKKKK.",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    "KKKKKKKKKKKKKKKK",
    ".KKKKKKKKKKKKKK.",
    ".KKKKKKKKKKKKKK.",
    "..KKKKKKKKKKKK..",
    "...KKKKKKKKKK...",
    ".....KKKKKK.....",
])
put(body, 13, 7, ["K", "K", "K"]); put(body, 13, 24, ["K", "K", "K"])  # orelhas
rect(body, 22, 14, 23, 17, 'K')        # pescoço
rect(body, 23, 10, 31, 21, 'S')        # tronco (roupa básica)
rect(body, 24, 8, 29, 9, 'S'); rect(body, 24, 22, 29, 23, 'S')  # braços
rect(body, 30, 8, 31, 9, 'K'); rect(body, 30, 22, 31, 23, 'K')  # mãos
rect(body, 32, 11, 35, 14, 'L'); rect(body, 32, 17, 35, 20, 'L')  # pernas
rect(body, 36, 10, 38, 14, 'n'); rect(body, 36, 17, 38, 21, 'n')  # botas
done('body', body)

# ---------------- ROSTO ----------------
face = canvas()
put(face, 12, 10, ["jjj", ]); put(face, 12, 19, ["jjj"])           # sobrancelhas
put(face, 14, 11, ["OO", "xE", "EE"]); put(face, 14, 19, ["OO", "xE", "EE"])  # olhos
put(face, 18, 10, ["q"]); put(face, 18, 21, ["q"])                 # bochechas
put(face, 19, 15, ["rr"])                                          # boca
done('face', face, False)

# ---------------- CABELOS ----------------
def hair_cap(c, top=5):
    put(c, top, 8, [
        "....hhhhhhhh....",
        "..hhhhhhhhhhhh..",
        ".hhhhhhhhhhhhhh.",
        "hhhhhhhhhhhhhhhh",
        "hhhhhhhhhhhhhhhh",
        "hhhhhhhhhhhhhhhh",
    ])
def bangs(c, pattern):
    put(c, 11, 8, pattern)

hc = canvas(); hair_cap(hc); bangs(hc, ["hhhhhhhhhhhhhhhh", "hh.hhh.hhhh.hhhh", "h....h..h.....hh", "h..............h", "h..............h"])
done('hair_curto', hc)

hs = canvas(); hair_cap(hs, 5)
put(hs, 1, 7, ["...hh.....hhh....h..", "..hhhh...hhhhh..hhh.", ".hhhhhh.hhhhhhhhhhh.", "hhhhhhhhhhhhhhhhhhhh"])
put(hs, 4, 5, ["hh.", "hhh", ".hh"]); put(hs, 4, 24, [".hh", "hhh", "hh."])
bangs(hs, ["hhhhhhhhhhhhhhhh", "hhh.hhhh.hhhhhhh", "hh..hh....hh.hhh", "h....h.....h...h", "h..............h", "h..............h"])
done('hair_espetado', hs)

hl = canvas(); hair_cap(hl)
bangs(hl, ["hhhhhhhhhhhhhhhh", "hhhhhh..hhhhhhhh", "hhhh......hhhhhh", "hhh..........hhh", "hh............hh", "hh............hh"])
rect(hl, 14, 6, 29, 8, 'h'); rect(hl, 14, 23, 29, 25, 'h')
put(hl, 30, 6, ["hh"]); put(hl, 30, 24, ["hh"])
done('hair_longo', hl)

hb = canvas(); hair_cap(hb)
put(hb, 0, 12, ["..hhhh..", ".hhhhhh.", ".hhhhhh.", "..hhhh.."])
bangs(hb, ["hhhhhhhhhhhhhhhh", "hh.hhhhhhhhhh.hh", "h...hhh..hhh...h", "h..............h"])
done('hair_coque', hb)

hp = canvas(); hair_cap(hp)
bangs(hp, ["hhhhhhhhhhhhhhhh", "hhhhh.hhhhh.hhhh", "hh...h...h....hh", "h..............h"])
put(hp, 9, 24, ["hh..", "hhh.", ".hhh", ".hhh", ".hhh", "..hh", "..hh", "..hh", "..hh", "...h", "...h"])
done('hair_rabo', hp)

hk = canvas()
put(hk, 2, 6, [
    "......hh..hh..hh....",
    "....hhhhhhhhhhhhhh..",
    "..hhhhhhhhhhhhhhhhhh",
    ".hhhhhhhhhhhhhhhhhhh",
    "hhhhhhhhhhhhhhhhhhhh",
    "hhhhhhhhhhhhhhhhhhhh",
    "hhhhhhhhhhhhhhhhhhhh",
    "hhhhhhhhhhhhhhhhhhhh",
    "hhhhhhhhhhhhhhhhhhhh",
    "hhh.hhhh.hhhhh.hhhhh",
    "hhh..h....hh....hhhh",
    "hh................hh",
    "hhh..............hhh",
    "hh................hh",
    ".h................h.",
])
done('hair_cacheado', hk)

hr = canvas(); put(hr, 6, 9, ["...hhhhhhhh...", ".hhhhhhhhhhhh.", "hhhhhhhhhhhhhh"]); done('hair_raspado', hr)

# ---------------- CAPA (atrás) ----------------
cape = canvas()
put(cape, 22, 6, [
    "...PPPPPPPPPPPPPP...",
    "..PPPPPPPPPPPPPPPP..",
    ".PPPPPPPPPPPPPPPPPP.",
    ".PPPPPPPPPPPPPPPPPP.",
    "PPPPPPPPPPPPPPPPPPPP",
    "PPPPPPPPPPPPPPPPPPPP",
    "PPPPPPPPPPPPPPPPPPPP",
    "PPPPPPPPPPPPPPPPPPPP",
    "PPPPPPPPPPPPPPPPPPPP",
    "PPPPPPPPPPPPPPPPPPPP",
    "PPPPPPPPPPPPPPPPPPPP",
    ".PPPPPPPPPPPPPPPPPP.",
    ".PP.PPPP.PPPP.PPP.P.",
])
done('cape', cape)

# ---------------- TRAJES ----------------
kn = canvas()  # cavaleiro
rect(kn, 23, 10, 30, 21, 'M')
put(kn, 22, 7, ["MMMM........MMMM", "MMMMM......MMMMM", ".MMMM......MMMM."], None)
rect(kn, 22, 13, 22, 18, 'g'); rect(kn, 30, 10, 30, 21, 'D'); put(kn, 30, 15, ["gg"])
put(kn, 24, 14, ["PPPP", "PPPP", ".PP."])
rect(kn, 31, 11, 31, 20, 'S'); rect(kn, 25, 8, 29, 9, 'S'); rect(kn, 25, 22, 29, 23, 'S')
done('outfit_cavaleiro', kn)

mg = canvas()  # mago
put(mg, 22, 8, [
    "..SSSSSSSSSSSS..",
    ".SSSSSSSSSSSSSS.",
    "SSSSSSSSSSSSSSSS",
    "SSSSSSSSSSSSSSSS",
    "SSSSSSSSSSSSSSSS",
    "SSSSSSSSSSSSSSSS",
    "SSSSSSSSSSSSSSSS",
    "SSSSSSSSSSSSSSSS",
    "..SSSSSSSSSSSS..",
    "..SSSSSSSSSSSS..",
    "..SSSSSSSSSSSS..",
    ".SSSSSSSSSSSSSS.",
    ".SSSSSSSSSSSSSS.",
    "SSSSSSSSSSSSSSSS",
    "SSSSSSSSSSSSSSSS",
])
rect(mg, 23, 15, 36, 16, 'g'); rect(mg, 29, 10, 29, 21, 'D')
rect(mg, 30, 7, 31, 8, 'K'); rect(mg, 30, 23, 31, 24, 'K')
done('outfit_mago', mg)

rg = canvas()  # guardião da floresta
rect(rg, 23, 10, 31, 21, 'S')
put(rg, 21, 9, ["..SSSSSSSSSS..", ".SSSSSSSSSSSS.", "SS..........SS"])
rect(rg, 29, 10, 29, 21, 'D'); put(rg, 29, 15, ["gg"])
rect(rg, 26, 8, 29, 9, 'D'); rect(rg, 26, 22, 29, 23, 'D')
rect(rg, 24, 18, 28, 18, 'D')
done('outfit_guardiao', rg)

sc = canvas()  # erudito
rect(sc, 23, 10, 31, 21, 'S')
rect(sc, 23, 10, 31, 12, 'P'); rect(sc, 23, 19, 31, 21, 'P')
put(sc, 22, 13, ["xxxxxx", ".xxxx.", "..gg..", "..gg..", "...g.."])
rect(sc, 24, 8, 29, 9, 'S'); rect(sc, 24, 22, 29, 23, 'S')
done('outfit_erudito', sc)

# ---------------- ACESSÓRIOS ----------------
hm = canvas()
put(hm, 3, 7, [
    ".....MMMMMMMM.....",
    "...MMMMMMMMMMMM...",
    "..MMMMMMMMMMMMMM..",
    ".MMMMMMMMMMMMMMMM.",
    ".MMMMMMMMMMMMMMMM.",
    "MMMMMMMMMMMMMMMMMM",
    "MMMMMMMMMMMMMMMMMM",
    "gggggggggggggggggg",
    "MM......MM......MM",
    "MM......MM......MM",
    "MM..............MM",
])
put(hm, 0, 15, ["PP", "PP", "PP", "PP"])
done('acc_elmo', hm)

wh = canvas()
put(wh, 0, 5, [
    "...........PP.......",
    "..........PPPP......",
    ".........PPPPP......",
    "........PPPPPP......",
    ".......PPPPPPPP.....",
    "......PPPPPPPPPP....",
    ".....PPPPPPPPPPPP...",
    "....gggggggggggggg..",
    ".PPPPPPPPPPPPPPPPPPPP",
    "PPPPPPPPPPPPPPPPPPPPPP",
])
put(wh, 3, 14, ["y"]); put(wh, 5, 11, ["y"])
done('acc_chapeu', wh)

lr = canvas()
put(lr, 8, 6, ["ff..................ff", ".ff................ff.", "..fff............fff..", "....ffff..yy..ffff...."])
done('acc_louros', lr)

cr = canvas()
put(cr, 2, 10, ["g...g..g...g", "gg.ggggggg.g", "gggggggggggg", "gggcgggcggcg", "gggggggggggg"])
done('acc_coroa', cr)

gl = canvas()
put(gl, 13, 9, ["OOOOOO..OOOOOO", "ObbbbO..ObbbbO", "OxbbbOOOOxbbbO", "ObbbbO..ObbbbO", "OOOOOO..OOOOOO"])
done('acc_oculos', gl, False)

bd = canvas()
rect(bd, 10, 8, 11, 23, 'P'); put(bd, 10, 24, ["PP.", "PPP", ".PP", "..P"])
done('acc_bandana', bd)

# ---------------- ITENS ----------------
sw = canvas()
put(sw, 12, 26, [".Y.", "YMm", "YMm", "YMm", "YMm", "YMm", "YMm", "YMm", "YMm", "YMm", "YMm", "YMm", "YMm", "YMm", "YMm"])
put(sw, 27, 24, ["ggggggg", "..gDg..", "..DDD..", "..DDD..", "...g..."])
done('item_espada', sw)

st = canvas()
put(st, 4, 25, [".ccc.", "ccccc", "ccccc", ".ccc.", "..g.."])
rect(st, 9, 27, 38, 27, 'D'); rect(st, 9, 26, 38, 26, 'D')
put(st, 30, 25, ["gggg"])
done('item_cajado', st)

bk = canvas()
put(bk, 26, 9, ["PPPPPPPPPPPPPP", "PwwwwwgwwwwwwP", "PwWWwwgwwWWwwP", "PwwwwwgwwwwwwP", "PwWWwwgwwWWwwP", "PPPPPPPPPPPPPP"])
done('item_livro', bk)

qu = canvas()
put(qu, 17, 24, ["....xx", "...xxw", "..xxwW", "..xwW.", ".xwW..", ".xW...", "xW....", "D.....", "D.....", "D.....", "D....."])
done('item_pena', qu)

sh = canvas()
put(sh, 22, 1, ["MMMMMMMMM", "MPPPPgPPM", "MPPPPgPPM", "MPgggggPM", "MPPPPgPPM", "MPPPPgPPM", ".MPPPgPM.", "..MPPPM..", "...MMM..."])
done('item_escudo', sh)

json.dump(L, open('src/assets/sprites/avatar-layers.json', 'w'))
print('camadas:', len(L))
