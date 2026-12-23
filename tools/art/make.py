"""描いて書き出す：python3 tools/art/make.py <key> [<key> ...] [--spp 128] [--dry]
--dry は /tmp に描くだけ（アプリの絵は変えない）"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from r3d import auto_cam, fit_square
import out

def builders():
    import b_barns, b_farm
    B = {}
    for k in ('barn-s', 'barn-m', 'barn-l'):
        B[k] = (lambda k=k: b_barns.tie_barn(k[-1])[0], dict(az=-50, el=27), '建物')
    B['freestall'] = (lambda: b_barns.freestall('m')[0], dict(az=-50, el=30), '建物')
    B['freestall-xl'] = (lambda: b_barns.freestall('l')[0], dict(az=-50, el=30), '建物')
    for k, f in b_farm.BUILD.items():
        B[k] = (lambda f=f: f()[0], None, '全体図' if k in ('tree', 'gate', 'machine-shed') else '建物', f)
    import b_crops, b_items, b_awards, b_equip, b_gifts, b_food
    B.update(b_crops.BUILD); B.update(b_items.BUILD); B.update(b_awards.BUILD); B.update(b_equip.BUILD); B.update(b_gifts.BUILD); B.update(b_food.BUILD)
    try:
        import b_more
        B.update(b_more.BUILD)
    except ImportError:
        pass
    return B

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    spp = int(sys.argv[sys.argv.index('--spp') + 1]) if '--spp' in sys.argv else 128
    args = [a for a in args if not a.isdigit()]
    dry = '--dry' in sys.argv
    B = builders()
    for k in args:
        e = B[k]
        if len(e) == 4:
            sc, cam = e[3]()
        else:
            sc = e[0](); cam = e[1]
        cam = dict(cam); shadow = cam.pop('shadow', 0.55)
        img = sc.render(auto_cam(sc, **cam), size=(1024, 1024), spp=spp, shadow=shadow)
        im = fit_square(img, 512)
        im.save(f'/tmp/rw/{k}.png')
        if not dry:
            out.save(k, im, method='3d', group=e[2])
        print('done', k)
