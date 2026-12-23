"""交流の贈り物・品物：消火器、非常用発電機、給水タンク、防犯カメラ、発表会のリボン、精液ストローと液体窒素ボンベ、金のブラシ、応援の乾草セット、クマ撃退スプレー、お守り"""
import math, numpy as np
from r3d import Scene, mat, tex_bsdf, rng, blob_mesh, torus_mesh, save_tex, noise2
import tex as T
from b_awards import satin, gold, pleat_ring, tail, disk, emblem
from b_items import _roll

def extinguisher():
    sc = Scene(); red = mat('#b23a32', 'plastic', 0.25)
    sc.lathe([(0.001, 0.0), (0.09, 0.0), (0.1, 0.02), (0.1, 0.46), (0.085, 0.52), (0.04, 0.55), (0.03, 0.57)], red, seg=36)
    sc.lathe([(0.03, 0.57), (0.035, 0.62), (0.02, 0.64)], mat('#3a3d3f', 'metal', 0.3), seg=20)
    sc.box((0.0, 0.66, 0.0), (0.12, 0.025, 0.04), mat('#3a3d3f', 'metal', 0.3))   # レバー
    sc.box((0.06, 0.63, 0.0), (0.03, 0.06, 0.03), mat('#2e3133'))
    sc.cyl((0.0, 0.63, 0.04), (0.0, 0.62, 0.075), 0.022, mat('#c9cdcf', 'metal', 0.2), seg=16)   # 圧力計
    sc.box((0.0, 0.3, 0.101), (0.12, 0.16, 0.004), mat('#efe9da', 'plastic', 0.4))   # 白いラベル（文字なし）
    sc.box((0.0, 0.34, 0.104), (0.09, 0.015, 0.002), mat('#b23a32'))
    pts = [(-0.03, 0.6, 0.0), (-0.1, 0.55, 0.03), (-0.13, 0.4, 0.06), (-0.12, 0.25, 0.08)]   # ホース
    for a, b in zip(pts[:-1], pts[1:]): sc.cyl(a, b, 0.013, mat('#2b2b2b', 'plastic', 0.5), seg=8)
    sc.lathe([(0.013, 0.0), (0.02, -0.06)], mat('#2b2b2b'), c=(-0.12, 0.25, 0.08), seg=12)
    sc.box((0, 0.01, 0), (0.28, 0.02, 0.28), mat('#3d4143'))   # 台
    return sc, dict(az=-30, el=18, fov=22)

def generator():
    """非常用発電機：パイプフレームの中に箱形のエンジン、燃料タンク、操作盤"""
    sc = Scene(); frame = mat('#3a3d3f', 'metal', 0.35); body = mat('#c98a3a', 'plastic', 0.3)
    L, W, H = 0.7, 0.5, 0.5
    for x in (-L / 2, L / 2):
        for z in (-W / 2, W / 2):
            sc.cyl((x, 0.03, z), (x, H, z), 0.018, frame, seg=8)
    for y in (0.03, H):
        for z in (-W / 2, W / 2): sc.cyl((-L / 2, y, z), (L / 2, y, z), 0.018, frame, seg=8)
        for x in (-L / 2, L / 2): sc.cyl((x, y, -W / 2), (x, y, W / 2), 0.018, frame, seg=8)
    sc.box((0.05, 0.43, 0), (0.48, 0.12, 0.34), body)   # 燃料タンク
    sc.cyl((0.18, 0.49, 0.0), (0.18, 0.52, 0.0), 0.035, mat('#2e3133'), seg=12)
    sc.box((-0.05, 0.2, 0.0), (0.4, 0.3, 0.32), mat('#6f7476', 'metal', 0.35))   # エンジン
    sc.box((0.25, 0.22, 0.0), (0.12, 0.26, 0.3), body)
    sc.box((0.31, 0.24, 0.0), (0.005, 0.18, 0.22), mat('#2e3133'))   # 操作盤
    for z in (-0.06, 0.06):
        sc.cyl((0.315, 0.26, z), (0.33, 0.26, z), 0.02, mat('#e4e0d4'), seg=10)   # コンセント
    sc.cyl((-0.25, 0.3, 0.12), (-0.25, 0.3, 0.2), 0.05, mat('#5d6163', 'metal', 0.3), seg=14)   # マフラー
    return sc, dict(az=-35, el=22, fov=22)

def water_tank():
    """非常用の給水タンク：青い樹脂の角形タンク（ふた・蛇口・持ち手）"""
    sc = Scene(); blue = mat('#4f7ea3', 'plastic', 0.3)
    sc.box((0, 0.3, 0), (0.42, 0.6, 0.32), blue)
    for x in (-0.12, 0.12):
        sc.box((x, 0.3, 0.161), (0.04, 0.5, 0.01), mat('#46728f', 'plastic', 0.3))   # 補強の筋
    sc.cyl((0.0, 0.6, 0.0), (0.0, 0.66, 0.0), 0.06, mat('#e7e3d8', 'plastic', 0.3), seg=20)
    sc.box((0.0, 0.66, -0.1), (0.24, 0.04, 0.04), blue)
    sc.cyl((0.0, 0.08, 0.16), (0.0, 0.08, 0.22), 0.03, mat('#e7e3d8', 'plastic', 0.3), seg=12)
    sc.box((0.0, 0.11, 0.22), (0.02, 0.05, 0.02), mat('#d9a43a', 'plastic', 0.3))
    return sc, dict(az=-30, el=22, fov=22)

def camera():
    """防犯カメラ：壁の金具に付いた円筒形のカメラ、ひさし、レンズ、赤外線のLED"""
    sc = Scene(); white = mat('#e8e6df', 'plastic', 0.25)
    sc.box((0, 0.5, -0.2), (0.22, 0.32, 0.03), white)   # 壁の板
    sc.cyl((0, 0.5, -0.19), (0, 0.5, -0.05), 0.03, white, seg=12)
    sc.cyl((0, 0.5, -0.05), (0.0, 0.46, 0.08), 0.025, white, seg=12)
    sc.cyl((0.0, 0.46, 0.0), (0.0, 0.4, 0.36), 0.085, white, seg=32)   # 胴（斜め下向き）
    sc.box((0.0, 0.5, 0.2), (0.21, 0.02, 0.42), white)   # ひさし
    sc.cyl((0.0, 0.403, 0.358), (0.0, 0.402, 0.366), 0.07, mat('#222426', 'plastic', 0.1), seg=28)
    sc.cyl((0.0, 0.402, 0.365), (0.0, 0.401, 0.37), 0.035, {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [0.03, 0.05, 0.08]}, 'alpha': 0.03, 'int_ior': 1.6}}, seg=24)
    for k in range(8):
        a = 2 * math.pi * k / 8
        sc.cyl((0.052 * math.cos(a), 0.402 + 0.052 * math.sin(a), 0.366), (0.052 * math.cos(a), 0.402 + 0.052 * math.sin(a), 0.369), 0.006, mat('#5a2a2a', 'plastic', 0.2), seg=6)
    return sc, dict(az=-40, el=14, fov=22, shadow=0.0)

def ribbon_4h():
    """発表会のリボン：青と白のロゼット（中央に四つ葉の浮き彫り、文字なし）"""
    sc = Scene()
    for k, c in enumerate(('#3f6a9a', '#3f6a9a')):
        tail(sc, (k - 0.5) * 0.22, (k - 0.5) * 26, 1.4, 0.32, 0.02 + 0.005 * k, satin(c))
    pleat_ring(sc, 0.45, 0.9, 0.08, 32, 0.05, satin('#3f6a9a'))
    pleat_ring(sc, 0.32, 0.6, 0.16, 24, 0.035, satin('#eef0ea'))
    disk(sc, 0.36, 0.18, 0.07, gold('#cfd3d6', 0.14))
    disk(sc, 0.28, 0.25, 0.02, satin('#4f8a5a'))
    for k in range(4):   # 四つ葉
        a = math.pi / 2 * k + math.pi / 4
        blob_mesh(sc, (0.08 * math.cos(a), 0.275, 0.08 * math.sin(a)), (0.075, 0.015, 0.075), satin('#eef0ea'), seed=f'clv{k}', rough=0.05, n=12)
    return sc, dict(az=0, el=72, fov=22)

def ln2_straw():
    """精液ストローと液体窒素ボンベ：アルミの保存容器（くびれた首とふた）、横にストローを並べたケーン"""
    sc = Scene(); al = mat('#c3c7c9', 'metal', 0.25)
    sc.lathe([(0.001, 0.0), (0.22, 0.0), (0.25, 0.03), (0.26, 0.4), (0.22, 0.52), (0.07, 0.6), (0.06, 0.66), (0.075, 0.67)], al, seg=40)
    sc.lathe([(0.001, 0.72), (0.07, 0.72), (0.085, 0.68), (0.07, 0.66)], mat('#4f6b7a', 'plastic', 0.3), seg=28)   # ふた
    for s in (-1, 1):   # 取っ手
        sc.cyl((s * 0.2, 0.48, 0), (s * 0.24, 0.55, 0), 0.012, al, seg=8)
        sc.cyl((s * 0.24, 0.55, -0.06), (s * 0.24, 0.55, 0.06), 0.014, al, seg=8)
    sc.box((0, 0.25, 0.258), (0.18, 0.1, 0.004), mat('#4f6b7a', 'plastic', 0.4))   # 札（文字なし）
    # ストロー（色違い）をケーンに並べ、手前に置く
    cols = ['#c9a23e', '#b23f3a', '#4f73a3', '#6a9a5a', '#e7e3d8']
    for k, c in enumerate(cols):
        z = 0.38 + k * 0.022
        sc.cyl((-0.2, 0.012, z), (0.2, 0.012, z), 0.009, mat(c, 'plastic', 0.2), seg=10)
    sc.box((-0.24, 0.015, 0.425), (0.04, 0.03, 0.13), al)
    return sc, dict(az=-30, el=24, fov=22)

def golden_brush():
    """金のブラシ：金色の柄（木目のような溝）と白い毛"""
    sc = Scene(); g = gold('#cfa64e', 0.14)
    sc.box((0, 0.1, 0), (0.6, 0.07, 0.16), g)
    sc.lathe([(0.001, 0.0), (0.07, 0.0), (0.08, 0.035)], g, c=(0, 0.135, 0), seg=1) if False else None
    sc.box((0, 0.145, 0), (0.56, 0.02, 0.12), mat('#b88f3e', 'plastic', 0.3))
    r = rng('brush')
    for i in range(12):   # 毛の束
        for j in range(4):
            x = -0.25 + i * 0.046; z = -0.05 + j * 0.034
            sc.cyl((x, 0.065, z), (x + 0.005 * r.normal(), -0.0, z + 0.005 * r.normal()), 0.012, mat('#efe8d8', 'plastic', 0.6), seg=6)
    sc.box((0, 0.1, 0.081), (0.4, 0.03, 0.002), mat('#e9cf7c', 'plastic', 0.2))   # 帯の飾り
    for k in range(5):   # きらめき（小さな星）
        x = -0.3 + k * 0.15
    return sc, dict(az=-30, el=30, fov=22)

def hay_gift():
    """応援の良質乾草セット：角形ベールを3つ積み、赤いリボンをかけた姿"""
    sc = Scene()
    side = tex_bsdf(T.hay_side('hay_sq', '#a9ad66', seed=261, net=False)); end = tex_bsdf(T.bale_end('hay_sq_end', '#b3b06c', seed=262))
    L, W, H = 0.9, 0.46, 0.36
    for (x, y) in ((-0.48, 0), (0.48, 0), (0.0, H)):
        sc.box((x, y + H / 2, 0), (L, H, W), side, faces=['top', 'front', 'back', 'bottom'], uvscale=1.0)
        sc.box((x, y + H / 2, 0), (L, H, W), end, faces=['left', 'right'], uvscale=1.4)
    rib = satin('#b23f3a')
    sc.box((0, 0.37, 0.232), (0.1, 0.74, 0.01), rib)   # 縦のリボン
    sc.box((0, 0.725, 0.0), (0.1, 0.01, 0.47), rib)
    for s in (-1, 1):   # ちょう結び
        blob_mesh(sc, (s * 0.12, 0.76, 0.05), (0.12, 0.05, 0.08), rib, seed=f'bow{s}', rough=0.1, n=16)
    blob_mesh(sc, (0, 0.76, 0.05), (0.04, 0.04, 0.04), rib, seed='knot', rough=0.05, n=10)
    tail(sc, 0.0, -20, 0.3, 0.07, 0.74, rib) if False else None
    return sc, dict(az=-30, el=24, fov=22)

def bear_spray():
    """クマ対策の用品：オレンジの安全キャップ付きスプレー缶と、腰に下げるホルダー、熊鈴"""
    sc = Scene(); can = mat('#c6762f', 'plastic', 0.3)
    sc.lathe([(0.001, 0.0), (0.045, 0.0), (0.05, 0.01), (0.05, 0.25), (0.035, 0.28), (0.02, 0.29)], can, seg=32)
    sc.lathe([(0.02, 0.29), (0.025, 0.33), (0.001, 0.34)], mat('#2e3133', 'plastic', 0.3), seg=20)
    sc.box((0.0, 0.33, 0.03), (0.03, 0.02, 0.04), mat('#2e3133'))
    sc.box((0.0, 0.14, 0.051), (0.07, 0.08, 0.003), mat('#efe9da'))
    sc.box((0.0, 0.14, -0.06), (0.09, 0.2, 0.03), mat('#4a4f45', 'plastic', 0.6))   # ホルダー
    # 熊鈴（真ちゅうの鈴とひも）
    sc.lathe([(0.001, 0.0), (0.035, 0.005), (0.045, 0.03), (0.035, 0.065), (0.001, 0.075)], gold('#b79446', 0.2), c=(0.14, 0.0, 0.06), seg=24)
    sc.cyl((0.14, 0.075, 0.06), (0.14, 0.11, 0.06), 0.005, mat('#7a5b3c'), seg=6)
    return sc, dict(az=-28, el=22, fov=22)

def omamori():
    """家内安全のお守り：にしき織りの袋（模様のみ、文字なし）と紅白のひも"""
    sc = Scene()
    S = 256; y, x = np.mgrid[0:S, 0:S]
    pat = np.ones((S, S, 3)) * np.array([0.62, 0.15, 0.16])
    m = ((((x // 16) + (y // 16)) % 2) == 0)
    pat[m] = [0.70, 0.22, 0.20]
    ring = (np.abs(np.hypot((x % 64) - 32, (y % 64) - 32) - 18) < 2.2)
    pat[ring] = [0.86, 0.70, 0.36]
    p = save_tex('omamori_pat', pat)
    brocade = {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'bitmap', 'filename': p, 'raw': True}, 'alpha': 0.35, 'int_ior': 1.5}}
    # 袋：平たい箱の上を山形に
    V = [(-0.12, 0.0, 0.02), (0.12, 0.0, 0.02), (0.12, 0.3, 0.02), (0.0, 0.36, 0.02), (-0.12, 0.3, 0.02)]
    Vb = [(vx, vy, -0.02) for vx, vy, _ in V]
    sc._mesh(V, [(0, 1, 2), (0, 2, 4), (4, 2, 3)], [((v[0] + 0.12) / 0.24, v[1] / 0.36) for v in V], brocade)
    sc._mesh(Vb, [(0, 2, 1), (0, 4, 2), (4, 3, 2)], [((v[0] + 0.12) / 0.24, v[1] / 0.36) for v in Vb], brocade)
    for i in range(5):
        a, b = V[i], V[(i + 1) % 5]
        sc.quads([[a, b, Vb[(i + 1) % 5], Vb[i]]], brocade)
    # ひも（紅白）と結び
    for dx, c in ((-0.012, '#c84a3f'), (0.012, '#efe9dc')):
        sc.cyl((dx, 0.36, 0.0), (dx * 2, 0.5, 0.0), 0.008, mat(c, 'plastic', 0.4), seg=8)
    blob_mesh(sc, (0, 0.28, 0.025), (0.03, 0.025, 0.012), mat('#c84a3f', 'plastic', 0.4), seed='omk', rough=0.2, n=10)
    return sc, dict(az=-18, el=10, fov=22)

BUILD = {'it-extinguisher': (None, None, '贈り物・品物', extinguisher), 'it-generator': (None, None, '贈り物・品物', generator), 'it-water-tank': (None, None, '贈り物・品物', water_tank),
         'it-camera': (None, None, '贈り物・品物', camera), 'it-4h-ribbon': (None, None, '贈り物・品物', ribbon_4h), 'straw': (None, None, '贈り物・品物', ln2_straw),
         'item-golden-brush': (None, None, '贈り物・品物', golden_brush), 'item-hay-gift': (None, None, '贈り物・品物', hay_gift), 'it-bear-spray': (None, None, '贈り物・品物', bear_spray),
         'it-omamori': (None, None, '贈り物・品物', omamori)}
