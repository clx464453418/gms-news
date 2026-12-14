"""按 17 篇攻略主题，从官网图片索引里挑候选图（只输出，不写库）。"""
import json
import re
from collections import OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IDX = json.loads((ROOT / "data" / "guide_image_index.json").read_text(encoding="utf-8"))["images"]

# 每篇攻略 -> (强关键词 [命中 alt 加分高], 弱关键词 [命中文件名/文章名也可])
TOPICS = OrderedDict([
    ("quanah", (["quanah", "inspector", "battlesim", "proving field", "libae", "event world"], ["quanah", "event"])),
    ("sunny-sunday", (["sunny sunday", "sunday", "ability reset", "spell trace", "star force 1+1"], ["sunday", "sunny"])),
    ("grind-270", (["proving ground", "training", "grinding", "combo kill", "monster park"], ["exp", "level"])),
    ("equipment-preset", (["preset", "equipment setup", "gear setup"], ["equipment", "setup"])),
    ("familiar-slots", (["familiar", "badge", "familiar slot"], ["familiar"])),
    ("familiar-sets", (["familiar card", "badge", "familiar set"], ["familiar", "card pack"])),
    ("familiar-points", (["familiar points", "familiar essence", "familiar card pack"], ["familiar", "essence"])),
    ("drop-rate", (["drop rate", "meso obtained", "boss drop", "item drop"], ["drop", "meso"])),
    ("drop-cap-60", (["meso bag", "drop rate", "cap", "coin pouch"], ["drop", "meso", "pouch"])),
    ("five-meso-three-drop", (["meso obtained", "item drop rate", "meso drop", "wealth"], ["meso", "drop"])),
    ("opening-bottle", (["wealth acquisition", "wap", "meso potion"], ["meso", "potion"])),
    ("star-core-restoration", (["star core", "star shard", "restoration", "star force"], ["star", "restore"])),
    ("whisper-crystal", (["whisper crystal", "darkness crystal", "crystal shard", "fabian"], ["crystal", "fabric"])),
    ("traits-priority", (["traits", "charm", "ambition", "insight", "willpower", "emotion"], ["trait", "charm"])),
    ("genesis-pass", (["genesis pass", "darkness trace", "genesis"], ["pass", "genesis"])),
    ("genesis-unlock", (["genesis weapon", "genesis raid", "black mage", "commander"], ["genesis", "weapon"])),
    ("epic-dungeons", (["epic dungeon", "angler company", "nightmare", "near heaven", "sol erda"], ["dungeon", "erda"])),
])


def score(rec, strong, weak):
    alt = (rec.get("alt") or "").lower()
    src = rec.get("src", "").lower().split("/")[-1]
    art = (rec.get("articleName") or "").lower()
    s = 0
    for w in strong:
        if w in alt:
            s += 10
        elif w in src:
            s += 6
        elif w in art:
            s += 3
    for w in weak:
        if w in alt:
            s += 3
        elif w in src:
            s += 2
    # 过滤明显是商城促销/时装的图（除非强命中）
    if s < 10 and any(x in alt + src for x in ["cash shop", "sale", "coupon", "hair", "face", "outfit", "charge", "black friday"]):
        s = 0
    return s


for topic, (strong, weak) in TOPICS.items():
    scored = []
    seen = set()
    for r in IDX:
        sc = score(r, strong, weak)
        if sc <= 0 or r["src"] in seen:
            continue
        seen.add(r["src"])
        scored.append((sc, r))
    scored.sort(key=lambda x: -x[0])
    print(f"\n## {topic} — {len(scored)} candidates")
    for sc, r in scored[:8]:
        alt = (r.get("alt") or "")[:52]
        print(f"  {sc:3d} [{r['article']}] {alt} | {r['src'].split('/')[-1][:78]}")
