"""農場の小物・設備：ロール、ラップサイレージ、牛乳缶、バルククーラー、飼料タンク、木の柵"""
import math, numpy as np
from r3d import Scene, mat, tex_bsdf, rng, blob_mesh, torus_mesh
import tex as T

def _roll(sc, c, R=0.6, W=1.2, axis='x', side=None, end=None):
    x, y, z = c
    p0, p1 = ((x - W / 2, y, z), (x + W / 2, y, z)) if axis == 'x' else ((x, y, z - W / 2), (x, y, z + W / 2))
    sc.cyl(p0, p1, R, side, seg=40, caps=False)
    # 端面は少しふくらませる（円盤＋縁の丸み）
    for p, sgn in ((p0, -1), (p1, 1)):
        prof = [(R, 0.0), (R * 0.97, 0.04), (R * 0.75, 0.07), (0.001, 0.08)]
        V = []; F = []; UV = []; seg = 40
        for i in range(seg + 1):
            t = 2 * math.pi * i / seg
            for (r, h) in prof:
                if axis == 'x': V.append((p[0] + sgn * h, p[1] + r * math.cos(t), p[2] + r * math.sin(t)))
                else: V.append((p[0] + r * math.cos(t), p[1] + r * math.sin(t), p[2] + sgn * h))
                UV.append((0.5 + 0.5 * r / R * math.cos(t), 0.5 + 0.5 * r / R * math.sin(t)))
        n = len(prof)
        for i in range(seg):
            for j in range(n - 1):
                a = i * n + j; b = (i + 1) * n + j; F += [(a, a + 1, b + 1), (a, b + 1, b)]
        sc._mesh(V, F, UV, end, smooth=True)

def bale1():
    sc = Scene()
    side = tex_bsdf(T.hay_side('hay_side', seed=201)); end = tex_bsdf(T.bale_end('hay_end', seed=202))
    _roll(sc, (0, 0.6, 0), axis='x', side=side, end=end)
    return sc, dict(az=-55, el=22, fov=24)

def bale_pile():
    sc = Scene()
    side = tex_bsdf(T.hay_side('hay_side', seed=201)); end = tex_bsdf(T.bale_end('hay_end', seed=202))
    R = 0.6
    for row, n in enumerate((3, 2, 1)):
        for i in range(n):
            z = (i - (n - 1) / 2) * 2 * R
            _roll(sc, (0, R + row * R * 1.72, z), R=R, axis='x', side=side, end=end)
    return sc, dict(az=-60, el=20, fov=24)

def wrapped_row(color='#eceeea', n=6, name='wrap'):
    sc = Scene()
    f = {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'bitmap', 'filename': T.film(name, color), 'raw': True}, 'alpha': 0.18, 'int_ior': 1.5}}
    for i in range(n):
        x = (i - (n - 1) / 2) * 1.25
        _roll(sc, (x, 0.62, 0), R=0.62, W=1.2, axis='z', side=f, end=f)
    return sc, dict(az=-30, el=20, fov=24)

def wcs_roll():
    sc = Scene()
    f = {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'bitmap', 'filename': T.film('wrap_w', '#ecede8'), 'raw': True}, 'alpha': 0.16, 'int_ior': 1.5}}
    _roll(sc, (0, 0.6, 0), R=0.6, W=1.0, axis='z', side=f, end=f)
    # 識別の色テープ（文字なし）
    _roll(sc, (0, 0.6, 0.0), R=0.605, W=0.08, axis='z', side=mat('#c26a3a', 'plastic', 0.3), end=mat('#c26a3a', 'plastic', 0.3))
    return sc, dict(az=-50, el=22, fov=24)

def milk_can():
    sc = Scene(); st = mat('#c9cdcf', 'metal', 0.22)
    prof = [(0.001, 0.0), (0.17, 0.0), (0.18, 0.02), (0.18, 0.42), (0.16, 0.46), (0.11, 0.54), (0.105, 0.62), (0.12, 0.63)]
    sc.lathe(prof, st, seg=36)
    sc.lathe([(0.001, 0.68), (0.13, 0.67), (0.135, 0.64), (0.11, 0.63)], st, seg=36)
    sc.lathe([(0.001, 0.72), (0.03, 0.72), (0.03, 0.68)], st, seg=16)
    for y in (0.12, 0.4):
        torus_mesh(sc, (0, y, 0), 0.182, 0.008, st, seg=36, rseg=6)
    for s in (1, -1):   # 取っ手
        sc.cyl((s * 0.12, 0.52, 0), (s * 0.2, 0.56, 0), 0.012, st, seg=8)
        sc.cyl((s * 0.2, 0.56, -0.05), (s * 0.2, 0.56, 0.05), 0.014, st, seg=8)
    return sc, dict(az=-30, el=20, fov=24)

def bulk_tank():
    """バルククーラー：横置きのステンレスの楕円タンクを脚で支え、上に点検口と撹拌モーター、横に冷凍機"""
    sc = Scene(); st = mat('#c4c9cb', 'metal', 0.2); st2 = mat('#aab0b3', 'metal', 0.3)
    L, R = 2.4, 0.75
    sc.cyl((-L / 2, 1.2, 0), (L / 2, 1.2, 0), R, st, seg=40, caps=False)
    for x, s in ((-L / 2, -1), (L / 2, 1)):
        sc.lathe([(R, 0), (R * 0.9, 0.12), (R * 0.5, 0.2), (0.001, 0.22)], st, c=(0, 0, 0), seg=40) if False else None
        prof = [(R, 0.0), (R * 0.92, 0.1), (R * 0.55, 0.18), (0.001, 0.2)]
        V = []; F = []; UV = []; seg = 40
        for i in range(seg + 1):
            t = 2 * math.pi * i / seg
            for (r, h) in prof:
                V.append((x + s * h, 1.2 + r * math.cos(t), r * math.sin(t))); UV.append((r * math.cos(t), r * math.sin(t)))
        n = len(prof)
        for i in range(seg):
            for j in range(n - 1):
                a = i * n + j; b = (i + 1) * n + j; F += [(a, a + 1, b + 1), (a, b + 1, b)]
        sc._mesh(V, F, UV, st, smooth=True)
    for x in (-L / 2 + 0.3, L / 2 - 0.3):   # 脚
        for z in (-0.45, 0.45):
            sc.cyl((x, 0, z), (x, 0.75, z * 0.8), 0.04, st2, seg=10)
            sc.cyl((x, 0, z), (x, 0.02, z), 0.08, st2, seg=12)
    sc.cyl((0.3, 1.2 + R - 0.02, 0), (0.3, 1.2 + R + 0.1, 0), 0.28, st2, seg=28)   # 点検口
    sc.cyl((-0.6, 1.2 + R - 0.02, 0), (-0.6, 1.2 + R + 0.35, 0), 0.12, mat('#6f7578', 'metal', 0.4), seg=16)   # 撹拌モーター
    sc.box((L / 2 - 0.2, 1.3, R + 0.05), (0.35, 0.45, 0.08), mat('#e5e2da', 'plastic', 0.4))   # 操作盤
    sc.box((L / 2 - 0.2, 1.38, R + 0.1), (0.2, 0.12, 0.02), mat('#3d4d45', 'plastic', 0.2))
    sc.cyl((-L / 2 - 0.1, 0.45, 0.3), (-L / 2 + 0.1, 0.45, 0.3), 0.05, st, seg=10)   # 出口のバルブ
    sc.box((-L / 2 - 1.0, 0.45, -0.2), (0.9, 0.9, 0.7), mat('#d9d6ce', 'plastic', 0.4))   # 冷凍機
    sc.cyl((-L / 2 - 1.0, 0.5, 0.16), (-L / 2 - 1.0, 0.5, 0.17), 0.3, mat('#4a4f52'), seg=24)
    return sc, dict(az=-35, el=22, fov=24)

def feed_tank():
    """飼料タンク：亜鉛めっきの円筒（波板）、上は円すいのふた、下はホッパー、4本脚、はしご"""
    sc = Scene(); g = tex_bsdf(T.corrugated('feedtank', '#b3b9bb', pitch_px=10, wear=0.1, seed=211, vertical=False), rough=0.3)
    R, H0, H1 = 1.3, 2.4, 6.0
    sc.lathe([(R, H0), (R, H1)], g, seg=40)
    sc.lathe([(R + 0.05, H1), (0.35, H1 + 1.0), (0.2, H1 + 1.05), (0.001, H1 + 1.1)], mat('#aeb4b6', 'metal', 0.3), seg=40)
    sc.lathe([(0.2, 0.9), (R, H0)], mat('#a5abad', 'metal', 0.3), seg=40)
    leg = mat('#8e9496', 'metal', 0.35)
    for a in (45, 135, 225, 315):
        x, z = R * 0.95 * math.cos(math.radians(a)), R * 0.95 * math.sin(math.radians(a))
        sc.box((x, (H0 + 0.6) / 2, z), (0.1, H0 + 0.6, 0.1), leg)
    sc.cyl((0, 0.9, 0), (0, 0.4, 0), 0.12, leg, seg=12)
    sc.cyl((0, 0.45, 0), (1.8, 0.45, 0.6), 0.07, mat('#9ea4a6', 'metal', 0.3), seg=12)   # 搬送のパイプ
    a = math.radians(160); lx, lz = (R + 0.25) * math.cos(a), (R + 0.25) * math.sin(a)
    for s in (-0.18, 0.18):
        sc.cyl((lx + s * math.sin(a), 0.4, lz - s * math.cos(a)), (lx + s * math.sin(a), H1 + 0.6, lz - s * math.cos(a)), 0.02, leg, seg=6)
    for y in np.arange(0.7, H1 + 0.5, 0.35):
        sc.cyl((lx + 0.18 * math.sin(a), y, lz - 0.18 * math.cos(a)), (lx - 0.18 * math.sin(a), y, lz + 0.18 * math.cos(a)), 0.012, leg, seg=5)
    sc.box((0, 0.05, 0), (3.2, 0.1, 3.2), tex_bsdf(T.concrete('ft_base', seed=212)))
    return sc, dict(az=-30, el=16, fov=22)

def fence():
    """木の柵：丸太の支柱と横木2本"""
    sc = Scene(); r = rng('fence')
    post = tex_bsdf(T.planks('fence_post', '#7d6147', w_px=10, seed=221, gap=0.8)); rail = tex_bsdf(T.planks('fence_rail', '#8f7254', w_px=12, seed=222, gap=0.85, vertical=False))
    for i, x in enumerate((-1.8, 0, 1.8)):
        sc.cyl((x, 0, 0), (x, 1.25, 0), 0.075, post, seg=14)
        sc.lathe([(0.075, 1.25), (0.05, 1.3), (0.001, 1.31)], post, c=(x, 0, 0), seg=14)
    for y in (0.5, 1.0):
        sc.box((0, y, 0.1), (4.0, 0.12, 0.05), rail)
    for k in range(14):   # 足元の草
        x = r.uniform(-2, 2)
        blob_mesh(sc, (x, 0, r.uniform(-0.15, 0.25)), (0.18, 0.1, 0.12), mat('#6e8c4b'), seed=f'fg{k}', rough=0.5, n=10, floor=0.0)
    return sc, dict(az=-20, el=14, fov=22)

BUILD = {'bale1': (None, None, '道具・小物', bale1), 'bale-pile': (None, None, '道具・小物', bale_pile), 'wrap-row': (None, None, '道具・小物', wrapped_row),
         'wcs-roll': (None, None, '道具・小物', wcs_roll), 'milk-can': (None, None, '道具・小物', milk_can), 'bulk-tank': (None, None, '設備', bulk_tank),
         'feed-tank': (None, None, '設備', feed_tank), 'fence': (None, None, '設備', fence)}


def _wheel(sc, c, r=0.5, w=0.3, dual=False):
    tire = mat('#232425', 'plastic', 0.6); rim = mat('#b8bcbe', 'metal', 0.3)
    x, y, z = c
    for k in ([-1, 1] if dual else [0]):
        zz = z + k * w * 0.55
        sc.cyl((x, y, zz - w / 2), (x, y, zz + w / 2), r, tire, seg=28)
        sc.cyl((x, y, zz + w / 2), (x, y, zz + w / 2 + 0.01), r * 0.55, rim, seg=20)

def milk_truck(size='s'):
    """集乳車：キャブオーバーの運転台、ステンレスの楕円タンク、後ろにバルブの箱。左向き（運転台が左）"""
    sc = Scene()
    st = mat('#c9cdcf', 'metal', 0.18); cabc = mat('#e6e3dc', 'plastic', 0.3); dark = mat('#2f3335', 'plastic', 0.4)
    if size in ('s', 'm'):
        L = {'s': 6.5, 'm': 8.8}[size]; tw = 2.0 if size == 's' else 2.3
        x0 = -L / 2
        # 運転台
        sc.box((x0 + 0.85, 1.45, 0), (1.7, 1.7, tw), cabc)
        sc.box((x0 + 0.02, 1.85, 0), (0.06, 0.75, tw - 0.25), glass_mat_())
        sc.box((x0 + 0.85, 1.9, tw / 2 + 0.01), (0.9, 0.6, 0.02), glass_mat_())
        sc.box((x0 + 0.03, 0.95, 0), (0.08, 0.35, tw - 0.1), mat('#9a9e9f', 'metal', 0.3))   # バンパー
        sc.box((x0 + 0.85, 0.55, 0), (1.7, 0.2, tw), dark)
        sc.box((x0 + 1.2, 1.4, tw / 2 + 0.01), (0.02, 1.2, 0.02), dark)
        # 荷台の枠とタンク
        sc.box((0.5, 0.72, 0), (L - 1.9, 0.22, 1.0), dark)
        tx0, tx1 = x0 + 1.95, L / 2 - 0.55; Ry, Rz = 0.72, tw / 2 - 0.05
        V = []; F = []; UV = []; seg = 36
        for xi, x in enumerate((tx0, tx1)):
            for i in range(seg):
                t = 2 * math.pi * i / seg; V.append((x, 1.65 + Ry * math.sin(t), Rz * math.cos(t))); UV.append((i / seg * 4, xi * 3))
        for i in range(seg):
            a = i; b = (i + 1) % seg; F += [(a, b, seg + b), (a, seg + b, seg + a)]
        sc._mesh(V, F, UV, st, smooth=True)
        for x, sg in ((tx0, -1), (tx1, 1)):
            Vc = [(x + sg * 0.06, 1.65, 0)] + [(x, 1.65 + Ry * math.sin(2 * math.pi * i / seg), Rz * math.cos(2 * math.pi * i / seg)) for i in range(seg)]
            sc._mesh(Vc, [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)], [(v[1], v[2]) for v in Vc], st, smooth=False)
        for x in np.linspace(tx0 + 0.6, tx1 - 0.6, 2 if size == 's' else 3):   # マンホール
            sc.cyl((x, 1.65 + Ry - 0.05, 0), (x, 1.65 + Ry + 0.08, 0), 0.22, st, seg=20)
        sc.box(((tx0 + tx1) / 2, 1.65 + Ry + 0.15, tw / 2 - 0.35), (tx1 - tx0, 0.04, 0.04), mat('#a6abad', 'metal', 0.3))   # 手すり
        sc.box((L / 2 - 0.3, 1.0, 0), (0.55, 0.9, tw - 0.2), mat('#bfc3c5', 'metal', 0.3))   # 後ろのバルブ箱
        # 車輪
        _wheel(sc, (x0 + 1.0, 0.5, tw / 2 - 0.15)); _wheel(sc, (x0 + 1.0, 0.5, -tw / 2 + 0.15))
        rears = [L / 2 - 1.4] if size == 's' else [L / 2 - 2.0, L / 2 - 0.9]
        for xr in rears:
            _wheel(sc, (xr, 0.5, tw / 2 - 0.3), dual=True); _wheel(sc, (xr, 0.5, -tw / 2 + 0.3), dual=True)
    else:
        # 大型：トラクタヘッド＋セミトレーラ
        tw = 2.45
        sc.box((-6.2, 1.75, 0), (1.9, 2.2, tw), cabc)
        sc.box((-7.13, 2.25, 0), (0.06, 0.9, tw - 0.3), glass_mat_())
        sc.box((-6.2, 2.35, tw / 2 + 0.01), (0.9, 0.7, 0.02), glass_mat_())
        sc.box((-7.12, 1.0, 0), (0.08, 0.4, tw - 0.1), mat('#9a9e9f', 'metal', 0.3))
        sc.box((-4.6, 0.9, 0), (2.8, 0.3, 1.0), dark)
        _wheel(sc, (-6.2, 0.55, tw / 2 - 0.15), 0.55); _wheel(sc, (-6.2, 0.55, -tw / 2 + 0.15), 0.55)
        _wheel(sc, (-4.4, 0.55, tw / 2 - 0.3), 0.55, dual=True); _wheel(sc, (-4.4, 0.55, -tw / 2 + 0.3), 0.55, dual=True)
        tx0, tx1 = -4.9, 5.2; Ry, Rz = 0.95, tw / 2 - 0.05
        V = []; F = []; UV = []; seg = 36
        for xi, x in enumerate((tx0, tx1)):
            for i in range(seg):
                t = 2 * math.pi * i / seg; V.append((x, 2.1 + Ry * math.sin(t), Rz * math.cos(t))); UV.append((i / seg * 4, xi * 3))
        for i in range(seg):
            a = i; b = (i + 1) % seg; F += [(a, b, seg + b), (a, seg + b, seg + a)]
        sc._mesh(V, F, UV, st, smooth=True)
        for x, sg in ((tx0, -1), (tx1, 1)):
            Vc = [(x + sg * 0.08, 2.1, 0)] + [(x, 2.1 + Ry * math.sin(2 * math.pi * i / seg), Rz * math.cos(2 * math.pi * i / seg)) for i in range(seg)]
            sc._mesh(Vc, [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)], [(v[1], v[2]) for v in Vc], st)
        for x in np.linspace(tx0 + 1, tx1 - 1, 4):
            sc.cyl((x, 2.1 + Ry - 0.05, 0), (x, 2.1 + Ry + 0.08, 0), 0.24, st, seg=20)
        sc.box((5.3, 1.3, 0), (0.6, 1.0, tw - 0.2), mat('#bfc3c5', 'metal', 0.3))
        for xr in (2.6, 3.7, 4.8):
            _wheel(sc, (xr, 0.55, tw / 2 - 0.3), 0.55, dual=True); _wheel(sc, (xr, 0.55, -tw / 2 + 0.3), 0.55, dual=True)
        sc.box((-1.5, 0.9, 0.95), (0.05, 0.6, 0.6), mat('#8e9496'))   # 支え脚
    return sc, dict(az=-14, el=12, fov=22)

def glass_mat_():
    return {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [0.04, 0.055, 0.065]}, 'alpha': 0.08, 'int_ior': 1.5}}

BUILD['milk-truck'] = (None, None, '全体図', lambda: milk_truck('s'))
BUILD['milk-truck-m'] = (None, None, '全体図', lambda: milk_truck('m'))
BUILD['milk-truck-l'] = (None, None, '全体図', lambda: milk_truck('l'))

def pile(kind):
    """山：堆肥・おがくず"""
    sc = Scene(); r = rng(kind)
    col, tx = {'compost': ('#4a3829', 'cmp_pile'), 'sawdust': ('#d2b98c', 'saw_pile')}[kind]
    t = tex_bsdf(T.soil(tx, col, seed=231 if kind == 'compost' else 232))
    blob_mesh(sc, (0, 0, 0), (1.6, 1.0, 1.3), t, seed=kind, rough=0.18, n=40, floor=0.0)
    for k in range(30 if kind == 'compost' else 12):
        a = r.uniform(0, 2 * math.pi); d = r.uniform(0, 1.0)
        x, z = 1.5 * d * math.cos(a), 1.2 * d * math.sin(a); y = 1.0 * max(0.05, 1 - d * d) ** 0.5
        blob_mesh(sc, (x, y - 0.05, z), (0.22, 0.12, 0.2) if kind == 'compost' else (0.3, 0.08, 0.3), t, seed=f'{kind}{k}', rough=0.5, n=10, floor=0.0)
    if kind == 'compost':
        for k in range(10):   # わらくず
            a = r.uniform(0, 2 * math.pi); d = r.uniform(0.1, 0.9)
            x, z = 1.5 * d * math.cos(a), 1.2 * d * math.sin(a); y = max(0.05, 1 - d * d) ** 0.5
            sc.cyl((x, y, z), (x + 0.18 * math.cos(a * 3), y + 0.03, z + 0.18 * math.sin(a * 3)), 0.012, mat('#a8915a'), seg=5)
        for k in range(4):   # 湯気
            blob_mesh(sc, (0.1 * k - 0.2, 1.2 + 0.35 * k, 0.1), (0.3 - 0.04 * k, 0.18, 0.3), {'type': 'twosided', 'bsdf': {'type': 'diffuse', 'reflectance': {'type': 'rgb', 'value': [0.8, 0.8, 0.8]}}}, seed=f'stm{k}', rough=0.3, n=12)
    return sc, dict(az=-30, el=22, fov=24)

BUILD['compost'] = (None, None, '道具・小物', lambda: pile('compost'))
BUILD['sawdust'] = (None, None, '道具・小物', lambda: pile('sawdust'))

def sign():
    """農場の看板（無地）：板に小さな屋根、2本の脚"""
    sc = Scene()
    wood = tex_bsdf(T.planks('sign_board', '#a48058', w_px=40, seed=241, gap=0.7, vertical=False)); post = tex_bsdf(T.planks('sign_post', '#6f563f', w_px=10, seed=242, gap=0.8))
    for x in (-0.85, 0.85):
        sc.box((x, 0.9, 0), (0.12, 1.8, 0.12), post)
    sc.box((0, 1.25, 0.07), (2.0, 0.9, 0.06), wood)
    sc.box((0, 1.25, 0.105), (1.84, 0.74, 0.01), tex_bsdf(T.plain('sign_face', '#cdb48a', seed=243, amt=0.12)))
    sc.box((0, 1.74, 0.07), (2.2, 0.08, 0.22), mat('#5e4c40'))   # 上の笠木
    sc.box((0, 0.76, 0.07), (2.05, 0.08, 0.1), mat('#6f563f'))
    return sc, dict(az=-22, el=12, fov=22)

def trough(full):
    """飼槽：コンクリートの低い飼槽（牛舎の飼槽通路側）。満はTMR"""
    sc = Scene(); c = tex_bsdf(T.concrete('trough_c', '#bab4a8', seed=251, stain=0.2))
    L, W, H = 3.0, 0.9, 0.55
    sc.box((0, 0.06, 0), (L, 0.12, W), c)
    for z in (-W / 2 + 0.07, W / 2 - 0.07):
        sc.box((0, H / 2, z), (L, H, 0.14), c)
    for x in (-L / 2 + 0.07, L / 2 - 0.07):
        sc.box((x, H / 2, 0), (0.14, H, W), c)
    sc.box((0, 0.13, 0), (L - 0.28, 0.02, W - 0.28), tex_bsdf(T.concrete('trough_in', '#9f9a8f', seed=252, stain=0.35)))
    if full:
        feed = tex_bsdf(T.grass('tmr_feed', '#a39563', seed=253, amp=0.5))
        blob_mesh(sc, (0, 0.12, 0), (L / 2 - 0.12, 0.42, W / 2 - 0.12), feed, seed='tmr', rough=0.2, n=32, floor=0.12)
        r = rng('tmrbits')
        for k in range(40):
            x = r.uniform(-1.3, 1.3); z = r.uniform(-0.25, 0.25)
            blade_like = (x, 0.45 + 0.05 * r.random(), z)
            sc.cyl(blade_like, (x + 0.12 * r.normal(), blade_like[1] + 0.02, z + 0.1 * r.normal()), 0.01, mat(['#9aa35a', '#c2ae6a', '#7d8f4a'][k % 3]), seg=4)
    g = mat('#a3a9ab', 'metal', 0.3)
    for x in np.linspace(-L / 2 + 0.1, L / 2 - 0.1, 6):   # 奥の柵（スタンチョン）
        sc.cyl((x, H, -W / 2 - 0.05), (x, 1.5, -W / 2 - 0.05), 0.03, g, seg=8)
    sc.cyl((-L / 2, 1.5, -W / 2 - 0.05), (L / 2, 1.5, -W / 2 - 0.05), 0.035, g, seg=8)
    return sc, dict(az=-25, el=28, fov=22)

BUILD['sign'] = (None, None, '道具・小物', sign)
BUILD['trough-empty'] = (None, None, '設備', lambda: trough(False))
BUILD['trough-full'] = (None, None, '設備', lambda: trough(True))

def square_bale():
    """良質な乾草の束：小さな角形ベール（ひも2本）。青みの残る良い色"""
    sc = Scene()
    side = tex_bsdf(T.hay_side('hay_sq', '#a9ad66', seed=261, net=False)); end = tex_bsdf(T.bale_end('hay_sq_end', '#b3b06c', seed=262))
    L, W, H = 0.9, 0.46, 0.36
    sc.box((0, H / 2, 0), (L, H, W), side, faces=['top', 'front', 'back', 'bottom'], uvscale=1.0)
    sc.box((0, H / 2, 0), (L, H, W), end, faces=['left', 'right'], uvscale=1.4)
    twine = mat('#d9c9a0', 'plastic', 0.6)
    for x in (-0.22, 0.22):
        sc.box((x, H / 2, 0), (0.025, H + 0.012, W + 0.012), twine, faces=['top', 'front', 'back'])
    r = rng('sqb')
    for k in range(26):   # 端から出る草
        y = r.uniform(0.03, H - 0.03); z = r.uniform(-W / 2 + 0.02, W / 2 - 0.02); s = 1 if k % 2 else -1
        sc.cyl((s * L / 2, y, z), (s * (L / 2 + 0.04 + 0.04 * r.random()), y + 0.03 * r.normal(), z + 0.03 * r.normal()), 0.006, mat('#b9b06a'), seg=4)
    return sc, dict(az=-35, el=26, fov=22)

BUILD['good-hay'] = (None, None, '道具・小物', square_bale)
