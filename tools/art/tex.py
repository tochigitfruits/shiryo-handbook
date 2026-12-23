"""質感の画像（屋根の波板・板壁・コンクリート・土・草など）を作る。すべて決まった種から作るので、毎回同じ絵になる。
返り値は r3d.tex_bsdf に渡せるファイルのパス。1 単位 = 1 m（Scene の uvscale=1 のとき、画像1枚が何 m か を per で決める）"""
import numpy as np
from r3d import noise2, save_tex, hexrgb, tex_bsdf

S = 256


def _rgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def _shade(base, v):
    """base 色に明暗 v（1＝そのまま）を掛ける"""
    return np.clip(_rgb(base)[None, None, :] * v[..., None], 0, 1)


def corrugated(name, base, pitch_px=8, wear=0.10, rust=0.0, seed=1, vertical=True):
    """波板：画像の縦方向（v）に筋が通る。1枚＝2 m 角の想定で使う"""
    x = np.arange(S)
    wave = 0.90 + 0.10 * np.cos(2 * np.pi * x / pitch_px)
    v = np.tile(wave[None, :], (S, 1))
    n = noise2(S, S, 3, seed) ; v = v * (1 - wear / 2 + wear * n)
    out = _shade(base, v)
    if rust:
        r = noise2(S, S, 6, seed + 7) ** 3 * rust
        out = out * (1 - r[..., None]) + _rgb('#8a5a3c')[None, None] * r[..., None]
    if not vertical:
        out = out.transpose(1, 0, 2)
    return save_tex(name, out)


def planks(name, base, w_px=24, seed=2, gap=0.55, vertical=True):
    """板張り（縦張り）"""
    r = np.random.default_rng(seed)
    x = np.arange(S); k = x // w_px
    tone = 0.88 + 0.18 * r.random(k.max() + 2)[k]
    v = np.tile(tone[None, :], (S, 1))
    v[:, (x % w_px) == 0] *= gap
    v[:, (x % w_px) == 1] *= 1 + (1 - gap) * 0.4
    grain = noise2(S, S, 2, seed + 3) * 0.5 + noise2(S, S, 16, seed + 4) * 0.5
    v = v * (0.9 + 0.2 * grain)
    out = _shade(base, v)
    if not vertical:
        out = out.transpose(1, 0, 2)
    return save_tex(name, out)


def concrete(name, base='#bdb8ae', seed=3, joints=0, stain=0.12):
    n = noise2(S, S, 4, seed) * 0.6 + noise2(S, S, 24, seed + 1) * 0.4
    v = 0.92 + 0.14 * n
    st = noise2(S, S, 3, seed + 5)
    v = v * (1 - stain * np.clip(st - 0.5, 0, 1) * 2)
    if joints:   # 打ち継ぎの目地（縦だけ、細く薄く）
        x = np.arange(S)
        v[:, (x % (S // joints)) == 0] *= 0.82
    return save_tex(name, _shade(base, v))


def blocks(name, base='#b9b4aa', seed=4):
    """コンクリートブロック積み（1枚＝0.8m 角で 2段×2個）"""
    v = 0.93 + 0.1 * noise2(S, S, 8, seed)
    y = np.arange(S); x = np.arange(S)
    row = (y // (S // 4)) % 2
    v[(y % (S // 4)) < 3, :] *= 0.72
    for r in (0, 1):
        sel = row == r; off = 0 if r == 0 else S // 4
        cols = ((x + off) % (S // 2)) < 3
        v[np.ix_(sel, cols)] *= 0.72
    return save_tex(name, _shade(base, v))


def soil(name, base='#8a6e50', seed=5, furrow=0):
    n = noise2(S, S, 6, seed) * 0.5 + noise2(S, S, 40, seed + 1) * 0.5
    v = 0.82 + 0.3 * n
    if furrow:
        y = np.arange(S); v = v * (0.86 + 0.14 * np.cos(2 * np.pi * y / (S / furrow)))[:, None]
    return save_tex(name, _shade(base, v))


def grass(name, base='#8ba567', seed=6, stripe=0, amp=0.26):
    n = noise2(S, S, 5, seed) * 0.45 + noise2(S, S, 48, seed + 1) * 0.55
    v = 1 - amp / 2 + amp * n
    if stripe:
        x = np.arange(S); v = v * (0.95 + 0.05 * np.sign(np.sin(2 * np.pi * x / (S / stripe))))[None, :]
    return save_tex(name, _shade(base, v))


def gravel(name, base='#c7bea9', seed=7):
    n = noise2(S, S, 64, seed) ; m = noise2(S, S, 4, seed + 1)
    v = 0.85 + 0.25 * n + 0.08 * (m - 0.5)
    return save_tex(name, _shade(base, v))


def plain(name, base, seed=8, amt=0.06):
    v = 1 - amt / 2 + amt * noise2(S, S, 4, seed)
    return save_tex(name, _shade(base, v))


def dirt_wall(name, base, kind='corr', seed=9, h_frac=0.25, **kw):
    """下の方が泥はねで汚れた壁（1枚の高さ＝壁の高さで使う）"""
    from r3d import noise2
    import numpy as np
    if kind == 'corr':
        x = np.arange(S); wave = 0.90 + 0.10 * np.cos(2 * np.pi * x / kw.get('pitch_px', 20))
        v = np.tile(wave[None, :], (S, 1))
    else:
        v = np.ones((S, S))
    n = noise2(S, S, 4, seed); v = v * (0.95 + 0.1 * n)
    y = np.linspace(1, 0, S)[:, None]   # 画像の上が v=1（壁の上）
    d = np.clip((h_frac - y) / h_frac, 0, 1) ** 1.5 * (0.6 + 0.4 * noise2(S, S, 10, seed + 2))
    out = _shade(base, v)
    out = out * (1 - 0.35 * d[..., None]) + _rgb('#6b5a45')[None, None] * (0.35 * d[..., None])
    return save_tex(name, out)


def bale_end(name, base='#c9ad6a', seed=10):
    """ロールの切り口：うず巻きの層と、ばらつく草の筋"""
    import numpy as np
    from r3d import noise2
    y, x = np.mgrid[0:S, 0:S] / S - 0.5
    r = np.hypot(x, y); a = np.arctan2(y, x)
    spiral = 0.5 + 0.5 * np.cos((r * 34 + a / (2 * np.pi)) * 2 * np.pi)
    n = noise2(S, S, 40, seed, 2)
    v = 0.78 + 0.14 * spiral + 0.18 * n
    v = v * np.where(r < 0.5, 1, 0.85)
    return save_tex(name, _shade(base, v))


def hay_side(name, base='#c4a764', seed=11, net=True):
    import numpy as np
    from r3d import noise2
    n = noise2(S, S, 70, seed, 2); m = noise2(S, S, 6, seed + 1)
    v = 0.8 + 0.25 * n + 0.1 * (m - 0.5)
    # 草の筋（周方向＝u に沿う）
    x = np.arange(S); streak = noise2(S, 1, 90, seed + 2, 2)[:, 0][:, None] * np.ones((1, S))
    v = v * (0.9 + 0.15 * streak)
    if net:
        v[:, (x % 32) < 2] *= 1.12   # ネット巻きの白い筋
    return save_tex(name, _shade(base, v))


def film(name, base='#eeeeea', seed=12, overlap=6):
    """ラップフィルム：重なりの帯がうっすら見える"""
    import numpy as np
    from r3d import noise2
    x = np.arange(S)
    v = 0.95 + 0.05 * np.cos(2 * np.pi * (x + 0.3 * np.arange(S)[:, None]) / (S / overlap))
    v = v * (0.97 + 0.05 * noise2(S, S, 8, seed))
    return save_tex(name, _shade(base, v))
