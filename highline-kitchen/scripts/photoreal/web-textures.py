"""Surfaces for the live 3D (public/img/tex/*.webp), made from the same pictures the photo renders use.

    python web-textures.py <blender folder with gen/ and assets/> <site folder>

Floors, stones, veneers and cloth are scaled to the size they are seen at. Every wood or textured colour in HighLine's
catalogue is grown from its own sample photo: patches of the 320 px sample are laid side by side with the least visible
seams (image quilting), so the grain and colour are the real ones and nothing repeats within about a metre.
"""
import os, sys, glob, re
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageFilter
SRC, SITE = sys.argv[1:3]; OUT = f'{SITE}/public/img/tex'; os.makedirs(OUT, exist_ok=True)
S2L = lambda x: np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
L2S = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 0, None) ** (1 / 2.4) - .055)
rgb = lambda p: Image.open(f'{SRC}/{p}').convert('RGB')
arr = lambda im: np.asarray(im, np.float32) / 255
img = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
def save(im, name, q=82): im.save(f'{OUT}/{name}.webp', quality=q, method=5); return name, os.path.getsize(f'{OUT}/{name}.webp') // 1024
def hsv(a, sat, val):  # the same colour change the render materials apply
    m = a.max(-1, keepdims=True); return np.clip((m - (m - a) * sat) * val, 0, 1)
def colour(src, name, px, sat=1., val=1., mul=(1, 1, 1), q=82):
    im = rgb(src).resize((px, px), Image.LANCZOS); a = S2L(arr(im)); return save(img(L2S(hsv(a, sat, val) * np.array(mul, np.float32))), name, q)
def height(src, name, px=1024, q=80): return save(Image.open(f'{SRC}/{src}').convert('L').resize((px, px), Image.LANCZOS), name, q)

def quilt(name, size=1024, pw=104, ph=216, lx=40, ly=96, seed=3):
    """Toroidal image quilting of one catalogue sample. Patches are tall, because grain runs upright; parts already used are avoided."""
    a = arr(Image.open(f'{SITE}/public/img/materials/{name}.jpg').convert('RGB')); a = a[6:-6, 6:-6]
    base = np.asarray(img(a).filter(ImageFilter.GaussianBlur(70)), np.float32) / 255; a = np.clip(a - base + a.mean((0, 1)), 0, 1)  # even out the photo's lighting
    V = [a, a[:, ::-1], a[::-1], a[::-1, ::-1]]; rng = np.random.default_rng(seed); h, w = a.shape[:2]; N = 512; R = np.fft.rfft2; I = np.fft.irfft2
    nx, ny = round(size / (pw - lx)), round(size / (ph - ly)); out = np.zeros((size, size, 3), np.float32); done = np.zeros((size, size), bool)
    FV = [([R(v[..., c], (N, N)) for c in range(3)], R((v ** 2).sum(-1), (N, N))) for v in V]; used = np.zeros((h - ph + 1, w - pw + 1), np.float32); gy, gx = np.mgrid[0:used.shape[0], 0:used.shape[1]]
    def seam(C, ramp):  # the path along a strip where old and new agree best, as a soft 0-1 mask
        C = C.copy()
        for r in range(1, len(C)): q = np.pad(C[r - 1], 1, constant_values=9e9); C[r] += np.minimum(np.minimum(q[:-2], q[1:-1]), q[2:])
        s = np.zeros(len(C), int); m = ramp // 2; s[-1] = m + C[-1][m:-m].argmin()
        for r in range(len(C) - 2, -1, -1): lo = max(m, s[r + 1] - 1); s[r] = lo + C[r][lo:min(C.shape[1] - m, s[r + 1] + 2)].argmin()
        t = np.clip((np.arange(C.shape[1])[None] - s[:, None]) / ramp + .5, 0, 1); return t * t * (3 - 2 * t)
    for j in range(ny):
        for i in range(nx):
            y, x = round(j * size / ny), round((i + .5 * (j % 2)) * size / nx); yy, xx = np.ix_((y + np.arange(ph)) % size, (x + np.arange(pw)) % size); T, M = out[yy, xx], done[yy, xx].astype(np.float32); best = None
            for k, (F, F2) in enumerate(FV):
                Mf = R(M[::-1, ::-1], (N, N)); e = I(F2 * Mf, (N, N))
                for c in range(3): e -= 2 * I(F[c] * R((T[..., c] * M)[::-1, ::-1], (N, N)), (N, N))
                e = (e[ph - 1:h, pw - 1:w] + (T ** 2 * M[..., None]).sum()) / max(1, M.sum()); u = used[:, ::-1] if k & 1 else used; u = u[::-1] if k & 2 else u; e = e + u + rng.random(e.shape) * 2e-4; q = np.unravel_index(e.argmin(), e.shape)
                if best is None or e[q] < best[0]: best = (e[q], k, q)
            _, k, (v, u) = best; P = V[k][v:v + ph, u:u + pw]; v0, u0 = (h - ph - v if k & 2 else v), (w - pw - u if k & 1 else u); used += .012 * np.exp(-((gy - v0) / 60.) ** 2 - ((gx - u0) / 34.) ** 2)
            W = np.ones((ph, pw), np.float32)
            if M.any():
                d = ((P - T) ** 2).sum(-1)
                if M[:, :lx].mean() > .4: W[:, :lx] = np.minimum(W[:, :lx], seam(d[:, :lx], 6))
                if M[:, -lx:].mean() > .4: W[:, -lx:] = np.minimum(W[:, -lx:], seam(d[:, ::-1][:, :lx], 6)[:, ::-1])
                if M[:ly].mean() > .4: W[:ly] = np.minimum(W[:ly], seam(d[:ly].T, 44).T)
                if M[-ly:].mean() > .4: W[-ly:] = np.minimum(W[-ly:], seam(d[::-1][:ly].T, 44).T[::-1])
                W = np.where(M > 0, W, 1)
            out[yy, xx] = T * (1 - W[..., None]) + P * W[..., None]; done[yy, xx] = True
    return save(img(out), 'cab-' + name, 84)

def nero(px=1536):  # dark marble tiles 120 × 60 cm over 2.4 m
    big = S2L(arr(rgb('gen/marquina.jpg'))); rng = np.random.default_rng(8); H = big.shape[0]; out = np.zeros((px, px, 3), np.float32); ht = np.ones((px, px), np.float32); tw, th = px // 2, px // 4; k = int(H * 1.2 / 2.6)
    for r in range(4):
        for c in range(2):
            y, x = rng.integers(H - k // 2), rng.integers(H - k); t = big[y:y + k // 2, x:x + k]; t = t[::rng.choice([-1, 1]), ::rng.choice([-1, 1])]; out[r * th:(r + 1) * th, c * tw:(c + 1) * tw] = S2L(arr(img(L2S(t)).resize((tw, th), Image.LANCZOS))) * rng.uniform(.9, 1.15)
    for r in range(4): out[r * th:r * th + 2] = .012; ht[r * th:r * th + 2] = 0
    for c in range(2): out[:, c * tw:c * tw + 2] = .012; ht[:, c * tw:c * tw + 2] = 0
    save(img(ht).resize((1024, 1024), Image.LANCZOS), 'floor-nero-h', 80); return save(img(L2S(out)), 'floor-nero')
def speckle(name, base, dots, px=1024, seed=5):  # quartz and granite over 0.6 m
    rng = np.random.default_rng(seed); out = np.ones((px, px, 3), np.float32) * S2L(np.array(base, np.float32) / 255)
    for col, scale, cover in dots:
        n = np.asarray(img(rng.random((px, px))).filter(ImageFilter.GaussianBlur(.1)), np.float32); f = np.fft.rfft2(rng.standard_normal((px, px))); fy, fx = np.meshgrid(np.fft.fftfreq(px), np.fft.rfftfreq(px), indexing='ij'); n = np.fft.irfft2(f * np.exp(-((fx ** 2 + fy ** 2) * (scale * 2.2) ** 2 * 6)), (px, px))
        m = np.clip((n - np.quantile(n, 1 - cover)) / (n.std() * .35), 0, 1)[..., None]; out = out * (1 - m) + S2L(np.array(col, np.float32) / 255) * m
    return save(img(L2S(out)), name)
def cloth(src, name, px=512):  # thread-to-thread shade around middle grey, with the relief in the same picture's shade
    a = arr(rgb(f'assets/{src}/Diffuse.jpg').convert('L').resize((px, px), Image.LANCZOS)); d = arr(Image.open(glob.glob(f'{SRC}/assets/{src}/Displacement.*')[0]).convert('L').resize((px, px), Image.LANCZOS))
    a = np.clip(.5 + (a - a.mean()) / max(a.std(), .01) * .12, 0, 1); d = np.clip(.5 + (d - d.mean()) / max(d.std(), .01) * .16, 0, 1); return save(img(np.stack([a, d, a], -1)), name, 86)

J = [(colour, 'gen/floor.jpg', 'floor-marble', 2048), (height, 'gen/floor_h.png', 'floor-marble-h'), (colour, 'gen/porcelain.jpg', 'floor-porcelain', 1536), (height, 'gen/porcelain_h.png', 'floor-porcelain-h'),
     (colour, 'gen/checker.jpg', 'floor-checker', 1536), (height, 'gen/checker_h.png', 'floor-checker-h'), (colour, 'gen/planks.jpg', 'floor-planks', 2048), (height, 'gen/planks_h.png', 'floor-planks-h'),
     (colour, 'gen/travertine.jpg', 'floor-travertine', 1536), (height, 'gen/travertine_h.png', 'floor-travertine-h'), (colour, 'assets/herringbone_parquet/Diffuse.jpg', 'floor-herringbone', 2048, .92, 1.12), (height, 'assets/herringbone_parquet/Displacement.jpg', 'floor-herringbone-h'), (nero,),
     (colour, 'gen/marble_gold.jpg', 'st-calacatta', 2048), (colour, 'gen/marble_grey.jpg', 'st-carrara', 1536, .30), (colour, 'gen/marquina.jpg', 'st-marquina', 1536), (colour, 'gen/concrete.jpg', 'st-concrete', 1024), (height, 'gen/concrete_h.png', 'st-concrete-h', 512),
     (colour, 'gen/stonewall.jpg', 'st-wall', 1536), (height, 'gen/stonewall_h.png', 'st-wall-h'), (colour, 'gen/marble_grey.jpg', 'st-grey', 1536),
     (speckle, 'st-quartz', (232, 229, 222), [((250, 249, 246), 5, .22), ((188, 181, 170), 4, .05), ((150, 143, 132), 2.4, .02)]), (speckle, 'st-granite', (34, 34, 36), [((72, 71, 72), 6, .2), ((118, 114, 108), 4, .07), ((14, 14, 15), 5, .16), ((160, 156, 150), 2.2, .02)]),
     (colour, 'gen/walnut.jpg', 'wd-walnut', 1024, .88, 1.0), (colour, 'gen/walnut_dark.jpg', 'wd-walnutdark', 1024, .88, 1.05), (colour, 'assets/oak_veneer_01/Diffuse.jpg', 'wd-oak', 1024, .95, .95), (height, 'gen/walnut_h.png', 'wd-h', 1024),
     (cloth, 'rough_linen', 'cl-linen'), (cloth, 'poly_wool_herringbone', 'cl-wool'), (cloth, 'knitted_fleece', 'cl-boucle'), (colour, 'gen/rug1.jpg', 'rug1', 1024), (colour, 'gen/rug2.jpg', 'rug2', 1024), (colour, 'gen/rug3.jpg', 'rug3', 1024), (colour, 'gen/art1.jpg', 'art1', 768), (colour, 'gen/art2.jpg', 'art2', 768), (colour, 'gen/art3.jpg', 'art3', 768)]
J += [(quilt, k) for k in re.findall(r"'([a-z0-9-]+)': \{[^}]*tex: true", open(f'{SITE}/public/js/designs.js').read())]
def run(j): 
    try: return j[0](*j[1:])
    except Exception as e: return j[0].__name__, str(j[1:]), repr(e)
if __name__ == '__main__':
    only = sys.argv[3] if len(sys.argv) > 3 else ''; J = [j for j in J if only in str(j[1:])]
    with Pool(3) as p:
        for r in p.imap_unordered(run, J): print(*r, flush=True)
