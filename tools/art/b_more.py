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
