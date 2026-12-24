# Surfaces of the finished kitchen that the "villa" style copies, for the live 3D: python web-villa.py
#   st-villa-front  the front slab of the real island (projects/kitchen-8), straightened, light evened out   ·   st-villa  a large seamless slab of the same stone
#   floor-beige     beige porcelain, 120 x 60 cm, with its fine streaks   ·   panel-v  grooved wall boards   ·   wd-gold  the oak of the island   (needs numpy, pillow, scipy)
import os, sys, numpy as np
from PIL import Image, ImageFilter
from scipy.spatial import cKDTree
SEED = 2
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, '..', '..', 'public'); OUT = os.path.join(PUB, 'img', 'tex')
rng = np.random.default_rng(11)
def blur(a, r):
    k = np.exp(-.5 * (np.arange(-int(3 * r + 1), int(3 * r + 2)) / r) ** 2); k /= k.sum(); n = len(k) // 2
    for ax in (0, 1): a = np.apply_along_axis(lambda x: np.convolve(np.pad(x, n, mode='edge'), k, 'valid'), ax, a)
    return a
def save(name, a, q=88): Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8)).save(os.path.join(OUT, name + '.webp'), quality=q, method=6); print(name, a.shape, round(os.path.getsize(os.path.join(OUT, name + '.webp')) / 1024), 'KB')

# ---------- marble ----------
MM = 2048 / 2900  # pixels per millimetre of the finished picture
W, HT = round(1290 * MM), round(770 * MM)
photo = Image.open(os.path.join(PUB, 'img/site/projects/kitchen-8.webp')).convert('RGB')
q = [(189, 936), (195, 1248), (716, 1252), (723, 936)]  # corners of the slab's face: top left, bottom left, bottom right, top right
S = np.asarray(photo.transform((W * 2, HT * 2), Image.QUAD, [c for p in q for c in p], Image.BICUBIC).resize((W, HT), Image.LANCZOS)).astype(np.float64) / 255
# even out the light: what is left when the veins are taken away is the light on the slab
lum = S.mean(-1); white = np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).resize((W // 6, HT // 6)).filter(ImageFilter.RankFilter(41, int(41 * 41 * .82))).filter(ImageFilter.GaussianBlur(14)).resize((W, HT), Image.BICUBIC)).astype(np.float64) / 255
S = S / white[..., None]; tone = np.median(S[lum / white > .97], 0); S = S / tone
S = np.clip(S, 0, 1.04); fine = S - blur(S, 1.6); S = S + fine * .9                    # crisp again after enlarging
dark = np.clip(1 - S.mean(-1, keepdims=True), 0, 1); S = 1 - (1 - S) * np.where(dark > .035, 1.12, .8)   # veins a little stronger, camera noise in the white a little weaker
# colour: the camera's green tint and colour noise go, a soft warm grey stays
L = S.mean(-1); L = np.clip(L + .012, 0, 1); d = np.clip((1 - L) / .55, 0, 1)[..., None]; warm = np.array([1, .985, .955]) * (1 - d) + np.array([1.03, .985, .88]) * d; S = np.clip(L[..., None] * warm / warm.mean(-1, keepdims=True), 0, 1); S = np.where(L[..., None] > .955, 1 - (1 - S) * .45, S)
WHITE = np.array([.925, .915, .89]); save('st-villa-front', np.clip(S[:round(HT * .885)], 0, 1) * WHITE, 90)  # its lowest strip lies in the shadow of the floor

def field(sy, sx, turn=0., seed=0, n=2048):
    """Smooth noise that wraps round. sy, sx: size of its bumps across and along (pixels of a 2048 picture), turned by `turn`."""
    r = np.random.default_rng(seed).standard_normal((n, n)); k = 2048 / n; fy, fx = np.fft.fftfreq(n)[:, None] / k, np.fft.rfftfreq(n)[None] / k; c, z = np.cos(turn), np.sin(turn); u, w = fx * c + fy * z, -fx * z + fy * c
    a = np.fft.irfft2(np.fft.rfft2(r) * np.exp(-((u * sx) ** 2 + (w * sy) ** 2) * 20), (n, n)); return a / a.std()
def cells(X, Y, size, stretch, turn, seed, wrap=2048):
    """Stones of about `size`, longer along `turn`: how far each point is from the crack beside it, a random number for its stone, and one for that crack."""
    r = np.random.default_rng(seed); m = int((wrap / size) ** 2); P = r.random((m, 2)) * wrap; tone = np.tile(r.random(m), 9); P = np.concatenate([P + [a, b] for a in (-wrap, 0, wrap) for b in (-wrap, 0, wrap)])
    c, z = np.cos(turn), np.sin(turn); L = np.array([[c / stretch ** .5, z / stretch ** .5], [-z * stretch ** .5, c * stretch ** .5]]); T = P @ L.T; d, i = cKDTree(T).query(np.stack([X, Y], -1).reshape(-1, 2) @ L.T, k=2, workers=-1)
    e = (d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * np.linalg.norm(T[i[:, 1]] - T[i[:, 0]], axis=1)); return e.reshape(X.shape), tone[i[:, 0]].reshape(X.shape), ((tone[i[:, 0]] + tone[i[:, 1]]) * 7.3 % 1).reshape(X.shape)
def slab(n=2048, seed=0):
    """Calacatta as in the photo: large quiet white stones; between them bands of small broken pieces, some white and some taupe, each with a thin dark outline."""
    k = 2048 / n; q = iter(range(seed * 1000, seed * 1000 + 999)); F = lambda sy, sx=None, t=0.: field(sy, sx or sy, t, next(q), n); D = np.radians(40); yy, xx = np.mgrid[0:n, 0:n] * k; step = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    wx, wy = (c + 30 * F(150) + 11 * F(48) + 4.5 * F(16) + 1.9 * F(6) + .7 * F(2.6) for c in (xx, yy))
    E, own, pair = cells(wx, wy, 330, 2.5, D, seed * 1000 + 1); width = np.where(pair > .36, 5 + 38 * step(.5 + .42 * F(120)), 3) * (.75 + .5 * pair)     # how wide each band is, changing along it
    inside = step((width - E) / 7 + .5); far = np.clip(E / width, 0, 9)
    e1, t1, p1 = cells(wx + 6 * F(20), wy + 6 * F(20), 70, 3.2, D + .15, seed * 1000 + 2); e2, t2, p2 = cells(wx + 5 * F(12), wy + 5 * F(12), 27, 2.2, D - .2, seed * 1000 + 3)
    thick = np.clip(1 + .55 * F(26) + .3 * F(8), .3, 2.6); line = lambda e, w: np.exp(-(e / (w * thick)) ** 1.5); fade = np.clip(.8 + .35 * F(60), .15, 1.15)
    rim = line(np.abs(E - width * .92), 1.5) * fade * step((width - 5) / 9); core = line(E, 1.9) * fade * np.where(pair > .28, 1, .75); big = line(e1, 1.5) * inside * (p1 > .22); fine = line(e2, 1.05) * inside * (p2 > .4) * step(.4 + .6 * F(40)) * .8
    stray = line(e1, .95) * step(1.9 - far) * (1 - inside) * (p1 > .5) * .62                                                                          # a few cracks run on into the white
    hair, _, ph = cells(wx, wy, 190, 3.4, D + .22, seed * 1000 + 4); hair = line(hair, .85) * (ph > .45) * step(.42 + .6 * F(120)) * .6
    ink = np.clip(np.maximum.reduce([rim * .85, core, big, fine, stray, hair]), 0, 1)
    fill = inside * np.where(t1 > .56, .35 + .5 * t2, .1 * t2) * np.clip(1 + .22 * F(5, 22, D) + .18 * F(3), .4, 1.5) + .3 * step(1 - np.abs(E - width) / 26) * step(.1 + .55 * F(70)) * (1 - inside); fill = np.clip(fill, 0, .95)
    gold = np.clip(.5 + .3 * F(140) + .12 * F(20), 0, 1)[..., None]; cloud = 1 + (.008 * F(170) + .004 * F(40))[..., None]
    shade = np.array([.735, .715, .685]) * (1 - gold) + np.array([.80, .755, .68]) * gold; vein = np.array([.47, .44, .405]) * (1 - gold) + np.array([.56, .48, .37]) * gold
    c = cloud * (1 - fill[..., None]) + shade * fill[..., None]; a = ink[..., None] * .88; return c * (1 - a) + vein * a
save('st-villa', np.clip(slab(seed=SEED), 0, 1) * WHITE, 88)

# ---------- floor ----------
N = 2048; px = N / 3600  # 3.6 m: 3 tiles by 6
def streaks(h, w, sy, sx, seed):  # smooth noise, stretched along the tile; wraps round
    r = np.random.default_rng(seed).standard_normal((h, w)); fy, fx = np.fft.fftfreq(h)[:, None] * sy, np.fft.rfftfreq(w)[None] * sx; a = np.fft.irfft2(np.fft.rfft2(r) * np.exp(-(fy ** 2 + fx ** 2) * 20), (h, w)); return a / a.std()
f = np.zeros((N, N)); g = np.zeros((N, N)); th, tw = N // 6, N / 3
big = streaks(N, N, 34, 260, 1); mid = streaks(N, N, 7, 150, 2); thin = streaks(N, N, 1.6, 60, 3); cloud = streaks(N, N, 170, 330, 4)
for j in range(6):
    for i in range(3):
        y0, y1, x0, x1 = round(j * N / 6), round((j + 1) * N / 6), round(i * tw), round((i + 1) * tw); o = rng.integers(0, N, 2); ty, tx = (np.arange(y0, y1) + o[0]) % N, (np.arange(x0, x1) + o[1]) % N; ix = np.ix_(ty, tx)
        soft = np.clip(mid[ix] - .5, 0, 3); f[y0:y1, x0:x1] = .012 * big[ix] + .016 * cloud[ix] - .02 * soft + .007 * thin[ix] + rng.normal(0, .006); g[y0:y1, x0:x1] = -.05 * soft
col = np.array([.885, .86, .81]) * (1 + f[..., None] * np.array([1, 1.06, 1.22]))
yy, xx = np.arange(N) * 6 / N, np.arange(N) * 3 / N; dy, dx = np.abs(yy - np.round(yy)) * 600, np.abs(xx - np.round(xx)) * 1200; joint = np.maximum(np.clip(1.9 - dy, 0, 1)[:, None], np.clip(1.9 - dx, 0, 1)[None])   # 2 mm joints
save('floor-beige', col * (1 - .36 * joint[..., None]), 88)
h = np.clip(.8 + g - .55 * joint, 0, 1); save('floor-beige-h', np.repeat(np.asarray(Image.fromarray((h * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS))[..., None] / 255, 3, 2), 70)

# ---------- grooved boards (one board, 11.5 cm) ----------
n = 256; t = (np.arange(n) + .5) / n; d = np.minimum(t, 1 - t) * 115; v = np.clip(1 - d / 4.2, 0, 1)   # a groove 8 mm wide between two boards
c = 1 - .42 * v ** 1.4 - .05 * np.clip(1 - d / 10, 0, 1); grain = streaks(n, n, 40, 3, 9) * .004
save('panel-v', np.repeat((c[None] + grain)[..., None], 3, 2), 92); save('panel-v-h', np.repeat(np.repeat((1 - v)[None], n, 0)[..., None], 3, 2), 92)

# the island's oak: the wall units' oak (wd-oak.webp), more golden and a little lighter
oak = np.asarray(Image.open(os.path.join(OUT, 'wd-oak.webp')).convert('RGB')).astype(np.float32) / 255
lin = np.clip(oak ** 2.2 * np.array([1.42, 1.16, .62], np.float32), 0, 1)
Image.fromarray((lin ** (1 / 2.2) * 255).round().astype(np.uint8)).save(os.path.join(OUT, 'wd-gold.webp'), quality=82, method=6)
