"""背景の画像（空・遠くの丘・草地・砂利の道・舗装道路・放牧地の柵）をコードで描く。
python3 tools/art/bg.py → img/bg/map-<季節>.webp（全体図 3:4、1120×1493）と top-<季節>.webp（牧場トップ、1440×500）
全体図の道・放牧地の位置は style.css の .fs-drive / .fs-road / .fs-pad と同じ割合（％）で描く。"""
import os, sys, math
import numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
from r3d import noise2

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'img', 'bg')

def rgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])

SEA = {
    'spring': dict(sky=('#a9cfe8', '#e8f1ef'), hill=('#94b47a', '#a9c28f'), tree='#5f7f4b', grass='#93ae6c', grass2='#7f9b5b', pad='#88a862', cloud=0.9),
    'summer': dict(sky=('#86bde3', '#dcecf0'), hill=('#7fa360', '#97b67a'), tree='#4c6b3a', grass='#7f9d5a', grass2='#6c8a4b', pad='#78985a', cloud=1.0),
    'autumn': dict(sky=('#c9d6dc', '#f3e8d6'), hill=('#b3a065', '#c7b57f'), tree='#8a6a3a', grass='#a6a067', grass2='#938d58', pad='#9c9a60', cloud=0.8),
    'winter': dict(sky=('#c3ccd4', '#eef1f2'), hill=('#dfe5e8', '#e9edee'), tree='#6b7468', grass='#e9edec', grass2='#d6dddd', pad='#dfe5e4', cloud=0.6),
}

def vgrad(h, w, top, bot):
    t = np.linspace(0, 1, h)[:, None, None]
    return (1 - t) * rgb(top)[None, None] + t * rgb(bot)[None, None] * np.ones((1, w, 1))

def blend(base, col, a):
    a = np.clip(a, 0, 1)[..., None]
    return base * (1 - a) + (rgb(col)[None, None] if isinstance(col, str) else col) * a

def clouds(h, w, seed, amt):
    n = noise2(h, w, 3, seed, 5)
    c = np.clip((n - 0.52) * 3.2, 0, 1) * amt
    return c

def ground(h, w, s, seed, light=True):
    g = np.ones((h, w, 3)) * rgb(s['grass'])[None, None]
    n1 = noise2(h, w, 6, seed) ; n2 = noise2(h, w, 60, seed + 1, 2); n3 = noise2(h, w, 18, seed + 2, 3)
    g = blend(g, s['grass2'], np.clip((n1 - 0.45) * 2.2, 0, 0.75))
    g = g * (0.93 + 0.12 * n2[..., None]) * (0.97 + 0.06 * n3[..., None])
    # 草刈りの帯（ゆるい斜め）
    yy, xx = np.mgrid[0:h, 0:w]
    stripe = 0.5 + 0.5 * np.sign(np.sin((xx * 0.8 + yy * 0.25) / (w / 7) * math.pi))
    g = g * (0.985 + 0.03 * stripe[..., None])
    if light:   # 左上が少し明るい
        L = 1.05 - 0.10 * (xx / w * 0.6 + yy / h * 0.4)
        g = g * L[..., None]
    return g

def soft_rect(h, w, x0, y0, x1, y1, feather):
    yy, xx = np.mgrid[0:h, 0:w]
    dx = np.minimum(xx - x0, x1 - xx); dy = np.minimum(yy - y0, y1 - yy)
    d = np.minimum(dx, dy)
    return np.clip(d / feather + 0.5, 0, 1)

def shadow_layer(mask, off=(6, 8), blur=6, strength=0.35):
    m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur))
    a = np.asarray(m) / 255.0
    a = np.roll(np.roll(a, off[1], 0), off[0], 1)
    return a * strength

def map_bg(season, W=1120, H=1493, seed=7):
    s = SEA[season]; P = lambda fx, fy: (int(fx / 100 * W), int(fy / 100 * H))
    img = ground(H, W, s, seed)
    # 空（上 11%）と遠くの丘（5〜17%）
    sy = int(0.13 * H)
    sky = vgrad(sy, W, *s['sky'])
    sky = blend(sky, '#ffffff', clouds(sy, W, seed + 5, s['cloud']) * 0.8)
    yy, xx = np.mgrid[0:H, 0:W]
    img[:sy] = sky
    # 丘：2層。奥はかすむ
    for k, (base, amp, col, haze) in enumerate([(0.105, 0.025, s['hill'][1], 0.35), (0.125, 0.03, s['hill'][0], 0.1)]):
        ridge = (base + amp * (noise2(1, W, 3, seed + 10 + k, 3)[0] - 0.5) * 2) * H
        m = (yy > ridge[None, :]).astype(float)
        m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))) / 255
        hill = np.ones((H, W, 3)) * rgb(col)[None, None] * (0.95 + 0.08 * noise2(H, W, 30, seed + 12 + k, 2)[..., None])
        hill = blend(hill, s['sky'][1], np.full((H, W), haze))
        fade = np.clip((0.185 * H - yy) / (0.05 * H), 0, 1) if k == 1 else np.clip((0.16 * H - yy) / (0.03 * H), 0, 1)
        img = blend(img, hill, m * fade)
        # 丘の上の木立
        tn = noise2(1, W, 40, seed + 20 + k, 2)[0]
        for x in range(0, W, 6):
            if tn[x] > 0.55:
                r = 4 + 10 * (tn[x] - 0.55)
                cy = ridge[x] - r * 0.4
                d = np.hypot(xx[:int(0.2 * H), max(0, x - 20):x + 20] - x, yy[:int(0.2 * H), max(0, x - 20):x + 20] - cy)
                a = np.clip(r - d, 0, 1) * (0.55 if k == 0 else 0.85)
                img[:int(0.2 * H), max(0, x - 20):x + 20] = blend(img[:int(0.2 * H), max(0, x - 20):x + 20], s['tree'], a)
    # 丘から手前の草地へなじませる
    fade = np.clip((yy - 0.13 * H) / (0.05 * H), 0, 1)
    img = np.where((yy > 0.12 * H)[..., None] & (yy < 0.2 * H)[..., None], img * 1.0, img)
    # 砂利の道（.fs-drive: left13% top64% w7% h27%）
    x0, y0 = P(13, 64); x1, y1 = P(20, 91)
    gr = np.ones((H, W, 3)) * rgb('#bcae90' if season != 'winter' else '#e6e2d9')[None, None]
    gr = gr * (0.86 + 0.24 * noise2(H, W, 140, seed + 30, 2)[..., None]) * (0.95 + 0.08 * noise2(H, W, 12, seed + 31)[..., None])
    for tx in (0.32, 0.68):   # わだち
        cx = x0 + (x1 - x0) * tx
        tr = np.exp(-((xx - cx) / ((x1 - x0) * 0.09)) ** 2) * 0.10
        gr = gr * (1 - tr[..., None])
    m = np.clip(soft_rect(H, W, x0, y0, x1, y1, 7) * 1.3 - 0.35 * noise2(H, W, 40, seed + 32, 2), 0, 1)
    img = blend(img, gr, m)
    # 舗装道路（.fs-road: top88.5% h4.5%）
    ry0, ry1 = P(0, 88.5)[1], P(0, 93)[1]
    road = np.ones((H, W, 3)) * rgb('#8d8b86' if season != 'winter' else '#9c9b98')[None, None]
    road = road * (0.9 + 0.14 * noise2(H, W, 200, seed + 40, 2)[..., None]) * (0.96 + 0.06 * noise2(H, W, 8, seed + 41)[..., None])
    mid = (ry0 + ry1) / 2
    dash = ((xx // 26) % 2 == 0) & (np.abs(yy - mid) < 2.2)
    road = blend(road, '#eeeae0', dash * 0.9)
    for e in (ry0 + 3, ry1 - 3):   # 路側の白線
        road = blend(road, '#e2ded4', (np.abs(yy - e) < 1.4) * 0.8)
    m = soft_rect(H, W, -50, ry0, W + 50, ry1, 2.5)
    # 道路の縁石の影
    img = blend(img, '#3d3d33', np.clip(1 - np.abs(yy - ry1 - 3) / 4, 0, 1) * 0.18)
    img = blend(img, road, m)
    # 放牧地（.fs-pad: left34.5% top68.5% w62% h19%）：中は少し短い草、木の柵
    px0, py0 = P(34.5, 68.5); px1, py1 = P(96.5, 87.5)
    pad = ground(H, W, dict(grass=s['pad'], grass2=s['grass2']), seed + 50)
    worn = np.clip((noise2(H, W, 5, seed + 51) - 0.6) * 2.5, 0, 0.5) if season != 'winter' else np.zeros((H, W))
    pad = blend(pad, '#a08d68', worn)
    pm = soft_rect(H, W, px0, py0, px1, py1, 3)
    img = blend(img, pad, pm)
    img = fence(img, px0, py0, px1, py1, season, seed)
    # 全体の明るさのむら（雲の影）を少し
    img = img * (0.97 + 0.05 * noise2(H, W, 2, seed + 60)[..., None])
    return np.clip(img, 0, 1)

def fence(img, x0, y0, x1, y1, season, seed):
    """木の柵：支柱と横木2本。左上からの光で右下に影"""
    H, W = img.shape[:2]
    post = '#7a6149'; rail = '#8e7357'
    sh = np.zeros((H, W)); obj = np.zeros((H, W)); col = np.zeros((H, W, 3))
    def draw_rect(a0, b0, a1, b1, c, lit=1.0):
        a0, a1 = int(max(0, a0)), int(min(W, a1)); b0, b1 = int(max(0, b0)), int(min(H, b1))
        if a1 <= a0 or b1 <= b0: return
        obj[b0:b1, a0:a1] = 1
        t = np.linspace(1.08, 0.82, a1 - a0)[None, :, None]
        col[b0:b1, a0:a1] = rgb(c)[None, None] * t * lit
    step = 46
    pts = []
    for x in range(int(x0), int(x1) + 1, step): pts += [(x, y0), (x, y1)]
    for y in range(int(y0) + step, int(y1), step): pts += [(x0, y), (x1, y)]
    # 横木（上辺・下辺は横に、左右は縦に見える）
    for yb in (y0, y1):
        draw_rect(x0, yb - 9, x1, yb - 6, rail); draw_rect(x0, yb - 2, x1, yb + 1, rail, 0.92)
    for xb in (x0, x1):
        draw_rect(xb - 2, y0 - 9, xb + 2, y1, rail, 0.95)
    for (px, py) in pts:
        draw_rect(px - 3, py - 16, px + 3, py + 4, post)
        draw_rect(px - 3, py - 16, px + 3, py - 14, '#9a8064')
    sa = shadow_layer(obj, off=(7, 6), blur=3, strength=0.35)
    img = blend(img, '#2c3226', sa * (1 - obj))
    img = img * (1 - obj[..., None]) + col * obj[..., None]
    return img

def top_bg(season, W=1440, H=500, seed=11):
    """牧場トップ：上46%が空、下が草地。地平に丘と木立"""
    s = SEA[season]; hz = int(0.46 * H)
    img = ground(H, W, s, seed)
    sky = vgrad(hz, W, *s['sky'])
    sky = blend(sky, '#ffffff', clouds(hz, W, seed + 5, s['cloud']) * 0.85)
    img[:hz] = sky
    yy, xx = np.mgrid[0:H, 0:W]
    for k, (base, amp, col, haze) in enumerate([(0.36, 0.06, s['hill'][1], 0.4), (0.43, 0.04, s['hill'][0], 0.12)]):
        ridge = (base + amp * (noise2(1, W, 3, seed + 10 + k, 3)[0] - 0.5) * 2) * H
        m = (yy > ridge[None, :]) & (yy < hz + 6)
        hill = np.ones((H, W, 3)) * rgb(col)[None, None]
        hill = blend(hill, s['sky'][1], np.full((H, W), haze))
        img = blend(img, hill, m.astype(float))
    # 地平線を少しぼかす
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
    band = im.crop((0, hz - 8, W, hz + 8)).filter(ImageFilter.GaussianBlur(2)); im.paste(band, (0, hz - 8))
    img = np.asarray(im) / 255.0
    # 手前ほど少し濃く
    img = img * (1 - 0.08 * np.clip((yy - hz) / (H - hz), 0, 1))[..., None]
    return np.clip(img, 0, 1)

def save(arr, name):
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, name + '.webp')
    Image.fromarray((arr * 255).round().astype(np.uint8)).save(p, 'WEBP', quality=86, method=6)
    return p

if __name__ == '__main__':
    which = sys.argv[1:] or ['spring', 'summer', 'autumn', 'winter']
    for se in which:
        print(save(map_bg(se), 'map-' + se)); print(save(top_bg(se), 'top-' + se))
