"""下载 maplerhouse 的链接技能图标到 assets/img/class-icons/（游戏素材，非原创文章）。"""
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "class_profiles.js"
OUT = ROOT / "assets" / "img" / "class-icons"
UA = {"User-Agent": "Mozilla/5.0 GMSClassIcon/1.0"}
BASE = "https://www.maplerhouse.com/class-icons/link-skills/"

text = SRC.read_text(encoding="utf-8")
text = text[text.index("{"):text.rindex("}") + 1]
data = json.loads(text)
OUT.mkdir(parents=True, exist_ok=True)
seen, ok, fail = {}, 0, 0
for p in data["items"]:
    icon = p.get("linkIcon", "")
    if not icon or icon in seen:
        continue
    seen[icon] = 1
    try:
        req = urllib.request.Request(BASE + icon, headers=UA)
        with urllib.request.urlopen(req, timeout=30) as r:
            blob = r.read()
        if len(blob) < 100:
            raise ValueError("tiny")
        (OUT / icon).write_bytes(blob)
        ok += 1
    except Exception as e:
        fail += 1
        print("FAIL", icon, str(e)[:60])
print("downloaded", ok, "failed", fail)
