"""乳製品・飼料の山・設備の2巡目：チーズ、牛乳びん、バター、乾草の山、良質サイレージ、TMR、変敗サイレージ、自動給餌機、電気牧柵、鉱塩"""
import math, numpy as np
from r3d import Scene, mat, tex_bsdf, rng, blob_mesh, torus_mesh, save_tex, noise2
import tex as T
from b_awards import satin

S = 512

def _fiber_tex(name, base, seed, mix=None, dark=0.0):
    """乾草・サイレージ・TMR の山の面：短い繊維の筋をたくさん重ねる"""
    r = rng(seed); v = 0.82 + 0.2 * noise2(S, S, 60, seed, 2)
    img = np.ones((S, S, 3)) * np.array([int(base[i:i + 2], 16) / 255 for i in (1, 3, 5)])[None, None]
    img = img * v[..., None]
    for _ in range(1800):
        x, y = r.integers(0, S, 2); a = r.uniform(0, math.pi); L = r.integers(8, 26)
        c = r.uniform(0.75, 1.2)
        col = img[y, x] * c
        if mix and r.random() < mix[1]:
            col = np.array([int(mix[0][i:i + 2], 16) / 255 for i in (1, 3, 5)]) * r.uniform(0.8, 1.1)
        for t in range(L):
            xx = int(x + t * math.cos(a)) % S; yy = int(y + t * math.sin(a)) % S
            img[yy, xx] = col
    if dark:
        d = noise2(S, S, 5, seed + 9) ; img = img * (1 - dark * np.clip(d * 1.6 - 0.5, 0, 1))[..., None]
    return save_tex(name, np.clip(img, 0, 1))

def _heap(sc, t, seed, R=(1.5, 0.9, 1.2), lumps=26, lump=(0.28, 0.12, 0.24), fibers=None):
    r = rng(seed)
    blob_mesh(sc, (0, 0, 0), R, t, seed=seed, rough=0.14, n=40, floor=0.0)
    for k in range(lumps):
        a = r.uniform(0, 2 * math.pi); d = r.uniform(0, 1.0)
        x, z = R[0] * d * math.cos(a), R[2] * d * math.sin(a); y = R[1] * max(0.05, 1 - d * d) ** 0.5
        blob_mesh(sc, (x, y - 0.06, z), lump, t, seed=f'{seed}{k}', rough=0.5, n=10, floor=0.0)
    if fibers:
        col, n = fibers
        for k in range(n):   # はみ出した茎
            a = r.uniform(0, 2 * math.pi); d = r.uniform(0.2, 1.0)
            x, z = R[0] * d * math.cos(a), R[2] * d * math.sin(a); y = R[1] * max(0.05, 1 - d * d) ** 0.5
            b = r.uniform(0, 2 * math.pi)
            sc.cyl((x, y, z), (x + 0.25 * math.cos(b), y + r.uniform(-0.05, 0.12), z + 0.25 * math.sin(b)), 0.012, mat(col), seg=5)

def hay():
    sc = Scene(); t = tex_bsdf(_fiber_tex('hay_heap', '#c9ae64', 301))
    _heap(sc, t, 'hay', fibers=('#b79c55', 60))
    return sc, dict(az=-30, el=22, fov=24)

def good_silage():
    sc = Scene(); t = tex_bsdf(_fiber_tex('gsil_heap', '#8f9a45', 302, mix=('#b6a54e', 0.25)))
    _heap(sc, t, 'gsil', lumps=34, lump=(0.25, 0.14, 0.22), fibers=('#7e8a3d', 30))
    return sc, dict(az=-30, el=22, fov=24)

def tmr():
    """TMR：乾草・サイレージ・配合飼料（粒）が混ざった山"""
    sc = Scene(); t = tex_bsdf(_fiber_tex('tmr_heap', '#9d9350', 303, mix=('#c9ae64', 0.35)))
    _heap(sc, t, 'tmr', lumps=30, fibers=('#b9a25a', 40))
    r = rng('tmrg')
    for k in range(140):   # 配合飼料の粒
        a = r.uniform(0, 2 * math.pi); d = r.uniform(0, 0.95)
        x, z = 1.5 * d * math.cos(a), 1.2 * d * math.sin(a); y = 0.9 * max(0.05, 1 - d * d) ** 0.5 + 0.02
        c = ('#d8c48e', '#b98a4e', '#e6d9b0')[k % 3]
        sc.cyl((x, y, z), (x + 0.03, y + 0.02, z), 0.022, mat(c, 'plastic', 0.5), seg=6)
    return sc, dict(az=-30, el=24, fov=24)

def bad_silage():
    """変敗サイレージ：黒ずみと白いかびの斑点がある山、上にかすかな湯気"""
    sc = Scene(); t = tex_bsdf(_fiber_tex('bsil_heap', '#6c6a3a', 304, mix=('#3f3a2a', 0.3), dark=0.45))
    _heap(sc, t, 'bsil', fibers=('#5a5432', 25))
    r = rng('mold')
    for k in range(22):
        a = r.uniform(0, 2 * math.pi); d = r.uniform(0, 0.9)
        x, z = 1.5 * d * math.cos(a), 1.2 * d * math.sin(a); y = 0.9 * max(0.05, 1 - d * d) ** 0.5
        blob_mesh(sc, (x, y + 0.02, z), (0.12, 0.04, 0.1), mat('#e9e7dc', 'diffuse'), seed=f'm{k}', rough=0.4, n=8, floor=0.0)
    steam = {'type': 'twosided', 'bsdf': {'type': 'diffuse', 'reflectance': {'type': 'rgb', 'value': [0.55, 0.57, 0.45]}}}
    for k in range(3):
        blob_mesh(sc, (0.3 * k - 0.3, 1.15 + 0.32 * k, 0.0), (0.26 - 0.04 * k, 0.12, 0.2), steam, seed=f'bs{k}', rough=0.35, n=12)
    return sc, dict(az=-30, el=22, fov=24)

def cheese():
    """チーズ：熟成した丸い大玉（くさび形に切った欠け）と切り分けた1切れ"""
    sc = Scene()
    rind = tex_bsdf(T.plain('cheese_rind', '#c89a4c', seed=311, amt=0.18), rough=0.4)
    paste = mat('#efd48a', 'plastic', 0.45)
    R, H = 0.5, 0.32; gap = (math.radians(-35), math.radians(15))   # 切り取った角度
    angs = np.linspace(gap[1], gap[0] + 2 * math.pi, 60)
    V = []; F = []
    prof = [(R - 0.03, 0.0), (R, 0.04), (R, H - 0.04), (R - 0.03, H)]
    for a in angs:
        for rr, y in prof: V.append((rr * math.cos(a), y, rr * math.sin(a)))
    n = len(prof)
    for i in range(len(angs) - 1):
        for j in range(n - 1):
            a = i * n + j; b = (i + 1) * n + j
            F += [(a, b, b + 1), (a, b + 1, a + 1)]
    sc._mesh(V, F, [(i / 10, j) for i in range(len(angs)) for j in range(n)], rind, smooth=True)
    # 上下の面（扇形）
    for y, flip in ((H, False), (0.0, True)):
        Vt = [(0, y, 0)] + [((R - 0.03) * math.cos(a), y, (R - 0.03) * math.sin(a)) for a in angs]
        Ft = [(0, i + 1, i) if not flip else (0, i, i + 1) for i in range(1, len(angs))]
        sc._mesh(Vt, Ft, [(v[0], v[2]) for v in Vt], rind if y == 0 else mat('#d9a95a', 'plastic', 0.45))
    # 切り口（2面）＋ 穴
    for a in gap:
        sc.quads([[(0, 0, 0), (R * math.cos(a), 0, R * math.sin(a)), (R * math.cos(a), H, R * math.sin(a)), (0, H, 0)]], paste)
    # 切り分けた1切れ（手前）
    ox, oz = 0.62, 0.42; a0, a1 = 0, math.radians(40); rr = 0.42; hh = 0.26
    pts = [(ox, 0, oz), (ox + rr * math.cos(a0), 0, oz + rr * math.sin(a0)), (ox + rr * math.cos(a1), 0, oz + rr * math.sin(a1))]
    top = [(x, hh, z) for x, _, z in pts]
    sc._mesh(pts + top, [(0, 2, 1), (3, 4, 5), (0, 1, 4), (0, 4, 3), (0, 3, 5), (0, 5, 2)], [(0, 0)] * 6, paste)
    sc._mesh([pts[1], pts[2], top[2], top[1]], [(0, 1, 2), (0, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)], rind)
    for k, (dx, dy) in enumerate(((0.1, 0.1), (0.22, 0.16), (0.16, 0.06))):   # 穴（切り口に小さなくぼみの影）
        sc.cyl((ox + dx, dy, oz - 0.001), (ox + dx, dy, oz + 0.004), 0.025, mat('#cfae5e'), seg=10)
    sc.box((0.25, 0.015, 0.25), (1.7, 0.03, 1.2), tex_bsdf(T.planks('cheese_board', '#a47a52', w_px=40, seed=312, gap=0.8, vertical=False)))
    return sc, dict(az=-25, el=28, fov=22)

def milk_bottle():
    """牛乳びん：厚いガラスのびんに白い牛乳、紙のふた（無地）"""
    sc = Scene()
    glass = {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [0.86, 0.9, 0.9]}, 'alpha': 0.05, 'int_ior': 1.6}}
    milk = mat('#f6f4ee', 'plastic', 0.2)
    sc.lathe([(0.001, 0.0), (0.13, 0.0), (0.14, 0.02), (0.14, 0.32), (0.11, 0.42), (0.085, 0.5), (0.085, 0.56), (0.095, 0.58), (0.001, 0.58)], milk, seg=40)
    torus_mesh(sc, (0, 0.575, 0), 0.092, 0.012, glass, seg=32, rseg=6)
    sc.lathe([(0.001, 0.6), (0.088, 0.6), (0.088, 0.575)], mat('#d6c9a8', 'plastic', 0.4), seg=32)   # 紙のふた
    sc.lathe([(0.0885, 0.578), (0.0885, 0.592)], mat('#4f7a9a', 'plastic', 0.3), seg=32)
    for y in (0.06, 0.3):   # ガラスの肉厚の線
        torus_mesh(sc, (0, y, 0), 0.141, 0.006, glass, seg=40, rseg=6)
    # 2本目（後ろ・少し小さい）
    sc.lathe([(0.001, 0.0), (0.11, 0.0), (0.115, 0.02), (0.115, 0.26), (0.09, 0.34), (0.07, 0.4), (0.07, 0.45), (0.078, 0.47), (0.001, 0.47)], milk, c=(-0.26, 0, -0.14), seg=36)
    sc.lathe([(0.001, 0.49), (0.072, 0.49), (0.072, 0.465)], mat('#d6c9a8', 'plastic', 0.4), c=(-0.26, 0, -0.14), seg=28)
    sc.lathe([(0.0725, 0.467), (0.0725, 0.478)], mat('#9a4a3e', 'plastic', 0.3), c=(-0.26, 0, -0.14), seg=28)
    return sc, dict(az=-25, el=16, fov=22)

def butter():
    """バター：銀紙を半分開いた四角いかたまりと、バターナイフ"""
    sc = Scene()
    sc.box((0, 0.11, 0), (0.6, 0.2, 0.3), mat('#f1dc8e', 'plastic', 0.35))
    sc.box((-0.12, 0.11, 0), (0.38, 0.215, 0.315), mat('#d9d6cc', 'metal', 0.35))   # 包み
    sc.quads([[(0.07, 0.005, 0.16), (0.07, 0.005, 0.36), (0.32, 0.005, 0.36), (0.32, 0.005, 0.16)][::-1]], mat('#d9d6cc', 'metal', 0.35))
    sc.box((0.25, 0.012, 0.42), (0.55, 0.012, 0.05), mat('#c9cdcf', 'metal', 0.25))   # ナイフ
    sc.box((0.6, 0.02, 0.42), (0.2, 0.03, 0.06), mat('#6f5a46'))
    sc.box((0.05, 0.005, 0.1), (1.3, 0.01, 0.9), mat('#e9e3d6', 'plastic', 0.4))   # 皿
    return sc, dict(az=-25, el=30, fov=22)

def mineral():
    """鉱塩：白い四角いブロックを金具のホルダーにのせ、牛がなめてくぼんだ跡"""
    sc = Scene(); salt = tex_bsdf(T.plain('salt', '#ece7dc', seed=321, amt=0.12))
    sc.box((0, 0.17, 0), (0.32, 0.26, 0.32), salt)
    blob_mesh(sc, (0.05, 0.3, 0.06), (0.1, 0.03, 0.08), mat('#d9d2c4'), seed='lick', rough=0.2, n=10)
    g = mat('#9aa0a3', 'metal', 0.3)
    sc.box((0, 0.05, 0), (0.38, 0.03, 0.38), g)
    for x in (-0.18, 0.18):
        sc.box((x, 0.1, 0), (0.02, 0.12, 0.38), g)
    sc.box((0, 0.3, -0.2), (0.38, 0.6, 0.03), tex_bsdf(T.planks('salt_wall', '#8a6e52', w_px=30, seed=322)))
    return sc, dict(az=-30, el=24, fov=22)

def autofeeder():
    """自動給餌機：天井のレールにつり下がる箱形の給餌車（ステンレス）、下の飼槽にえさを落とす"""
    sc = Scene(); st = mat('#c3c8ca', 'metal', 0.28)
    sc.box((0, 1.6, 0), (2.4, 0.06, 0.08), mat('#6f7476', 'metal', 0.3))   # レール
    for x in (-1.1, 1.1):
        sc.cyl((x, 1.63, 0), (x, 2.0, 0), 0.02, mat('#6f7476'), seg=6)
    sc.box((0, 1.52, 0), (0.24, 0.1, 0.1), mat('#3a3d3f'))
    sc.box((0, 1.15, 0), (0.7, 0.62, 0.6), st)   # 本体
    sc.box((0, 1.47, 0), (0.74, 0.04, 0.64), mat('#a9aeb0', 'metal', 0.3))
    sc.box((0.36, 1.25, 0), (0.01, 0.25, 0.3), mat('#2f3335'))   # 操作盤
    sc.box((0.362, 1.3, 0.08), (0.005, 0.04, 0.04), mat('#5fa35a', 'plastic', 0.2))
    sc.lathe([(0.25, 0.84), (0.12, 0.7), (0.1, 0.68)], st, c=(0, 0, 0), seg=4)   # ホッパーの口
    for k in range(18):   # 落ちるえさ
        r = rng(f'af{k}'); sc.cyl((r.uniform(-0.06, 0.06), 0.62 - k * 0.025, r.uniform(-0.06, 0.06)), (r.uniform(-0.06, 0.06), 0.6 - k * 0.025, r.uniform(-0.06, 0.06)), 0.012, mat('#c9ae64'), seg=5)
    # 飼槽（コンクリートの縁）とえさ
    sc.box((0, 0.12, 0.1), (2.4, 0.24, 0.6), tex_bsdf(T.concrete('af_bunk', seed=331)))
    blob_mesh(sc, (0, 0.24, 0.1), (1.0, 0.07, 0.22), tex_bsdf(_fiber_tex('af_feed', '#a39a55', 332, mix=('#c9ae64', 0.3))), seed='afeed', rough=0.15, n=20)
    sc.box((0, 0.6, -0.35), (2.4, 0.06, 0.06), mat('#a9aeb0', 'metal', 0.3))   # 連動スタンチョン
    for x in np.linspace(-1.1, 1.1, 7):
        sc.cyl((x, 0.24, -0.35), (x, 0.6, -0.35), 0.02, mat('#a9aeb0', 'metal', 0.3), seg=6)
    return sc, dict(az=-30, el=18, fov=22)

def efence():
    """電気牧柵：木の杭、がいしと白いポリテープ2段、黒い電牧器と黄色の注意板（文字なし）"""
    sc = Scene(); post = tex_bsdf(T.planks('ef_post', '#8a6e52', w_px=8, seed=341, gap=0.8))
    tape = mat('#f1efe6', 'plastic', 0.4)
    xs = [-1.8, -0.6, 0.6, 1.8]
    for x in xs:
        sc.cyl((x, 0, 0), (x, 1.15, 0), 0.06, post, seg=10)
        for y in (0.55, 0.95):
            sc.cyl((x, y, 0.06), (x, y, 0.1), 0.02, mat('#e3d37a', 'plastic', 0.3), seg=8)   # がいし
    for y in (0.55, 0.95):
        sc.box((0, y, 0.1), (3.7, 0.04, 0.006), tape)
    sc.box((-1.8, 0.75, 0.16), (0.3, 0.36, 0.14), mat('#2e3133', 'plastic', 0.3))   # 電牧器
    sc.box((-1.8, 0.82, 0.235), (0.12, 0.05, 0.005), mat('#c74a3a', 'plastic', 0.2))
    sc.cyl((-1.7, 0.93, 0.16), (-1.7, 0.95, 0.1), 0.006, mat('#c74a3a'), seg=6)
    sc.box((0.6, 0.75, 0.13), (0.34, 0.22, 0.008), mat('#e0bd3a', 'plastic', 0.3))   # 注意板
    sc.quads([[(0.52, 0.68, 0.135), (0.68, 0.68, 0.135), (0.6, 0.82, 0.135)][::-1] + [(0.52, 0.68, 0.135)]], mat('#2e3133'))
    sc.box((0, 0.02, 0.6), (4.4, 0.04, 2.4), tex_bsdf(T.grass('ef_grass', '#8ba567', seed=342, amp=0.3)))
    return sc, dict(az=-25, el=16, fov=22)

BUILD = {k: (None, None, g, f) for k, g, f in [
    ('hay', '飼料', hay), ('good-silage', '飼料', good_silage), ('tmr', '飼料', tmr), ('bad-silage', '飼料', bad_silage),
    ('cheese', '乳製品', cheese), ('milk-bottle', '乳製品', milk_bottle), ('butter', '乳製品', butter),
    ('mineral', '道具・小物', mineral), ('autofeeder', '設備', autofeeder), ('efence', '設備', efence)]}
