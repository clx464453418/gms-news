"""按文章 ID 列图片：python list_article_images.py 29588 42415 ..."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IDX = json.loads((ROOT / "data" / "guide_image_index.json").read_text(encoding="utf-8"))["images"]
ids = set(sys.argv[1:])
seen = set()
for r in IDX:
    if str(r["article"]) not in ids or r["src"] in seen:
        continue
    seen.add(r["src"])
    print(f"[{r['article']}] {(r.get('alt') or '')[:44]:44s} | {r['src'].split('/')[-1][:96]}")
