"""牛マスの絵を立体で組み立てて描く小さな道具（Mitsuba 3 のパストレーサを使う）。
pip install mitsuba で入る。光は左上から（STYLE.md）。
  sc = Scene(); sc.box((0,1,0),(4,2,10), mat('wall')); ...; img = sc.render(...)
img は 0〜1 の RGBA（numpy）。地面の影も透明の上に載る（影だけを取り出す）。"""
import math, os, hashlib
import numpy as np
import mitsuba as mi

mi.set_variant('llvm_ad_rgb')
TMP = '/tmp/ushimasu_art'
os.makedirs(TMP, exist_ok=True)


def hexrgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x ** 2.2 for x in c]   # sRGB → 線形


def rng(seed):
    return np.random.default_rng(int(hashlib.md5(str(seed).encode()).hexdigest()[:8], 16))


def noise2(h, w, scale, seed, octaves=4):
    """なめらかなむら（値ノイズを重ねたもの）0〜1"""
    r = rng(seed); out = np.zeros((h, w)); amp = 1; tot = 0
    for o in range(octaves):
        s = max(2, int(scale * 2 ** o))
        g = r.random((s + 1, s + 1))
        ys = np.linspace(0, s, h, endpoint=False); xs = np.linspace(0, s, w, endpoint=False)
        y0 = ys.astype(int); x0 = xs.astype(int); fy = (ys - y0)[:, None]; fx = (xs - x0)[None, :]
        fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
        a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
        out += amp * (a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy)
        tot += amp; amp *= 0.5
    return out / tot


def save_tex(name, arr):
    """arr: 0〜1 の sRGB（h,w,3）。線形に直して保存し、パスを返す"""
    p = os.path.join(TMP, name + '.exr')
    lin = np.clip(arr, 0, 1) ** 2.2
    mi.Bitmap(lin.astype(np.float32)).write(p)
    return p


def two(b):
    return {'type': 'twosided', 'bsdf': b}


def tex_bsdf(path, rough=None):
    t = {'type': 'bitmap', 'filename': path, 'raw': True, 'filter_type': 'bilinear'}
    if rough:
        return two({'type': 'roughplastic', 'diffuse_reflectance': t, 'alpha': rough, 'int_ior': 1.4})
    return two({'type': 'diffuse', 'reflectance': t})


def mat(hexc, kind='diffuse', rough=0.35):
    c = {'type': 'rgb', 'value': hexrgb(hexc)}
    if kind == 'metal':
        return two({'type': 'roughplastic', 'diffuse_reflectance': c, 'alpha': rough, 'int_ior': 1.6})
    if kind == 'plastic':
        return two({'type': 'roughplastic', 'diffuse_reflectance': c, 'alpha': rough, 'int_ior': 1.45})
    return two({'type': 'diffuse', 'reflectance': c})


class Scene:
    def __init__(self):
        self.objs = {}; self.n = 0; self.lo = np.full(3, 1e9); self.hi = np.full(3, -1e9)

    def _mesh(self, V, F, UV, bsdf, name=None, smooth=False):
        """V: (n,3) F: 三角形 (m,3) UV: (n,2) をOBJで書いて登録"""
        self.n += 1; name = name or f'm{self.n}'
        Va = np.asarray(V, float); self.lo = np.minimum(self.lo, Va.min(0)); self.hi = np.maximum(self.hi, Va.max(0))
        p = os.path.join(TMP, f'{name}_{os.getpid()}_{self.n}.obj')
        with open(p, 'w') as f:
            for v in V: f.write('v %.5f %.5f %.5f\n' % tuple(v))
            for t in UV: f.write('vt %.5f %.5f\n' % tuple(t))
            for a, b, c in F: f.write(f'f {a+1}/{a+1} {b+1}/{b+1} {c+1}/{c+1}\n')
        self.objs[name] = {'type': 'obj', 'filename': p, 'face_normals': not smooth, 'bsdf': bsdf}
        return name

    def quads(self, quads, bsdf, uvscale=1.0, name=None):
        """四角形の並び（各4点、反時計回り）。UV は辺の長さ（m）に合わせる"""
        V = []; F = []; UV = []
        for q in quads:
            q = np.array(q, float); i = len(V)
            u = np.linalg.norm(q[1] - q[0]) * uvscale; v = np.linalg.norm(q[3] - q[0]) * uvscale
            V += list(q); UV += [(0, 0), (u, 0), (u, v), (0, v)]
            F += [(i, i + 1, i + 2), (i, i + 2, i + 3)]
        return self._mesh(V, F, UV, bsdf, name)

    def box(self, c, s, bsdf, rot=0, uvscale=0.3, faces='all', name=None):
        """中心 c、大きさ s（幅x, 高さy, 奥行z）、y軸回りの回転 rot（度）"""
        cx, cy, cz = c; sx, sy, sz = [x / 2 for x in s]
        P = lambda x, y, z: self._rot((x, y, z), rot, c)
        q = {
            'top': [P(-sx, sy, sz), P(sx, sy, sz), P(sx, sy, -sz), P(-sx, sy, -sz)],
            'bottom': [P(-sx, -sy, -sz), P(sx, -sy, -sz), P(sx, -sy, sz), P(-sx, -sy, sz)],
            'front': [P(-sx, -sy, sz), P(sx, -sy, sz), P(sx, sy, sz), P(-sx, sy, sz)],
            'back': [P(sx, -sy, -sz), P(-sx, -sy, -sz), P(-sx, sy, -sz), P(sx, sy, -sz)],
            'right': [P(sx, -sy, sz), P(sx, -sy, -sz), P(sx, sy, -sz), P(sx, sy, sz)],
            'left': [P(-sx, -sy, -sz), P(-sx, -sy, sz), P(-sx, sy, sz), P(-sx, sy, -sz)],
        }
        keys = q.keys() if faces == 'all' else faces
        return self.quads([q[k] for k in keys], bsdf, uvscale, name)

    @staticmethod
    def _rot(p, deg, c):
        a = math.radians(deg); x, y, z = p
        return (c[0] + x * math.cos(a) + z * math.sin(a), c[1] + y, c[2] - x * math.sin(a) + z * math.cos(a))

    def cyl(self, p0, p1, r, bsdf, seg=24, caps=True, name=None):
        p0 = np.array(p0, float); p1 = np.array(p1, float); d = p1 - p0; L = np.linalg.norm(d); d /= L
        a = np.array([1, 0, 0]) if abs(d[0]) < 0.9 else np.array([0, 1, 0])
        u = np.cross(d, a); u /= np.linalg.norm(u); v = np.cross(d, u)
        quads = []
        for i in range(seg):
            t0 = 2 * math.pi * i / seg; t1 = 2 * math.pi * (i + 1) / seg
            e0 = r * (math.cos(t0) * u + math.sin(t0) * v); e1 = r * (math.cos(t1) * u + math.sin(t1) * v)
            quads.append([p0 + e0, p0 + e1, p1 + e1, p1 + e0])
        V = []; F = []; UV = []
        for k, q in enumerate(quads):
            i = len(V); V += list(q)
            UV += [(k / seg * 2 * math.pi * r, 0), ((k + 1) / seg * 2 * math.pi * r, 0), ((k + 1) / seg * 2 * math.pi * r, L), (k / seg * 2 * math.pi * r, L)]
            F += [(i, i + 1, i + 2), (i, i + 2, i + 3)]
        if caps:
            for pc, sgn in ((p0, -1), (p1, 1)):
                ic = len(V); V.append(pc); UV.append((0, 0))
                for i in range(seg):
                    t0 = 2 * math.pi * i / seg; V.append(pc + r * (math.cos(t0) * u + math.sin(t0) * v)); UV.append((math.cos(t0) * r, math.sin(t0) * r))
                for i in range(seg):
                    a1 = ic + 1 + i; b1 = ic + 1 + (i + 1) % seg
                    F.append((ic, b1, a1) if sgn < 0 else (ic, a1, b1))
        n = self._mesh(V[:4 * seg], F[:2 * seg], UV[:4 * seg], bsdf, name, smooth=False)
        if caps:
            Vc = V[4 * seg:]; Fc = [(a - 4 * seg, b - 4 * seg, c - 4 * seg) for a, b, c in F[2 * seg:]]
            self._mesh(Vc, Fc, UV[4 * seg:], bsdf, None, smooth=False)
        return n

    def mesh(self, V, F, bsdf, UV=None, name=None):
        UV = UV if UV is not None else [(v[0], v[2]) for v in V]
        return self._mesh(V, F, UV, bsdf, name)

    def lathe(self, prof, bsdf, c=(0, 0, 0), seg=32, name=None):
        """回転体：prof は (半径, 高さ) の並び"""
        V = []; F = []; UV = []; n = len(prof)
        for i in range(seg + 1):
            t = 2 * math.pi * i / seg
            for j, (r, h) in enumerate(prof):
                V.append((c[0] + r * math.cos(t), c[1] + h, c[2] + r * math.sin(t))); UV.append((i / seg * 6, h))
        for i in range(seg):
            for j in range(n - 1):
                a = i * n + j; b = (i + 1) * n + j
                F += [(a, a + 1, b + 1), (a, b + 1, b)]
        return self._mesh(V, F, UV, bsdf, name, smooth=True)

    def add(self, name, d):
        self.objs[name] = d

    # ---------- 描く ----------
    def _dict(self, cam, size, spp, ground, ground_col, objects=True, sun=None, sky=None):
        W, H = size
        d = {'type': 'scene', 'integrator': {'type': 'path', 'max_depth': 6, 'hide_emitters': True}}
        d['sensor'] = cam_dict(cam, W, H, spp)
        sun = sun or {}
        # 光は左上から：カメラの左・上・やや手前
        d['sun'] = {'type': 'directional', 'direction': sun.get('dir', cam_light_dir(cam)),
                    'irradiance': {'type': 'rgb', 'value': [x * sun.get('power', 4.3) for x in (1.0, 0.96, 0.90)]}}
        d['sky'] = {'type': 'constant', 'radiance': {'type': 'rgb', 'value': sky or [0.30, 0.34, 0.42]}}
        if objects:
            d.update(self.objs)
        if ground:
            d['ground'] = {'type': 'rectangle', 'to_world': mi.ScalarTransform4f().rotate([1, 0, 0], -90).scale(400),
                           'bsdf': {'type': 'diffuse', 'reflectance': {'type': 'rgb', 'value': ground_col}}}
        return d

    def render(self, cam, size=(512, 512), spp=128, shadow=0.55, ground_col=(0.45, 0.45, 0.42), sun=None, sky=None):
        """透明の上に、物と地面の影だけを載せた RGBA を返す（sRGB 0〜1）"""
        A = np.array(mi.render(mi.load_dict(self._dict(cam, size, spp, True, ground_col, sun=sun, sky=sky))))
        B = np.array(mi.render(mi.load_dict(self._dict(cam, size, max(16, spp // 4), True, ground_col, objects=False, sun=sun, sky=sky))))
        C = np.array(mi.render(mi.load_dict(self._dict(cam, size, max(32, spp // 2), False, ground_col, sun=sun, sky=sky))))
        mask = np.clip(C[..., 3], 0, 1)
        from scipy.ndimage import gaussian_filter
        la = gaussian_filter(A[..., :3].mean(-1), 1.5); lb = np.maximum(gaussian_filter(B[..., :3].mean(-1), 3), 1e-4)
        sh = np.clip((1 - la / lb - 0.06) / 0.94, 0, 1) * shadow
        rgb = tone(A[..., :3])
        alpha = mask + (1 - mask) * sh
        shcol = np.array([0.16, 0.17, 0.20])   # 影の色：青みのある暗さ
        out = rgb * mask[..., None] + shcol * ((1 - mask) * sh)[..., None]
        out = np.where(alpha[..., None] > 1e-4, out / np.maximum(alpha[..., None], 1e-4), 0)
        return np.dstack([np.clip(out, 0, 1), np.clip(alpha, 0, 1)])

    def render_full(self, cam, size, spp=128, ground_bsdf=None, sun=None, sky=None, ground=True):
        """背景ごと（不透明）"""
        d = self._dict(cam, size, spp, False, None, sun=sun, sky=sky)
        if ground and ground_bsdf:
            d['ground'] = ground_bsdf
        A = np.array(mi.render(mi.load_dict(d)))
        return tone(A[..., :3])


def auto_cam(sc, az=-30, el=22, fov=24, margin=1.08):
    """物全体が入るカメラ"""
    c = (sc.lo + sc.hi) / 2; r = np.linalg.norm(sc.hi - sc.lo) / 2
    return {'target': tuple(c), 'dist': r / math.tan(math.radians(fov / 2)) * margin, 'az': az, 'el': el, 'fov': fov}


def tone(x, exposure=1.0):
    """少しやわらかい階調（ハイライトを抑える）→ sRGB"""
    x = np.maximum(x * exposure, 0)
    x = x / (1 + 0.18 * x)
    return np.clip(x, 0, 1) ** (1 / 2.2)


def cam_dict(cam, W, H, spp):
    t = cam['target']; dist = cam['dist']; az = math.radians(cam.get('az', 35)); el = math.radians(cam.get('el', 28))
    o = [t[0] + dist * math.cos(el) * math.sin(az), t[1] + dist * math.sin(el), t[2] + dist * math.cos(el) * math.cos(az)]
    d = {'type': 'perspective', 'fov': cam.get('fov', 20), 'fov_axis': 'x',
         'to_world': mi.ScalarTransform4f().look_at(origin=o, target=t, up=[0, 1, 0]),
         'film': {'type': 'hdrfilm', 'width': W, 'height': H, 'pixel_format': 'rgba', 'rfilter': {'type': 'gaussian'}},
         'sampler': {'type': 'independent', 'sample_count': spp}}
    if cam.get('ortho'):
        s = cam['ortho']
        d = {'type': 'orthographic', 'to_world': mi.ScalarTransform4f().look_at(origin=o, target=t, up=[0, 1, 0]).scale([s, s * H / W, 1]),
             'film': d['film'], 'sampler': d['sampler']}
    return d


def cam_light_dir(cam):
    """画面の左上・やや手前から来る光の向き（光が進む方向）"""
    az = math.radians(cam.get('az', 35))
    # カメラから見た右ベクトル
    right = np.array([math.cos(az), 0, -math.sin(az)])
    fwd = -np.array([math.sin(az), 0, math.cos(az)])   # カメラが向く水平方向
    L = 0.70 * right + 0.42 * fwd + np.array([0, -1.15, 0])   # 右へ・奥へ・下へ進む
    return list(L / np.linalg.norm(L))


def fit_square(rgba, size=512, pad=0.04, anchor_bottom=False):
    """透明でない範囲を切り出して正方形に収める（元の絵の作り方と同じ）"""
    rgba = rgba.copy(); rgba[..., 3] = np.where(rgba[..., 3] < 0.04, 0, rgba[..., 3])
    a = rgba[..., 3]; ys, xs = np.where(a > 0.06)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    crop = rgba[y0:y1, x0:x1]; h, w = crop.shape[:2]; m = max(h, w); p = int(m * pad)
    can = np.zeros((m + 2 * p, m + 2 * p, 4))
    oy = (m - h) // 2 + p if not anchor_bottom else m + p - h; ox = (m - w) // 2 + p
    can[oy:oy + h, ox:ox + w] = crop
    from PIL import Image
    im = Image.fromarray((can * 255).round().astype(np.uint8), 'RGBA').resize((size, size), Image.LANCZOS)
    return im


def to_image(rgba):
    from PIL import Image
    return Image.fromarray((np.clip(rgba, 0, 1) * 255).round().astype(np.uint8), 'RGBA' if rgba.shape[2] == 4 else 'RGB')


def torus_mesh(sc, c, R, r, bsdf, seg=20, rseg=10, axis='y'):
    V = []; F = []; UV = []
    for i in range(seg):
        t = 2 * math.pi * i / seg
        for j in range(rseg):
            p = 2 * math.pi * j / rseg
            x = (R + r * math.cos(p)) * math.cos(t); z = (R + r * math.cos(p)) * math.sin(t); y = r * math.sin(p)
            V.append((c[0] + x, c[1] + y, c[2] + z)); UV.append((i / seg, j / rseg))
    for i in range(seg):
        for j in range(rseg):
            a = i * rseg + j; b = ((i + 1) % seg) * rseg + j; a2 = i * rseg + (j + 1) % rseg; b2 = ((i + 1) % seg) * rseg + (j + 1) % rseg
            F += [(a, b, b2), (a, b2, a2)]
    return sc._mesh(V, F, UV, bsdf, smooth=True)


def blob_mesh(sc, c, rad, bsdf, seed=0, rough=0.25, n=24, flat=1.0, floor=None):
    """でこぼこの塊（堆肥の山・木の葉の固まりなど）"""
    rr = rng(seed); V = []; F = []; UV = []
    nl = n // 2
    # ノイズ用の向き
    dirs = rr.normal(size=(12, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]; amps = rr.random(12) * rough
    for i in range(nl + 1):
        ph = math.pi * i / nl
        for j in range(n):
            th = 2 * math.pi * j / n
            d = np.array([math.sin(ph) * math.cos(th), math.cos(ph), math.sin(ph) * math.sin(th)])
            k = 1 + sum(a * math.cos(4 * float(d @ v) + a * 9) for a, v in zip(amps, dirs)) / 3
            r = np.array(rad) * k
            yv = c[1] + d[1] * r[1] * flat
            if floor is not None: yv = max(yv, floor)
            V.append((c[0] + d[0] * r[0], yv, c[2] + d[2] * r[2])); UV.append((j / n * 4, i / nl * 2))
    for i in range(nl):
        for j in range(n):
            a = i * n + j; b = i * n + (j + 1) % n; a2 = (i + 1) * n + j; b2 = (i + 1) * n + (j + 1) % n
            F += [(a, a2, b2), (a, b2, b)]
    return sc._mesh(V, F, UV, bsdf, smooth=True)


def sphere(sc, c, r, bsdf):
    sc.n += 1; name = f's{sc.n}'
    sc.lo = np.minimum(sc.lo, np.array(c) - r); sc.hi = np.maximum(sc.hi, np.array(c) + r)
    sc.objs[name] = {'type': 'sphere', 'center': list(c), 'radius': r, 'bsdf': bsdf}
