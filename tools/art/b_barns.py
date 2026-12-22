"""牛舎（小・中・大）、フリーストール牛舎（中・大）"""
import sys, numpy as np
from r3d import Scene, mat, tex_bsdf, fit_square, auto_cam
import tex as T
from parts import gable_roof, gable_walls, window_row, end_window, columns, glass_mat, gutters

def tie_barn(size='m'):
    """繋ぎ飼い牛舎。s: 小（木造）、m: 中、l: 大"""
    sc = Scene()
    L, W, eave, rise = {'s': (11, 8, 2.7, 1.5), 'm': (16, 10.5, 3.0, 1.75), 'l': (21, 12.5, 3.2, 2.2)}[size]
    x0, x1 = -L / 2, L / 2
    if size == 's':
        wall = tex_bsdf(T.planks('wood_s', '#9a7650', seed=11))
        roof = tex_bsdf(T.corrugated('roof_brown', '#5e4c40', pitch_px=16, wear=0.18, rust=0.25, seed=3))
        base = tex_bsdf(T.concrete('conc_s', seed=12))
        gable_walls(sc, x0, x1, W, eave, rise, wall, wall, base=base, base_h=0.45)
        gable_roof(sc, x0, x1, W, eave, rise, roof, over=0.5, edge=mat('#4a3c33'), ridge_vent=None)
        gutters(sc, x0, x1, W, eave, rise, 0.5, mat('#6d655c'), downs=(0.0, 1.0))
        trim = mat('#e3dccd')
        window_row(sc, x0 + 1.4, x1 - 1.0, W / 2, 1.4, 0.8, 1.2, 2.6, trim, glass_mat())
        # 妻側の引き戸
        sc.box((x0 - 0.04, 1.1, 0.6), (0.06, 2.2, 2.6), tex_bsdf(T.planks('door_s', '#7d6245', w_px=32, seed=13)))
        sc.box((x0 - 0.08, 2.28, 0.6), (0.08, 0.1, 3.4), mat('#4a3c33'))
        end_window(sc, x0, -3.0, 1.5, 0.7, 0.9, trim, glass_mat())
    else:
        wall = tex_bsdf(T.dirt_wall('wall_white', '#d9d0bd', pitch_px=20, seed=21, h_frac=0.2))
        roof = tex_bsdf(T.corrugated('roof_green', '#50695a', pitch_px=16, wear=0.14, seed=22)) if size == 'm' else tex_bsdf(T.corrugated('roof_brown2', '#6a5444', pitch_px=16, wear=0.14, seed=22))
        base = tex_bsdf(T.blocks('block', seed=23))
        gable_walls(sc, x0, x1, W, eave, rise, wall, wall, base=base, base_h=1.0)
        gable_roof(sc, x0, x1, W, eave, rise, roof, over=0.55, edge=mat('#3f5246' if size == 'm' else '#52412f'), ridge_vent=(0.9, 0.35, mat('#3a3f3c')))
        gutters(sc, x0, x1, W, eave, rise, 0.55, mat('#9aa0a2'), downs=(0.0, 0.5, 1.0))
        # 屋根の明かり取り（半透明の波板）
        sky = mat('#dfe3dc', 'plastic', 0.2)
        import math
        hw = W / 2; ang = math.atan2(rise, hw)
        sky = mat('#a9b7ad' if size == 'm' else '#b6aa9c', 'plastic', 0.3)
        for i in range(int(L // 5)):
            xc = x0 + 2.5 + i * 5
            for sgn in (1, -1):
                y0_, y1_ = eave + 0.02, eave + rise * 0.9 + 0.02; z0_, z1_ = sgn * hw, sgn * hw * 0.1
                p = [(xc - 0.4, y0_, z0_), (xc + 0.4, y0_, z0_), (xc + 0.4, y1_, z1_), (xc - 0.4, y1_, z1_)]
                sc.quads([p], sky)
        trim = mat('#7c837f')
        if size == 'm':
            window_row(sc, x0 + 1.2, x1 - 1.0, W / 2, 1.45, 0.9, 1.6, 3.6, trim, glass_mat())
        # 妻側の大きな引き戸（トラクタが入る）
        sc.box((x0 - 0.05, 1.35, 0.0), (0.06, 2.7, 3.6), tex_bsdf(T.corrugated('door_g', '#59705f', pitch_px=20, wear=0.12, seed=24)))
        sc.box((x0 - 0.1, 2.78, 0.0), (0.08, 0.12, 4.6), mat('#5d6460'))
        sc.box((x0 - 1.4, 0.04, 0.0), (2.8, 0.08, 4.4), tex_bsdf(T.concrete('apron', seed=25)))
        end_window(sc, x0, -3.6, 1.6, 0.8, 1.2, trim, glass_mat())
        end_window(sc, x0, 3.6, 1.6, 0.8, 1.2, trim, glass_mat())
        if size == 'l':   # 大：長手の上半分は開口と巻き上げカーテン（換気のため）
            dark = mat('#2f312e')
            sc.box(((x0 + x1) / 2, 2.15, W / 2 + 0.02), (L - 0.4, 1.5, 0.03), dark)
            sc.box(((x0 + x1) / 2, 2.6, W / 2 + 0.07), (L - 0.4, 0.55, 0.05), tex_bsdf(T.plain('curt_l', '#d8d6cc', seed=41, amt=0.08)))
            columns(sc, x0 + 0.1, x1 - 0.1, W / 2 + 0.08, 4.0, eave, mat('#7c837f'), s=0.16)
    # 長手の出入口
    sc.box((x1 - 3.0, 1.1, W / 2 + 0.04), (1.6, 2.2, 0.05), mat('#6b5a48') if size == 's' else mat('#59705f'))
    span = {'s': 15, 'm': 32, 'l': 50}[size]
    return sc, span

def freestall(size='m'):
    """フリーストール牛舎。中：1スパン（間口22m）、大：2スパン連棟（間口34m）"""
    sc = Scene()
    L, W, eave, rise, bay, spans = {'m': (24, 22, 4.2, 3.3, 6.0, 1), 'l': (30, 34, 4.5, 2.6, 6.0, 2)}[size]
    x0, x1 = -L / 2, L / 2
    roof = tex_bsdf(T.corrugated('roof_silver2', '#a3aaad', pitch_px=16, wear=0.12, seed=31))
    steel = mat('#7c837f'); Ws = W / spans
    wall = tex_bsdf(T.corrugated('end_wall', '#ddd6c6', pitch_px=20, wear=0.08, seed=35))
    for k in range(spans):
        zc = -W / 2 + Ws * (k + 0.5)
        gable_roof(sc, x0, x1, Ws, eave, rise, roof, over=0.9 if spans == 1 else 0.4, edge=mat('#8c9396'), ridge_vent=(1.4, 0.5, mat('#4d5154')), zc=zc)
        for xx, sg in ((x0, -1), (x1, 1)):
            V = [(xx, eave, zc + Ws / 2), (xx, eave, zc - Ws / 2), (xx, eave + rise, zc)]
            sc.mesh(V, [(0, 1, 2)], wall, [(v[2] * 0.5, v[1] * 0.5) for v in V])
    for z in np.linspace(-W / 2, W / 2, spans + 1):
        columns(sc, x0, x1, z, bay, eave, steel, s=0.25)
    for xx in (x0, x1):
        sc.box((xx, eave - 0.2, 0), (0.2, 0.4, W), steel)
    # 床（コンクリート）と、牛床（敷料：おがくず色）の列、通路、飼槽
    sc.box(((x0 + x1) / 2, 0.08, 0), (L, 0.16, W), tex_bsdf(T.concrete('floor_fs', '#9f9a90', seed=32, stain=0.3)))
    bed = tex_bsdf(T.soil('bedding', '#cbb38a', seed=37))
    rows = [W / 2 - 1.3, -W / 2 + 1.3, 3.2, -3.2] if spans == 1 else [W / 2 - 1.3, -W / 2 + 1.3, 3.2, -3.2, 9.0, -9.0]
    for z in rows:
        sc.box(((x0 + x1) / 2, 0.22, z), (L - 0.6, 0.12, 2.2), bed)
        for i in range(int((L - 1) / 1.2)):
            sc.box((x0 + 0.9 + i * 1.2, 0.75, z), (0.06, 1.0, 1.8), mat('#9aa09c', 'metal', 0.4))
    for z in ([0.0] if spans == 1 else [0.0]):   # 給餌通路の両側の飼槽柵
        for dz in (-1.9, 1.9):
            sc.box(((x0 + x1) / 2, 1.2, z + dz), (L - 0.6, 0.08, 0.08), steel)
            sc.box(((x0 + x1) / 2, 0.3, z + dz), (L - 0.6, 0.45, 0.35), tex_bsdf(T.grass('tmr', '#9a8b55', seed=38, amp=0.5)))
    # 側面：腰壁と巻き上げカーテン（下ろした所と巻いた所）
    curtain = tex_bsdf(T.plain('curtain', '#d7dbd6', seed=33, amt=0.1))
    for z, sg in ((W / 2, 1), (-W / 2, -1)):
        sc.box(((x0 + x1) / 2, 0.55, z), (L, 1.1, 0.2), tex_bsdf(T.concrete('kabe', '#b5afa3', seed=34)))
        sc.box(((x0 + x1) / 2, eave - 0.45, z + sg * 0.14), (L, 0.9, 0.06), curtain)
        sc.cyl((x0, eave - 0.95, z + sg * 0.2), (x1, eave - 0.95, z + sg * 0.2), 0.12, curtain, seg=10)
    # 妻側の給餌通路の入口（トラクタが通る）
    sc.box((x0 - 2.2, 0.05, 0), (4.4, 0.1, 5.0), tex_bsdf(T.concrete('apron2', seed=36)))
    return sc, L + 4

def run(key, sc, span, az=-38, el=26, out=None):
    cam = auto_cam(sc, az, el)
    img = sc.render(cam, size=(960, 960), spp=int(sys.argv[2]) if len(sys.argv) > 2 else 96)
    im = fit_square(img, 512)
    im.save(out or f'/tmp/rw/{key}.png')
    return im

if __name__ == '__main__':
    which = sys.argv[1]
    if which in ('barn-s', 'barn-m', 'barn-l'):
        sc, span = tie_barn(which[-1]); run(which, sc, span)
    elif which == 'freestall':
        sc, span = freestall('m'); run(which, sc, span)
    elif which == 'freestall-xl':
        sc, span = freestall('l'); run(which, sc, span)
