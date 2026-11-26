#!/usr/bin/env python3
"""生成 HEXA 六转规划器数据：54 职业技能节点 + 中文译名 + 成本表。

数据来源：职业/技能节点结构从 mapleisland.app 前端数据块提取（非官方，供参考），
成本表依据公开 HEXA Matrix 规则（Origin 4400/145、Mastery 2252/83、Boost 3383/123、Common 6268/208）。
技能中文名由 DeepSeek 翻译，带缓存。
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
RAW = DATA / "_hexa_classes_raw.json"
COMMON_RAW = DATA / "_hexa_common_raw.json"
COMMON_BOOST_RAW = DATA / "_hexa_common_boost_raw.json"
OUT = DATA / "hexa.js"
CACHE = DATA / "hexa_i18n_cache.json"
ICON_DIR = ROOT / "assets" / "hexa-icons"
ICON_BASE = "https://mapleisland.app"

JOB_ZH = {
    "Warrior": "战士", "Magician": "法师", "Bowman": "弓箭手",
    "Thief": "飞侠", "Pirate": "海盗", "Thief / Pirate": "飞侠/海盗",
}
FAMILY_ZH = {
    "Explorers": "冒险家", "Cygnus Knights": "希纳斯骑士团", "Heroes": "英雄",
    "Resistance": "反抗军", "Nova": "诺巴", "Flora": "弗罗拉", "Sengoku": "战国",
    "Anima": "阿尼玛", "Transcendent": "超越者", "Shine": " shines", "Demon": "恶魔",
    "Friends World": "好友世界", "Jianghu": "江湖", "Zero": "零",
}
CLASS_ZH = {
    "hero": "英雄", "paladin": "圣骑士", "dark-knight": "黑骑士",
    "dawn-warrior": "魂骑士", "mihile": "米哈尔", "aran": "战神",
    "blaster": "爆枪手", "demon-slayer": "恶魔猎手", "demon-avenger": "恶魔复仇者",
    "kaiser": "凯撒", "adele": "阿黛尔", "hayato": "剑豪", "ren": "忍者",
    "zero": "零", "erel-light": "埃尔之光",
    "arch-mage-fire-poison": "火毒大魔导士", "arch-mage-ice-lightning": "冰雷大魔导士",
    "bishop": "主教", "blaze-wizard": "炎术士", "evan": "伊文", "luminous": "路西德",
    "battle-mage": "战斗法师", "illium": "伊利姆", "kanna": "阴阳师",
    "lara": "拉拉", "kinesis": "超能力者", "lynn": "琳", "sia-astelle": "希娅·阿斯特尔",
    "lethe": "莱特",
    "bow-master": "弓箭手", "marksman": "弩箭手", "pathfinder": "游侠",
    "wind-archer": "风灵使者", "mercedes": "精灵游侠", "wild-hunter": "豹弩游侠", "kain": "凯因",
    "night-lord": "夜使者", "shadower": "影武者", "dual-blade": "双刀",
    "night-walker": "暗影双刀", "phantom": "幻影", "cadena": "卡蒂娜",
    "khali": "卡莉", "hoyoung": "虎影",
    "buccaneer": "船长", "corsair": "骑士团船长", "cannoneer": "炮手",
    "thunder-breaker": "狂龙战士", "shade": "影魂异人", "mechanic": "机械师",
    "angelic-buster": "天使破坏者", "ark": "亚克", "mo-xuan": "墨玄", "xenon": "xenon",
}

# 满级(0->30)成本：fragments=碎片, erda=索尔艾尔达(大核)
COST_MAX = {
    "origin": {"fragments": 4400, "erda": 145},
    "ascent": {"fragments": 4500, "erda": 150},
    "mastery": {"fragments": 2252, "erda": 83},
    "boost": {"fragments": 3383, "erda": 123},
    "common": {"fragments": 6268, "erda": 208},
}
# 分段成本（1-10 / 11-20 / 21-30），用于按目标等级估算
COST_TIERS = {
    # Origin 1 级免费赠送，1->10 实际 580 碎片 / 25 大核；三段合计对齐满级 4400/145
    "origin":   {"fragments": [580, 1221, 2599], "erda": [25, 38, 82]},
    "ascent":   {"fragments": [735, 1245, 2520], "erda": [25, 40, 85]},
    "mastery":  {"fragments": [355, 605, 1292], "erda": [13, 23, 47]},
    "boost":    {"fragments": [535, 905, 1943], "erda": [20, 34, 69]},
    "common":   {"fragments": [990, 1680, 3598], "erda": [33, 56, 119]},
}


def translate_texts(texts: list[str]) -> list[str]:
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    cache: dict[str, str] = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
    out = [cache.get(t, "") for t in texts]
    todo = [t for t, v in zip(texts, out) if not v]
    if not todo or not key:
        return [v or t for v, t in zip(out, texts)]
    try:
        from openai import OpenAI
    except ImportError:
        return [v or t for v, t in zip(out, texts)]
    client = OpenAI(api_key=key, base_url="https://api.deepseek.com")
    BATCH = 20
    for start in range(0, len(todo), BATCH):
        chunk = todo[start:start + BATCH]
        numbered = "\n".join(f"[{i}] {t}" for i, t in enumerate(chunk))
        prompt = (
            "你是冒险岛国际服资深翻译。把下面的职业技能名翻译成中文，保持 [编号]。\n"
            "要求：专有名词用国服/中文玩家常用译名；技能名简洁；只输出译文，不解释。\n\n"
            + numbered
        )
        result = ""
        for attempt in range(3):
            try:
                resp = client.chat.completions.create(
                    model="deepseek-chat",
                    messages=[{"role": "user", "content": prompt}],
                    temperature=0.2,
                    extra_body={"thinking": {"type": "disabled"}},
                )
                result = resp.choices[0].message.content or ""
                break
            except Exception as exc:  # noqa: BLE001
                print(f"  [warn] 翻译失败({attempt+1}/3): {exc}", file=sys.stderr)
                if attempt < 2:
                    time.sleep(2 * (attempt + 1))
        parsed: dict[int, str] = {}
        for line in result.splitlines():
            m = re.match(r"^\s*\[(\d+)\]\s*(.*)$", line)
            if m:
                parsed[int(m.group(1))] = m.group(2).strip()
        for i, t in enumerate(chunk):
            if parsed.get(i):
                cache[t] = parsed[i]
        print(f"  技能名 {start + len(chunk)}/{len(todo)}")
    CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    return [cache.get(t, t) for t in texts]


def collect_icon_paths(raw: list[dict], common: list[dict]) -> list[str]:
    paths: set[str] = set()
    for c in raw:
        for n in c["nodes"]:
            if n.get("imagePath"):
                paths.add(n["imagePath"])
            for s in n.get("skills", []):
                for p in s.get("imagePaths", []):
                    paths.add(p)
    for n in common:
        if n.get("imagePath"):
            paths.add(n["imagePath"])
        for s in n.get("skills", []):
            for p in s.get("imagePaths", []):
                paths.add(p)
    return sorted(paths)


def download_one(path: str) -> tuple[str, str]:
    """下载单个图标到本地；失败时回退到官网外链。返回 (原始路径, 前端可用 src)。"""
    dest = ICON_DIR / path.lstrip("/")
    local_src = dest.relative_to(ROOT).as_posix()
    if dest.exists() and dest.stat().st_size > 20:
        return path, local_src
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(ICON_BASE + path, headers={"User-Agent": "Mozilla/5.0"})
    try:
        data = urllib.request.urlopen(req, timeout=20).read()
        if len(data) < 20:
            raise ValueError("image too small")
        dest.write_bytes(data)
        return path, local_src
    except Exception as exc:  # noqa: BLE001
        print(f"  [warn] 图标下载失败 {path}: {exc}", file=sys.stderr)
        return path, ICON_BASE + path


def download_icons(paths: list[str]) -> dict[str, str]:
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    result: dict[str, str] = {}
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = [pool.submit(download_one, p) for p in paths]
        for done, future in enumerate(as_completed(futures), 1):
            p, src = future.result()
            result[p] = src
            if done % 200 == 0:
                print(f"  图标 {done}/{len(paths)}")
    return result


def build_nodes(raw_nodes: list[dict], zmap: dict[str, str], icon_map: dict[str, str]) -> list[dict]:
    out = []
    for n in raw_nodes:
        skills = []
        for s in n.get("skills", []):
            sp = (s.get("imagePaths") or [""])[0]
            skills.append({
                "label": zmap.get(s["label"], s["label"]),
                "labelEn": s["label"],
                "image": icon_map.get(sp, ICON_BASE + sp if sp else ""),
            })
        ip = n.get("imagePath", "")
        out.append({
            "id": n["id"],
            "type": n["type"],
            "labelEn": n["label"],
            "label": zmap.get(n["label"], n["label"]),
            "image": icon_map.get(ip, ICON_BASE + ip if ip else ""),
            "skills": skills,
        })
    return out


def main() -> int:
    if not RAW.exists():
        print(f"[error] 缺少原始数据: {RAW}")
        return 1
    raw = json.loads(RAW.read_text(encoding="utf-8"))
    print(f"职业数据: {len(raw)} 个职业")

    common = json.loads(COMMON_RAW.read_text(encoding="utf-8")) if COMMON_RAW.exists() else []
    print(f"通用节点: {len(common)} 个")

    # 职业专属通用核心（参考站模块 237128），按 classIds 分配给对应职业
    common_boost = json.loads(COMMON_BOOST_RAW.read_text(encoding="utf-8")) if COMMON_BOOST_RAW.exists() else []
    boost_by_class: dict[str, list[dict]] = {}
    for cb in common_boost:
        node = {
            "id": cb["id"], "type": "common", "category": "common",
            "label": cb["label"], "imagePath": cb["imagePath"],
            "skills": [{"label": cb["label"], "imagePaths": [cb["imagePath"]]}],
        }
        for cid in cb["classIds"]:
            boost_by_class.setdefault(cid, []).append(node)
    print(f"职业专属通用核心: {len(common_boost)} 个")
    raw_ext = [dict(c, nodes=list(c["nodes"]) + boost_by_class.get(c["id"], [])) for c in raw]

    # 收集所有技能名（节点名 + 子技能名）批量翻译
    labels: list[str] = []
    for c in raw_ext:
        for n in c["nodes"]:
            labels.append(n["label"])
            labels.extend(s["label"] for s in n.get("skills", []))
    for n in common:
        labels.append(n["label"])
        labels.extend(s["label"] for s in n.get("skills", []))
    labels = list(dict.fromkeys(labels))
    print(f"翻译 {len(labels)} 个技能名...")
    zh = translate_texts(labels)
    zmap = dict(zip(labels, zh))

    # 下载技能图标到本地（失败回退外链）
    paths = collect_icon_paths(raw_ext, common)
    print(f"下载 {len(paths)} 张技能图标...")
    icon_map = download_icons(paths)
    failed = sum(1 for p, src in icon_map.items() if src.startswith("http"))
    print(f"图标就位：本地 {len(paths) - failed} 张，外链回退 {failed} 张")

    common_nodes = build_nodes(common, zmap, icon_map)
    classes = []
    for c in raw_ext:
        nodes = build_nodes(c["nodes"], zmap, icon_map) + common_nodes
        # 职业卡图片沿用 MapleIsland 的做法：取该职业首个 Origin 起源技能图标
        origin_image = next((n["image"] for n in nodes if n["type"] == "origin" and n["image"]), "")
        classes.append({
            "id": c["id"],
            "nameEn": c["name"],
            "name": CLASS_ZH.get(c["id"], c["name"]),
            "job": JOB_ZH.get(c["jobCategory"], c["jobCategory"]),
            "family": FAMILY_ZH.get(c["family"], c["family"]),
            "image": origin_image,
            "nodes": nodes,
        })

    payload = {
        "site": "HEXA 六转技能规划器",
        "source": "https://mapleisland.app/hexa",
        "costMax": COST_MAX,
        "costTiers": COST_TIERS,
        "classes": classes,
    }
    OUT.write_text(
        "/* 自动生成，请勿手改；运行 scripts/build_hexa.py 更新 */\n"
        "window.HEXA_DATA = " + json.dumps(payload, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    print(f"✅ 已生成 {OUT} ({OUT.stat().st_size // 1024} KB, {len(classes)} 职业)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
