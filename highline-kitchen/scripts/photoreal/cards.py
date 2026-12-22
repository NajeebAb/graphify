# python cards.py -> the pages' still pictures, cut out of the 360° photos: ordinary camera views (straight lines stay straight)
import sys, os, numpy as np
from PIL import Image
from publish import whole
Image.MAX_IMAGE_PIXELS = None
OUT = os.path.join(os.environ.get('SITE','../..'),'public/img/home/')
# name: (photo, turn right from the back wall in degrees, tilt, horizontal field of view)
VIEWS = {'tour-kitchen': ('day_kitchen', -36, -9, 78), 'tour-living': ('day_living', -4, -8, 84), 'tour-closet': ('day_closet', -6, -7, 84), 'tour-evening': ('evening_living', -62, -8, 88), 'sign-in': ('evening_kitchen', -34, -6, 66)}
def cut(im, yaw, pitch, fov, w, h):
    a = np.asarray(im, np.float32); H, W = a.shape[:2]; f = w / 2 / np.tan(np.radians(fov) / 2)
    x, y = np.meshgrid(np.arange(w) - w / 2 + .5, h / 2 - np.arange(h) - .5); d = np.stack([x, y, np.full_like(x, -f)], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True)
    p, t = np.radians(pitch), np.radians(yaw); Y = d[..., 1] * np.cos(p) - d[..., 2] * np.sin(p); Z = d[..., 1] * np.sin(p) + d[..., 2] * np.cos(p); X = d[..., 0] * np.cos(t) - Z * np.sin(t); Z = d[..., 0] * np.sin(t) + Z * np.cos(t)
    u = (.5 + np.arctan2(X, -Z) / 2 / np.pi) * W - .5; v = np.clip((.5 - np.arcsin(np.clip(Y, -1, 1)) / np.pi) * H - .5, 0, H - 1.001)
    u0, v0 = np.floor(u).astype(int), np.floor(v).astype(int); fu, fv = (u - u0)[..., None], (v - v0)[..., None]; g = lambda i, j: a[j, i % W]
    return Image.fromarray(np.clip(g(u0, v0) * (1 - fu) * (1 - fv) + g(u0 + 1, v0) * fu * (1 - fv) + g(u0, v0 + 1) * (1 - fu) * fv + g(u0 + 1, v0 + 1) * fu * fv, 0, 255).astype(np.uint8))
if __name__ == '__main__':
    src = sys.argv[1] if len(sys.argv) > 1 else 'full'; os.makedirs(OUT, exist_ok=True)
    for k, (f, yaw, pit, fov) in VIEWS.items():
        p = f'{src}/{f}.png'
        if not os.path.exists(p): print('waiting for', p); continue
        im = whole(p).convert('RGB'); w = 1600
        if k == 'sign-in': cut(im, yaw, pit, fov, 1200, 1300).save(OUT + k + '.webp', quality=80, method=6); print(k); continue
        pic = cut(im, yaw, pit, fov, w, 1000); pic.save(OUT + k + '.webp', quality=84, method=6); pic.resize((800, 500), Image.LANCZOS).save(OUT + k + '-s.webp', quality=82, method=6)
        if k == 'tour-kitchen': cut(im, yaw, pit, fov, 1200, 630).save(OUT + k + '.jpg', quality=86, progressive=True)
        print(k)
