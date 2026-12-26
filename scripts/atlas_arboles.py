"""Atlas 4x3 de arboles (isla, palma, seco x 4 variantes) con el color extendido bajo la transparencia."""
import os, numpy as np
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = 512
at = np.zeros((3 * C, 4 * C, 4), np.uint8)
for t, n in enumerate(['isla', 'palma', 'seco']):
    for v in range(4):
        a = np.asarray(Image.open(os.path.join(R, 'g', 'arb', f'arbol_{n}_{v}.webp')).convert('RGBA').resize((C, C), Image.LANCZOS)).astype(np.float32)
        al = a[..., 3] / 255; rgb = a[..., :3].copy(); ok = al > 0.5
        # relleno: promediar vecinos opacos varias veces
        for _ in range(12):
            w = ok.astype(np.float32)
            acc = np.zeros_like(rgb); cnt = np.zeros_like(w)
            for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1)]:
                acc += np.roll(np.roll(rgb * w[..., None], dy, 0), dx, 1); cnt += np.roll(np.roll(w, dy, 0), dx, 1)
            nuevo = (~ok) & (cnt > 0)
            rgb[nuevo] = acc[nuevo] / cnt[nuevo][:, None]; ok = ok | nuevo
        out = np.dstack([rgb, a[..., 3:4]]).clip(0, 255).astype(np.uint8)
        at[t * C:(t + 1) * C, v * C:(v + 1) * C] = out
Image.fromarray(at, 'RGBA').save(os.path.join(R, 'g', 'arb', 'atlas.webp'), quality=88, method=4)
print('atlas', at.shape)
