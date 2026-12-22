"""牧場の外の物：木、ゲート、機械庫、堆肥舎、バンカーサイロ"""
import sys, math, numpy as np
from r3d import Scene, mat, tex_bsdf, fit_square, auto_cam, torus_mesh, blob_mesh, rng, sphere
import tex as T
from parts import gable_roof, gable_walls, columns, gutters, glass_mat

def tree():
    sc = Scene(); r = rng('tree')
    bark = tex_bsdf(T.planks('bark', '#5e4a38', w_px=10, seed=51, gap=0.8))
    sc.cyl((0, 0, 0), (0, 3.0, 0), 0.26, bark, seg=14)
    for a in (0, 2.1, 4.2):   # 枝
        sc.cyl((0, 2.0, 0), (1.1 * math.cos(a), 3.4, 1.1 * math.sin(a)), 0.12, bark, seg=8)
    leaf_cols = ['#3f5631', '#4c6638', '#5a7741', '#6a874b', '#7d9a59']
    mats = [tex_bsdf(T.grass(f'leafs{j}', c, seed=80 + j, amp=0.4)) for j, c in enumerate(leaf_cols)]
    # 葉のかたまり：枝先ごとの房（ローブ）を作り、それぞれに小さな球を集める
    lobes = [(0, 5.0, 0, 1.3)] + [(1.5 * math.cos(t), 4.0 + 0.9 * r.random(), 1.5 * math.sin(t), 1.0 + 0.3 * r.random()) for t in np.linspace(0, 2 * math.pi, 8, endpoint=False) + r.random() * 0.5]
    for lx, ly, lz, lr in lobes:
        for i in range(70):
            while True:
                p = r.uniform(-1, 1, 3)
                if (p ** 2).sum() <= 1: break
            c = (lx + p[0] * lr, ly + p[1] * lr * 0.8, lz + p[2] * lr)
            # 上・外・光の側（左上）ほど明るく
            light = 0.35 * (c[1] - 3.2) / 2.8 + 0.35 * math.hypot(c[0], c[2]) / 2.6 + 0.25 * (-c[0] * 0.8 + c[2] * 0.3) / 2.5 + 0.25 * r.random()
            k = int(np.clip(light * 5, 0, 4))
            sphere(sc, c, 0.22 + r.random() * 0.22, mats[k])
    return sc, dict(az=-30, el=14, fov=22)

def gate():
    sc = Scene(); galv = mat('#b7bdbf', 'metal', 0.3); post = tex_bsdf(T.planks('post', '#7b6247', w_px=12, seed=52))
    W = 4.2
    for x in (-0.25, W + 0.25):
        sc.box((x, 0.75, 0), (0.18, 1.5, 0.18), post)
        sc.box((x, 1.52, 0), (0.22, 0.04, 0.22), mat('#5e4a38'))
    # 5本の横パイプと縦材、斜材
    for y in (0.25, 0.5, 0.75, 1.0, 1.2):
        sc.cyl((0, y, 0), (W, y, 0), 0.025, galv, seg=10)
    for x in (0, W / 2, W):
        sc.cyl((x, 0.2, 0), (x, 1.25, 0), 0.03, galv, seg=10)
    sc.cyl((0.05, 0.25, 0), (W / 2, 1.2, 0), 0.02, galv, seg=8)
    sc.cyl((W / 2, 1.2, 0), (W - 0.05, 0.25, 0), 0.02, galv, seg=8)
    # ちょうつがいと掛け金
    for y in (0.35, 1.1):
        sc.cyl((-0.15, y, 0), (0.02, y, 0), 0.035, mat('#4b4d4c'), seg=8)
    sc.box((W + 0.1, 0.8, 0), (0.12, 0.08, 0.08), mat('#4b4d4c'))
    # 足元の土と草
    sc.box((W / 2, 0.01, 0.2), (W + 1.2, 0.02, 1.0), tex_bsdf(T.gravel('gate_g', '#b8ad95', seed=53)))
    return sc, dict(az=-12, el=14, fov=22)

def machine_shed():
    sc = Scene()
    L, W, eave, rise = 15, 9, 4.6, 1.0
    x0, x1 = -L / 2, L / 2
    roof = tex_bsdf(T.corrugated('roof_shed', '#55685a', pitch_px=16, wear=0.16, rust=0.12, seed=54))
    wall = tex_bsdf(T.dirt_wall('wall_shed', '#c9c2b2', pitch_px=20, seed=55, h_frac=0.15))
    steel = mat('#6f7670')
    # 背面と妻側は壁、正面（+z）は開口
    sc.quads([[(x1, 0, -W / 2), (x0, 0, -W / 2), (x0, eave, -W / 2), (x1, eave, -W / 2)]], wall, uvscale=0.5)
    for xx, s in ((x0, -1), (x1, 1)):
        V = [(xx, 0, W / 2), (xx, 0, -W / 2), (xx, eave, -W / 2), (xx, eave + rise, 0), (xx, eave, W / 2)]
        F = [(0, 1, 2), (0, 2, 4), (4, 2, 3)]
        sc.mesh(V, F, wall, [(v[2] * 0.5, v[1] * 0.5) for v in V])
    gable_roof(sc, x0, x1, W, eave, rise, roof, over=0.5, edge=mat('#45574a'))
    columns(sc, x0, x1, W / 2, L / 3, eave, steel, s=0.22)
    sc.box(((x0 + x1) / 2, eave - 0.15, W / 2), (L, 0.3, 0.22), steel)
    sc.box(((x0 + x1) / 2, 0.06, 0), (L, 0.12, W), tex_bsdf(T.concrete('shed_floor', '#a8a296', seed=56)))
    sc.box(((x0 + x1) / 2, 0.05, W / 2 + 2), (L, 0.1, 4), tex_bsdf(T.concrete('shed_apron', '#b3ada1', seed=57)))
    # 中の機械（形だけ、メーカーが分からないように）：トラクタとロールベーラ
    body = mat('#6e8064', 'plastic', 0.3); tire = mat('#232323'); 
    tx, tz = x0 + 3.2, 0.6
    sc.box((tx + 0.3, 1.05, tz), (2.2, 0.75, 0.9), body)
    sc.box((tx - 0.5, 1.9, tz), (1.1, 1.0, 1.1), mat('#3c4440', 'plastic', 0.2))
    for xw, rw, ww in ((tx - 0.6, 0.75, 0.45), (tx + 1.0, 0.45, 0.3)):
        for zz in (tz - 0.75, tz + 0.75):
            sc.cyl((xw, rw, zz - ww / 2), (xw, rw, zz + ww / 2), rw, tire, seg=18)
    sc.box((x0 + 8.0, 1.0, 0.4), (1.8, 1.5, 1.8), mat('#9a6a3e', 'plastic', 0.4))
    sc.cyl((x0 + 11.5, 0.75, -1.4), (x0 + 11.5, 0.75, 0.0), 0.75, tex_bsdf(T.grass('bale_tex', '#c5b07a', seed=58)), seg=24)
    sc.cyl((x0 + 13.0, 0.75, -1.4), (x0 + 13.0, 0.75, 0.0), 0.75, tex_bsdf(T.grass('bale_tex', '#c5b07a', seed=58)), seg=24)
    return sc, dict(az=-42, el=24, fov=24)

def compost_shed():
    sc = Scene()
    L, W, eave, rise = 16, 9, 4.2, 1.4
    x0, x1 = -L / 2, L / 2
    roof = tex_bsdf(T.corrugated('roof_cs', '#a9b0b3', pitch_px=16, wear=0.18, rust=0.1, seed=61))
    conc = tex_bsdf(T.concrete('cs_wall', '#b9b3a7', seed=62, joints=4, stain=0.25))
    steel = mat('#7c837f')
    hw = 1.8   # 擁壁の高さ
    sc.box(((x0 + x1) / 2, hw / 2, -W / 2 + 0.15), (L, hw, 0.3), conc)
    for i in range(4):   # 仕切り壁（3区画）
        x = x0 + i * L / 3
        sc.box((x, hw / 2, 0), (0.3, hw, W), conc)
    gable_roof(sc, x0, x1, W, eave, rise, roof, over=0.6, edge=mat('#8c9396'))
    columns(sc, x0, x1, W / 2, L / 3, eave, steel, s=0.22)
    columns(sc, x0, x1, -W / 2, L / 3, eave, steel, s=0.22)
    # 妻の上部は壁
    wall = tex_bsdf(T.corrugated('cs_end', '#c9c2b2', pitch_px=20, wear=0.12, seed=63))
    for xx in (x0, x1):
        V = [(xx, eave, W / 2), (xx, eave, -W / 2), (xx, eave + rise, 0)]
        sc.mesh(V, [(0, 1, 2)], wall, [(v[2] * 0.5, v[1] * 0.5) for v in V])
    sc.box(((x0 + x1) / 2, 0.05, 0), (L, 0.1, W), tex_bsdf(T.concrete('cs_floor', '#9d9688', seed=64, stain=0.35)))
    sc.box(((x0 + x1) / 2, 0.04, W / 2 + 2.2), (L + 1, 0.08, 4.4), tex_bsdf(T.concrete('cs_apron', '#aaa397', seed=65, stain=0.3)))
    # 3つの区画に、熟度の違う堆肥の山（左ほど新しい）
    cols = ['#6b5236', '#57412b', '#3f3022']
    for i in range(3):
        xc = x0 + L / 6 + i * L / 3
        ct = tex_bsdf(T.soil(f'comp{i}', cols[i], seed=66 + i))
        blob_mesh(sc, (xc, 0.0, -0.8), (L / 6 - 0.5, 1.6 - i * 0.25, W / 2 - 0.9), ct, seed=f'cp{i}', rough=0.3, n=40)
        rr = rng(f'lump{i}')
        for k in range(26):   # 表面のごろごろした塊
            a = rr.uniform(-1, 1); b = rr.uniform(-1, 1)
            hx = (L / 6 - 0.8) * a; hz = (W / 2 - 1.2) * b
            hy = (1.6 - i * 0.25) * max(0.05, 1 - a * a - b * b) ** 0.5
            blob_mesh(sc, (xc + hx, hy - 0.05, -0.8 + hz), (0.45, 0.25, 0.45), ct, seed=f'lp{i}{k}', rough=0.5, n=12)
    # 湯気（切り返し直後の山）
    for k in range(3):
        blob_mesh(sc, (x0 + L / 6 + 0.3 * k, 1.9 + 0.5 * k, -0.4), (0.35, 0.25, 0.35), {'type': 'twosided', 'bsdf': {'type': 'diffuse', 'reflectance': {'type': 'rgb', 'value': [0.85, 0.85, 0.85]}}}, seed=f'st{k}', rough=0.3)
    return sc, dict(az=-40, el=26, fov=24)

def bunker():
    sc = Scene()
    L, W, H = 24, 8, 2.6
    conc = tex_bsdf(T.concrete('bk_wall', '#bcb6aa', seed=71, joints=6, stain=0.2))
    for z in (W / 2 + 0.15, -W / 2 - 0.15):
        sc.box((0, H / 2, z), (L, H, 0.3), conc)
    sc.box((L / 2 + 0.15, H / 2, 0), (0.3, H, W + 0.6), conc)   # 奥の壁（取り出し面の反対側）
    sc.box((-2.5, 0.04, 0), (L + 5, 0.08, W + 0.6), tex_bsdf(T.concrete('bk_floor', '#a59f93', seed=72, stain=0.3)))
    # 詰めたサイレージ（上はかまぼこ形）を黒いシートで覆う
    sheet = mat('#34363a', 'plastic', 0.25)
    V = []; F = []; n = 12; m = 2
    xs = [-L / 2 + 2.0, L / 2]
    prof = [(z, H + 0.15 + 0.6 * (1 - (2 * z / W) ** 2)) for z in np.linspace(-W / 2, W / 2, n)]
    for xi, x in enumerate(xs):
        for z, y in prof: V.append((x, y, z))
    for j in range(n - 1): F += [(j, j + 1, n + j + 1), (j, n + j + 1, n + j)]
    sc.mesh(V, F, sheet, [(v[0] * 0.3, v[2] * 0.3) for v in V])
    # 取り出し面（シートをめくった端から、サイレージの切り口が見える）
    face = tex_bsdf(T.soil('silage_face', '#a7974f', seed=73, furrow=0))
    xf = -L / 2 + 2.0
    Vf = [(xf, 0.08, -W / 2), (xf, 0.08, W / 2)] + [(xf, y, z) for z, y in prof[::-1]]
    Ff = [(0, 1, 2)] + [(0, k, k + 1) for k in range(2, len(Vf) - 1)]
    sc.mesh(Vf, Ff, face, [(v[2] * 0.4, v[1] * 0.4) for v in Vf])
    sc.box((xf + 0.3, H + 0.35, 0), (0.6, 0.12, W), mat('#2c2e31', 'plastic', 0.25))   # めくったシートの端
    # 重しの古タイヤを並べる
    tire = mat('#1f1f20', 'plastic', 0.5)
    for i in range(9):
        for j, z in enumerate(np.linspace(-W / 2 + 1.0, W / 2 - 1.0, 4)):
            x = -L / 2 + 3.2 + i * 2.3
            y = H + 0.15 + 0.6 * (1 - (2 * z / W) ** 2) + 0.12
            torus_mesh(sc, (x, y, z), 0.32, 0.12, tire, seg=16, rseg=8)
    return sc, dict(az=-50, el=28, fov=24)

BUILD = {'tree': tree, 'gate': gate, 'machine-shed': machine_shed, 'compost-shed': compost_shed, 'bunker': bunker}

if __name__ == '__main__':
    k = sys.argv[1]; spp = int(sys.argv[2]) if len(sys.argv) > 2 else 96
    sc, cam = BUILD[k]()
    img = sc.render(auto_cam(sc, **cam), size=(960, 960), spp=spp)
    fit_square(img, 512).save(f'/tmp/rw/{k}.png')
