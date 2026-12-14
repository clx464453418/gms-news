"""建索引：抓 GMS 官网全部资讯正文里的图片（src + alt），缓存到本地供攻略配图挑选。

产出：data/guide_image_index.json
仅抓官方 API，不翻译、不下载图片本体。可重复运行。
"""
import json
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "guide_image_index.json"
BASE = "https://g.nexonstatic.com/maplestory/cms/v1"
UA = {"User-Agent": "Mozilla/5.0 GMSGuideImageIndex/1.0"}
IMG_RE = re.compile(r"<img\s+[^>]*>", re.I)
SRC_RE = re.compile(r'''\bsrc\s*=\s*["']([^"']+)["']''', re.I)
ALT_RE = re.compile(r'''\balt\s*=\s*["']([^"']*)["']''', re.I)


def get_json(url, timeout=45, retry=3):
    last = None
    for _ in range(retry):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            last = e
            time.sleep(0.6)
    raise last


def parse_imgs(body, aid, name):
    out = []
    for tag in IMG_RE.findall(body or ""):
        sm = SRC_RE.search(tag)
        if not sm:
            continue
        src = sm.group(1)
        am = ALT_RE.search(tag)
        alt = (am.group(1) if am else "").strip()
        if src.startswith("//"):
            src = "https:" + src
        elif src.startswith("/"):
            src = "https://g.nexonstatic.com" + src
        if not src.lower().startswith("http"):
            continue
        out.append({"article": aid, "articleName": name, "alt": alt, "src": src})
    return out


def main():
    t0 = time.time()
    lst = get_json(f"{BASE}/news")
    print("list", len(lst), flush=True)
    records = []

    def work(it):
        try:
            d = get_json(f"{BASE}/news/{it['id']}")
            return parse_imgs(d.get("body") or "", it["id"], it.get("name") or "")
        except Exception:
            return []

    done = 0
    with ThreadPoolExecutor(max_workers=16) as ex:
        futs = [ex.submit(work, it) for it in lst]
        for f in as_completed(futs):
            records.extend(f.result())
            done += 1
            if done % 100 == 0:
                print("fetched", done, "imgs", len(records), flush=True)
    print("total imgs", len(records), "elapsed", round(time.time() - t0, 1), flush=True)
    OUT.write_text(json.dumps({"updatedAt": time.strftime("%Y-%m-%d"), "images": records},
                              ensure_ascii=False, indent=1), encoding="utf-8")
    print("wrote", OUT, OUT.stat().st_size, flush=True)


if __name__ == "__main__":
    main()
