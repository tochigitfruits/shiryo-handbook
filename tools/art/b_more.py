"""設備：塔型サイロ ほか（建物・設備の2巡目以降）"""
import math, numpy as np
from r3d import Scene, mat, tex_bsdf, rng, sphere, blob_mesh, torus_mesh
import tex as T
from parts import gable_roof, columns, gutters, glass_mat

def tower():
    """塔型サイロ（コンクリートの縦長の円筒、頂部はドーム、側面に取り出しシュートとはしご）"""
    sc = Scene(); R, H = 3.0, 15.0
    stave = tex_bsdf(T.concrete('silo_stave', '#c2bcb0', seed=91, stain=0.3))
    sc.lathe([(R, 0), (R, H)], stave, seg=40)
    for y in np.arange(0.8, H, 0.9):   # 締め付けのフープ
        torus_mesh(sc, (0, y, 0), R + 0.02, 0.03, mat('#6e6a64', 'metal', 0.4), seg=40, rseg=6)
    dome = [(R + 0.1, H), (R * 0.95, H + 0.6), (R * 0.8, H + 1.3), (R * 0.55, H + 1.9), (R * 0.25, H + 2.25), (0.01, H + 2.35)]
    sc.lathe(dome, mat('#8e9597', 'metal', 0.35), seg=40)
    # 取り出しシュート（光の当たる側＝カメラの左手前）
    a = math.radians(150); cx, cz = (R + 0.45) * math.cos(a), (R + 0.45) * math.sin(a)
    sc.box((cx, H / 2 + 0.6, cz), (0.75, H + 1.2, 0.75), tex_bsdf(T.corrugated('chute', '#9da3a5', pitch_px=24, seed=92)), rot=-math.degrees(a))
    for y in np.arange(1.2, H, 0.6):   # はしごの段（シュートの脇）
        sc.cyl((cx - 0.2, y, cz + 0.42), (cx + 0.2, y, cz + 0.42), 0.02, mat('#5d5a55'), seg=6, caps=False)
    sc.box((cx, 0.6, cz), (1.6, 1.2, 1.6), tex_bsdf(T.corrugated('chute_room', '#d4cdbd', pitch_px=20, seed=93)), rot=-math.degrees(a))
    # 足元のコンクリートの台
    sc.lathe([(0.01, 0.12), (R + 0.8, 0.12), (R + 0.8, 0.0)], tex_bsdf(T.concrete('silo_base', '#aaa498', seed=94)), seg=40)
    return sc, dict(az=-35, el=18, fov=22)

BUILD = {'tower': (None, None, '建物', tower)}

def biogas():
    """バイオガスプラント：円筒のコンクリート発酵槽に緑の膜のガスドーム、配管、小さな機械室"""
    sc = Scene(); R, H = 5.5, 4.0
    conc = tex_bsdf(T.concrete('bg_tank', '#bdb7ab', seed=101, joints=8, stain=0.22))
    sc.lathe([(R, 0), (R, H), (R - 0.3, H), (R - 0.3, H - 0.1)], conc, seg=48)
    mem = mat('#7c9a76', 'plastic', 0.5)
    prof = [(R - 0.25, H)] + [(R * math.cos(t) * 0.95, H + R * 0.62 * math.sin(t)) for t in np.linspace(0.12, math.pi / 2, 9)]
    sc.lathe(prof, mem, seg=48)
    torus_mesh(sc, (0, H, 0), R - 0.15, 0.12, mat('#56615a', 'metal', 0.4), seg=48, rseg=8)
    # 2基目（貯留槽・小さめ）
    c2 = (9.5, 0, -3.5); R2 = 3.6
    sc.lathe([(R2, 0), (R2, 3.2), (R2 - 0.25, 3.2)], conc, c=c2, seg=40)
    prof2 = [(R2 - 0.2, 3.2)] + [(R2 * math.cos(t) * 0.94, 3.2 + R2 * 0.55 * math.sin(t)) for t in np.linspace(0.12, math.pi / 2, 8)]
    sc.lathe(prof2, mem, c=c2, seg=40)
    # 機械室（発電機）
    room = tex_bsdf(T.corrugated('bg_room', '#d2cbbb', pitch_px=20, seed=102))
    sc.box((-2.0, 1.4, 8.2), (5.0, 2.8, 3.2), room)
    sc.box((-2.0, 2.9, 8.2), (5.4, 0.2, 3.6), mat('#5e6a62'))
    sc.box((-3.2, 1.0, 9.85), (1.0, 2.0, 0.05), mat('#6f7a72'))
    for xv in (-0.6, 0.4):
        sc.box((xv, 1.9, 9.82), (0.7, 0.5, 0.05), mat('#3f4440'))
    sc.cyl((0.0, 2.8, 7.5), (0.0, 4.6, 7.5), 0.12, mat('#7d8280', 'metal', 0.3), seg=12)   # 排気筒
    # 配管（ガス・液）
    pipe = mat('#c9b25c', 'plastic', 0.4); pipe2 = mat('#8e9597', 'metal', 0.3)
    sc.cyl((-1.5, 0.6, 5.4), (-1.5, 0.6, 6.6), 0.12, pipe2, seg=10)
    sc.cyl((2.0, H + 0.2, 4.6), (2.0, 2.2, 6.6), 0.08, pipe, seg=10)
    sc.cyl((2.0, 2.2, 6.6), (0.5, 2.2, 6.6), 0.08, pipe, seg=10)
    sc.cyl((5.2, 1.2, -1.5), (6.4, 1.2, -2.4), 0.14, pipe2, seg=10)
    # フレアスタック（余ったガスを燃やす）
    sc.cyl((-5.0, 0, 5.5), (-5.0, 5.0, 5.5), 0.15, mat('#8e9597', 'metal', 0.3), seg=12)
    sc.cyl((-5.0, 5.0, 5.5), (-5.0, 5.6, 5.5), 0.3, mat('#5d6260', 'metal', 0.3), seg=12)
    
    return sc, dict(az=-38, el=24, fov=24)

BUILD['biogas'] = (None, None, '建物', biogas)

def solar():
    """太陽光発電：牛舎の屋根に並べたパネル（南向きの片側の屋根全面）"""
    from parts import gable_walls
    sc = Scene(); L, W, eave, rise = 18, 10, 3.0, 1.8
    x0, x1 = -L / 2, L / 2
    wall = tex_bsdf(T.dirt_wall('wall_white', '#d9d0bd', pitch_px=20, seed=21, h_frac=0.2))
    roof = tex_bsdf(T.corrugated('roof_silver', '#a9b0b3', pitch_px=16, wear=0.14, seed=22))
    gable_walls(sc, x0, x1, W, eave, rise, wall, wall, base=tex_bsdf(T.blocks('block', seed=23)), base_h=1.0)
    gable_roof(sc, x0, x1, W, eave, rise, roof, over=0.55, edge=mat('#8c9396'))
    from parts import window_row
    window_row(sc, x0 + 1.2, x1 - 1.0, W / 2, 1.45, 0.9, 1.6, 3.6, mat('#7c837f'), glass_mat())
    # パネル：手前（光の当たる側）の屋根面に 1.0×1.65m を並べる
    import tex as TT
    from r3d import save_tex, noise2
    S = 128; a = np.ones((S, S, 3)) * np.array([0.12, 0.17, 0.27])
    x = np.arange(S); a[:, (x % 32) < 1] = [0.55, 0.58, 0.62]; a[(x % 22) < 1, :] = [0.35, 0.40, 0.48]
    a = a * (0.95 + 0.1 * noise2(S, S, 3, 7)[..., None])
    pv = {'type': 'twosided', 'bsdf': {'type': 'roughplastic', 'diffuse_reflectance': {'type': 'bitmap', 'filename': save_tex('pv_cell', a), 'raw': True}, 'alpha': 0.06, 'int_ior': 1.5}}
    hw = W / 2; ang = math.atan2(rise, hw); ca, sa = math.cos(ang), math.sin(ang)
    for i in range(int((L - 1.2) // 1.05)):
        for j in range(3):
            xa = x0 + 0.7 + i * 1.05; t0 = 0.4 + j * 1.7; t1 = t0 + 1.62
            P = lambda t: (eave + rise - t * sa + 0.12, (t * ca))   # 棟から下へ t m
            (y0, z0), (y1, z1) = P(t1), P(t0)
            sc.quads([[(xa, y0, z0), (xa + 1.0, y0, z0), (xa + 1.0, y1, z1), (xa, y1, z1)]], pv, uvscale=1.0)
            sc.box((xa + 0.5, (y0 + y1) / 2 - 0.04, (z0 + z1) / 2), (1.02, 0.05, 1.66 * ca), mat('#9aa0a4', 'metal', 0.3))
    # パワーコンディショナの箱
    sc.box((x0 - 0.3, 1.4, 3.0), (0.2, 0.7, 0.9), mat('#c9ccc8'))
    return sc, dict(az=-30, el=28, fov=24)

def compost_plant():
    """堆肥化施設：長い屋根の下に、攪拌機の走る発酵槽（ロータリー式）。手前に製品の山とショベル"""
    sc = Scene(); L, W, eave, rise = 26, 13, 5.0, 1.8
    x0, x1 = -L / 2, L / 2
    roof = tex_bsdf(T.corrugated('roof_cp', '#7b8f86', pitch_px=16, wear=0.12, seed=111))
    wall = tex_bsdf(T.dirt_wall('wall_cp', '#d3ccbb', pitch_px=20, seed=112, h_frac=0.2))
    steel = mat('#7c837f')
    gable_roof(sc, x0, x1, W, eave, rise, roof, over=0.6, edge=mat('#5b6c64'), ridge_vent=(1.2, 0.45, mat('#4d5452')))
    # 奥の壁・妻壁は上だけ鋼板、手前は開放（柱）
    sc.quads([[(x1, 0, -W / 2), (x0, 0, -W / 2), (x0, eave, -W / 2), (x1, eave, -W / 2)]], wall, uvscale=0.5)
    for xx in (x0, x1):
        V = [(xx, 2.0, W / 2), (xx, 2.0, -W / 2), (xx, eave, -W / 2), (xx, eave + rise, 0), (xx, eave, W / 2)]
        sc.mesh(V, [(0, 1, 2), (0, 2, 4), (4, 2, 3)], wall, [(v[2] * 0.5, v[1] * 0.5) for v in V])
    columns(sc, x0, x1, W / 2, L / 4, eave, steel, s=0.25)
    conc = tex_bsdf(T.concrete('cp_wall', '#b8b2a6', seed=113, joints=6, stain=0.25))
    # 発酵槽：2本の長い槽（擁壁で区切る）
    for z in (-W / 2 + 0.3, -0.2, 4.2):
        sc.box((0, 0.8, z), (L - 0.4, 1.6, 0.3), conc)
    for zc_, col in ((-W / 2 + 3.2, '#5a442e'), (2.0, '#6a5136')):
        ct = tex_bsdf(T.soil('cp_mat' + col, col, seed=114))
        sc.box((0, 0.65, zc_), (L - 0.8, 1.3, 4.0), ct)
        for k in range(18):   # 表面の凸凹
            blob_mesh(sc, (x0 + 1 + k * 1.4, 1.3, zc_ + (k % 3 - 1) * 1.0), (0.8, 0.25, 0.9), ct, seed=f'cpl{col}{k}', rough=0.5, n=12)
    # 攪拌機（レールの上を走る門形の機械）
    yel = mat('#b5893a', 'plastic', 0.35)
    for zc_ in (-W / 2 + 3.2, 2.0):
        xm = -3.0 if zc_ < 0 else 5.0
        sc.box((xm, 2.1, zc_), (1.4, 0.6, 4.6), yel)
        for dz in (-2.2, 2.2):
            sc.box((xm, 1.4, zc_ + dz), (1.2, 1.4, 0.3), yel)
        sc.cyl((xm, 1.45, zc_ - 1.9), (xm, 1.45, zc_ + 1.9), 0.45, mat('#5d5f5c', 'metal', 0.4), seg=16)
        sc.box((xm, 2.5, zc_), (0.8, 0.3, 1.0), mat('#3c3f3d'))
    # 手前：できた堆肥の山とホイールローダ（形だけ）
    prod = tex_bsdf(T.soil('cp_prod', '#3f3023', seed=115))
    blob_mesh(sc, (x0 + 5, 0.0, W / 2 + 2.6), (3.0, 1.8, 2.2), prod, seed='cpp', rough=0.3, n=32)
    sc.box((0, 0.05, W / 2 + 3.0), (L + 2, 0.1, 6.5), tex_bsdf(T.concrete('cp_apron', '#aaa397', seed=116, stain=0.35)))
    body = mat('#a8893f', 'plastic', 0.35); tire = mat('#222222')
    lx, lz = x0 + 11.5, W / 2 + 3.4
    sc.box((lx, 1.1, lz), (2.6, 0.9, 1.6), body); sc.box((lx + 0.4, 2.0, lz), (1.1, 1.1, 1.3), mat('#3a403d', 'plastic', 0.2))
    for xw in (lx - 0.9, lx + 0.9):
        for zz in (lz - 0.85, lz + 0.85):
            sc.cyl((xw, 0.6, zz - 0.22), (xw, 0.6, zz + 0.22), 0.6, tire, seg=18)
    sc.box((lx - 2.3, 0.55, lz), (0.9, 0.8, 2.2), mat('#6e6f6a', 'metal', 0.4))
    return sc, dict(az=-35, el=27, fov=24)

BUILD['solar'] = (None, None, '建物', solar)
BUILD['compost-plant'] = (None, None, '建物', compost_plant)
