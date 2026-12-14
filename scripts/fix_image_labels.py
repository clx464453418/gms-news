"""后处理：修复「英文图注 + 中文商品名」重复排版。

根因：fetch_news.py 的 wide = not bool(label_en)，官网部分商品图没有 labelEn，
图注只能从 alt 清洗出英文；而真正的中文商品名在紧跟的 p 块里（textEn 是英文、text 是中文）。
于是页面出现「英文图注 + 中文商品名」重复。

规则：img.labelEn 为空 且 下一块是 p 且 p.textEn 与 img.label/alt 前缀匹配
      -> 用 p.text 回填 img.label，wide=False，并标记 labelFixed=True。
不重新翻译、不重跑抓取，直接改 news.json / news.js。
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JSON = ROOT / "data" / "news.json"
JS = ROOT / "data" / "news.js"


def norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", (s or "").lower())).strip()


def prefix_match(img_en, p_en):
    """p.textEn 应为 img 标签的前缀（官网图片 alt 末尾常带日期/活动后缀）。"""
    a, b = norm(img_en), norm(p_en)
    if not a or not b:
        return False
    return a.startswith(b[:28]) or b.startswith(a[:28])


def main():
    data = json.loads(JSON.read_text(encoding="utf-8"))
    fixed = 0
    for art in data["articles"]:
        blocks = art.get("bodyBlocks") or []
        for i, b in enumerate(blocks[:-1]):
            if b.get("type") != "img" or b.get("labelEn"):
                continue
            nxt = blocks[i + 1]
            if nxt.get("type") != "p" or not nxt.get("text") or not nxt.get("textEn"):
                continue
            if not prefix_match(b.get("label") or b.get("alt") or "", nxt["textEn"]):
                continue
            if not re.search(r"[\u4e00-\u9fa5]", nxt["text"]):
                continue
            b["label"] = nxt["text"]
            b["wide"] = False
            b["labelFixed"] = True
            # 该段落只是英文商品名的中文对照，图注已承接，标记移除避免重复
            nxt["_dropDuplicateAfterImg"] = True
            fixed += 1
    # 移除被标记的重复段落（保留 ind 递增倒序删，避免索引错乱）
    for art in data["articles"]:
        blocks = art.get("bodyBlocks") or []
        art["bodyBlocks"] = [b for b in blocks if not b.get("_dropDuplicateAfterImg")]
    JSON.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    JS.write_text(
        "/* 自动生成，请勿手改；运行 scripts/fetch_news.py 更新 */\n"
        "window.GMS_NEWS = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    print("fixed labels:", fixed, "->", JSON.name, "/", JS.name)


if __name__ == "__main__":
    main()
