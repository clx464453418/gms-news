"""通过 WorkBuddy 本地 GitHub MCP 通道批量推送项目文件。

用法：
    D:/python/python.exe scripts/push_to_github.py --check          # 只检查仓库与通道
    D:/python/python.exe scripts/push_to_github.py --test-image     # 推一张图标测试二进制
    D:/python/python.exe scripts/push_to_github.py --all            # 全量推送

不会输出任何 token。分支默认 main。
"""
import argparse
import base64
import json
import os
import pathlib
import sys
import time
import urllib.request

OWNER = "clx464453418"
REPO = "gmr-news"
BRANCH = "main"
ROOT = pathlib.Path(__file__).resolve().parent.parent

CFG = json.loads(os.environ["CODEBUDDY_MCP_CONFIG"])["mcpServers"]["github"]
URL = CFG["url"]
HEADERS = dict(CFG.get("headers", {}))
HEADERS.update({"Content-Type": "application/json", "Accept": "application/json, text/event-stream"})

SID = None
REQ_ID = 0


def rpc(method, params=None, notify=False):
    global SID, REQ_ID
    REQ_ID += 1
    payload = {"jsonrpc": "2.0", "method": method}
    if params is not None:
        payload["params"] = params
    if not notify:
        payload["id"] = REQ_ID
    headers = dict(HEADERS)
    if SID:
        headers["mcp-session-id"] = SID
    req = urllib.request.Request(URL, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
    for attempt in range(3):
        try:
            resp = urllib.request.urlopen(req, timeout=120)
            new_sid = resp.headers.get("mcp-session-id")
            if new_sid:
                SID = new_sid
            raw = resp.read().decode("utf-8", "ignore")
            break
        except Exception as e:
            if attempt == 2:
                raise RuntimeError("MCP 请求失败: %s: %s" % (type(e).__name__, e))
            time.sleep(1 + attempt)
    if notify:
        return None
    idx = raw.find("data: ")
    if idx < 0:
        raise RuntimeError("MCP 响应异常: " + raw[:300])
    data = json.loads(raw[idx + 6:].strip())
    if "error" in data:
        raise RuntimeError("MCP 工具错误: " + json.dumps(data["error"], ensure_ascii=False)[:500])
    return data.get("result")


def init():
    global SID
    SID = None
    rpc("initialize", {
        "protocolVersion": "2025-03-26",
        "capabilities": {},
        "clientInfo": {"name": "gms-news-bulk-push", "version": "1.0"},
    })
    rpc("notifications/initialized", notify=True)


def tool(name, args):
    result = rpc("tools/call", {"name": name, "arguments": args})
    if not result:
        return ""
    parts = []
    for item in result.get("content", []):
        if item.get("type") == "text":
            parts.append(item.get("text", ""))
    text = "\n".join(parts)
    if result.get("isError"):
        raise RuntimeError("工具 %s 失败: %s" % (name, text[:600]))
    return text


def check_repo():
    try:
        out = tool("get_file_contents", {"owner": OWNER, "repo": REPO, "path": "/"})
        print("仓库存在:", REPO)
        print(out[:400])
        return True
    except Exception as e:
        print("仓库不可用:", str(e)[:300])
        return False


def encode(path):
    """二进制用 latin-1 无损转成字符串；文本直接 utf-8 读。"""
    data = path.read_bytes()
    try:
        data.decode("utf-8")
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("latin-1")


def push(batch, message, retry=4):
    for attempt in range(retry):
        try:
            out = tool("push_files", {
                "owner": OWNER, "repo": REPO, "branch": BRANCH,
                "files": batch, "message": message,
            })
            print("推送成功: %d 文件 — %s" % (len(batch), out[:120].replace("\n", " ")))
            return True
        except Exception as e:
            print("推送失败(第%d次): %s" % (attempt + 1, str(e)[:250]))
            time.sleep(2 + attempt * 2)
    return False


def test_image():
    rel = "assets/hexa-icons/hero_spirit_calibur.png"
    p = ROOT / rel
    if not p.exists():
        first = sorted((ROOT / "assets/hexa-icons").rglob("*.png"))[0]
        rel = str(first.relative_to(ROOT)).replace("\\", "/")
        p = first
    print("测试图标:", rel, p.stat().st_size, "bytes")
    ok = push([{"path": rel, "content": encode(p)}], "test: upload binary icon")
    if not ok:
        return
    time.sleep(2)
    data = tool("get_file_contents", {
        "owner": OWNER, "repo": REPO, "path": rel, "ref": "refs/heads/" + BRANCH,
    })
    print("远端返回片段:", data[:200].replace("\n", " "))


def collect():
    skip_dirs = {".git", ".workbuddy", "__pycache__", "node_modules"}
    files = []
    for p in sorted(ROOT.rglob("*")):
        if not p.is_file():
            continue
        if any(part in skip_dirs for part in p.parts):
            continue
        rel = p.relative_to(ROOT).as_posix()
        if rel in {"README.md"}:
            pass
        files.append((rel, p))
    return files


def all_push():
    files = collect()
    print("待推送文件:", len(files), "总大小: %.1f MB" % (sum(p.stat().st_size for _, p in files) / 1048576))
    groups = {}
    for rel, p in files:
        if rel.startswith("assets/hexa-icons/"):
            groups.setdefault("icons", []).append((rel, p))
        else:
            groups.setdefault("other", []).append((rel, p))

    def chunks(seq, n):
        for i in range(0, len(seq), n):
            yield seq[i:i + n]

    total = 0
    # 先推文本/代码/数据（小批量），再推图标（大批量）
    for rel, p in groups["other"]:
        pass
    other = groups["other"]
    for i, chunk in enumerate(chunks(other, 20)):
        batch = [{"path": rel, "content": encode(p)} for rel, p in chunk]
        if not push(batch, "feat: import gms-news project (%d/%d)" % (i + 1, (len(other) + 19) // 20)):
            print("中断：文本批次失败")
            sys.exit(1)
        total += len(batch)
    icons = groups["icons"]
    for i, chunk in enumerate(chunks(icons, 60)):
        batch = [{"path": rel, "content": encode(p)} for rel, p in chunk]
        if not push(batch, "feat: add hexa skill icons (%d/%d)" % (i + 1, (len(icons) + 59) // 60)):
            print("中断：图标批次失败")
            sys.exit(1)
        total += len(batch)
    print("全部完成，共推送 %d 文件" % total)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--test-image", action="store_true")
    ap.add_argument("--all", action="store_true")
    args = ap.parse_args()
    init()
    if args.check:
        check_repo()
    if args.test_image:
        test_image()
    if args.all:
        all_push()
    if not (args.check or args.test_image or args.all):
        ap.print_help()


if __name__ == "__main__":
    main()
