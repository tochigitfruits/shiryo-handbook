"""tools/facts/*.txt（資料から抜き出して二重に照合した事実）から、data/quiz_ext.json を作る。
1つの事実から最大5通り（4択／○／×／誤っているものを選ぶ／正しいものを選ぶ）を作る。同じ事実の問題は fam が同じなので、同じ日に重ねては出ない。

事実ファイルの書式：
  # で始まる行はメモ
  @src 出典の表示名            … 以降の事実の出典
  @url URL
  @chk 2026-12-21   … 原典を確認した日（任意。出典の横に「確認」として出る）
  分野|Lv|問い|正答|誤答1|誤答2|誤答3|文（{} に正答が入る。空欄なら○×を作らない）|解説|題目（任意。今は使っていない）
"""
import json, hashlib, pathlib, sys, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
CATS = [
 {"id": "rakuno", "label": "酪農・乳牛の管理", "icon": "🥛"},
 {"id": "niku", "label": "肉用牛", "icon": "🐂"},
 {"id": "kankyo", "label": "堆肥・畜産環境", "icon": "♻️"},
 {"id": "smart", "label": "スマート畜産・繁殖", "icon": "📡"},
 {"id": "tokei", "label": "とちぎの畜産（統計）", "icon": "📊"},
 {"id": "hourei", "label": "畜産の法令", "icon": "⚖️"},
 {"id": "boki", "label": "農業簿記・経営分析", "icon": "📒"},
 {"id": "keiei", "label": "経営計画・法人化", "icon": "💼"},
 {"id": "eisei", "label": "飼養衛生管理", "icon": "🧼"},
]
OLD = {"zasso", "sehi", "hinshu", "shukaku", "eiyo", "seido"}
ok_cats = OLD | {c["id"] for c in CATS}
import random
items = []; seen = set(); nfact = 0
def H(x): return hashlib.md5(x.encode()).hexdigest()[:8]
def _dayori():
    out = []
    for fp in sorted((ROOT / "tools" / "facts").glob("dayori*.txt")):
        for line in fp.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line[0] in "#@": continue
            p = [x.strip() for x in line.split("|")]
            out.append(dict(cat=p[0], ch=p[3:7], st=p[7], h=H(fp.stem + p[2])))
    return out
DAYORI = _dayori()
# 文（{}）に誤答を入れて「誤った文」を作るとき、正答と同じ形（名詞のまとまりか、「〜ない」「〜する」で終わる述語か）の誤答だけを使う。
# 形が違うと「何もしないを行う」「期限はないである」のような崩れた文になるため（2026-12-21）。
def _kind(x):
    x = re.sub(r"（[^）]*）$", "", x).strip()
    return "pred" if re.search(r"(ない|る|う|く|す|つ|む|ぶ|ぐ|た|だ|い)$", x) else "noun"
def fit_wrong(f):
    ok = f["ch"][0]
    for w in f["ch"][1:]:
        if _kind(w) == _kind(ok): return w
    return None
for fp in sorted((ROOT / "tools" / "facts").glob("*.txt")):
    src = url = chk = ""; facts = []
    for ln, line in enumerate(fp.read_text(encoding="utf-8").splitlines(), 1):
        line = line.strip()
        if not line or line.startswith("#"): continue
        if line.startswith("@src "): src = line[5:].strip(); continue
        if line.startswith("@url "): url = line[5:].strip(); continue
        if line.startswith("@chk "): chk = line[5:].strip(); continue   # 原典を確認した日（YYYY-MM-DD）。問題の出典の横に出す
        p = [x.strip() for x in line.split("|")]
        assert len(p) in (9, 10), f"{fp.name}:{ln} 列数 {len(p)}"
        cat, lv, q, ok, w1, w2, w3, st, ex = p[:9]; topic = p[9] if len(p) == 10 else ""
        assert cat in ok_cats, f"{fp.name}:{ln} 分野 {cat}"
        ch = [ok, w1, w2, w3]; assert len(set(ch)) == 4 and all(ch), f"{fp.name}:{ln} 選択肢の重複・空欄"
        if st: assert "{}" in st, f"{fp.name}:{ln} 文に {{}} がない"
        h = H(fp.stem + q); assert h not in seen, f"{fp.name}:{ln} 重複"; seen.add(h); nfact += 1
        facts.append(dict(cat=cat, lv=int(lv), q=q, ch=ch, st=st, ex=ex, topic=topic, h=h, src=src, url=url, chk=chk))
    for n, f in enumerate(facts):
        ok = f["ch"][0]; rnd = random.Random(f["h"])
        fw = fit_wrong(f)   # ○×の誤った文に入れる誤答（文の形が正答と同じもの。なければ ○×・④⑤は作らない）
        sn = "〈" + f["src"].replace("栃木県畜産酪農研究センターだより", "センターだより").replace("栃木県畜産酪農研究センター", "センター資料").split("（")[0].strip() + "〉"
        base = {"cat": f["cat"], "lv": f["lv"], "fam": "x-" + f["h"], "ex": f["ex"], "src": f["src"], "url": f["url"], "ext": True, "review": "draft", **({"chk": f["chk"]} if f["chk"] else {})}
        add = lambda suf, **kw: items.append(dict(base, id=f"x{f['h']}{suf}", **kw))
        add("a", q=f["q"], c=f["ch"], a=0)                                   # ① 4択
        if f["st"] and fw:
            T = f["st"].replace("{}", ok); Fz = f["st"].replace("{}", fw)
            add("t", q="○か×か：" + T, c=["○（正しい）", "×（誤り）"], a=0)      # ② 正しい文
            add("f", q="○か×か：" + Fz, c=["○（正しい）", "×（誤り）"], a=1, ex=f"正しくは「{ok}」。" + f["ex"])   # ③ 誤った文
            others = [g for g in facts if g is not f and g["st"] and fit_wrong(g)]
            if fp.stem.startswith("dayori"):   # センターだより：話題がばらばらなので、同じ分野の文（全号）だけを混ぜる
                others = [g for g in DAYORI if g["h"] != f["h"] and g["st"] and g["cat"] == f["cat"] and g["ch"][0] != ok and fit_wrong(g)]
            if len(others) >= 3:
                o3 = rnd.sample(others, 3)
                # ④ 誤っているものを選ぶ（この事実だけ誤りにする）
                add("w", lv=min(3, f["lv"] + 1), q="次のうち、誤っているものは？", c=[Fz] + [g["st"].replace("{}", g["ch"][0]) for g in o3], a=0, ex=f"正しくは「{ok}」。" + f["ex"])
                # ⑤ 正しいものを選ぶ（この事実だけ正しくする）
                o3b = rnd.sample(others, 3)
                add("r", lv=min(3, f["lv"] + 1), q="次のうち、正しいものは？", c=[T] + [g["st"].replace("{}", fit_wrong(g)) for g in o3b], a=0)
out = {"_note": "tools/build_quiz_ext.py で自動生成。直接編集しない。もとは tools/facts/*.txt。", "cats": CATS, "items": items}
(ROOT / "data" / "quiz_ext.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print("facts", nfact, "items", len(items))
