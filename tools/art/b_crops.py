"""作物（圃場に並ぶ小さな絵）：とうもろこし（3段階）、牧草（3段階）、イタリアンライグラス、稲WCSの田"""
import math, numpy as np
from r3d import Scene, mat, tex_bsdf, rng, blob_mesh, sphere
import tex as T

def blade(sc, base, length, width, yaw, tilt, droop, bsdf, seg=8, twist=0.0):
    """葉1枚：根元 base から、向き yaw（度）・立ち上がり tilt（度、0=垂直）で伸び、先が droop だけ垂れる細長い帯"""
    V = []; F = []; UV = []
    a = math.radians(yaw); dirh = np.array([math.cos(a), 0, math.sin(a)]); side = np.array([-math.sin(a), 0, math.cos(a)])
    t0 = math.radians(tilt)
    p = np.array(base, float)
    for i in range(seg + 1):
        u = i / seg
        ang = t0 + droop * u * u          # だんだん倒れる
        d = dirh * math.sin(ang) + np.array([0, 1, 0]) * math.cos(ang)
        w = width * (1 - u ** 1.6) * (0.6 + 0.4 * math.sin(math.pi * min(1, u * 1.3 + 0.15)))
        sd = side * math.cos(twist * u) + np.array([0, 1, 0]) * math.sin(twist * u) * 0.3
        V += [tuple(p - sd * w / 2), tuple(p + sd * w / 2)]; UV += [(0, u), (1, u)]
        p = p + d * (length / seg)
    for i in range(seg):
        a0 = 2 * i; F += [(a0, a0 + 1, a0 + 3), (a0, a0 + 3, a0 + 2)]
    return sc._mesh(V, F, UV, bsdf, smooth=True)

LEAF = lambda c: {'type': 'twosided', 'bsdf': {'type': 'diffuse', 'reflectance': {'type': 'rgb', 'value': [x ** 2.2 for x in [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]]}}}

def soil_patch(sc, w, d, col='#7d6448', furrow=True):
    """株元の土の小山（四角い地面は描かない。圃場に並べたときに角が出ないように）"""
    blob_mesh(sc, (0, -0.02, 0), (w * 0.42, 0.06, d * 0.42), tex_bsdf(T.soil('crop_mound' + col, col, seed=171)), seed='mound' + col, rough=0.15, n=24)

def corn(stage):
    sc = Scene(); r = rng(f'corn{stage}')
    H = {1: 0.35, 2: 1.0, 3: 2.6}[stage]
    greens = ['#5d7d3f', '#6b8c47', '#7a9a52'] if stage < 3 else ['#6f8a44', '#8a9a4f', '#a59f58']
    pos = [(-0.35, -0.25), (0.35, -0.25), (-0.35, 0.3), (0.35, 0.3)] if stage > 1 else [(x, z) for x in (-0.4, 0, 0.4) for z in (-0.3, 0.3)]
    for k, (px, pz) in enumerate(pos):
        n_leaf = {1: 4, 2: 8, 3: 12}[stage]
        if stage > 1:
            sc.cyl((px, 0, pz), (px, H * 0.92, pz), 0.025 * (1 + stage * 0.3), LEAF('#7f9a4e'), seg=8)
        for i in range(n_leaf):
            y = H * (0.05 + 0.75 * i / n_leaf) if stage > 1 else 0.0
            L = H * (0.55 if stage > 1 else 0.9) * (1.1 - 0.4 * abs(i / n_leaf - 0.4))
            col = greens[i % 3] if not (stage == 3 and i < 3) else '#b8a463'   # 下葉が黄ばむ
            blade(sc, (px, y, pz), L, 0.10 * (1 + stage * 0.15), i * 137.5 + r.random() * 30, 25 + r.random() * 20, 1.4 if stage > 1 else 0.6, LEAF(col))
        if stage == 3:
            for j in range(5):   # 雄穂
                blade(sc, (px, H * 0.92, pz), 0.35, 0.02, j * 72, 20, 0.8, LEAF('#c4ad6a'), seg=4)
            for ey in (H * 0.5,):  # 雌穂（皮つき）と絹糸
                e = (px + 0.07, ey, pz)
                blob_mesh(sc, e, (0.05, 0.16, 0.05), LEAF('#a6a85e'), seed=f'ear{k}', rough=0.05, n=12)
                blade(sc, (px + 0.07, ey + 0.15, pz), 0.12, 0.03, 0, 30, 1.0, LEAF('#8a5a3a'), seg=3)
    soil_patch(sc, 1.5, 1.4)
    return sc, dict(az=-30, el=30, fov=24)

def grass(stage, kind='grass'):
    sc = Scene(); r = rng(f'{kind}{stage}')
    n = {1: 60, 2: 160, 3: 320}[stage]; H = {1: 0.18, 2: 0.35, 3: 0.55}[stage]
    cols = ['#5f8440', '#6e9449', '#527538', '#7ea052'] if kind == 'grass' else ['#4f7a3a', '#5d8a44', '#46703a', '#6a9a4e']
    soil_patch(sc, 1.2, 1.2, col='#76603f', furrow=False)
    for i in range(n):
        x, z = r.normal(0, 0.22, 2)
        if stage == 1 and r.random() < 0.4: continue
        blade(sc, (x, 0, z), H * (0.6 + 0.6 * r.random()), 0.04 if kind == 'grass' else 0.045, r.random() * 360, 8 + r.random() * 25, 0.6 + r.random() * 0.8, LEAF(cols[i % 4]), seg=5)
    if kind == 'italian':   # 穂（小穂が交互に並ぶ）
        for i in range(14):
            x, z = r.uniform(-0.45, 0.45, 2); top = H * 1.45
            sc.cyl((x, 0, z), (x, top, z), 0.006, LEAF('#7e9a52'), seg=5, caps=False)
            for j in range(7):
                y = top - 0.03 - j * 0.04; s = 1 if j % 2 else -1
                blob_mesh(sc, (x + s * 0.012, y, z), (0.012, 0.024, 0.008), LEAF('#a2ad62'), seed=f'sp{i}{j}', rough=0.05, n=6)
    return sc, dict(az=-30, el=30, fov=24)

def wcs_paddy():
    """稲WCSの田：水を張った田に株が並ぶ（黄緑〜黄金色の穂が垂れる頃）"""
    sc = Scene(); r = rng('paddy')
    water = {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [0.10, 0.11, 0.08]}, 'alpha': 0.05, 'int_ior': 1.33}}
    sc.box((0, -0.02, 0), (1.6, 0.04, 1.5), water)
    sc.box((0, 0.03, 0.8), (1.7, 0.1, 0.12), tex_bsdf(T.soil('aze', '#7b6a4c', seed=172)))   # あぜ
    for xi in range(4):
        for zi in range(4):
            x, z = -0.55 + xi * 0.37, -0.55 + zi * 0.33
            for b in range(16):
                blade(sc, (x + r.normal(0, 0.02), 0, z + r.normal(0, 0.02)), 0.7 + 0.2 * r.random(), 0.02, r.random() * 360, 6 + r.random() * 16, 0.6, LEAF(['#8ea154', '#9aa85a', '#7f9548'][b % 3]), seg=5)
            for b in range(4):   # 穂（垂れる）
                blade(sc, (x, 0.65, z), 0.25, 0.025, r.random() * 360, 30, 2.2, LEAF('#c7b464'), seg=5)
    return sc, dict(az=-30, el=32, fov=24)

def tilled():
    sc = Scene()
    sc.box((0, -0.03, 0), (2.0, 0.06, 2.0), tex_bsdf(T.soil('tilled_s', '#7a5f43', seed=173)))
    r = rng('till')
    for i in range(7):   # うね（かまぼこ形の盛り上がり）
        z = -0.85 + i * 0.28
        V = []; F = []; UV = []; n = 8
        for xi, x in enumerate((-0.98, 0.98)):
            for j in range(n + 1):
                t = j / n; V.append((x, 0.07 * math.sin(math.pi * t), z - 0.13 + 0.26 * t)); UV.append((x, t))
        for j in range(n): F += [(j, j + 1, n + 2 + j), (j, n + 2 + j, n + 1 + j)]
        sc._mesh(V, F, UV, tex_bsdf(T.soil('tilled_r', '#806549', seed=174)), smooth=True)
        for k in range(10):
            blob_mesh(sc, (r.uniform(-0.9, 0.9), 0.06, z + r.normal(0, 0.05)), (0.05, 0.03, 0.04), tex_bsdf(T.soil('clod', '#6e553b', seed=175)), seed=f'cl{i}{k}', rough=0.4, n=8)
    return sc, dict(az=-25, el=38, fov=24)

BUILD = {f'corn-{s}': (None, None, '作物', (lambda s=s: corn(s))) for s in (1, 2, 3)}
BUILD.update({f'grass-{s}': (None, None, '作物', (lambda s=s: grass(s))) for s in (1, 2, 3)})
BUILD['italian'] = (None, None, '作物', lambda: grass(3, 'italian'))
BUILD['wcs-paddy'] = (None, None, '作物', wcs_paddy)
BUILD['tilled'] = (None, None, '作物', tilled)
