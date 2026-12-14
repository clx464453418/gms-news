#!/usr/bin/env python3
"""抓取 GMS 官网英文资讯 -> DeepSeek 翻译 -> 生成前端用的 news.json.

用法:
    D:\\python\\python.exe scripts/fetch_news.py            # 增量更新（默认抓 30 条）
    D:\\python\\python.exe scripts/fetch_news.py --limit 60  # 抓 60 条
    D:\\python\\python.exe scripts/fetch_news.py --all-body  # 全量翻译正文（所有条目）
    D:\\python\\python.exe scripts/fetch_news.py --no-translate  # 只抓不翻

环境变量: DEEPSEEK_API_KEY（必填，用于翻译）
"""
from __future__ import annotations

import argparse
import html as html_lib
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

import urllib.request

# VBS 启动的控制台是 GBK 编码，print 里的 emoji（✅/⚠️）会抛 UnicodeEncodeError
# 导致更新「看似跑完却退出码 1」。强制 stdout/stderr 用 UTF-8，写盘本来就是 UTF-8。
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        try:
            _stream.reconfigure(encoding="utf-8", errors="replace")
        except (ValueError, OSError):
            pass

BASE = "https://g.nexonstatic.com/maplestory/cms/v1"
ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
CACHE_FILE = DATA_DIR / "translation_cache.json"
OUT_FILE = DATA_DIR / "news.json"
JS_FILE = DATA_DIR / "news.js"

CATEGORY_ZH = {
    "general": "综合公告",
    "update": "版本更新",
    "sale": "商城特惠",
    "events": "活动",
    "community": "社区",
    "maintenance": "维护公告",
}

# 游戏术语表：让翻译统一，避免机翻把职业/系统名翻乱
GLOSSARY = """MapleStory=冒险岛; GMS=国际服; Global MapleStory=冒险岛国际服;
Mapler=岛民; Maple World=枫之谷世界; Black Mage=黑魔法师;
Lethe=莱特; Quanah=夸纳; Challenger World=挑战者世界;
Hyper Burning=超级燃烧; Hyper Blink=超级闪烁; Beyond Burning=超越燃烧;
Item Burning=道具燃烧; Burning World=燃烧世界;
V Matrix=V矩阵; HEXA Matrix=HEXA矩阵; V Skill=V技能; HEXA Skill=HEXA技能;
Arcane Force=神秘之力; Autonomous Force=自律之力;
Boss Rush=BOSS Rush; Party Play=组队;
Nexon= Nexon; Cash Shop=商城; Maple Points=枫叶点;
Potential=潜在能力; Bonus Potential=附加潜在能力; Star Force=星之力;
Cubing=魔方; Wonder Black Pet=奇迹黑宠;
Familiar=怪怪卡; Legion=联盟; Union=联盟;
Erda=艾尔达; Sol Erda=索尔艾尔达; Erda Nova=艾尔达新星;
Genesis Pass=创世通行证; Maple Pass=枫叶通行证;
Patch Notes=更新公告; Known Issues=已知问题; Scheduled Maintenance=例行维护;
World Leap=世界跳跃; 6th Job=六转; Solo Progress=单人成长;
Battlesim=战斗模拟; Proving Fields=试炼场; Inspectors=检视官;
Libae's Supercharged Equipment=莉贝超载装备; Jewel=宝石; Orb=宝珠;
"""


def http_get_json(url: str, timeout: int = 60) -> object:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 GMSNewsReader/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


class _BodyExtractor(HTMLParser):
    """把官网正文 HTML 抽成干净的纯文本，保留标题/列表/段落结构。"""

    SKIP = {"script", "style", "noscript", "iframe", "svg"}
    BLOCK = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section"}
    HEADING = {"h1": "## ", "h2": "## ", "h3": "### ", "h4": "#### ", "h5": "#### ", "h6": "#### "}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.skip_depth = 0
        self.heading_prefix = ""

    def handle_starttag(self, tag: str, attrs: list) -> None:
        if tag in self.SKIP:
            self.skip_depth += 1
            return
        if self.skip_depth:
            return
        if tag in self.HEADING:
            self.heading_prefix = self.HEADING[tag]
        elif tag == "li":
            self.parts.append("\n- ")
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in self.SKIP:
            self.skip_depth = max(0, self.skip_depth - 1)
            return
        if self.skip_depth:
            return
        if tag in self.HEADING:
            self.heading_prefix = ""
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data: str) -> None:
        if self.skip_depth:
            return
        text = data.strip()
        if not text:
            return
        if self.heading_prefix:
            self.parts.append("\n" + self.heading_prefix + text + "\n")
        else:
            self.parts.append(text + " ")

    def text(self) -> str:
        raw = "".join(self.parts)
        raw = re.sub(r"[ \t]+", " ", raw)
        raw = re.sub(r" *\n *", "\n", raw)
        raw = re.sub(r"\n{3,}", "\n\n", raw)
        return raw.strip()


def _is_show_image(src: str, alt: str) -> bool:
    """剔除道具图标/装饰元素；gif 动图（椅子、坐骑展示）保留。"""
    hay = (src + " " + alt).lower()
    return not bool(re.search(r"(^|[-_/])icon([-_/.]|$)|icon-|logo|spacer|button|placeholder", hay))


class _ImageGroupExtractor(HTMLParser):
    """按正文原始结构抽取图片：记录每张图所属的分组标题(h1~h6)和紧随其后的商品名(<p>内文本)。

    官网商城文章的典型结构：
        <h3>Male Hair Styles</h3>
        <p><img ...>Romantic Writer Hair (<strong>NEW!</strong>)</p>
    因此图片的 alt 是英文描述，而它后面紧跟的文字才是商品名——两者必须一起保存，
    否则前端只剩一堆无标注的图，无法对应商品。
    """

    HEAD = {"h1", "h2", "h3", "h4", "h5", "h6"}
    SKIP = {"script", "style", "noscript"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.group = ""
        self._heading_buf: list[str] = []
        self._in_heading = False
        self._pending: dict | None = None
        self.items: list[dict] = []
        self._skip = 0

    def handle_starttag(self, tag: str, attrs: list) -> None:
        if tag in self.SKIP:
            self._skip += 1
            return
        if self._skip:
            return
        d = dict(attrs)
        if tag in self.HEAD:
            self._in_heading = True
            self._heading_buf = []
        elif tag == "img":
            if self._pending is not None:
                self.items.append({**self._pending, "groupEn": self.group})
                self._pending = None
            src = (d.get("src") or "").strip()
            alt = html_lib.unescape(d.get("alt") or "").strip()
            if src.startswith("http") and _is_show_image(src, alt):
                self._pending = {"src": src, "alt": alt, "labelEn": ""}

    def handle_endtag(self, tag: str) -> None:
        if tag in self.SKIP:
            self._skip = max(0, self._skip - 1)
            return
        if self._skip:
            return
        if tag in self.HEAD:
            self.group = re.sub(r"\s+", " ", "".join(self._heading_buf)).strip()
            self._in_heading = False
        elif tag in {"p", "div", "li"} and self._pending is not None:
            self.items.append({**self._pending, "groupEn": self.group})
            self._pending = None

    def handle_data(self, data: str) -> None:
        if self._skip:
            return
        if self._in_heading:
            self._heading_buf.append(data)
            return
        if self._pending is not None:
            t = re.sub(r"\s+", " ", data).strip()
            if t:
                self._pending["labelEn"] = (self._pending["labelEn"] + " " + t).strip()


def extract_image_groups(raw_html: str, max_images: int = 300) -> list[dict]:
    """抽取「分组 -> 商品图卡」结构，去重并限量；商品名为图片后紧跟的正文文字。"""
    p = _ImageGroupExtractor()
    try:
        p.feed(raw_html or "")
    except Exception:  # noqa: BLE001
        return []
    seen: set[str] = set()
    out: list[dict] = []
    for it in p.items:
        if it["src"] in seen:
            continue
        seen.add(it["src"])
        label = re.sub(r"\s*\bNEW!\b\s*", " NEW!", it["labelEn"], flags=re.I).strip()
        out.append({
            "src": it["src"],
            "alt": it["alt"],
            "labelEn": label,
            "groupEn": it["groupEn"] or "其他配图",
        })
        if len(out) >= max_images:
            break
    return out


def translate_image_groups(groups: list[dict], client, cache: dict) -> list[dict]:
    """把分组名与商品名翻译成中文（批量+缓存），保留英文原文供核对。"""
    if not client or not groups:
        return [{**g, "label": g["labelEn"] or g["alt"], "group": g["groupEn"]} for g in groups]
    texts: list[str] = []
    for g in groups:
        texts.append(g["groupEn"])
        if g["labelEn"]:
            texts.append(g["labelEn"])
    texts = list(dict.fromkeys(texts))
    zh = translate_texts(texts, client, cache)
    zmap = dict(zip(texts, zh))
    result = []
    for g in groups:
        group_zh = zmap.get(g["groupEn"]) or g["groupEn"]
        label_zh = zmap.get(g["labelEn"]) if g["labelEn"] else ""
        if not label_zh:
            # 无商品名的图（如活动横幅）用 alt 兜底，不额外花钱
            label_zh = re.sub(r"\b(MapleStory|GMS)\b", "", g["alt"], flags=re.I).strip() or "资讯配图"
        result.append({**g, "label": label_zh, "group": group_zh})
    return result


def extract_images(raw_html: str, max_images: int = 300) -> list[dict]:
    """兼容旧字段：扁平图片列表（从分组结构派生，含中文商品名）。"""
    return extract_image_groups(raw_html, max_images)


class _RichBodyExtractor(HTMLParser):
    """把官网正文解析成有序块：标题/段落/列表/图片。

    官网图片不只在 <p> 里：商城文章是「<p><img>商品名</p>」，
    patch notes 则大量出现在 <div>/<span>/<td> 里（界面截图、角色立绘、
    技能图标等）。本解析器统一按 HTML 原始顺序输出图片块，保证图文混排。

    为避免刷屏，尺寸 <=40px 的小图标（技能图标、徽章）不单独成块。
    <p> 内的图沿用旧逻辑：图块带紧跟其后的文字作 label（商品名）。
    """

    HEAD = {"h1", "h2", "h3", "h4", "h5", "h6"}
    SKIP = {"script", "style", "noscript"}
    SMALL_ICON_MAX = 40  # <=40px 视为装饰图标，不单独成块

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.blocks: list[dict] = []
        self.stack: list[dict] = []
        self._skip = 0
        self.pending_imgs: list[dict] = []

    def handle_starttag(self, tag: str, attrs: list) -> None:
        if tag in self.SKIP:
            self._skip += 1
            return
        if self._skip:
            return
        d = dict(attrs)
        self.stack.append({"tag": tag, "buf": "", "img": None, "p_consumed": False})
        if tag == "img":
            src = (d.get("src") or "").strip()
            alt = html_lib.unescape(d.get("alt") or "").strip()
            hay = (src + " " + alt).lower()
            if not (src.startswith("http") and _is_show_image(src, alt)):
                return
            try:
                w = int(d.get("width") or 0)
                h = int(d.get("height") or 0)
            except (TypeError, ValueError):
                w = h = 0
            # 无尺寸属性的装饰图标也按 alt/路径特征过滤
            tiny = (w and h and w <= self.SMALL_ICON_MAX and h <= self.SMALL_ICON_MAX) or \
                (not w and re.search(r"icon|symbol|badge|mark", hay))
            if tiny:
                return
            # <p>/<li> 内的图：挂到该节点，闭合时带文字 label 输出（商城文章）
            host = next((n for n in reversed(self.stack[:-1]) if n["tag"] in ("p", "li")), None)
            if host is not None:
                host["img"] = {"src": src, "alt": alt}
            else:
                # div/span/td 里的图（patch notes 主体）：暂存，遇到下一个文字块时按顺序吐出
                self.pending_imgs.append({"src": src, "alt": alt})

    def _flush_pending(self) -> None:
        if not self.pending_imgs:
            return
        # 去重：同一 src 只留一次
        seen = {b.get("src") for b in self.blocks if b.get("type") == "img"}
        for im in self.pending_imgs:
            if im["src"] in seen:
                continue
            seen.add(im["src"])
            self.blocks.append({"type": "img", **im, "labelEn": ""})
        self.pending_imgs = []

    def handle_endtag(self, tag: str) -> None:
        if tag in self.SKIP:
            self._skip = max(0, self._skip - 1)
            return
        if self._skip or not self.stack:
            return
        idx = next((i for i in range(len(self.stack) - 1, -1, -1) if self.stack[i]["tag"] == tag), None)
        if idx is None:
            return
        node = self.stack[idx]
        self.stack = self.stack[:idx]
        txt = re.sub(r"\s+", " ", node["buf"]).strip()
        if tag in self.HEAD:
            if txt:
                self._flush_pending()
                self.blocks.append({"type": "h", "level": int(tag[1]), "textEn": txt})
        elif tag == "p":
            if node.get("img") is not None:
                self._flush_pending()
                self.blocks.append({"type": "img", **node["img"], "labelEn": txt})
                if self.stack:
                    self.stack[-1]["p_consumed"] = True
            elif txt:
                self._flush_pending()
                self.blocks.append({"type": "p", "textEn": txt})
        elif tag == "li":
            if txt and not node.get("p_consumed"):
                self._flush_pending()
                self.blocks.append({"type": "li", "textEn": txt})
        elif tag == "table":
            # 表格结尾常紧跟角色立绘/截图，确保吐出
            self._flush_pending()

    def handle_data(self, data: str) -> None:
        if self._skip:
            return
        t = data.strip()
        if not t:
            return
        for n in self.stack:
            if n["tag"] not in ("img", "br"):
                n["buf"] += (" " if n["buf"] else "") + t


def extract_body_blocks(raw_html: str, max_blocks: int = 4000) -> list[dict]:
    """抽取正文有序块（含图片），供前端图文混排。"""
    p = _RichBodyExtractor()
    try:
        p.feed(raw_html or "")
        p._flush_pending()  # 收尾：吐出末尾还没跟到文字块的图
    except Exception:  # noqa: BLE001
        return []
    blocks = p.blocks[:max_blocks]
    # 过滤噪声块
    noise = re.compile(r"^(share|copy link|check out|read more|back to|previous|next|related)\b", re.I)
    return [b for b in blocks if not (b.get("textEn") and noise.match(b["textEn"]))]


def translate_body_blocks(blocks: list[dict], client, cache: dict) -> list[dict]:
    """翻译正文块中的文字（标题/段落/列表/图片商品名），保持顺序不变。"""
    if not blocks:
        return []
    if not client:
        return [{**b, "text": b.get("textEn", ""), "label": b.get("labelEn", "")} for b in blocks]
    texts: list[str] = []
    for b in blocks:
        if b["type"] == "img":
            if b.get("labelEn"):
                texts.append(b["labelEn"])
        elif b.get("textEn"):
            texts.append(b["textEn"])
    texts = list(dict.fromkeys(texts))
    zh = translate_texts(texts, client, cache)
    zmap = dict(zip(texts, zh))
    out = []
    for b in blocks:
        if b["type"] == "img":
            label_en = b.get("labelEn", "")
            label = zmap.get(label_en) if label_en else ""
            if not label:
                alt = b.get("alt", "")
                # alt 可能是英文文件名/时间戳，清洗后作标签
                alt = re.sub(r"\.(png|jpg|jpeg|gif|webp)$", "", alt, flags=re.I)
                alt = re.sub(r"\b(MapleStory|GMS|v\d+|[0-9]{6,})\b", "", alt, flags=re.I)
                alt = re.sub(r"[-_]+", " ", alt).strip()
                label = (zmap.get(alt) or alt or "资讯配图")
            # wide=True 表示无商品名的内容配图（正文大图），前端用通栏样式
            out.append({**b, "label": label, "wide": not bool(label_en)})
        else:
            out.append({**b, "text": zmap.get(b.get("textEn", ""), b.get("textEn", ""))})
    return out


def clean_body(raw_html: str, max_chars: int = 14000) -> str:
    parser = _BodyExtractor()
    try:
        parser.feed(raw_html)
        text = parser.text()
    except Exception:
        text = re.sub(r"<[^>]+>", " ", raw_html)
    # 去掉导航/版权噪声行
    noise = re.compile(r"^(share|copy link|check out|read more|back to|previous|next|related)\b", re.I)
    lines = [ln for ln in text.split("\n") if ln.strip() and not noise.match(ln.strip())]
    text = "\n".join(lines)
    return text[:max_chars]


def make_translator():
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    if not key:
        return None
    try:
        from openai import OpenAI
    except ImportError:
        print("[warn] 未安装 openai，跳过翻译", file=sys.stderr)
        return None
    return OpenAI(api_key=key, base_url="https://api.deepseek.com")


def translate_texts(texts: list[str], client, cache: dict) -> list[str]:
    """批量翻译，命中缓存的不重复调用，省钱。"""
    results: list[str] = []
    todo: list[tuple[int, str]] = []
    for i, t in enumerate(texts):
        cached = cache.get(t)
        if cached:
            results.append(cached)
        else:
            results.append("")
            todo.append((i, t))

    # 分批，避免单次请求过大
    BATCH = 12
    for start in range(0, len(todo), BATCH):
        chunk = todo[start:start + BATCH]
        numbered = "\n".join(f"[{k}] {t}" for k, (_, t) in enumerate(chunk))
        prompt = (
            "你是冒险岛国际服(GMS)中文资讯站的资深翻译。把下面的英文游戏资讯翻译成中文。\n"
            "要求：术语严格遵循术语表；保留 [编号] 标记；只输出翻译，不解释。\n\n"
            f"术语表：{GLOSSARY}\n\n"
            f"待翻译：\n{numbered}"
        )
        for attempt in range(3):
            try:
                resp = client.chat.completions.create(
                    model="deepseek-chat",
                    messages=[
                        {"role": "system", "content": "你是专业的游戏资讯翻译，输出准确、地道、简洁的简体中文。"},
                        {"role": "user", "content": prompt},
                    ],
                    temperature=0.2,
                    extra_body={"thinking": {"type": "disabled"}},
                )
                out = resp.choices[0].message.content or ""
                break
            except Exception as exc:  # noqa: BLE001
                print(f"[warn] 翻译请求失败({attempt + 1}/3): {exc}", file=sys.stderr)
                if attempt == 2:
                    out = ""
                else:
                    time.sleep(2 * (attempt + 1))
        parsed = _parse_numbered(out, len(chunk))
        for (idx, original), translated in zip(chunk, parsed):
            if translated:
                results[idx] = translated
                cache[original] = translated
        print(f"  translated {start + len(chunk)}/{len(todo)} (batch ok)")
    return results


def _parse_numbered(text: str, count: int) -> list[str]:
    """按 [n] 标记解析批量译文，支持标记后跟多行内容."""
    results = [""] * count
    current = -1
    for line in text.splitlines():
        m = re.match(r"^\s*\[(\d+)\]\s*(.*)$", line)
        if m:
            idx = int(m.group(1))
            if 0 <= idx < count:
                current = idx
                results[idx] = m.group(2).strip()
            else:
                current = -1
        elif current >= 0:
            results[current] += "\n" + line
    return [r.strip() for r in results]


def translate_long_text(text: str, client, cache: dict, chunk_chars: int = 2200) -> str:
    """长正文翻译：按段落分块，避免单次输出被截断；独立缓存前缀."""
    paras = text.split("\n")
    chunks: list[str] = []
    buf = ""
    for p in paras:
        if buf and len(buf) + len(p) + 1 > chunk_chars:
            chunks.append(buf.strip())
            buf = ""
        buf += p + "\n"
    if buf.strip():
        chunks.append(buf.strip())

    out: list[str] = []
    for ch in chunks:
        key = "body:" + ch
        if key in cache:
            out.append(cache[key])
            continue
        prompt = (
            "把下面的冒险岛国际服资讯正文完整翻译成中文，保持原有段落结构和换行。\n"
            "要求：术语严格遵循术语表；逐段翻译，不要总结、删减或补充；只输出译文，不要编号、前言或解释。\n\n"
            f"术语表：{GLOSSARY}\n\n正文：\n{ch}"
        )
        translated = ""
        for attempt in range(3):
            try:
                resp = client.chat.completions.create(
                    model="deepseek-chat",
                    messages=[
                        {"role": "system", "content": "你是专业的游戏资讯翻译，翻译准确、完整、地道，绝不总结删减。"},
                        {"role": "user", "content": prompt},
                    ],
                    temperature=0.2,
                    extra_body={"thinking": {"type": "disabled"}},
                )
                translated = (resp.choices[0].message.content or "").strip()
                break
            except Exception as exc:  # noqa: BLE001
                print(f"[warn] 正文翻译失败({attempt + 1}/3): {exc}", file=sys.stderr)
                if attempt < 2:
                    time.sleep(2 * (attempt + 1))
        cache[key] = translated
        out.append(translated)
    return "\n\n".join(out)


def slugify(title: str) -> str:
    s = title.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:80]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=30, help="抓取最新多少条（默认30）")
    ap.add_argument("--body-limit", type=int, default=8, help="翻译多少篇正文（默认8，控制成本）")
    ap.add_argument("--all-body", action="store_true", help="全量翻译正文（覆盖所有条目，忽略 --body-limit）")
    ap.add_argument("--no-translate", action="store_true", help="只抓取不翻译")
    args = ap.parse_args()

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    print("[1/5] 抓取官网资讯列表...")
    items = http_get_json(f"{BASE}/news")
    items = [x for x in items if x.get("name") and x.get("id")]
    items.sort(key=lambda x: x.get("liveDate", ""), reverse=True)
    items = items[: args.limit]
    print(f"      共 {len(items)} 条，最新：{items[0]['name'][:60]}")

    print("[2/5] 抓取正文..." + ("（全量）" if args.all_body else "（重要分类）"))
    detail_cache: dict[int, dict] = {}
    if args.all_body:
        body_targets = items[:]  # 全量：所有条目
    else:
        important = [x for x in items if x.get("category") in ("update", "general", "events")]
        body_targets = important[: args.body_limit + 6]
    for idx, it in enumerate(body_targets, 1):
        try:
            d = http_get_json(f"{BASE}/news/{it['id']}")
            detail_cache[it["id"]] = d
        except Exception as exc:  # noqa: BLE001
            print(f"      [warn] id={it['id']} 正文抓取失败: {exc}")
        if idx % 5 == 0:
            print(f"      {idx} 篇...")
    print(f"      正文就绪 {len(detail_cache)} 篇")

    cache: dict[str, str] = {}
    if CACHE_FILE.exists():
        try:
            cache = json.loads(CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            cache = {}

    client = None if args.no_translate else make_translator()
    galleries: list[list[dict]] = [[] for _ in items]
    body_blocks: list[list[dict]] = [[] for _ in items]
    if args.no_translate:
        print("[3/5] 跳过翻译（--no-translate）")
        titles_zh = [x["name"] for x in items]
        summaries_zh = [x.get("summary", "") for x in items]
        bodies_zh = [""] * len(items)
    else:
        if client is None:
            print("[warn] 无 DeepSeek Key，输出英文原文")
            titles_zh = [x["name"] for x in items]
            summaries_zh = [x.get("summary", "") for x in items]
            bodies_zh = [""] * len(items)
        else:
            print("[3/5] 翻译标题与摘要（DeepSeek，带缓存）...")
            titles_zh = translate_texts([x["name"] for x in items], client, cache)
            nonempty_summaries = [(i, x.get("summary", "")) for i, x in enumerate(items) if x.get("summary", "").strip()]
            summaries_zh = ["" for _ in items]
            if nonempty_summaries:
                trans_s = translate_texts([s for _, s in nonempty_summaries], client, cache)
                for (i, _), val in zip(nonempty_summaries, trans_s):
                    summaries_zh[i] = val

            if args.all_body:
                body_budget = len(items)
                print(f"[4/5] 翻译正文（全量，共 {len(items)} 篇）...")
            else:
                body_budget = args.body_limit
                print(f"[4/5] 翻译正文（前 {args.body_limit} 篇重要文章）...")
            bodies_zh = ["" for _ in items]
            done = 0
            for i, it in enumerate(items):
                if done >= body_budget:
                    break
                d = detail_cache.get(it["id"])
                if not d:
                    continue
                raw_body = clean_body(d.get("body", ""))
                if len(raw_body) < 80:
                    continue
                bodies_zh[i] = translate_long_text(raw_body, client, cache)
                done += 1
                print(f"      正文 {done}/{body_budget}: {it['name'][:50]}")

        # 图集：按官网原始结构抽取「分组 -> 商品图卡」，翻译商品名与分组名
        # 正文块：按官网顺序抽取「介绍文字 -> 图+商品名」，实现图文混排
        print("[4.5/5] 提取并翻译图集与图文正文（带缓存）...")
        for i, it in enumerate(items):
            d = detail_cache.get(it["id"])
            if not d:
                continue
            raw = d.get("body", "")
            grp = extract_image_groups(raw)
            if grp:
                galleries[i] = translate_image_groups(grp, client, cache)
            blocks = extract_body_blocks(raw)
            if blocks:
                body_blocks[i] = translate_body_blocks(blocks, client, cache)
        n_groups = sum(len(g) for g in galleries)
        n_blocks = sum(len(b) for b in body_blocks)
        print(f"      图卡 {n_groups} 张 / 分组 {len(set(x['group'] for g in galleries for x in g))} 个；正文块 {n_blocks} 个")

    CACHE_FILE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")

    print("[5/5] 生成 news.json...")
    articles = []
    for i, it in enumerate(items):
        cat = it.get("category", "general")
        date_raw = it.get("liveDate", "")
        date = date_raw[:10] if date_raw else ""
        thumb = it.get("imageThumbnail", "")
        image = ("https://g.nexonstatic.com" + thumb) if thumb.startswith("/media") else thumb
        d = detail_cache.get(it["id"])
        images = extract_images(d.get("body", "")) if d else []
        gallery = galleries[i]
        articles.append({
            "id": it["id"],
            "title": titles_zh[i] or it["name"],
            "titleEn": it["name"],
            "summary": summaries_zh[i] or it.get("summary", ""),
            "category": cat,
            "categoryZh": CATEGORY_ZH.get(cat, cat),
            "date": date,
            "image": image,
            "url": f"https://www.nexon.com/maplestory/news/{cat}/{it['id']}/{slugify(it['name'])}",
            "body": bodies_zh[i],
            "hasBody": bool(bodies_zh[i]),
            "images": images,
            "gallery": gallery,
            "bodyBlocks": body_blocks[i],
        })

    payload = {
        "site": "枫叶情报站 · GMS 国际服中文资讯",
        "source": "https://www.nexon.com/maplestory/news",
        "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "categories": CATEGORY_ZH,
        "articles": articles,
    }
    OUT_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    # 同时生成 JS 版本：前端用 <script> 加载，双击 HTML 即可打开，规避 file:// 下 fetch 的 CORS 限制
    JS_FILE.write_text(
        "/* 自动生成，请勿手改；运行 scripts/fetch_news.py 更新 */\n"
        "window.GMS_NEWS = " + json.dumps(payload, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    # 后处理：修复无 labelEn 商品图的「英文图注 + 中文商品名」重复。
    # 必须每次抓取后执行，否则开机自动更新会把历史的 51 处图注修复冲掉。
    try:
        from fix_image_labels import main as fix_labels
        fix_labels()
    except Exception as e:
        print(f"⚠️ 图注后处理失败（不影响抓取）: {type(e).__name__}: {e}")

    print(f"\n✅ 完成：{OUT_FILE} ({OUT_FILE.stat().st_size // 1024} KB, {len(articles)} 条)")
    print(f"✅ 前端数据：{JS_FILE} ({JS_FILE.stat().st_size // 1024} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
