"""从 maplerhouse.com 抓 54 个职业的中文资料，产出 data/class_profiles.js。

字段来源：职业列表页（名称/定位/一句话）+ 职业详情页（军团效果/链接技能）。
只取游戏本身数据，不搬运该站原创文章。数据注明来源，详情链接回原站。

用法：D:/python/python.exe scripts/fetch_class_profiles.py
"""
import json
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://www.maplerhouse.com/zh-cn"
UA = {"User-Agent": "Mozilla/5.0 GMSGuideClassFetch/1.0"}
OUT = ROOT / "data" / "class_profiles.js"

PROFILE_RE = re.compile(
    r'"([a-z0-9]+)":\{"name":"([^"]+)","role":"([^"]+)","blurb":"([^"]+)"\}'
)


def get_html(url, timeout=40, retry=3):
    last = None
    for _ in range(retry):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:
            last = e
            time.sleep(0.5)
    raise last


def unescape_flight(h):
    return h.replace('\\"', '"').replace('\\n', '\n')


def clean_text(s):
    """清洗 Next.js flight 数据里残留的反斜杠换行，转成真正的换行符。"""
    if not s:
        return s
    out = []
    i = 0
    while i < len(s):
        ch = s[i]
        if ch == '\\':
            # 跳过连续反斜杠；若后面跟着字面 n，折成换行
            j = i
            while j < len(s) and s[j] == '\\':
                j += 1
            if j < len(s) and s[j] == 'n':
                out.append('\n')
                i = j + 1
            else:
                i = j
            continue
        out.append(ch)
        i += 1
    return re.sub(r'\n{3,}', '\n\n', ''.join(out)).strip()


# 原站个别职业把链接技能名写成占位符 "Link Skill Icon"，按图标文件名补中文名
LINK_NAME_FIX = {
    "combo-kill-blessing.png": "连击祝福",
    "wild-rage.png": "狂野愤怒",
    "fury-unleashed.png": "狂暴释放",
    "rune-persistence.png": "符文持久",
    "iron-will.png": "钢铁意志",
    "light-wash.png": "光芒沐浴",
    "spirit-guide-blessing.png": "精灵向导祝福",
    "elven-blessing.png": "精灵祝福",
    "knights-watch.png": "骑士守望",
    "phantom-instinct.png": "幻影直觉",
}
def parse_detail(h):
    """解析军团效果与链接技能。"""
    out = {"legion": "", "legionValue": "", "linkName": "", "linkEffect": "", "linkIcon": ""}
    h = unescape_flight(h)
    i = h.find('"children":"军团效果"')
    if i >= 0:
        seg = h[i:i + 600]
        m = re.search(r'"children":\["([^"]+)"', seg)
        if m:
            out["legion"] = m.group(1)
        m = re.search(r'"children":"([0-9/]+)"', seg)
        if m:
            out["legionValue"] = m.group(1)
    i = h.find('"children":"链接技能"')
    if i >= 0:
        seg = h[i:i + 1200]
        m = re.search(r'/class-icons/link-skills/([^"?]+)', seg)
        if m:
            out["linkIcon"] = m.group(1)
        m = re.search(r'"alt":"([^"]+)"', seg)
        if m:
            out["linkName"] = m.group(1)
        m = re.search(r'"value":"([^"]+)"', seg)
        if m:
            out["linkEffect"] = clean_text(m.group(1))
        if not out["linkName"]:
            m = re.search(r'"children":"([^"]+)"\}\]', seg)
            if m:
                out["linkName"] = m.group(1)
    # 占位符修正：按图标文件名补真实技能名
    if out["linkName"] in ("Link Skill Icon", "链接技能", "Link Skill"):
        out["linkName"] = LINK_NAME_FIX.get(out["linkIcon"], out["linkName"])
    return out


def main():
    t0 = time.time()
    html = get_html(f"{BASE}/classes")
    profiles = {}
    for m in PROFILE_RE.finditer(unescape_flight(html)):
        cid, name, role, blurb = m.groups()
        profiles[cid] = {"id": cid, "name": name, "role": role, "blurb": blurb}
    print("profiles from list:", len(profiles), flush=True)

    def work(cid):
        try:
            return cid, parse_detail(get_html(f"{BASE}/classes/{cid}"))
        except Exception as e:
            return cid, {"error": str(e)[:80]}

    done = 0
    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(work, cid) for cid in profiles]
        for f in as_completed(futs):
            cid, d = f.result()
            profiles[cid].update(d)
            done += 1
            if done % 20 == 0:
                print("detail fetched", done, flush=True)

    data = {
        "source": "maplerhouse.com/zh-cn（游戏数据整理，原创文章未搬运）",
        "updatedAt": time.strftime("%Y-%m-%d"),
        "items": list(profiles.values()),
    }
    OUT.write_text("/* 职业资料：游戏数据，来源 maplerhouse.com，详情链接回原站 */\nwindow.CLASS_PROFILES = " +
                   json.dumps(data, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    print("wrote", OUT, OUT.stat().st_size, "elapsed", round(time.time() - t0, 1), flush=True)
    ok = sum(1 for p in profiles.values() if p.get("linkName"))
    leg = sum(1 for p in profiles.values() if p.get("legion"))
    print("linkName ok", ok, "legion ok", leg)
    for cid in ("pathfinder", "bishop", "kinesis"):
        print(cid, json.dumps(profiles.get(cid, {}), ensure_ascii=False)[:280])


if __name__ == "__main__":
    main()
