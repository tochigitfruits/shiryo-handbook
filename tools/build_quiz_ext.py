"""tools/facts/*.txt（資料から抜き出して二重に照合した事実）から、data/quiz_ext.json を作る。
1つの事実から最大6通り（4択／○／×／合わないものを選ぶ／合うものを選ぶ／答えから問う）を作る。同じ事実の問題は fam が同じなので、同じ日に重ねては出ない。

事実ファイルの書式：
  # で始まる行はメモ
  @src 出典の表示名            … 以降の事実の出典
  @url URL
  分野|Lv|問い|正答|誤答1|誤答2|誤答3|文（{} に正答が入る。空欄なら○×を作らない）|解説|題目（任意。「答えから問う」問題の選択肢になる短い名詞句）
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
import random
items = []; seen = set(); nfact = 0
def H(x): return hashlib.md5(x.encode()).hexdigest()[:8]
for fp in sorted((ROOT / "tools" / "facts").glob("*.txt")):
    src = url = ""; facts = []
    for ln, line in enumerate(fp.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"): continue
        if line.startswith("@src "): src = line[5:].strip(); continue
        if line.startswith("@url "): url = line[5:].strip(); continue
        p = [x.strip() for x in line.split("|")]
        assert len(p) in (9, 10), f"{fp.name}:{ln} 列数 {len(p)}"
        cat, lv, q, ok, w1, w2, w3, st, ex = p[:9]; topic = p[9] if len(p) == 10 else ""
        assert cat in ok_cats, f"{fp.name}:{ln} 分野 {cat}"
        ch = [ok, w1, w2, w3]; assert len(set(ch)) == 4 and all(ch), f"{fp.name}:{ln} 選択肢の重複・空欄"
        if st: assert "{}" in st, f"{fp.name}:{ln} 文に {{}} がない"
        h = H(fp.stem + q); assert h not in seen, f"{fp.name}:{ln} 重複"; seen.add(h); nfact += 1
        facts.append(dict(cat=cat, lv=int(lv), q=q, ch=ch, st=st, ex=ex, topic=topic, h=h, src=src, url=url))
    for n, f in enumerate(facts):
        ok = f["ch"][0]; rnd = random.Random(f["h"])
        sn = "〈" + f["src"].replace("栃木県畜産酪農研究センターだより", "センターだより").replace("栃木県畜産酪農研究センター", "センター資料").split("（")[0].strip() + "〉"
        base = {"cat": f["cat"], "lv": f["lv"], "fam": "x-" + f["h"], "ex": f["ex"], "src": f["src"], "url": f["url"], "ext": True, "review": "draft"}
        add = lambda suf, **kw: items.append(dict(base, id=f"x{f['h']}{suf}", **kw))
        add("a", q=f["q"], c=f["ch"], a=0)                                   # ① 4択
        if f["st"]:
            T = f["st"].replace("{}", ok); Fz = f["st"].replace("{}", f["ch"][1])
            add("t", q="○か×か：" + T, c=["○（正しい）", "×（誤り）"], a=0)      # ② 正しい文
            add("f", q="○か×か：" + Fz, c=["○（正しい）", "×（誤り）"], a=1, ex=f"正しくは「{ok}」。" + f["ex"])   # ③ 誤った文
            others = [g for g in facts if g is not f and g["st"]]
            if len(others) >= 3:
                o3 = rnd.sample(others, 3)
                # ④ 誤っているものを選ぶ（この事実だけ誤りにする）
                add("w", lv=min(3, f["lv"] + 1), q=f"次のうち、{sn}の内容と合わないものは？", c=[Fz] + [g["st"].replace("{}", g["ch"][0]) for g in o3], a=0, ex=f"正しくは「{ok}」。" + f["ex"])
                # ⑤ 正しいものを選ぶ（この事実だけ正しくする）
                o3b = rnd.sample(others, 3)
                add("r", lv=min(3, f["lv"] + 1), q=f"次のうち、{sn}の内容と合うものは？", c=[T] + [g["st"].replace("{}", g["ch"][1]) for g in o3b], a=0)
        if f["topic"]:
            # ⑥ 答えから問う（答え側を問題にする）。同じ資料の、答えが異なる題目を誤答にする
            cand = [g for g in facts if g is not f and g["topic"] and g["ch"][0] != ok and g["topic"] != f["topic"]]
            if len(cand) >= 3:
                o3 = rnd.sample(cand, 3)
                add("v", q=f"{sn}で「{ok}」とされているのは、次のどれ？", c=[f["topic"]] + [g["topic"] for g in o3], a=0, ex=f["ex"])
out = {"_note": "tools/build_quiz_ext.py で自動生成。直接編集しない。もとは tools/facts/*.txt。", "cats": CATS, "items": items}
(ROOT / "data" / "quiz_ext.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print("facts", nfact, "items", len(items))
