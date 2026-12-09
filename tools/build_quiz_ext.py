"""tools/facts/*.txt（資料から抜き出して二重に照合した事実）から、data/quiz_ext.json を作る。
1つの事実から、4択・○（正しい文）・×（誤った文）の3通りを作る。同じ事実の問題は fam が同じなので、同じ日に重ねては出ない。

事実ファイルの書式：
  # で始まる行はメモ
  @src 出典の表示名            … 以降の事実の出典
  @url URL
  分野|Lv|問い|正答|誤答1|誤答2|誤答3|文（{} に正答が入る。空欄なら○×を作らない）|解説
"""
import json, hashlib, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
CATS = [
 {"id": "rakuno", "label": "酪農・乳牛の管理", "icon": "🥛"},
 {"id": "niku", "label": "肉用牛", "icon": "🐂"},
 {"id": "kankyo", "label": "堆肥・畜産環境", "icon": "♻️"},
 {"id": "smart", "label": "スマート畜産・繁殖", "icon": "📡"},
 {"id": "tokei", "label": "栃木の畜産（統計）", "icon": "📊"},
]
OLD = {"zasso", "sehi", "hinshu", "shukaku", "eiyo", "seido"}
ok_cats = OLD | {c["id"] for c in CATS}
items = []; seen = set(); nfact = 0
for fp in sorted((ROOT / "tools" / "facts").glob("*.txt")):
    src = url = ""
    for ln, line in enumerate(fp.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"): continue
        if line.startswith("@src "): src = line[5:].strip(); continue
        if line.startswith("@url "): url = line[5:].strip(); continue
        p = [x.strip() for x in line.split("|")]
        assert len(p) == 9, f"{fp.name}:{ln} 列数 {len(p)}"
        cat, lv, q, ok, w1, w2, w3, st, ex = p
        assert cat in ok_cats, f"{fp.name}:{ln} 分野 {cat}"
        ch = [ok, w1, w2, w3]; assert len(set(ch)) == 4 and all(ch), f"{fp.name}:{ln} 選択肢の重複・空欄"
        h = hashlib.md5((fp.stem + q).encode()).hexdigest()[:8]; assert h not in seen; seen.add(h); nfact += 1
        base = {"cat": cat, "lv": int(lv), "fam": "x-" + h, "ex": ex, "src": src, "url": url, "ext": True, "review": "draft"}
        items.append(dict(base, id=f"x{h}a", q=q, c=ch, a=0))
        if st:
            assert "{}" in st, f"{fp.name}:{ln} 文に {{}} がない"
            items.append(dict(base, id=f"x{h}t", q="○か×か：" + st.replace("{}", ok), c=["○（正しい）", "×（誤り）"], a=0))
            items.append(dict(base, id=f"x{h}f", q="○か×か：" + st.replace("{}", w1), c=["○（正しい）", "×（誤り）"], a=1, ex=f"正しくは「{ok}」。" + ex))
out = {"_note": "tools/build_quiz_ext.py で自動生成。直接編集しない。もとは tools/facts/*.txt。", "cats": CATS, "items": items}
(ROOT / "data" / "quiz_ext.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print("facts", nfact, "items", len(items))
