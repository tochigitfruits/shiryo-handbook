"""賞の絵：共進会のロゼット（6種）、連続記録のメダル（4種）。平らに置いて真上近くから見る（影は後ろの面に落ちる）"""
import math, numpy as np
from r3d import Scene, mat, tex_bsdf, rng
import tex as T

def satin(c):
    return {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [x ** 2.2 for x in [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]]}, 'alpha': 0.22, 'int_ior': 1.6}}

def gold(c='#c9a24a', rough=0.18):
    """金属の色：拡散を主にして、つやを少し（真っ黒に映り込まないように）"""
    return {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [x ** 2.2 for x in [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]]}, 'alpha': max(0.12, rough), 'int_ior': 1.9}}

def pleat_ring(sc, r0, r1, y, n, amp, bsdf, seg=240):
    """ひだの輪：半径 r0〜r1、ひだ n 個、高さの波 amp"""
    V = []; F = []; UV = []
    rs = np.linspace(r0, r1, 6)
    for i in range(seg + 1):
        t = 2 * math.pi * i / seg; w = math.cos(n * t)
        for j, r in enumerate(rs):
            k = (r - r0) / (r1 - r0)
            rr = r + 0.03 * w * k
            V.append((rr * math.cos(t), y + amp * w * (0.3 + 0.7 * k) + 0.02 * k, rr * math.sin(t))); UV.append((i / seg, k))
    m = len(rs)
    for i in range(seg):
        for j in range(m - 1):
            a = i * m + j; b = (i + 1) * m + j; F += [(a, a + 1, b + 1), (a, b + 1, b)]
    sc._mesh(V, F, UV, bsdf, smooth=True)

def tail(sc, x, angle, length, width, y, bsdf):
    """垂れ下がるリボン（先がV字に切れている）。平らに置いた姿なので、xz 面で下（+z）へ伸びる"""
    a = math.radians(angle); d = np.array([math.sin(a), 0, math.cos(a)]); s = np.array([math.cos(a), 0, -math.sin(a)])
    p0 = np.array([x, y, 0.2]); n = 10; V = []; F = []; UV = []
    for i in range(n + 1):
        u = i / n; c = p0 + d * length * u + np.array([0, 0.03 * (1 - math.cos(math.pi * u * 2)) / 2, 0])
        V += [tuple(c - s * width / 2), tuple(c + s * width / 2)]; UV += [(0, u), (1, u)]
    for i in range(n):
        q = 2 * i; F += [(q, q + 1, q + 3), (q, q + 3, q + 2)]
    # V字の切れ込み
    e = p0 + d * length; tip = e - d * width * 0.45
    i0 = len(V); V += [tuple(e - s * width / 2), tuple(tip), tuple(e + s * width / 2)]; UV += [(0, 1), (0.5, 1), (1, 1)]
    # 端の帯は切れ込みを残してそのまま（最後の帯は四角いので、中央を押し込む）
    V[2 * n] = tuple(e - s * width / 2); V[2 * n + 1] = tuple(e + s * width / 2)
    F = F[:-2] + [(2 * n - 2, 2 * n - 1, i0 + 1), (2 * n - 2, i0 + 1, 2 * n), (2 * n - 1, 2 * n + 1, i0 + 1)]
    sc._mesh(V, F, UV, bsdf, smooth=True)

def disk(sc, r, y, h, bsdf, seg=64, bevel=0.03):
    prof = [(0.001, y + h), (r - bevel, y + h), (r, y + h - bevel), (r, y)]
    sc.lathe(prof, bsdf, seg=seg)

def poly(sc, pts, y, h, bsdf):
    n = len(pts); V = [(sum(p[0] for p in pts) / n, y + h, sum(p[1] for p in pts) / n)] + [(px, y + h, pz) for px, pz in pts] + [(px, y, pz) for px, pz in pts]
    F = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    for i in range(n):
        a = 1 + i; b = 1 + (i + 1) % n; F += [(a, b, n + b), (a, n + b, n + a)]
    sc._mesh(V, F, [(v[0], v[2]) for v in V], bsdf)

def leaf(sc, cx, cz, ang, L, W, y, bsdf):
    pts = []
    for t in np.linspace(0, 2 * math.pi, 14, endpoint=False):
        u = L / 2 * math.cos(t); v = W / 2 * math.sin(t) * (1 - 0.3 * math.cos(t))
        pts.append((cx + u * math.cos(ang) - v * math.sin(ang), cz + u * math.sin(ang) + v * math.cos(ang)))
    poly(sc, pts, y, 0.02, bsdf)

def emblem(sc, kind, y, size, bsdf):
    """中央の浮き彫り：star / crown / leaf / flame / dots"""
    if kind == 'star':
        pts = [(size * (1 if i % 2 == 0 else 0.42) * math.sin(math.pi * i / 5), size * (1 if i % 2 == 0 else 0.42) * -math.cos(math.pi * i / 5)) for i in range(10)]
    elif kind == 'flame':   # しずく形の炎（先が上）
        pts = []
        for t in np.linspace(0, 2 * math.pi, 48, endpoint=False):
            x = 0.7 * math.sin(t) * abs(math.sin(t / 2)) ** 1.3
            z = -math.cos(t) * 1.05 + 0.08 * math.sin(2 * t)
            pts.append((size * x, size * z * 0.95 + size * 0.1))
    elif kind == 'crown':
        w = size; pts = [(-w, size * 0.5), (w, size * 0.5), (w, -size * 0.35), (w * 0.5, 0), (0, -size * 0.6), (-w * 0.5, 0), (-w, -size * 0.35)]
    elif kind.startswith('dots'):   # 等級の点（1〜3）
        k = int(kind[-1]); r = size * 0.36
        for j in range(k):
            x = (j - (k - 1) / 2) * size * 0.85
            sc.lathe([(0.001, y + 0.04), (r * 0.8, y + 0.035), (r, y)], bsdf, c=(x, 0, 0), seg=24)
        return
    else:   # leaf（月桂樹の代わりの葉の輪）
        pts = [(size * math.cos(t) * (0.7 if i % 2 else 1), size * math.sin(t) * (0.7 if i % 2 else 1)) for i, t in enumerate(np.linspace(0, 2 * math.pi, 16, endpoint=False))]
    n = len(pts); V = [(0, y + 0.03, 0)] + [(px, y + 0.03, pz) for px, pz in pts] + [(px, y, pz) for px, pz in pts]
    F = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    for i in range(n):
        a = 1 + i; b = 1 + (i + 1) % n; F += [(a, b, n + b), (a, n + b, n + a)]
    sc._mesh(V, F, [(v[0], v[2]) for v in V], bsdf)

ROS = {   # 外の輪・内の輪・リボン・中央・浮き彫り（前の絵の色の意味を受け継ぐ）
    'ros-gc':  ('#6b4f8a', '#c9a24a', ['#6b4f8a', '#c9a24a', '#6b4f8a'], 'gold', 'crown'),
    'ros-rgc': ('#b54a4f', '#e2b5b0', ['#b54a4f', '#e2b5b0', '#b54a4f'], 'gold', 'star'),
    'ros-hon': ('#5a83a8', '#dfe8ee', ['#5a83a8', '#dfe8ee'], 'silver', 'leaf'),
    'ros-1':   ('#b23f3a', '#efe7da', ['#b23f3a', '#b23f3a'], 'gold', 'dots1'),
    'ros-2':   ('#4f73a3', '#efe7da', ['#4f73a3', '#4f73a3'], 'silver', 'dots2'),
    'ros-3':   ('#c9a23e', '#efe7da', ['#c9a23e', '#c9a23e'], 'bronze', 'dots3'),
}
METAL = {'gold': ('#d2ac55', 0.16), 'silver': ('#cfd3d6', 0.14), 'bronze': ('#b0784a', 0.2)}

def rosette(key):
    sc = Scene(); o, i, tails, met, emb = ROS[key]
    n = len(tails); spread = 26 if n == 2 else 34
    for k, c in enumerate(tails):
        ang = (k - (n - 1) / 2) * spread
        tail(sc, (k - (n - 1) / 2) * 0.22, ang, 1.5, 0.34, 0.02 + 0.005 * k, satin(c))
    pleat_ring(sc, 0.45, 0.95, 0.08, 34, 0.05, satin(o))
    pleat_ring(sc, 0.32, 0.62, 0.16, 26, 0.035, satin(i))
    mc, mr = METAL[met]
    disk(sc, 0.38, 0.18, 0.07, gold(mc, mr))
    disk(sc, 0.3, 0.25, 0.02, satin('#f1ece2'))
    emblem(sc, emb, 0.27, 0.17, satin(o) if emb.startswith('dots') else gold(mc, mr))
    return sc, dict(az=0, el=72, fov=22)

MED = {'streak-7': 'bronze', 'streak-30': 'silver', 'streak-100': 'gold', 'streak-365': 'silver'}
def medal(key):
    sc = Scene(); met = MED[key]; mc, mr = METAL[met]
    col = {'streak-7': '#4f7a55', 'streak-30': '#6f8ea6', 'streak-100': '#4f7a55', 'streak-365': '#6f8ea6'}[key]
    # 首ひも（V字）
    for s in (-1, 1):
        a = math.radians(s * 24 + 180); d = np.array([math.sin(a), 0, math.cos(a)])
        p0 = np.array([s * 0.12, 0.01, -0.62]); L = 1.25; w = 0.36
        sd = np.array([math.cos(a), 0, -math.sin(a)])
        V = [tuple(p0 - sd * w / 2), tuple(p0 + sd * w / 2), tuple(p0 + d * L + sd * w / 2), tuple(p0 + d * L - sd * w / 2)]
        sc._mesh(V, [(0, 1, 2), (0, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)], satin(col))
        # 中央の白線
        V2 = [tuple(p0 - sd * 0.04 + np.array([0, 0.003, 0])), tuple(p0 + sd * 0.04 + np.array([0, 0.003, 0])), tuple(p0 + d * L + sd * 0.04 + np.array([0, 0.003, 0])), tuple(p0 + d * L - sd * 0.04 + np.array([0, 0.003, 0]))]
        sc._mesh(V2, [(0, 1, 2), (0, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)], satin('#efe9dc'))
    sc.box((0, 0.04, -0.66), (0.3, 0.06, 0.12), gold(mc, mr))   # 留め具
    disk(sc, 0.62, 0.02, 0.09, gold(mc, mr))
    disk(sc, 0.5, 0.11, 0.015, gold(mc, mr * 1.8))
    emblem(sc, 'flame', 0.125, 0.3, satin('#c8682f'))   # 七宝の炎（外は橙、内は黄）
    emblem(sc, 'flame', 0.15, 0.16, satin('#e6b74e'))
    if key == 'streak-365':   # 葉の輪（月桂樹ふう）で囲む
        for side in (-1, 1):
            for k in range(7):
                t = math.radians(100 + k * 22) if side < 0 else math.radians(80 - k * 22)
                x, z = 0.43 * math.cos(t), 0.43 * math.sin(t)
                leaf(sc, x, z, t + math.pi / 2 + side * 0.5, 0.13, 0.05, 0.125, satin('#5f8a4e'))
    return sc, dict(az=0, el=72, fov=22)

BUILD = {k: (None, None, '賞', (lambda k=k: rosette(k))) for k in ROS}
BUILD.update({k: (None, None, '賞', (lambda k=k: medal(k))) for k in MED})
