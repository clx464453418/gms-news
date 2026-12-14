# -*- coding: utf-8 -*-
"""把 _en_all.json（图→英文原句）与 _translations.json（英文→中文）合并，
生成前端用的 data/guide_translations.js。

输出格式：window.GUIDE_TRANS = { "文件名.png": [["英文", "中文"], ...], ... }
"""
import json
import re
from pathlib import Path

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
EN = BASE / "_en_all.json"
TRANS = BASE / "_translations.json"
OUT = ROOT / "data" / "guide_translations.js"


def main():
    en = json.loads(EN.read_text(encoding="utf-8"))
    trans = json.loads(TRANS.read_text(encoding="utf-8"))

    out = {}
    total = 0
    for fname, lines in en.items():
        pairs = []
        seen = set()
        for s in lines:
            s = str(s).strip()
            if not s or s == "[unclear]":
                continue
            if re.fullmatch(r"[\d\s\-\.➤>]+", s):
                continue
            if re.match(r"^https?://", s):
                continue
            if s in seen:
                continue
            seen.add(s)
            zh = trans.get(s, "").strip()
            if not zh or zh == s:
                # 没翻出来或直通的（纯数字/字母）跳过，避免无效条目
                if re.fullmatch(r"[\d\s\-\.➤>A-Za-z]{1,3}", s):
                    continue
                zh = zh or s
            pairs.append([s, zh])
        if pairs:
            out[fname] = pairs
            total += len(pairs)

    header = ("/* 攻略图内英文→中文逐句对照：英文原句由社区攻略图人工抄录，"
              "中文由本站翻译（技能名保留英文+中文注释，非官方，以游戏内为准）*/\n")
    body = "window.GUIDE_TRANS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n"
    OUT.write_text(header + body, encoding="utf-8")
    print("WROTE", OUT)
    print("images:", len(out), "pairs:", total, "size:", OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
