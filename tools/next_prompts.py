"""次の絵のプロンプトセットをtxtで出す。未作成（assets.json の ready=false）を番号順に。
使い方: python3 tools/next_prompts.py [件数=20] [出力先] [--from 番号]
--from を省くと tools/prompt_issued.txt に記録した最後の番号の次から出す（取り込み前に続きを頼まれても重複しない）。"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from build_prompts import prompt
from assets_list import L
ROOT = os.path.join(os.path.dirname(__file__), '..')
args = [a for a in sys.argv[1:]]
frm = None
if '--from' in args: i = args.index('--from'); frm = int(args[i + 1]); del args[i:i + 2]
n = int(args[0]) if args else 20
out = args[1] if len(args) > 1 else os.path.join(ROOT, 'next_prompts.txt')
cur = os.path.join(os.path.dirname(__file__), 'prompt_issued.txt')
last = frm - 1 if frm else (int(open(cur).read().strip() or 0) if os.path.exists(cur) else 0)
ready = {k for k, v in json.load(open(os.path.join(ROOT, 'data', 'assets.json')))['items'].items() if v.get('ready')}
rows = [(i + 1, k, ja, en) for i, (k, ja, en) in enumerate(L) if k not in ready and i + 1 > last][:n]
if not rows: print('未作成のプロンプトはありません'); sys.exit()
t = [f"次の絵のプロンプトセット（{rows[0][0]:03d}〜{rows[-1][0]:03d}、{len(rows)}件）",
     "使い方：Geminiの新しいチャットに模範の牛の絵（5頭並び：https://tochigitfruits.github.io/shiryo-handbook/img/ref-cows.png）を添付してから、1件ずつ貼り付けて作成。", ""]
for no, k, ja, en in rows: t += [f"### {no:03d} {ja}", prompt(en, k), ""]
open(out, 'w', encoding='utf-8').write("\n".join(t))
open(cur, 'w').write(str(rows[-1][0]))
print(out, len(rows), f"{rows[0][0]:03d}-{rows[-1][0]:03d}")
