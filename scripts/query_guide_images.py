"""按自定义关键词查官网图片索引：python query_guide_images.py <词1> <词2> ..."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IDX = json.loads((ROOT / "data" / "guide_image_index.json").read_text(encoding="utf-8"))["images"]
words = [w.lower() for w in sys.argv[1:]]
if not words:
    print("usage: query_guide_images.py <keyword> ...")
    sys.exit(0)
rows = []
for r in IDX:
    hay = ((r.get("alt") or "") + " " + r["src"].lower() + " " + (r.get("articleName") or "").lower())
    if any(w in hay for w in words):
        rows.append(r)
print("hits", len(rows))
seen = set()
for r in rows:
    if r["src"] in seen:
        continue
    seen.add(r["src"])
    print(f"[{r['article']}] {(r.get('alt') or '')[:48]:48s} | {r['src'].split('/')[-1][:88]}")
    if len(seen) >= 60:
        break
