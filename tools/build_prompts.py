"""画像プロンプト一式を作る: prompts.html / data/assets.json / 画像プロンプト.txt（引数で出力先）"""
import json, sys, os, html
sys.path.insert(0, os.path.dirname(__file__))
from assets_list import L, GROUPS

ROOT = os.path.join(os.path.dirname(__file__), '..')
STYLE = ("Cute flat cartoon illustration in exactly the same style as the attached reference image of cows: "
         "thick uniform dark brown outlines, soft flat pastel colors, simple soft shading, gentle Japanese picture-book look. "
         "Keep the reference character design exactly: a boxy rounded-square head, small solid black dot eyes with NO white highlights, "
         "a flat matte pink muzzle with NO shine or gloss, short straight legs with tan hooves, simple black patches. Do not make it rounder, glossier or more detailed than the reference. "
         "If any human appears: draw a normal human with a simple round human face, and clothes in plain single solid colors with NO pattern "
         "(for example a plain green work jacket, plain beige trousers, plain navy coveralls, a plain white shirt). Human clothes, hats and bags must NEVER have "
         "black-and-white cow patches, spots, blotches or stains; black patches belong ONLY on cows. "
         "Exactly ONE subject, centered, whole subject visible with a little margin. "
         "Plain pure white background (#FFFFFF) with nothing else: no ground, no shadow, no scenery, no frame. "
         "No text, no letters, no numbers, no watermark. Square 1:1 image.")

STYLE_OBJ = ("Flat cartoon illustration of a machine, drawn with the same line and color treatment as the attached reference image: "
             "thick uniform dark brown outlines, soft flat pastel colors, simple soft shading, gentle Japanese picture-book look. "
             "The reference shows cows only to show the drawing style. Do NOT draw any cow or animal, and do NOT give the machine a face, eyes, ears, horns or cow patches. "
             "Draw a real machine with correct mechanical parts, simplified but accurate. "
             "Exactly ONE subject, centered, whole subject visible with a little margin. "
             "Plain pure white background (#FFFFFF): no scenery, no frame; a thin strip of soil or crop directly under the machine is allowed only if the subject text asks for it. "
             "No text, no letters, no numbers, no logos, no watermark. Square 1:1 image.")

STYLE_ITEM = ("Flat cartoon illustration of a single small object, drawn with the same line and color treatment as the attached reference image: "
              "thick uniform dark brown outlines, soft flat pastel colors, simple soft shading, gentle Japanese picture-book look. "
              "The reference shows cows only to show the drawing style. Do NOT draw any cow, animal or person, and do NOT give the object a face, eyes or cow patches. "
              "One object only, centered, large, plain white background, no letters, no numbers, no logos, no frame.")

STYLE_WEED = ("Realistic scientific botanical illustration, like a plate in a professional weed identification field guide. "
              "Accurate natural proportions, colors and leaf arrangement, fine detail, soft watercolor with precise ink line, even neutral lighting. "
              "Show ONE whole plant in the center, and two or three enlarged detail insets beside it (as described) so the identifying features are clear. "
              "Plain white background. No cartoon style, no cute faces, no animals, no people, no soil scenery, no letters, no labels, no numbers, no arrows, no frame, no watermark.")

def prompt(en, key=''):
    return f"Subject: {en}.\n{STYLE_WEED if key.startswith('wd-') else STYLE_ITEM if key.startswith('it-') else STYLE_OBJ if key.startswith('mc-') else STYLE}"

def build():
    assert len(L) == len({k for k, _, _ in L}), 'キー重複'
    items = [{"no": f"{i+1:03d}", "key": k, "ja": ja, "prompt": prompt(en, k)} for i, (k, ja, en) in enumerate(L)]

    # assets.json（既に ready のものは保持）
    ap = os.path.join(ROOT, 'data', 'assets.json')
    old = json.load(open(ap, encoding='utf-8'))['items'] if os.path.exists(ap) else {}
    assets = {"note": "画像の有無。ready=true の画像だけ表示し、無いものはアプリ側で代替表示する。tools/build_prompts.py が生成。",
              "items": {it["key"]: {"no": it["no"], "ja": it["ja"], "ready": bool(old.get(it["key"], {}).get("ready")), **({"webp": True} if old.get(it["key"], {}).get("webp") else {})} for it in items}}
    json.dump(assets, open(ap, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

    # テキスト
    txt = ["Gemini 画像プロンプト（優先順）", "使い方：毎回、今の牛の絵（5頭並び）を参考画像として添付してから、1件ずつ貼り付けて作成。", ""]
    n = 0
    for g, c in GROUPS:
        txt.append(f"======== {g}（{items[n]['no']}–{items[n+c-1]['no']}） ========")
        for it in items[n:n+c]:
            txt += ["", f"### {it['no']} {it['ja']}", it['prompt']]
        n += c
        txt.append("")
    out_txt = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'prompts.txt')
    open(out_txt, 'w', encoding='utf-8').write("\n".join(txt))

    # prompts.html
    data = json.dumps([{"no": it["no"], "key": it["key"], "ja": it["ja"], "p": it["prompt"]} for it in items], ensure_ascii=False)
    groups = json.dumps(GROUPS, ensure_ascii=False)
    page = """<!DOCTYPE html>
    <html lang="ja"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="robots" content="noindex,nofollow,noarchive,nosnippet"><meta name="googlebot" content="noindex,nofollow">
    <title>画像プロンプト｜牛指導マスター</title>
    <link rel="icon" href="favicon.ico" sizes="any"><link rel="stylesheet" href="style.css">
    <style>body{padding-bottom:24px}.p{font-family:ui-monospace,monospace;font-size:12px;white-space:pre-wrap;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px;margin:6px 0}
    .it.done{opacity:.55}.it.done .q:before{content:"✅ "}.sticky{position:sticky;top:0;z-index:3;background:var(--bg);padding:8px 0}</style>
    </head><body>
    <header class="top"><h1>Gemini 画像プロンプト（優先順）</h1></header>
    <main>
    <div class="card small"><b>使い方</b><ol style="margin:6px 0;padding-left:1.4em">
    <li>Geminiで新しいチャットを開き、<a href="img/ref-cows.png" download>模範の牛の絵（5頭並び）</a>を保存して添付する<br><img src="img/ref-cows.png" alt="模範の牛の絵" style="width:100%;max-width:480px;background:#fff;border-radius:8px"></li>
    <li>下の「コピー」→ Geminiに貼り付けて作成</li>
    <li>できたら「作成済み」にチェック（この端末に保存されます）</li>
    <li>上限まで作ったら、Geminiのライブラリを1画面12枚以下でスクショしてClaudeに貼る</li></ol>
    番号順に作ると取り込みが確実です。<br>GitHubの「画像を作る（Gemini API）」で自動作成した画像は、ここに絵が表示されます。</div>
    <div class="sticky"><div class="row"><button class="btn" id="nx">次の未作成へ</button><label class="btn"><input type="checkbox" id="hide"> 作成済みを隠す</label><button class="btn pri" id="dl">次の<input id="dn" type="number" value="20" min="1" max="100" style="width:3.2em">件をtxtで保存</button></div>
    <div class="bar" style="margin-top:6px"><i id="pg"></i></div><div class="muted small" id="pt"></div></div>
    <div id="list"></div>
    <p class="small"><a href="index.html">アプリへ戻る</a></p>
    </main>
    <script>
    'use strict';
    const D = __DATA__, G = __GROUPS__, K = 'shiryo.prompts';
    let done = {}; try { done = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) {}
let READY = {};
fetch('data/assets.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { Object.entries(j.items).forEach(([k, v]) => { if (v.ready) READY[k] = 1; }); D.forEach(x => { if (READY[x.key]) done[x.no] = 1; }); draw(); }).catch(() => {});
    const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    function draw() {
      const hide = document.getElementById('hide').checked; let n = 0, h = '';
      G.forEach(([g, c]) => { const part = D.slice(n, n + c); n += c;
        const rows = part.filter(x => !(hide && done[x.no]));
        if (!rows.length) return;
        h += `<h3>${esc(g)}</h3>` + rows.map(x => `<div class="card it ${done[x.no] ? 'done' : ''}" id="p${x.no}"><p class="q">${x.no}　${esc(x.ja)}</p>${READY[x.key] ? `<img src="img/a/${x.key}.png" alt="" style="width:96px;height:96px;object-fit:contain;background:#fff;border-radius:8px">` : ''}<div class="p">${esc(x.p)}</div>
        <div class="row"><button class="btn pri" data-c="${x.no}">コピー</button><label class="btn"><input type="checkbox" data-d="${x.no}" ${done[x.no] ? 'checked' : ''}> 作成済み</label></div></div>`).join(''); });
      document.getElementById('list').innerHTML = h;
      const k = D.filter(x => done[x.no]).length;
      document.getElementById('pg').style.width = (k / D.length * 100) + '%';
      document.getElementById('pt').textContent = `作成済み ${k} / ${D.length}`;
    }
    document.addEventListener('click', async e => {
      const c = e.target.closest('[data-c]'); if (!c) return;
      const x = D.find(y => y.no === c.dataset.c);
      try { await navigator.clipboard.writeText(x.p); } catch (err) { const t = document.createElement('textarea'); t.value = x.p; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
      c.textContent = 'コピーしました'; setTimeout(() => { c.textContent = 'コピー'; }, 1500);
    });
    document.getElementById('dl').onclick = e => { if (e.target.id === 'dn') return;
      const n = Math.max(1, Math.min(100, Number(document.getElementById('dn').value) || 20));
      const rows = D.filter(x => !done[x.no]).slice(0, n); if (!rows.length) { alert('未作成のプロンプトはありません'); return; }
      const t = ['次の絵のプロンプトセット（' + rows[0].no + '〜' + rows[rows.length - 1].no + '、' + rows.length + '件）', '使い方：Geminiの新しいチャットに模範の牛の絵（5頭並び：https://tochigitfruits.github.io/shiryo-handbook/img/ref-cows.png）を添付してから、1件ずつ貼り付けて作成。', ''];
      rows.forEach(x => t.push('### ' + x.no + ' ' + x.ja, x.p, ''));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t.join('\n')], { type: 'text/plain' })); a.download = 'prompts_' + rows[0].no + '-' + rows[rows.length - 1].no + '.txt'; a.click(); };
    document.addEventListener('change', e => {
      const d = e.target.dataset && e.target.dataset.d; if (!d) return;
      if (e.target.checked) done[d] = 1; else delete done[d];
      try { localStorage.setItem(K, JSON.stringify(done)); } catch (err) {}
      const y = window.scrollY; draw(); window.scrollTo(0, y);
    });
    document.getElementById('hide').onchange = draw;
    document.getElementById('nx').onclick = () => { const x = D.find(y => !done[y.no]); if (x) document.getElementById('p' + x.no).scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    draw();
    </script></body></html>
    """.replace('__DATA__', data).replace('__GROUPS__', groups)
    open(os.path.join(ROOT, 'prompts.html'), 'w', encoding='utf-8').write(page)
    print(len(items), 'items')


if __name__ == '__main__':
    build()
