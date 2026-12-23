"""牛舎の設備：送風機、トンネル換気、バケットミルカ、ウォーターカップ、防鳥ネット、金網、搾乳パーラー、搾乳ロボット、首輪センサー、農業用ドローン"""
import math, numpy as np
from r3d import Scene, mat, tex_bsdf, rng, blob_mesh, torus_mesh, save_tex, noise2
import tex as T
from b_items import _roll
from b_awards import satin

ST = lambda r=0.22: mat('#c7ccce', 'metal', r)
GAL = lambda: mat('#b3b9bb', 'metal', 0.3)

def masked(path_rgb, path_alpha):
    return {'type': 'mask', 'opacity': {'type': 'bitmap', 'filename': path_alpha, 'raw': True}, 'bsdf': {'type': 'twosided', 'bsdf': {'type': 'diffuse', 'reflectance': {'type': 'bitmap', 'filename': path_rgb, 'raw': True}}}}

def grid_tex(name, col, cells=8, line=2, S=256):
    a = np.zeros((S, S)); x = np.arange(S); step = S // cells
    a[:, (x % step) < line] = 1; a[(x % step) < line, :] = 1
    rgb = np.ones((S, S, 3)) * np.array([int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return save_tex(name + '_c', rgb), save_tex(name + '_a', np.dstack([a, a, a]))

def net_tex(name, col, S=256):
    """ひし形の網目"""
    y, x = np.mgrid[0:S, 0:S]
    a = ((np.abs(((x + y) % 32) - 16) < 1.3) | (np.abs(((x - y) % 32) - 16) < 1.3)).astype(float)
    rgb = np.ones((S, S, 3)) * np.array([int(col[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return save_tex(name + '_c', rgb), save_tex(name + '_a', np.dstack([a, a, a]))

def fan_unit(sc, c, R, depth, facing=(0, 0, 1), frame=True, blades=6, housing='#9aa0a2'):
    """大型の換気扇：四角い枠、円い胴、羽根、前の保護網（同心円＋放射）"""
    cx, cy, cz = c
    hm = mat(housing, 'metal', 0.35)
    if frame:
        sc.box((cx, cy, cz), (2.25 * R, 2.25 * R, depth), hm, faces=['front', 'back', 'left', 'right', 'top', 'bottom'])
    sc.cyl((cx, cy, cz + depth / 2 - 0.02), (cx, cy, cz + depth / 2 + 0.01), R * 1.02, mat('#2e3234'), seg=40)
    for k in range(blades):   # 羽根
        a = 2 * math.pi * k / blades
        pts = []
        for t in np.linspace(0, 1, 6):
            ang = a + 0.5 * t; r = R * (0.18 + 0.78 * t)
            pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
        for t in np.linspace(1, 0, 6):
            ang = a + 0.5 * t + 0.42 * (1 - 0.3 * t); r = R * (0.18 + 0.78 * t)
            pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
        z = cz + depth / 2 + 0.03
        V = [(px, py, z + 0.02 * ((i % 6) / 6)) for i, (px, py) in enumerate(pts)]
        n = len(V); F = [(i, i + 1, n - 1 - i) for i in range(n // 2 - 1)] + [(i + 1, n - 2 - i, n - 1 - i) for i in range(n // 2 - 1)]
        sc._mesh(V, F, [(v[0], v[1]) for v in V], mat('#8fa39a', 'plastic', 0.35))
    sc.cyl((cx, cy, cz + depth / 2 + 0.02), (cx, cy, cz + depth / 2 + 0.09), R * 0.18, mat('#5c6062', 'metal', 0.3), seg=24)
    g = mat('#c9cdcf', 'metal', 0.3); zg = cz + depth / 2 + 0.14
    for rr in np.linspace(R * 0.2, R * 1.0, 6):
        torus_mesh(sc, (cx, cy, zg), rr, 0.008 * (1 + R), g, seg=48, rseg=6) if False else None
        V = []; F = []; seg = 48
        for i in range(seg):
            t = 2 * math.pi * i / seg
            for (dr, dz) in ((-0.008, 0), (0.008, 0)):
                V.append((cx + (rr + dr) * math.cos(t), cy + (rr + dr) * math.sin(t), zg + dz))
        for i in range(seg):
            a = 2 * i; b = 2 * ((i + 1) % seg); F += [(a, b, b + 1), (a, b + 1, a + 1)]
        sc._mesh(V, F, [(v[0], v[1]) for v in V], g)
    for k in range(8):
        a = math.pi * k / 4
        sc.cyl((cx, cy, zg), (cx + R * math.cos(a), cy + R * math.sin(a), zg), 0.01 * (1 + R), g, seg=5, caps=False)

def fan():
    sc = Scene(); R = 0.62
    fan_unit(sc, (0, 1.6, 0), R, 0.5)
    for x in (-0.45, 0.45):   # 吊り金具
        sc.cyl((x, 1.6 + R * 1.12, 0), (x, 1.6 + R * 1.12 + 0.35, 0), 0.012, mat('#6e7275'), seg=5)
    return sc, dict(az=-28, el=20, fov=22, shadow=0.0)

def tunnel_vent():
    sc = Scene(); W = 9.0; H = 3.6
    wall = tex_bsdf(T.dirt_wall('tv_wall', '#d6cebb', pitch_px=20, seed=301, h_frac=0.18))
    xs = (-3.0, 0.0, 3.0)
    # 壁（穴の部分は扇の枠で埋まる）
    sc.box((0, H / 2, -0.1), (W, H, 0.12), wall)
    sc.box((0, H + 0.05, -0.1), (W + 0.3, 0.12, 0.3), mat('#7c837f'))
    for x in xs:
        sc.box((x, 1.7, 0.25), (2.4, 2.4, 0.6), mat('#a0a6a8', 'metal', 0.35))
        # 外に向いたコーン（ラッパ形の吹き出し）
        sc.lathe([(1.05, 0.55), (1.35, 1.1)], mat('#b5bbbd', 'metal', 0.3), c=(0, 0, 0), seg=40) if False else None
        V = []; F = []; seg = 40
        for i in range(seg):
            t = 2 * math.pi * i / seg
            V += [(x + 1.0 * math.cos(t), 1.7 + 1.0 * math.sin(t), 0.55), (x + 1.25 * math.cos(t), 1.7 + 1.25 * math.sin(t), 1.15)]
        for i in range(seg):
            a = 2 * i; b = 2 * ((i + 1) % seg); F += [(a, b, b + 1), (a, b + 1, a + 1)]
        sc._mesh(V, F, [(v[0], v[1]) for v in V], mat('#b9bfc1', 'metal', 0.3), smooth=True)
        fan_unit(sc, (x, 1.7, 0.6), 0.98, 0.05, frame=False, housing='#7c837f')
    sc.box((0, 0.04, 1.2), (W + 1, 0.08, 2.4), tex_bsdf(T.concrete('tv_apron', seed=302)))
    return sc, dict(az=-28, el=14, fov=22)

def bucket_milker():
    """バケットミルカ：ステンレスのバケツとふた、ふたの上の拍動器、ミルククローと4本のティートカップ、ホース"""
    sc = Scene(); st = ST()
    sc.lathe([(0.001, 0.0), (0.2, 0.0), (0.22, 0.02), (0.25, 0.5), (0.26, 0.52)], st, seg=40)
    sc.lathe([(0.27, 0.52), (0.27, 0.55), (0.2, 0.58), (0.001, 0.59)], mat('#b8bdbf', 'metal', 0.25), seg=40)
    sc.box((0.0, 0.64, 0.0), (0.12, 0.09, 0.08), mat('#3d4143', 'plastic', 0.3))   # 拍動器
    sc.cyl((0, 0.6, 0), (0, 0.65, 0), 0.03, mat('#3d4143'), seg=10)
    for s in (-1, 1):   # 取っ手
        sc.cyl((s * 0.25, 0.44, 0), (s * 0.29, 0.48, 0), 0.012, st, seg=6)
    # クロー（中央のボウル）とティートカップ
    # ふたのフックに掛けたクロー、その下にティートカップ4本が下がる
    cx, cy, cz = 0.36, 0.5, 0.12
    sc.cyl((0.26, 0.56, 0.05), (cx, cy + 0.06, cz), 0.012, st, seg=6)
    sc.lathe([(0.001, -0.06), (0.06, -0.04), (0.065, 0.02), (0.001, 0.03)], mat('#d7dcdd', 'plastic', 0.15), c=(cx, cy, cz), seg=24)
    for k, (dx, dz) in enumerate(((-0.05, -0.05), (0.05, -0.05), (-0.05, 0.05), (0.05, 0.05))):
        x, z = cx + dx * 1.6, cz + dz * 1.6
        sc.cyl((cx + dx * 0.3, cy - 0.04, cz + dz * 0.3), (x, cy - 0.12, z), 0.009, mat('#2b2b2b'), seg=6)
        sc.lathe([(0.012, 0.0), (0.03, 0.02), (0.033, 0.16), (0.001, 0.17)], st, c=(x, cy - 0.3, z), seg=18)
    # ホース（バケツのふたからクローへ）
    pts = [(0.12, 0.62, 0.04), (0.3, 0.7, 0.1), (cx, cy + 0.02, cz)]
    for a, b in zip(pts[:-1], pts[1:]):
        sc.cyl(a, b, 0.016, mat('#2b2b2b', 'plastic', 0.4), seg=8)
    return sc, dict(az=-30, el=22, fov=22)

def water_cup():
    """ウォーターカップ：柱に付いた丸い鉄の器、中にベロ（押し板）、上から給水管"""
    sc = Scene(); g = GAL(); cast = mat('#6f7576', 'metal', 0.4)
    sc.cyl((0, 0.3, -0.2), (0, 1.15, -0.2), 0.05, g, seg=16)
    sc.lathe([(0.001, 0.62), (0.12, 0.6), (0.2, 0.68), (0.21, 0.78), (0.19, 0.79), (0.17, 0.7), (0.06, 0.66), (0.001, 0.67)], cast, c=(0, 0, 0.0), seg=36)
    water = {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [0.18, 0.28, 0.33]}, 'alpha': 0.05, 'int_ior': 1.33}}
    sc.cyl((0, 0.73, 0), (0, 0.735, 0), 0.165, water, seg=36)
    sc.box((0.0, 0.76, -0.06), (0.12, 0.02, 0.16), mat('#8b9193', 'metal', 0.3), rot=0)   # 押し板
    sc.box((0, 0.74, -0.16), (0.1, 0.18, 0.08), cast)
    sc.cyl((0, 0.82, -0.16), (0, 1.15, -0.16), 0.02, g, seg=10)   # 給水管
    sc.box((0, 1.0, -0.21), (0.16, 0.08, 0.06), cast)   # 取り付け金具
    return sc, dict(az=-30, el=24, fov=22)

def bird_net():
    """防鳥ネット：並べたラップサイレージに緑の網をかぶせ、すそを押さえる"""
    sc, _ = __import__('b_items').wrapped_row('#e7ebe5', 4, 'wrap_bn')
    c, a = net_tex('bnet', '#3f6e4a')
    net = masked(c, a)
    # 網：ロールの上に山なりにかぶせた面
    xs = np.linspace(-2.8, 2.8, 30); zs = np.linspace(-1.3, 1.3, 16)
    V = []; UV = []
    for x in xs:
        for z in zs:
            y = 1.32 * max(0.0, 1 - (z / 1.3) ** 4) ** 0.5 + 0.02
            V.append((x, y, z)); UV.append((x * 0.6, z * 0.6))
    F = []; nz = len(zs)
    for i in range(len(xs) - 1):
        for j in range(nz - 1):
            a0 = i * nz + j; b0 = (i + 1) * nz + j; F += [(a0, b0, b0 + 1), (a0, b0 + 1, a0 + 1)]
    sc._mesh(V, F, UV, net, smooth=True)
    for z in (-1.32, 1.32):   # すその重し（土のう）
        for x in np.linspace(-2.6, 2.6, 6):
            blob_mesh(sc, (x, 0.0, z), (0.22, 0.12, 0.14), mat('#8a7a5c'), seed=f'sb{x}{z}', rough=0.1, n=12, floor=0.0)
    return sc, dict(az=-30, el=24, fov=24)

def wire_mesh():
    """侵入防止の金網：牛舎の開口部に、枠に溶接金網を張ったパネル"""
    sc = Scene(); W, H = 3.6, 2.2
    wall = tex_bsdf(T.dirt_wall('wm_wall', '#d6cebb', pitch_px=20, seed=311, h_frac=0.18))
    for x in (-W / 2 - 0.6, W / 2 + 0.6):
        sc.box((x, (H + 0.8) / 2, 0), (1.2, H + 0.8, 0.15), wall)
    sc.box((0, H + 0.6, 0), (W + 2.4, 0.4, 0.15), wall)
    sc.box((0, 0.2, 0), (W + 2.4, 0.4, 0.2), tex_bsdf(T.blocks('wm_block', seed=312)))
    sc.box((0, H / 2 + 0.4, -0.6), (W, H, 0.05), mat('#232625'))   # 中の暗がり
    c, a = grid_tex('wmesh', '#b9bfc1', cells=14, line=3)
    sc.quads([[(-W / 2, 0.4, 0.1), (W / 2, 0.4, 0.1), (W / 2, H + 0.4, 0.1), (-W / 2, H + 0.4, 0.1)]], masked(c, a), uvscale=1 / W)
    fr = GAL()
    for x in (-W / 2, W / 2):
        sc.box((x, H / 2 + 0.4, 0.1), (0.06, H, 0.06), fr)
    for y in (0.4, H + 0.4):
        sc.box((0, y, 0.1), (W, 0.06, 0.06), fr)
    return sc, dict(az=-22, el=12, fov=22)

def parlor():
    """搾乳パーラー（ヘリンボーン）：中央の作業ピット、両側に斜めに並ぶ牛の立ち位置の柵、上にミルクライン、ミルカーが下がる"""
    sc = Scene(); L = 9.0
    floor = tex_bsdf(T.concrete('pl_floor', '#a9a497', seed=321, stain=0.25)); st = ST(); g = GAL()
    for z in (-2.4, 2.4):   # 牛が立つ台（両側）
        sc.box((0, 0.5, z), (L, 1.0, 2.6), floor)
    sc.box((0, 0.02, 0), (L, 0.04, 2.2), tex_bsdf(T.concrete('pl_pit', '#9d988c', seed=322, stain=0.4)))   # ピット
    for z, s in ((-1.12, -1), (1.12, 1)):   # ピットの縁
        sc.box((0, 0.98, z), (L, 0.06, 0.12), st)
    for z, s in ((-2.4, -1), (2.4, 1)):
        for i in range(7):   # 斜めの仕切り（ヘリンボーン）
            x = -L / 2 + 0.7 + i * 1.25
            p0 = (x, 1.05, z - s * 1.1); p1 = (x + 0.9, 1.05, z + s * 1.0)
            sc.cyl((p0[0], 1.9, p0[2]), (p1[0], 1.9, p1[2]), 0.04, g, seg=8)
            sc.cyl((p0[0], 1.4, p0[2]), (p1[0], 1.4, p1[2]), 0.04, g, seg=8)
            sc.cyl((p1[0], 1.0, p1[2]), (p1[0], 1.95, p1[2]), 0.04, g, seg=8)
        sc.cyl((-L / 2, 2.0, z + s * 1.2), (L / 2, 2.0, z + s * 1.2), 0.05, g, seg=10)
        sc.cyl((-L / 2, 1.2, z - s * 1.2), (L / 2, 1.2, z - s * 1.2), 0.05, g, seg=10)   # 尻側の手すり
        for i in range(7):   # 支柱
            sc.cyl((-L / 2 + 0.7 + i * 1.25, 1.0, z + s * 1.2), (-L / 2 + 0.7 + i * 1.25, 2.0, z + s * 1.2), 0.04, g, seg=8)
    # ミルクラインと、ピットの上に下がるミルカー
    sc.cyl((-L / 2, 2.6, 0), (L / 2, 2.6, 0), 0.06, st, seg=14)
    sc.cyl((-L / 2, 2.4, 0.3), (L / 2, 2.4, 0.3), 0.03, mat('#e6e3dc', 'plastic', 0.3), seg=10)
    for i in range(7):
        for s in (-1, 1):
            x = -L / 2 + 1.1 + i * 1.25; z = s * 0.95
            sc.cyl((x, 2.6, 0), (x, 1.5, z), 0.012, mat('#2b2b2b'), seg=6)
            sc.lathe([(0.001, -0.05), (0.06, -0.03), (0.06, 0.02), (0.001, 0.03)], mat('#d7dcdd', 'plastic', 0.15), c=(x, 1.45, z), seg=16)
            sc.box((x, 2.3, z * 0.4), (0.12, 0.25, 0.08), mat('#3d4143', 'plastic', 0.3))   # 搾乳記録の箱
    sc.box((-L / 2 - 0.4, 1.3, 0), (0.1, 2.6, 2.2), tex_bsdf(T.dirt_wall('pl_end', '#d6cebb', kind='flat', seed=323)))
    return sc, dict(az=-38, el=30, fov=24)

def robot():
    """搾乳ロボット：囲いの枠の中に牛が1頭入る区画、横に本体（制御箱とアーム）。メーカーが分からない形"""
    sc = Scene(); g = GAL(); body = mat('#d9dcd8', 'plastic', 0.3); dark = mat('#34393b', 'plastic', 0.3)
    L, W = 3.2, 1.0
    for z in (-W / 2, W / 2):
        for y in (0.6, 1.2, 1.7):
            sc.cyl((-L / 2, y, z), (L / 2, y, z), 0.04, g, seg=10)
        for x in (-L / 2, 0, L / 2):
            sc.cyl((x, 0, z), (x, 1.75, z), 0.05, g, seg=10)
    sc.box((0, 0.1, 0), (L, 0.2, W), tex_bsdf(T.concrete('rb_floor', '#a9a497', seed=331)))
    sc.box((L / 2 - 0.4, 0.85, 0), (0.15, 0.6, W - 0.1), mat('#b0b5b7', 'metal', 0.3))   # 前の飼槽
    # 本体（区画の横）
    sc.box((0.2, 0.9, W / 2 + 0.6), (1.6, 1.8, 0.9), body)
    sc.box((0.2, 1.85, W / 2 + 0.6), (1.7, 0.1, 1.0), mat('#c8cbc7', 'plastic', 0.3))
    sc.box((0.6, 1.2, W / 2 + 1.06), (0.5, 0.35, 0.02), dark)   # 画面
    sc.box((-0.2, 1.3, W / 2 + 1.06), (0.3, 0.05, 0.02), mat('#5f8f6a', 'plastic', 0.3))
    # アーム（区画の下に伸び、先にティートカップ4本）
    arm = mat('#9ba0a2', 'metal', 0.3)
    sc.box((0.0, 0.45, W / 2 + 0.05), (0.25, 0.2, 0.6), arm)
    sc.box((0.0, 0.42, 0.0), (0.6, 0.12, 0.35), arm)
    for dx in (-0.15, 0.15):
        for dz in (-0.08, 0.08):
            sc.lathe([(0.001, 0.0), (0.03, 0.0), (0.033, 0.14), (0.012, 0.16)], ST(), c=(dx, 0.48, dz), seg=16)
    sc.cyl((0.6, 1.0, W / 2 + 0.15), (0.0, 0.5, W / 2 + 0.05), 0.02, mat('#2b2b2b'), seg=6)
    sc.box((-0.5, 0.95, W / 2 + 1.06), (0.04, 0.04, 0.02), mat('#d49a3a', 'plastic', 0.2))   # ランプ
    return sc, dict(az=-35, el=24, fov=22)

def sensor_collar():
    """首輪センサー：ベルトの輪（革色の合成樹脂）に小さな箱とおもり。平らに置いた姿"""
    sc = Scene(); belt = mat('#6e5440', 'plastic', 0.5)
    V = []; F = []; seg = 64; R = 0.55; w = 0.07
    for i in range(seg):
        t = 2 * math.pi * i / seg; r = R * (1 + 0.12 * math.cos(t))
        x, z = r * math.cos(t), 0.8 * r * math.sin(t)
        V += [(x, 0.0 + 0.02 * (1 + math.sin(t)), z), (x, w + 0.02 * (1 + math.sin(t)), z)]
    for i in range(seg):
        a = 2 * i; b = 2 * ((i + 1) % seg); F += [(a, b, b + 1), (a, b + 1, a + 1)]
    sc._mesh(V, F, [(v[0], v[1]) for v in V], belt, smooth=True)
    sc.box((0, 0.11, -0.44 * 0.8 * 1.0 - 0.02), (0.26, 0.16, 0.12), mat('#4e6a5c', 'plastic', 0.3))   # センサーの箱
    sc.box((0, 0.13, -0.44 * 0.8 - 0.09), (0.12, 0.04, 0.01), mat('#9fd3a8', 'plastic', 0.2))
    sc.box((0, 0.06, 0.44 * 0.8 * 1.15 + 0.06), (0.2, 0.12, 0.12), mat('#5d6163', 'metal', 0.35))   # おもり
    sc.box((0.48 * 1.12, 0.06, 0), (0.06, 0.1, 0.1), ST())   # バックル
    return sc, dict(az=0, el=60, fov=22)

def drone():
    """農業用ドローン：中央の機体と薬剤タンク、6本のアームと回転翼、下に散布ノズルの棒、着陸脚"""
    sc = Scene(); body = mat('#e2e3de', 'plastic', 0.3); dark = mat('#2f3335', 'plastic', 0.35)
    sc.lathe([(0.001, 0.55), (0.32, 0.55), (0.38, 0.62), (0.36, 0.75), (0.2, 0.82), (0.001, 0.84)], body, seg=36)
    sc.lathe([(0.001, 0.3), (0.22, 0.3), (0.26, 0.4), (0.25, 0.55), (0.001, 0.55)], mat('#d3d6d1', 'plastic', 0.4), seg=28)   # タンク
    for k in range(6):
        a = 2 * math.pi * k / 6 + math.pi / 6; x, z = 1.0 * math.cos(a), 1.0 * math.sin(a)
        sc.cyl((0.3 * math.cos(a), 0.7, 0.3 * math.sin(a)), (x, 0.72, z), 0.035, dark, seg=10)
        sc.cyl((x, 0.68, z), (x, 0.82, z), 0.07, dark, seg=14)   # モーター
        for b in (0, math.pi):   # 2枚羽根
            sc.box((x + 0.28 * math.cos(a + b + 0.6), 0.84, z + 0.28 * math.sin(a + b + 0.6)), (0.56, 0.01, 0.06), dark, rot=-math.degrees(a + b + 0.6))
    for s in (-1, 1):   # 着陸脚
        sc.cyl((s * 0.25, 0.3, -0.3), (s * 0.45, 0.0, -0.3), 0.025, dark, seg=8)
        sc.cyl((s * 0.25, 0.3, 0.3), (s * 0.45, 0.0, 0.3), 0.025, dark, seg=8)
        sc.cyl((s * 0.45, 0.0, -0.45), (s * 0.45, 0.0, 0.45), 0.03, dark, seg=8)
    sc.cyl((-0.8, 0.22, 0), (0.8, 0.22, 0), 0.02, dark, seg=8)   # 散布の棒
    for x in (-0.7, -0.35, 0.35, 0.7):
        sc.cyl((x, 0.22, 0), (x, 0.16, 0), 0.025, mat('#c27a3a', 'plastic', 0.3), seg=8)
    sc.box((0.0, 0.8, 0.35), (0.06, 0.03, 0.02), mat('#5f8f6a', 'plastic', 0.2))
    return sc, dict(az=-30, el=24, fov=22)

BUILD = {'fan': (None, None, '設備', fan), 'tunnel-vent': (None, None, '設備', tunnel_vent), 'bucket-milker': (None, None, '設備', bucket_milker),
         'water-cup': (None, None, '設備', water_cup), 'bird-net': (None, None, '設備', bird_net), 'wire-mesh': (None, None, '設備', wire_mesh),
         'parlor': (None, None, '設備', parlor), 'robot': (None, None, '設備', robot), 'sensor-collar': (None, None, '設備', sensor_collar), 'drone': (None, None, '設備', drone)}


def robot_pusher():
    """餌寄せロボット：低い円筒の胴、上にふた、前に緑のランプ。飼槽通路の床に置いた姿"""
    sc = Scene(); body = mat('#d6d8d2', 'plastic', 0.3); band = mat('#55725f', 'plastic', 0.35)
    sc.lathe([(0.001, 0.02), (0.42, 0.02), (0.45, 0.08), (0.45, 0.62), (0.43, 0.66), (0.001, 0.67)], body, seg=48)
    sc.lathe([(0.452, 0.08), (0.452, 0.22)], band, seg=48)
    sc.lathe([(0.001, 0.67), (0.2, 0.67), (0.18, 0.76), (0.001, 0.77)], mat('#5c6062', 'plastic', 0.3), seg=32)
    sc.box((0.0, 0.5, 0.45), (0.14, 0.05, 0.03), mat('#8fcf9e', 'plastic', 0.15))
    sc.box((0.0, 0.02, 0.0), (2.6, 0.04, 1.2), tex_bsdf(T.concrete('rp_floor', '#a9a497', seed=341, stain=0.3)))
    r = rng('rp')
    for k in range(18):   # 寄せた餌の筋
        x = -1.2 + k * 0.14
        blob_mesh(sc, (x, 0.04, -0.55 + 0.05 * r.normal()), (0.12, 0.08, 0.1), mat('#a39563'), seed=f'rpf{k}', rough=0.5, n=8, floor=0.04)
    return sc, dict(az=-25, el=26, fov=22)

def mixer():
    """縦型のけん引式TMRミキサー：上が広がった槽、縦のスクリュー、2軸の車輪、けん引棒、横の排出口"""
    sc = Scene(); tub = mat('#5f7a62', 'plastic', 0.4); steel = mat('#7c837f', 'metal', 0.35)
    sc.lathe([(0.9, 0.8), (1.35, 2.3), (1.4, 2.35), (1.36, 2.35), (0.86, 0.85)], tub, seg=40)
    sc.lathe([(0.001, 0.8), (0.9, 0.8)], tub, seg=40)
    sc.lathe([(0.001, 0.9), (0.6, 1.0), (0.15, 2.0), (0.001, 2.3)], mat('#9aa0a2', 'metal', 0.3), seg=24)   # スクリュー
    tmr = tex_bsdf(T.grass('mx_tmr', '#a39563', seed=351, amp=0.5))
    sc.lathe([(0.001, 2.05), (1.25, 2.1)], tmr, seg=40)
    sc.box((0, 0.65, 0), (2.4, 0.2, 1.4), steel)
    for x in (-0.55, 0.55):
        for z in (-0.85, 0.85):
            sc.cyl((x, 0.45, z - 0.15), (x, 0.45, z + 0.15), 0.42, mat('#232425', 'plastic', 0.6), seg=24)
            sc.cyl((x, 0.45, z + (0.16 if z > 0 else -0.16)), (x, 0.45, z + (0.17 if z > 0 else -0.17)), 0.24, mat('#b49b4e', 'metal', 0.3), seg=18)
    sc.box((-1.9, 0.65, 0), (1.4, 0.12, 0.14), steel)   # けん引棒
    sc.box((0.2, 1.2, 1.05), (0.8, 0.5, 0.35), steel)   # 排出口
    sc.box((0.2, 1.0, 1.35), (0.9, 0.06, 0.5), steel)
    sc.box((0.8, 1.6, 1.32), (0.3, 0.25, 0.08), mat('#2f3335'))   # はかりの表示
    return sc, dict(az=-30, el=22, fov=22)

def broadcaster():
    """ブロードキャスタ（肥料散布機）：円すいのホッパー、3点リンクの枠、下の回転円盤"""
    sc = Scene(); hop = mat('#4f6b7a', 'plastic', 0.35); steel = mat('#6f7670', 'metal', 0.35)
    sc.lathe([(0.12, 0.55), (0.7, 1.35), (0.72, 1.4), (0.68, 1.4), (0.1, 0.58)], hop, seg=40)
    fert = tex_bsdf(T.gravel('bc_fert', '#e4e0d5', seed=361))
    sc.lathe([(0.001, 1.3), (0.66, 1.32)], fert, seg=40)
    sc.cyl((0, 0.4, 0), (0, 0.55, 0), 0.06, steel, seg=12)
    sc.cyl((0, 0.36, 0), (0, 0.4, 0), 0.32, mat('#9aa0a2', 'metal', 0.3), seg=32)   # 円盤
    for k in range(6):
        a = math.pi * k / 3
        sc.box((0.16 * math.cos(a), 0.42, 0.16 * math.sin(a)), (0.3, 0.04, 0.02), steel, rot=-math.degrees(a))
    for s in (-1, 1):   # 枠と3点リンクのピン
        sc.cyl((s * 0.6, 0.0, -0.3), (s * 0.55, 1.3, -0.45), 0.04, steel, seg=8)
        sc.cyl((s * 0.6, 0.0, 0.3), (s * 0.55, 1.3, 0.25), 0.04, steel, seg=8)
        sc.cyl((s * 0.62, 0.6, -0.5), (s * 0.62, 0.6, -0.75), 0.03, steel, seg=8)
    sc.cyl((-0.6, 0.0, -0.3), (0.6, 0.0, -0.3), 0.035, steel, seg=8)
    sc.cyl((0, 1.3, -0.5), (0, 1.6, -0.75), 0.04, steel, seg=8)   # トップリンク
    return sc, dict(az=-35, el=22, fov=22)

BUILD.update({'robot-pusher': (None, None, '設備', robot_pusher), 'mixer': (None, None, '設備', mixer), 'broadcaster': (None, None, '設備', broadcaster)})


def lug_tex(name):
    """タイヤの溝（斜めのラグ）"""
    S = 256; y, x = np.mgrid[0:S, 0:S]
    v = 0.16 + 0.10 * ((((x + 0.6 * np.abs(y - S / 2)) % 32) < 14).astype(float))
    return save_tex(name, np.dstack([v, v, v * 1.02]))

def tire(sc, c, r, w, rimcol='#9a9f9a'):
    x, y, z = c
    t = tex_bsdf(lug_tex('lug'))
    sc.cyl((x, y, z - w / 2), (x, y, z + w / 2), r, t, seg=40, caps=False)
    for zz, s in ((z - w / 2, -1), (z + w / 2, 1)):
        sc.lathe([(r, 0), (r * 0.92, s * 0.04), (r * 0.62, s * 0.05)], mat('#262728', 'plastic', 0.6), c=(0, 0, 0), seg=1) if False else None
        V = []; F = []; seg = 40
        for i in range(seg):
            a = 2 * math.pi * i / seg
            V += [(x + r * math.cos(a), y + r * math.sin(a), zz), (x + r * 0.6 * math.cos(a), y + r * 0.6 * math.sin(a), zz + s * 0.04)]
        for i in range(seg):
            a0 = 2 * i; b0 = 2 * ((i + 1) % seg); F += [(a0, b0, b0 + 1), (a0, b0 + 1, a0 + 1)]
        sc._mesh(V, F, [(v[0], v[1]) for v in V], mat('#262728', 'plastic', 0.6), smooth=True)
        sc.cyl((x, y, zz + s * 0.04), (x, y, zz + s * 0.05), r * 0.6, mat(rimcol, 'metal', 0.35), seg=32)
        sc.cyl((x, y, zz + s * 0.05), (x, y, zz + s * 0.09), r * 0.18, mat('#5c6062', 'metal', 0.3), seg=16)

def tractor(auto=False):
    """トラクタ（中型、キャブ付き）：後輪が大きく前輪が小さい。色は特定のメーカーに寄らないくすんだ緑"""
    sc = Scene(); body = mat('#6c7d5e', 'plastic', 0.3); dark = mat('#2f3335', 'plastic', 0.35); glass = {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [0.05, 0.07, 0.08]}, 'alpha': 0.06, 'int_ior': 1.5}}
    # ボンネット（前、-x）とエンジン
    sc.box((-1.0, 1.05, 0), (1.7, 0.8, 0.8), body)
    sc.box((-1.86, 1.0, 0), (0.06, 0.6, 0.7), dark)   # グリル
    sc.box((-1.0, 0.62, 0), (2.4, 0.25, 0.6), mat('#4b4f4c', 'metal', 0.4))   # 車台
    # キャブ（後ろ、+x）
    cx = 0.55
    sc.box((cx, 1.5, 0), (1.3, 0.25, 1.3), body)
    for dx in (-0.62, 0.62):
        for dz in (-0.62, 0.62):
            sc.box((cx + dx, 2.15, dz), (0.07, 1.1, 0.07), dark)
    sc.box((cx, 2.75, 0), (1.45, 0.12, 1.45), body)   # 屋根
    for face in ('front', 'back', 'left', 'right'):
        sc.box((cx, 2.15, 0), (1.2, 1.05, 1.2), glass, faces=[face])
    sc.box((cx + 0.1, 1.85, 0), (0.45, 0.15, 0.45), dark)   # 座席
    if not auto:
        sc.cyl((cx - 0.35, 1.9, 0), (cx - 0.45, 2.15, 0), 0.02, dark, seg=8)
        sc.cyl((cx - 0.45, 2.15, 0), (cx - 0.45, 2.16, 0), 0.17, dark, seg=16)   # ハンドル
    else:
        sc.lathe([(0.001, 2.81), (0.2, 2.82), (0.18, 2.9), (0.001, 2.93)], mat('#e4e4de', 'plastic', 0.3), c=(cx, 0, 0), seg=24)   # GPSアンテナ
        sc.box((cx - 0.7, 2.6, 0), (0.06, 0.08, 0.5), mat('#3d4143'))   # 前のセンサー
        sc.box((cx + 0.65, 2.6, 0.4), (0.04, 0.1, 0.1), mat('#d49a3a', 'plastic', 0.2))   # 回転灯
    sc.cyl((-0.65, 1.45, 0.3), (-0.65, 2.5, 0.3), 0.05, dark, seg=10)   # 排気筒
    # 後輪の泥よけ
    for z in (-0.82, 0.82):
        sc.box((cx + 0.15, 1.58, z), (1.4, 0.08, 0.5), body)
    tire(sc, (cx + 0.15, 0.78, 0.82), 0.78, 0.45); tire(sc, (cx + 0.15, 0.78, -0.82), 0.78, 0.45)
    tire(sc, (-1.35, 0.46, 0.66), 0.46, 0.3); tire(sc, (-1.35, 0.46, -0.66), 0.46, 0.3)
    sc.box((-1.9, 0.75, 0), (0.15, 0.15, 0.9), dark)   # 前のウエイト受け
    sc.box((1.45, 0.75, 0), (0.25, 0.12, 0.7), dark)   # 3点リンク
    return sc, dict(az=-32, el=16, fov=22)

BUILD.update({'tractor': (None, None, '全体図', lambda: tractor(False)), 'auto-tractor': (None, None, '全体図', lambda: tractor(True))})


def baler():
    """ロールベーラ：丸い成形室の箱（後ろのドアが上に開く形）、前の拾い上げ装置（ピックアップ）、2つの車輪、けん引棒"""
    sc = Scene(); body = mat('#7a8a6a', 'plastic', 0.35); steel = mat('#5d6260', 'metal', 0.35); dark = mat('#2f3335', 'plastic', 0.4)
    # 成形室：側板は丸みのある箱（側面から見ると円＋前が四角）
    for z in (-0.75, 0.75):
        prof = []
        for t in np.linspace(-math.pi / 2, math.pi / 2, 18):
            prof.append((0.35 + 0.85 * math.cos(t), 1.2 + 0.85 * math.sin(t)))
        prof += [(-0.9, 2.05), (-0.9, 0.35)]
        n = len(prof); V = [(0.0, 1.2, z)] + [(x, y, z) for x, y in prof]
        F = [(0, 1 + i, 1 + (i + 1) % n) if z > 0 else (0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
        sc._mesh(V, F, [(v[0], v[1]) for v in V], body)
    # 外周（側板をつなぐ面）
    prof = [(0.35 + 0.85 * math.cos(t), 1.2 + 0.85 * math.sin(t)) for t in np.linspace(-math.pi / 2, math.pi / 2, 18)] + [(-0.9, 2.05), (-0.9, 0.35), (0.35, 0.35)]
    V = []; F = []
    for (x, y) in prof:
        V += [(x, y, -0.75), (x, y, 0.75)]
    for i in range(len(prof) - 1):
        a = 2 * i; F += [(a, a + 2, a + 3), (a, a + 3, a + 1)]
    sc._mesh(V, F, [(v[0], v[2]) for v in V], body)
    sc.cyl((0.35, 1.2, -0.78), (0.35, 1.2, 0.78), 0.12, steel, seg=16)   # ドアのちょうつがい軸
    sc.box((0.2, 1.2, 0.77), (0.6, 0.35, 0.03), mat('#c49a3c', 'plastic', 0.3))   # 注意の帯（文字なし）
    # ピックアップ（前下）
    sc.cyl((-1.25, 0.3, -0.8), (-1.25, 0.3, 0.8), 0.22, dark, seg=20)
    for k in range(10):
        z = -0.7 + k * 0.155
        sc.cyl((-1.25, 0.3, z), (-1.45, 0.12, z), 0.012, mat('#b9bec0', 'metal', 0.3), seg=5)
    sc.cyl((-1.1, 0.25, -0.85), (-1.1, 0.0, -0.85), 0.08, dark, seg=12)   # ゲージ輪
    # 車輪と車軸
    for z in (-0.95, 0.95):
        sc.cyl((0.1, 0.42, z - 0.12 * (1 if z > 0 else -1) * 0), (0.1, 0.42, z + (0.2 if z > 0 else -0.2)), 0.42, mat('#232425', 'plastic', 0.6), seg=28)
        sc.cyl((0.1, 0.42, z + (0.2 if z > 0 else -0.2)), (0.1, 0.42, z + (0.21 if z > 0 else -0.21)), 0.24, mat('#b49b4e', 'metal', 0.3), seg=20)
    # けん引棒とPTO軸
    sc.box((-1.9, 0.75, 0), (1.6, 0.12, 0.14), steel)
    sc.cyl((-2.6, 0.7, 0.15), (-1.0, 0.75, 0.15), 0.04, mat('#c49a3c', 'plastic', 0.3), seg=10)
    return sc, dict(az=-35, el=20, fov=22)

BUILD['baler'] = (None, None, '全体図', baler)

def calf_bottle():
    """哺乳びん：半透明の白い樹脂のびんに牛乳、目盛り、赤い乳首、取っ手"""
    sc = Scene()
    bott = {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [0.82, 0.82, 0.78]}, 'alpha': 0.2, 'int_ior': 1.45}}
    milk = mat('#f2efe6', 'plastic', 0.3)
    sc.lathe([(0.001, 0.0), (0.11, 0.0), (0.12, 0.02), (0.12, 0.38), (0.1, 0.42), (0.06, 0.46), (0.055, 0.48)], bott, seg=40)
    sc.lathe([(0.065, 0.46), (0.07, 0.53), (0.065, 0.54)], mat('#d8d3c6', 'plastic', 0.3), seg=32)   # ふたの輪
    sc.lathe([(0.001, 0.68), (0.015, 0.68), (0.022, 0.62), (0.03, 0.56), (0.055, 0.54)], mat('#b8453c', 'plastic', 0.35), seg=24)   # 乳首
    for k in range(6):   # 目盛り
        y = 0.08 + k * 0.05
        sc.box((0.0, y, 0.121), (0.05 if k % 2 else 0.08, 0.006, 0.004), mat('#8f8a7e'))
    sc.lathe([(0.122, 0.0), (0.122, 0.26)], milk, seg=40)
    # 取っ手（側面の輪）
    from r3d import torus_mesh
    V = []; F = []; seg = 24
    for i in range(seg + 1):
        t = math.pi * i / seg
        for j in range(8):
            p = 2 * math.pi * j / 8
            r = 0.1; x = -0.12 - r * math.sin(t) - 0.012 * math.cos(p); y = 0.22 + r * math.cos(t); z = 0.012 * math.sin(p)
            V.append((x, y, z))
    for i in range(seg):
        for j in range(8):
            a = i * 8 + j; b = (i + 1) * 8 + j; a2 = i * 8 + (j + 1) % 8; b2 = (i + 1) * 8 + (j + 1) % 8
            F += [(a, b, b2), (a, b2, a2)]
    sc._mesh(V, F, [(v[0], v[1]) for v in V], mat('#d8d3c6', 'plastic', 0.3), smooth=True)
    return sc, dict(az=-25, el=18, fov=22)

BUILD['bottle'] = (None, None, '道具・小物', calf_bottle)
