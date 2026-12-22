"""建物の部品（切妻屋根の建物、窓、戸、柱、カーテン など）。長手方向を x、間口を z、高さを y とする。"""
import numpy as np
from r3d import mat, tex_bsdf


def gable_roof(sc, x0, x1, W, eave, rise, bsdf, over=0.45, thick=0.12, edge=None, zc=0.0, ridge_vent=None):
    """切妻屋根（厚みつき）。ridge_vent=(幅, 高さ, bsdf) で棟の換気口"""
    hw = W / 2 + over; ex = over * 0.6
    slope_drop = rise * over / (W / 2)
    yE = eave - slope_drop; yR = eave + rise
    a, b = x0 - ex, x1 + ex
    for s in (1, -1):   # 手前(+z)・奥(-z)
        p = [(a, yE, zc + s * hw), (b, yE, zc + s * hw), (b, yR, zc), (a, yR, zc)]
        if s < 0: p = [p[1], p[0], p[3], p[2]]
        sc.quads([p], bsdf, uvscale=0.25)
        # 裏側（軒の下）
        q = [(x, y - thick, z) for x, y, z in p]
        sc.quads([q[::-1]], edge or bsdf, uvscale=0.25)
        # 鼻先（軒の板）
        e = [(a, yE - thick, zc + s * hw), (b, yE - thick, zc + s * hw), (b, yE, zc + s * hw), (a, yE, zc + s * hw)]
        if s < 0: e = [e[1], e[0], e[3], e[2]]
        sc.quads([e], edge or bsdf)
    # 妻側の破風（厚み）
    for xx, s in ((a, -1), (b, 1)):
        for zs in (1, -1):
            p = [(xx, yE - thick, zc + zs * hw), (xx, yR - thick, zc), (xx, yR, zc), (xx, yE, zc + zs * hw)]
            if (s > 0) == (zs > 0): p = p[::-1]
            sc.quads([p], edge or bsdf)
    if ridge_vent:
        w, h, vb = ridge_vent
        sc.box(((x0 + x1) / 2, yR + h / 2, zc), (x1 - x0 - 1.0, h, w), vb)
        # 換気口の小屋根
        gable_mini = [(x0 + 0.3, yR + h, zc + w / 2 + 0.25), (x1 - 0.3, yR + h, zc + w / 2 + 0.25), (x1 - 0.3, yR + h + 0.25, zc), (x0 + 0.3, yR + h + 0.25, zc)]
        sc.quads([gable_mini], bsdf, uvscale=0.25)
        g2 = [(x1 - 0.3, yR + h, zc - w / 2 - 0.25), (x0 + 0.3, yR + h, zc - w / 2 - 0.25), (x0 + 0.3, yR + h + 0.25, zc), (x1 - 0.3, yR + h + 0.25, zc)]
        sc.quads([g2], bsdf, uvscale=0.25)
    return yR


def gable_walls(sc, x0, x1, W, eave, rise, side_bsdf, end_bsdf, zc=0.0, base=None, base_h=0.0):
    """壁（長手2面＋妻2面の五角形）。base は腰壁（ブロック等）"""
    hw = W / 2
    y0 = base_h
    if base is not None and base_h > 0:
        sc.box(((x0 + x1) / 2, base_h / 2, zc), (x1 - x0, base_h, W), base, uvscale=1.25)
    sc.quads([[(x0, y0, zc + hw), (x1, y0, zc + hw), (x1, eave, zc + hw), (x0, eave, zc + hw)]], side_bsdf, uvscale=0.5)
    sc.quads([[(x1, y0, zc - hw), (x0, y0, zc - hw), (x0, eave, zc - hw), (x1, eave, zc - hw)]], side_bsdf, uvscale=0.5)
    for xx, s in ((x0, -1), (x1, 1)):
        V = [(xx, y0, zc + hw), (xx, y0, zc - hw), (xx, eave, zc - hw), (xx, eave + rise, zc), (xx, eave, zc + hw)]
        if s < 0:
            F = [(0, 1, 2), (0, 2, 4), (4, 2, 3)]
        else:
            F = [(0, 2, 1), (0, 4, 2), (4, 3, 2)]
        UV = [(v[2] * 0.5, v[1] * 0.5) for v in V]
        sc.mesh(V, F, end_bsdf, UV)


def window_row(sc, x0, x1, z, y, h, w, step, frame, glass, face=1, depth=0.03):
    """長手の壁に窓を並べる（face=1 で +z 面）"""
    x = x0
    while x + w <= x1 + 1e-6:
        sc.box((x + w / 2, y + h / 2, z + face * depth), (w + 0.12, h + 0.12, 0.04), frame)
        sc.box((x + w / 2, y + h / 2, z + face * (depth + 0.025)), (w, h, 0.02), glass)
        sc.box((x + w / 2, y + h / 2, z + face * (depth + 0.04)), (0.05, h, 0.02), frame)
        x += step


def end_window(sc, x, z, y, h, w, frame, glass, face=-1):
    sc.box((x + face * 0.03, y + h / 2, z), (0.04, h + 0.12, w + 0.12), frame)
    sc.box((x + face * 0.055, y + h / 2, z), (0.02, h, w), glass)


def columns(sc, x0, x1, z, step, h, bsdf, s=0.18):
    n = int(round((x1 - x0) / step))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        sc.box((x, h / 2, z), (s, h, s), bsdf)


def glass_mat():
    return {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'rgb', 'value': [0.035, 0.05, 0.06]}, 'alpha': 0.08, 'int_ior': 1.5}}


def gutters(sc, x0, x1, W, eave, rise, over, bsdf, zc=0.0, downs=(0.0, 1.0)):
    """雨どいと縦どい（長手の両側）"""
    yE = eave - rise * over / (W / 2)
    for s in (1, -1):
        z = zc + s * (W / 2 + over + 0.06)
        sc.cyl((x0 - over * 0.6, yE - 0.12, z), (x1 + over * 0.6, yE - 0.12, z), 0.07, bsdf, seg=10)
        for t in downs:
            x = x0 + 0.3 + (x1 - x0 - 0.6) * t
            sc.cyl((x, 0.1, zc + s * (W / 2 + 0.06)), (x, yE - 0.12, zc + s * (W / 2 + 0.06)), 0.045, bsdf, seg=8)
            sc.cyl((x, yE - 0.12, zc + s * (W / 2 + 0.06)), (x, yE - 0.12, z), 0.045, bsdf, seg=8)
