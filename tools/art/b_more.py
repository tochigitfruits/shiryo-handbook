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

def hutch():
    """カーフハッチ：白い樹脂の個別の小屋（かまぼこ形）と、前の小さな囲い。2基並べる"""
    sc = Scene()
    shell = mat('#ece8de', 'plastic', 0.3)
    for k, xo in enumerate((0.0, 2.1)):
        # かまぼこ形の殻（長さ2.2m、幅1.2m、高さ1.3m）。後ろは閉じ、前に開口
        prof = []
        for t in np.linspace(0, math.pi, 14):
            prof.append((0.6 * math.cos(t), 0.08 + 1.2 * math.sin(t)))
        V = []; F = []
        zs = np.linspace(-1.1, 1.1, 2)
        for z in zs:
            for (x, y) in prof: V.append((xo + x, y, z))
        n = len(prof)
        for j in range(n - 1): F += [(j, j + 1, n + j + 1), (j, n + j + 1, n + j)]
        sc.mesh(V, F, shell, smooth_name=None) if False else sc._mesh(V, F, [(v[0], v[1]) for v in V], shell, smooth=True)
        # 背面
        Vb = [(xo, 0.08, -1.1)] + [(xo + x, y, -1.1) for x, y in prof]
        sc._mesh(Vb, [(0, i, i + 1) for i in range(1, n)], [(v[0], v[1]) for v in Vb], shell)
        # 前面の上半分（開口の上の縁）
        Vf = [(xo + x, y, 1.1) for x, y in prof if y > 0.95] + [(xo, 1.0, 1.1)]
        # 通気口
        sc.box((xo, 1.15, -0.4), (0.3, 0.06, 0.25), mat('#bcb7ab'))
        # 敷料（わら）
        sc.box((xo, 0.05, 0.4), (1.1, 0.06, 2.4), tex_bsdf(T.grass('straw', '#cbb27a', seed=121, amp=0.4)))
        # 前の囲い（亜鉛めっきのパイプ）
        g = mat('#b9bec0', 'metal', 0.3)
        for x in (xo - 0.6, xo + 0.6):
            sc.cyl((x, 0.05, 1.1), (x, 0.9, 1.1), 0.025, g, seg=8); sc.cyl((x, 0.05, 2.4), (x, 0.9, 2.4), 0.025, g, seg=8)
            for y in (0.4, 0.85): sc.cyl((x, y, 1.1), (x, y, 2.4), 0.02, g, seg=8)
        for y in (0.4, 0.85): sc.cyl((xo - 0.6, y, 2.4), (xo + 0.6, y, 2.4), 0.02, g, seg=8)
        # バケツ2つ（水・スターター）
        for dx, c in ((-0.3, '#6e8aa3'), (0.3, '#c8a55a')):
            sc.lathe([(0.001, 0.55), (0.14, 0.55), (0.16, 0.8), (0.155, 0.8)], mat(c, 'plastic', 0.3), c=(xo + dx, 0, 2.45), seg=18)
    return sc, dict(az=-35, el=24, fov=24)

def feedlot(size='s'):
    """肥育牛舎：開放型、切妻屋根を木の柱で支え、低い鉄の柵で房を仕切る。手前に飼槽"""
    sc = Scene()
    L, W, eave, rise, pens = {'s': (12, 8, 2.8, 1.3, 3), 'l': (20, 11, 3.2, 1.6, 4), '1': (4.5, 5, 2.4, 0.9, 1)}[size]
    x0, x1 = -L / 2, L / 2
    roof = tex_bsdf(T.corrugated('roof_fl', '#9aa1a3', pitch_px=16, wear=0.16, rust=0.12, seed=131))
    wood = tex_bsdf(T.planks('fl_post', '#8a6c4c', w_px=14, seed=132))
    gable_roof(sc, x0, x1, W, eave, rise, roof, over=0.5, edge=mat('#6d6a64'))
    for z in (W / 2 - 0.2, -W / 2 + 0.2):
        n = max(2, pens + 1)
        for i in range(n):
            x = x0 + (L * i / (n - 1))
            sc.box((x, eave / 2, z), (0.2, eave, 0.2), wood)
        sc.box((0, eave - 0.1, z), (L, 0.22, 0.2), wood)
    # 奥の腰板
    sc.box((0, 0.7, -W / 2 + 0.2), (L, 1.4, 0.08), tex_bsdf(T.planks('fl_back', '#9b7c58', w_px=20, seed=133)))
    # 床（敷料のおがくず）
    sc.box((0, 0.04, -0.6), (L, 0.08, W - 1.6), tex_bsdf(T.soil('fl_bed', '#c9b48e', seed=134)))
    sc.box((0, 0.05, W / 2 - 0.4), (L + 0.6, 0.1, 1.4), tex_bsdf(T.concrete('fl_alley', '#aaa497', seed=135)))
    g = mat('#9da3a5', 'metal', 0.35)
    for i in range(pens + 1):   # 房の仕切り
        x = x0 + L * i / pens
        for y in (0.5, 1.0): sc.cyl((x, y, -W / 2 + 0.3), (x, y, W / 2 - 1.2), 0.035, g, seg=8)
        sc.cyl((x, 0.0, W / 2 - 1.2), (x, 1.2, W / 2 - 1.2), 0.05, g, seg=8)
    # 筋かい（妻側の木の斜材）
    for xx in (x0, x1):
        sc.cyl((xx, eave - 1.0, W / 2 - 0.2), (xx, eave - 0.1, W / 2 - 1.2), 0.07, wood, seg=6)
        sc.cyl((xx, eave - 1.0, -W / 2 + 0.2), (xx, eave - 0.1, -W / 2 + 1.2), 0.07, wood, seg=6)
    # 飼槽（コンクリート）と前の柵
    sc.box((0, 0.35, W / 2 - 0.95), (L - 0.2, 0.7, 0.45), tex_bsdf(T.concrete('fl_trough', '#b8b2a6', seed=136)))
    sc.box((0, 0.66, W / 2 - 0.95), (L - 0.4, 0.05, 0.35), tex_bsdf(T.grass('fl_feed', '#b3a06a', seed=137, amp=0.5)))
    for y in (1.05,): sc.cyl((x0, y, W / 2 - 1.2), (x1, y, W / 2 - 1.2), 0.04, g, seg=8)
    for i in range(int(L / 0.7)):
        x = x0 + 0.35 + i * 0.7
        sc.cyl((x, 0.7, W / 2 - 1.2), (x, 1.05, W / 2 - 1.2), 0.02, g, seg=6)
    return sc, dict(az=-28, el=17, fov=24)

BUILD['hutch'] = (None, None, '建物', hutch)
BUILD['feedlot-s'] = (None, None, '建物', lambda: feedlot('s'))
BUILD['feedlot-l'] = (None, None, '建物', lambda: feedlot('l'))
BUILD['feedlot-1'] = (None, None, '建物', lambda: feedlot('1'))

def _house(sc, L, W, eave, rise, wall, roof, edge, over=0.45, base=None, zc=0.0, xc=0.0):
    from parts import gable_walls
    sc_x0, sc_x1 = xc - L / 2, xc + L / 2
    gable_walls(sc, sc_x0, sc_x1, W, eave, rise, wall, wall, base=base, base_h=0.3 if base else 0, zc=zc)
    gable_roof(sc, sc_x0, sc_x1, W, eave, rise, roof, over=over, edge=edge, zc=zc)
    return sc_x0, sc_x1

def dairy_plant():
    """加工所（六次化）：白い壁の衛生的な小さな工房。前室の入口、換気フード、外に小さな冷却タンクと出荷口"""
    sc = Scene(); L, W, eave, rise = 10, 7, 3.0, 1.2
    wall = tex_bsdf(T.dirt_wall('dp_wall', '#e4ded1', kind='flat', seed=141, h_frac=0.1))
    roof = tex_bsdf(T.corrugated('dp_roof', '#5d6f7a', pitch_px=16, wear=0.1, seed=142))
    x0, x1 = _house(sc, L, W, eave, rise, wall, roof, mat('#4b5a63'), base=tex_bsdf(T.concrete('dp_base', seed=143)))
    trim = mat('#6c7a80'); glass = glass_mat()
    # 前室（手前に張り出した小さな入口）
    sc.box((x0 + 2.2, 1.2, W / 2 + 0.9), (2.4, 2.4, 1.8), wall)
    sc.box((x0 + 2.2, 2.45, W / 2 + 0.95), (2.7, 0.12, 2.1), mat('#5d6f7a'))
    sc.box((x0 + 2.2, 1.05, W / 2 + 1.82), (1.0, 2.1, 0.04), mat('#9fb0b6', 'plastic', 0.2))
    for xw in (x0 + 5.2, x0 + 7.6):
        sc.box((xw, 1.7, W / 2 + 0.03), (1.4, 0.9, 0.04), trim); sc.box((xw, 1.7, W / 2 + 0.06), (1.25, 0.78, 0.02), glass)
    # 屋根の換気フード（ステンレス）
    st = mat('#c7ccce', 'metal', 0.25)
    sc.cyl((x0 + 6.5, eave + 0.6, -0.6), (x0 + 6.5, eave + rise + 1.0, -0.6), 0.25, st, seg=16)
    sc.cyl((x0 + 6.5, eave + rise + 1.0, -0.6), (x0 + 6.5, eave + rise + 1.25, -0.6), 0.42, st, seg=16)
    # 妻側：ステンレスの受乳タンクと配管
    sc.lathe([(0.001, 0.0), (0.7, 0.0), (0.7, 1.6), (0.5, 1.9), (0.001, 1.95)], st, c=(x0 - 1.2, 0, -1.4), seg=24)
    for yy in (0.3,):
        sc.cyl((x0 - 0.5, 0.5, -1.4), (x0, 0.5, -1.4), 0.05, st, seg=8)
    # 出荷口のひさしと台
    sc.box((x1 + 0.02, 1.2, 1.2), (0.04, 2.0, 2.2), mat('#7d8c93'))
    sc.box((x1 + 0.6, 2.4, 1.2), (1.2, 0.1, 2.8), mat('#5d6f7a'))
    sc.box((xc_ := 0, 0.04, W / 2 + 2.4), (L + 4, 0.08, 3.4), tex_bsdf(T.concrete('dp_apron', seed=144)))
    return sc, dict(az=-35, el=24, fov=24)

def farm_shop():
    """直売所：木造の小さな店。軒の深いひさし、ガラスの冷蔵ケース、外に野菜の台とのぼり（文字なし）"""
    sc = Scene(); L, W, eave, rise = 8, 6, 2.8, 1.4
    wall = tex_bsdf(T.planks('shop_wall', '#a8835a', w_px=20, seed=151))
    roof = tex_bsdf(T.corrugated('shop_roof', '#6b5444', pitch_px=16, wear=0.12, seed=152))
    x0, x1 = _house(sc, L, W, eave, rise, wall, roof, mat('#4f3e32'), over=0.5, base=tex_bsdf(T.concrete('shop_base', seed=153)))
    # 正面の大きなひさし（片流れ）
    sc.quads([[(x0 - 0.3, eave - 0.1, W / 2), (x1 + 0.3, eave - 0.1, W / 2), (x1 + 0.3, eave - 0.6, W / 2 + 2.2), (x0 - 0.3, eave - 0.6, W / 2 + 2.2)][::-1]], roof, uvscale=0.25)
    wood = tex_bsdf(T.planks('shop_post', '#7b5f43', w_px=12, seed=154))
    for x in (x0, 0, x1):
        sc.box((x, (eave - 0.6) / 2, W / 2 + 2.1), (0.15, eave - 0.6, 0.15), wood)
    # 正面：大きなガラス戸と冷蔵ケース
    sc.box((-1.0, 1.15, W / 2 + 0.03), (3.2, 2.1, 0.05), mat('#6e5845')); sc.box((-1.0, 1.15, W / 2 + 0.06), (3.0, 1.95, 0.02), glass_mat())
    sc.box((2.6, 0.9, W / 2 + 0.45), (1.6, 1.8, 0.8), mat('#e7e3da', 'plastic', 0.3))
    sc.box((2.6, 1.1, W / 2 + 0.86), (1.4, 1.2, 0.02), glass_mat())
    for i, c in enumerate(('#f3f0e8', '#f3f0e8', '#d9c38a', '#f3f0e8')):   # 牛乳びん・ヨーグルト
        sc.cyl((2.15 + i * 0.3, 0.75, W / 2 + 0.7), (2.15 + i * 0.3, 1.05, W / 2 + 0.7), 0.07, mat(c, 'plastic', 0.2), seg=10)
    # 野菜の台（木箱に色とりどり）
    sc.box((-2.6, 0.45, W / 2 + 1.4), (1.8, 0.9, 0.8), wood)
    for k, c in enumerate(('#b6463a', '#e0a33a', '#5f8a3e', '#7b4a7a', '#d8cf9b')):
        blob_mesh(sc, (-3.3 + k * 0.35, 0.97, W / 2 + 1.4), (0.16, 0.1, 0.3), mat(c, 'plastic', 0.4), seed=f'veg{k}', rough=0.2, n=10)
    # のぼり（文字なし）
    for xx, c in ((x0 - 0.8, '#b44b3b'), (x1 + 0.8, '#3e6e8c')):
        sc.cyl((xx, 0, W / 2 + 2.6), (xx, 3.2, W / 2 + 2.6), 0.03, mat('#cfcfcf'), seg=6)
        sc.box((xx + 0.3, 2.2, W / 2 + 2.6), (0.55, 1.8, 0.02), mat(c, 'plastic', 0.6))
    sc.box((0, 0.03, W / 2 + 3.0), (L + 5, 0.06, 4.0), tex_bsdf(T.gravel('shop_yard', '#c6bca6', seed=155)))
    return sc, dict(az=-28, el=22, fov=24)

def cafe():
    """牧場カフェ：板張りの平屋、大きな窓、木のテラスに丸テーブルとパラソル"""
    sc = Scene(); L, W, eave, rise = 11, 7, 3.0, 1.6
    wall = tex_bsdf(T.planks('cafe_wall', '#d8cdb8', w_px=18, seed=161))
    roof = tex_bsdf(T.corrugated('cafe_roof', '#4c5f55', pitch_px=16, wear=0.1, seed=162))
    x0, x1 = _house(sc, L, W, eave, rise, wall, roof, mat('#3e4f46'), over=0.6, base=tex_bsdf(T.concrete('cafe_base', seed=163)))
    trim = mat('#6a5644')
    for xw in (x0 + 1.6, x0 + 4.0, x0 + 6.4):
        sc.box((xw, 1.5, W / 2 + 0.03), (1.9, 1.9, 0.05), trim); sc.box((xw, 1.5, W / 2 + 0.06), (1.75, 1.75, 0.02), glass_mat())
    sc.box((x1 - 1.6, 1.1, W / 2 + 0.03), (1.0, 2.2, 0.05), mat('#7a5c44'))
    # テラス（木の床）と柵
    deck = tex_bsdf(T.planks('deck', '#9c7a56', w_px=16, seed=164, vertical=False))
    sc.box((0, 0.2, W / 2 + 2.0), (L, 0.4, 4.0), deck)
    for x in np.linspace(x0, x1, 9):
        sc.box((x, 0.75, W / 2 + 3.95), (0.08, 0.7, 0.08), trim)
    sc.box((0, 1.1, W / 2 + 3.95), (L, 0.06, 0.08), trim)
    # 丸テーブル・椅子・パラソル
    for k, xt in enumerate((-3.2, 0.2, 3.4)):
        zt = W / 2 + 2.2
        sc.cyl((xt, 0.4, zt), (xt, 1.1, zt), 0.04, mat('#3f3a35'), seg=8)
        sc.cyl((xt, 1.1, zt), (xt, 1.14, zt), 0.45, mat('#efe9dd', 'plastic', 0.3), seg=20)
        for a in (0, math.pi):
            cx, cz = xt + 0.75 * math.cos(a), zt + 0.75 * math.sin(a)
            sc.box((cx, 0.85, cz), (0.4, 0.06, 0.4), mat('#5f4a39'))
            sc.box((cx, 0.62, cz), (0.06, 0.45, 0.06), mat('#3f3a35'))
        sc.cyl((xt, 1.14, zt), (xt, 2.7, zt), 0.03, mat('#e9e4d8'), seg=6)
        col = ('#c9b78f', '#8fa38a', '#c9b78f')[k]
        sc.lathe([(0.001, 2.95), (0.6, 2.75), (1.2, 2.45), (1.22, 2.42)], mat(col, 'plastic', 0.6), c=(xt, 0, zt), seg=8)
    # 植え込み
    for k in range(4):
        blob_mesh(sc, (x0 - 0.6, 0.35, -2.5 + k * 1.5), (0.5, 0.45, 0.6), mat('#5a7544'), seed=f'cb{k}', rough=0.35, n=14)
    return sc, dict(az=-30, el=22, fov=24)

BUILD['dairy-plant'] = (None, None, '建物', dairy_plant)
BUILD['shop'] = (None, None, '建物', farm_shop)
BUILD['cafe'] = (None, None, '建物', cafe)
