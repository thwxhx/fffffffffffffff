"""Cut the NotCooked logo out of brand/logo-source.png into transparent PNGs.

Background connected to the image edge becomes transparent (with colour-to-alpha
on the anti-aliased rim); enclosed light areas such as the face stay opaque.
"""
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = "brand/logo-source.png"
OUT = "public/brand/"
im = np.asarray(Image.open(SRC).convert("RGB")).astype(float)

def cut(x0, x1, y0, y1, bg, thr=60):
    reg = im[y0:y1, x0:x1]
    bg = np.array(bg, float)
    diff = np.abs(reg - bg).max(2)
    bglike = diff < thr
    lab, _ = ndimage.label(bglike)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    exterior = np.isin(lab, list(edge))
    rim = ndimage.binary_dilation(exterior, iterations=3) & ~exterior
    # colour-to-alpha for rim pixels
    a = np.zeros(diff.shape)
    for c in range(3):
        ch = reg[..., c]
        up = np.where(ch > bg[c], (ch - bg[c]) / max(255 - bg[c], 1), 0)
        dn = np.where(ch < bg[c], (bg[c] - ch) / max(bg[c], 1), 0)
        a = np.maximum(a, np.maximum(up, dn))
    a = np.clip(a, 0, 1)
    alpha = np.ones(diff.shape)
    alpha[exterior] = 0
    alpha[rim] = a[rim]
    safe = np.maximum(alpha, 1e-3)[..., None]
    col = np.where(rim[..., None], (reg - bg) / safe + bg, reg)
    out = np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8)
    img = Image.fromarray(out, "RGBA")
    return img.crop(img.getbbox())

PAD = 12
# light-theme version (left half): icon rows 279-597, wordmark rows 618-704
light_icon = cut(90, 690, 279 - PAD, 598 + PAD, (252, 251, 249))
light_word = cut(90, 690, 612, 710, (252, 251, 249))
dark_icon = cut(860, 1460, 279 - PAD, 586 + PAD, (21, 22, 24))
dark_word = cut(860, 1460, 612, 710, (21, 22, 24))

def stack(icon, word, gap=26):
    w = max(icon.width, word.width)
    c = Image.new("RGBA", (w, icon.height + gap + word.height))
    c.alpha_composite(icon, ((w - icon.width) // 2, 0))
    c.alpha_composite(word, ((w - word.width) // 2, icon.height + gap))
    return c

def row(icon, word, h=120):
    ic = icon.resize((round(icon.width * h / icon.height), h), Image.LANCZOS)
    wh = round(h * 0.42)
    wd = word.resize((round(word.width * wh / word.height), wh), Image.LANCZOS)
    gap = round(h * 0.12)
    c = Image.new("RGBA", (ic.width + gap + wd.width, h))
    c.alpha_composite(ic, (0, 0))
    c.alpha_composite(wd, (ic.width + gap, round(h * 0.52 - wh / 2)))
    return c

for name, img in {
    "icon-light.png": light_icon, "icon-dark.png": dark_icon,
    "logo-stacked-light.png": stack(light_icon, light_word),
    "logo-stacked-dark.png": stack(dark_icon, dark_word),
    "logo-row-light.png": row(light_icon, light_word),
    "logo-row-dark.png": row(dark_icon, dark_word),
}.items():
    img.save(OUT + name, optimize=True)
    print(name, img.size)

# square app icons: light icon on white, padded
def square(icon, size, bg, pad=0.14):
    c = Image.new("RGBA", (size, size), bg)
    s = size * (1 - 2 * pad) / max(icon.size)
    ic = icon.resize((round(icon.width * s), round(icon.height * s)), Image.LANCZOS)
    c.alpha_composite(ic, ((size - ic.width) // 2, (size - ic.height) // 2))
    return c

square(light_icon, 512, (0, 0, 0, 0), 0.04).save("app/icon.png", optimize=True)
square(light_icon, 180, (246, 255, 247, 255)).convert("RGB").save("app/apple-icon.png", optimize=True)
