#!/usr/bin/env python3
"""抓取 MapleIsland 的 HEXA 推荐加点路线（checkpoints），生成前端数据。

每个职业的推荐路线是一串有序 checkpoints：{nodeId, targetLevel, phase}，
按数组顺序加点就是官方社区推荐的升级顺序（参考 MapleScouter 数据）。
接口：https://mapleisland.app/api/hexa/recommendations/{classId}

用法:
    D:\\python\\python.exe scripts/fetch_hexa_routes.py           # 用本地缓存，缺失的才抓
    D:\\python\\python.exe scripts/fetch_hexa_routes.py --refresh # 强制重新抓全部
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
RAW = DATA / "_hexa_routes_raw.json"
OUT = DATA / "hexa_routes.js"
API = "https://mapleisland.app/api/hexa/recommendations/{cid}"


def fetch_one(cid: str) -> tuple[str, dict | None, str]:
    req = urllib.request.Request(API.format(cid=cid), headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return cid, data, ""
    except Exception as exc:  # noqa: BLE001
        return cid, None, str(exc)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true", help="强制重新抓取全部职业")
    args = ap.parse_args()

    hexa_js = DATA / "hexa.js"
    if not hexa_js.exists():
        print("[error] 缺少 data/hexa.js，请先运行 build_hexa.py")
        return 1
    src = hexa_js.read_text(encoding="utf-8")
    payload = json.loads(src[src.index("window.HEXA_DATA = ") + 19:].rstrip().rstrip(";"))
    class_ids = [c["id"] for c in payload["classes"]]

    cache: dict[str, dict] = {}
    if RAW.exists() and not args.refresh:
        cache = json.loads(RAW.read_text(encoding="utf-8"))

    todo = [c for c in class_ids if args.refresh or c not in cache]
    print(f"职业 {len(class_ids)} 个，需抓取 {len(todo)} 个")
    if todo:
        with ThreadPoolExecutor(max_workers=8) as pool:
            futures = [pool.submit(fetch_one, cid) for cid in todo]
            for done, fut in enumerate(as_completed(futures), 1):
                cid, data, err = fut.result()
                if data and data.get("checkpoints"):
                    cache[cid] = {
                        "id": data.get("id", ""),
                        "label": data.get("label", ""),
                        "revision": data.get("dataRevision", ""),
                        "nodes": data.get("nodes", []),
                        "checkpoints": data.get("checkpoints", []),
                        "statMilestones": data.get("statMilestones", []),
                    }
                else:
                    print(f"  [warn] {cid}: {err or '无路线数据'}", file=sys.stderr)
                if done % 10 == 0:
                    print(f"  抓取 {done}/{len(todo)}")

    RAW.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    routes = {cid: cache[cid] for cid in class_ids if cid in cache}
    OUT.write_text(
        "/* 自动生成，请勿手改；运行 scripts/fetch_hexa_routes.py 更新 */\n"
        "window.HEXA_ROUTES = " + json.dumps(routes, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    total = sum(len(r["checkpoints"]) for r in routes.values())
    print(f"✅ 已生成 {OUT} ({OUT.stat().st_size // 1024} KB)，{len(routes)} 职业 / {total} 步")
    missing = [c for c in class_ids if c not in routes]
    if missing:
        print(f"[warn] 无推荐路线的职业: {', '.join(missing)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
