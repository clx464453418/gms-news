"""从 maplerhouse.com 抓取各职业已发布的攻略图（游戏数据），本地化到 assets/img/class-guides/。

源站每张图有中文 alt（概览 / HEXA优先级 / 技能顺序 / 爆发 / 下水道等），
图内文字是英文 cheat sheet——脚本只搬图 + 中文模块名，中文解读在数据文件里维护。

用法：D:/python/python.exe scripts/fetch_class_guides.py
"""
import json
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://www.maplerhouse.com/zh-cn/classes"
IMG_DIR = ROOT / "assets" / "img" / "class-guides"
OUT = ROOT / "data" / "class_guides.js"
PROFILES = ROOT / "data" / "class_profiles.js"
UA = {"User-Agent": "Mozilla/5.0 GMSGuideClassFetch/1.0"}

# 模块说明：中文标题 + 术语解读（图内英文，这里给精准中文对照）
MODULE_INFO = {
    "overview": {"zh": "职业概览", "desc": "技能优先级、三核心、内在能力、超级技能、爆发顺序与技能序列总览。"},
    "sixthJob": {"zh": "HEXA 六转", "desc": "六转技能加点优先级与强化顺序（HEXA Leveling Order）。"},
    "skillSequence": {"zh": "技能顺序", "desc": "BOSS 战中的技能施放序列与按键循环。"},
    "burst": {"zh": "爆发循环", "desc": "爆发期技能排布与伤害最大化顺序。"},
    "culvert": {"zh": "下水道刷怪", "desc": "下水道 / 高级狩猎场的刷怪配置与循环。"},
}

# 图内高频英文术语 → 中文（用于卡片下方术语解读）
TERMS = {
    "Skill Priority": "技能优先级",
    "Trinodes": "三核心",
    "Boost Nodes": "强化核心",
    "Inner Abilities": "内在能力",
    "Hyper Skills": "超级技能",
    "Burst Rotation": "爆发循环",
    "Skill Sequence": "技能序列",
    "Boss Utility": "BOSS 实用技能",
    "Skill Node Level Priority": "技能核心等级优先级",
    "Attack Speed": "攻击速度",
    "Buff Duration": "增益持续时间",
    "Mobbing": "刷怪",
    "Bossing": "打 BOSS",
    "Legion Artifacts": "联盟神器",
    "Gear": "装备",
    "Toggles": "开关技能",
}


def get(url, timeout=40, retry=3):
    last = None
    for _ in range(retry):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:
            last = e
            time.sleep(0.4)
    raise last


def class_ids():
    s = PROFILES.read_text(encoding="utf-8")
    return re.findall(r'"id":\s*"([a-z0-9]+)"', s)


def guide_images(cid):
    """返回 [(module, alt_zh, url), ...]，按页面出现顺序。"""
    html = get(f"{BASE}/{cid}").decode("utf-8", "replace")
    i = html.find('id="class-guide-heading"')
    if i < 0:
        return []
    seg = html[i:i + 6000]
    # 只有已发布攻略才有真实 img；未发布区块是 "还没有发布攻略"
    if "还没有发布攻略" in seg[:1200]:
        return []
    out = []
    # 图片标签：捕获 alt（中文模块名）与 src
    for m in re.finditer(r'<img[^>]+alt="([^"]*)"[^>]*src="(https://img\.maplerhouse\.com/[^"]+)"', seg):
        alt, url = m.group(1), m.group(2)
        um = re.search(r"/guide-assets/[^/]+/([^/]+)/", url)
        module = um.group(1) if um else "other"
        out.append((module, alt, url))
    return out


def download(cid, module, alt, url, idx):
    data = get(url)
    # 不信任 URL 后缀，按魔数判定真实格式
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        ext = "png"
    elif data[:2] == b"\xff\xd8":
        ext = "jpg"
    elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        ext = "webp"
    else:
        ext = "png"
    name = f"{cid}-{module}-{idx}.{ext}"
    (IMG_DIR / name).write_bytes(data)
    return name


def main():
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    ids = class_ids()
    print(f"扫描 {len(ids)} 个职业...")
    found = {}
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(guide_images, cid): cid for cid in ids}
        for fut in as_completed(futs):
            cid = futs[fut]
            try:
                imgs = fut.result()
                if imgs:
                    found[cid] = imgs
            except Exception as e:
                print("  扫描失败", cid, type(e).__name__, str(e)[:60])
    print(f"已发布攻略的职业：{len(found)}")

    items = {}
    fails = []
    for cid in sorted(found):
        imgs = found[cid]
        # 同模块多图时串行下载，避免同名冲突
        per_module = {}
        entries = []
        for module, alt, url in imgs:
            idx = per_module.get(module, 0)
            per_module[module] = idx + 1
            try:
                name = download(cid, module, alt, url, idx)
            except Exception as e:
                fails.append((cid, module, url, str(e)[:60]))
                continue
            info = MODULE_INFO.get(module, {"zh": alt or "攻略图", "desc": ""})
            entries.append({
                "module": module,
                "title": alt or info["zh"],
                "desc": info["desc"],
                "src": f"assets/img/class-guides/{name}",
                "origin": url,
            })
        if entries:
            items[cid] = entries
            print(f"  {cid}: {len(entries)} 张")

    payload = {
        "source": "maplerhouse.com/zh-cn（社区攻略图片，图内英文为原作者内容，本站提供中文模块解读）",
        "updatedAt": time.strftime("%Y-%m-%d"),
        "terms": TERMS,
        "items": items,
    }
    OUT.write_text(
        "/* 职业攻略图：图片本地化，图内英文保留原样，中文模块解读由本站提供 */\n"
        "window.CLASS_GUIDES = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    total = sum(len(v) for v in items.values())
    print(f"完成：{len(items)} 职业 / {total} 张图 -> {OUT}")
    if fails:
        print(f"失败 {len(fails)} 张：")
        for f in fails[:10]:
            print("  ", f)


if __name__ == "__main__":
    main()
