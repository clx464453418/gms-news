"""按攻略 ID 下载官方配图到 assets/img/guide/，并生成 data/guide_images.js 清单。

映射表：(攻略id, 来源文章id, 文件名关键字, 中文图注)
只从已缓存的官网图片索引里取，确保是官网原图。
"""
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IDX = json.loads((ROOT / "data" / "guide_image_index.json").read_text(encoding="utf-8"))["images"]
OUT_DIR = ROOT / "assets" / "img" / "guide"
OUT_JS = ROOT / "data" / "guide_images.js"
UA = {"User-Agent": "Mozilla/5.0 GMSGuideImage/1.0"}

# (攻略id, 来源文章id, 文件名片段, 中文图注)
PICKS = [
    ("quanah",               47304, "1100x225-quanah-event-world", "Quanah 活动世界官方宣传图"),
    ("sunny-sunday",         29588, "header-sunnysunday", "Sunny Sunday 官方标题图"),
    ("grind-270",            47132, "combat-training-card", "战斗训练卡官方图标"),
    ("equipment-preset",     47132, "character-preset", "角色装备预设界面"),
    ("familiar-slots",       39630, "familiar-slot-expansion-coupon-icon", "怪怪卡槽位扩充券"),
    ("familiar-sets",        36026, "mystical-familiar-card", "神秘怪怪卡"),
    ("familiar-points",      42466, "familiar-essence", "怪怪卡精华"),
    ("drop-rate",            47305, "golden-meso-pouch", "金币袋道具图标"),
    ("drop-cap-60",          45621, "meso.png", "金币（Meso）图标"),
    ("five-meso-three-drop", 36809, "meso-mastery", "刷钱潜能相关技能图"),
    ("opening-bottle",       48552, "red-potion.png", "红药水图标"),
    ("star-core-restoration", 32522, "tracecorerestorationui", "星核复原界面"),
    ("whisper-crystal",      47132, "whisper-of-deepest-abyss", "深渊低语水晶"),
    ("traits-priority",      42415, "decisivewillpower", "特质系统图标"),
    ("genesis-pass",         47132, "genesis-pass-ui-new", "Genesis Pass 官方界面"),
    ("genesis-unlock",       41138, "genesis.png", "创世武器技能图标"),
    ("epic-dungeons",        22617, "1100x225-epic-dungeon-angler-company", "史诗副本「垂钓者公司」宣传图"),
]


def find(aid, frag):
    for r in IDX:
        if r["article"] == aid and frag in r["src"].lower():
            return r
    return None


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for gid, aid, frag, caption in PICKS:
        rec = find(aid, frag)
        if not rec:
            print("MISS", gid, aid, frag)
            continue
        url = rec["src"]
        base = re.sub(r"\?.*", "", url.split("/")[-1]).lower()
        ext = Path(base).suffix
        ext = ext if ext in (".png", ".jpg", ".jpeg", ".gif", ".webp") else ".png"
        name = gid + ext
        dest = OUT_DIR / name
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=45) as r:
                data = r.read()
            if len(data) < 200:
                print("TINY", gid, len(data), url)
                continue
            dest.write_bytes(data)
            manifest[gid] = {
                "src": "assets/img/guide/" + name,
                "caption": caption,
                "source": "Nexon GMS 官网",
                "article": aid,
                "origin": url,
            }
            print("OK", gid, ext, len(data), "from", aid)
        except Exception as e:
            print("FAIL", gid, str(e)[:90], url[:110])
    OUT_JS.write_text("/* 攻略配图清单：官网原图，见 source/article 溯源 */\nwindow.GUIDE_IMAGES = " +
                      json.dumps(manifest, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    print("saved", len(manifest), "->", OUT_JS)


if __name__ == "__main__":
    main()
