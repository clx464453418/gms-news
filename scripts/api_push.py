"""通过 GitHub REST API 批量推送项目（并发上传 blob + 内容指纹缓存）。

Token 只从环境变量 GITHUB_TOKEN 读取，不写入任何文件、不打印。
缓存 scripts/_github_blob_cache.json 只存 "路径|内容SHA256" -> blob sha（不含 token），
这样文件内容一改就会重新上传，不会把旧 blob 推上去。

用法：
    $env:GITHUB_TOKEN = '<token>'
    D:/python/python.exe scripts/api_push.py "本次提交说明"
"""
import base64
import concurrent.futures
import fnmatch
import hashlib
import json
import os
import pathlib
import sys
import threading
import time
import urllib.error
import urllib.request

OWNER = "clx464453418"
REPO = "gms-news"
BRANCH = "main"
API = "https://api.github.com"
ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path(__file__).parent / "_github_blob_cache.json"
def read_token():
    """优先读进程环境变量；读不到再从 Windows 用户级环境变量（注册表）兜底。
    这样 setx 一次之后，新开的终端直接跑脚本即可，无需每次传 token。"""
    t = os.environ.get("GITHUB_TOKEN", "")
    if t:
        return t
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as k:
            return winreg.QueryValueEx(k, "GITHUB_TOKEN")[0]
    except Exception:
        return ""


TOKEN = read_token()
MSG = sys.argv[1] if len(sys.argv) > 1 else "feat: update news, guides and reading experience"

if not TOKEN:
    sys.exit("请先设置环境变量 GITHUB_TOKEN（不要写进文件）")

HEADERS = {
    "Authorization": "Bearer " + TOKEN,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
    "User-Agent": "gms-news-bulk-push",
}

# 与 .gitignore 对齐：临时验证脚本、截图、中间产物不入库
IGNORE_DIRS = {".git", ".workbuddy", "__pycache__", "node_modules", "logs"}
IGNORE_GLOBS = (
    "scripts/_*.mjs",
    "scripts/_*.png",
    "scripts/_*.py",
    "scripts/_github_blob_cache.json",
    "scripts/_mh_*.html",
    "data/guide_image_index.json",
    "assets/img/guide/bosses/*.png",  # 原图本地保留，站上只用 webp 缩略图
)


def ignored(rel):
    parts = rel.split("/")
    if any(x in IGNORE_DIRS for x in parts):
        return True
    if rel.endswith(".pyc"):
        return True
    if rel.startswith("data/raw/"):
        return True
    return any(fnmatch.fnmatch(rel, pat) for pat in IGNORE_GLOBS)


def collect():
    out = []
    for p in sorted(ROOT.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(ROOT).as_posix()
        if ignored(rel):
            continue
        out.append((rel, p))
    return out


def api(method, path, body=None, retry=8):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method, headers=HEADERS)
    for i in range(retry):
        try:
            r = urllib.request.urlopen(req, timeout=90)
            raw = r.read().decode("utf-8", "ignore")
            return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "ignore")[:200]
            # 422 在 tree 批量创建时多为 "request timed out / input too large" 瞬时错误，可退避重试
            if e.code in (403, 422, 429, 502, 503) and i < retry - 1:
                # 二级限流需要更长退避：10/20/30/40/50/60/70 秒
                wait = min(10 * (i + 1), 70)
                print("    HTTP %d，退避 %ds 重试 (%d/%d)" % (e.code, wait, i + 1, retry), flush=True)
                time.sleep(wait)
                continue
            raise RuntimeError("HTTP %d %s %s" % (e.code, path, msg))
        except Exception as e:
            if i == retry - 1:
                raise RuntimeError("%s %s: %s" % (type(e).__name__, path, e))
            time.sleep(1 + i)


def fingerprint(p):
    h = hashlib.sha256()
    h.update(p.read_bytes())
    return h.hexdigest()


CACHE_LOCK = threading.Lock()


def upload(item, cache):
    rel, p = item
    key = rel + "|" + fingerprint(p)
    if key in cache:
        return rel, cache[key], True
    content = base64.b64encode(p.read_bytes()).decode("ascii")
    blob = api("POST", "/repos/%s/%s/git/blobs" % (OWNER, REPO),
               {"content": content, "encoding": "base64"})
    with CACHE_LOCK:
        cache[key] = blob["sha"]
        # 每个 blob 上传后立即落盘，限流中断也不丢进度
        CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    return rel, blob["sha"], False


def main():
    files = collect()
    size = sum(p.stat().st_size for _, p in files) / 1048576
    print("待推送 %d 个文件，%.1f MB（已排除临时脚本与截图）" % (len(files), size), flush=True)
    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}

    tree = []
    done = reused = 0
    # 低并发避免触发 GitHub 二级限流（内容创建请求有速率上限）
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as ex:
        futures = [ex.submit(upload, it, cache) for it in files]
        for f in concurrent.futures.as_completed(futures):
            rel, sha, cached = f.result()
            tree.append({"path": rel, "mode": "100644", "type": "blob", "sha": sha})
            done += 1
            reused += 1 if cached else 0
            if done % 100 == 0 or done == len(files):
                print("  blob %d/%d（复用 %d）" % (done, len(files), reused), flush=True)
                CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")

    # 清理旧格式缓存（路径 -> sha），避免文件无限膨胀
    old = [k for k in cache if "|" not in k]
    for k in old:
        cache.pop(k, None)
    CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")

    # 分支当前 commit
    ref = api("GET", "/repos/%s/%s/git/ref/heads/%s" % (OWNER, REPO, BRANCH))
    parent = ref["object"]["sha"]
    print("父提交", parent[:12], flush=True)

    # 单次 tree 条目过多会 422，分批构建：第一批带 base_tree，后续以新树为 base
    BATCH = 100
    base = parent
    t = None
    for i in range(0, len(tree), BATCH):
        chunk = tree[i:i + BATCH]
        t = api("POST", "/repos/%s/%s/git/trees" % (OWNER, REPO),
                {"base_tree": base, "tree": chunk})
        base = t["sha"]
        print("  tree 批次 %d/%d -> %s" % (min(i + BATCH, len(tree)), len(tree), base[:12]), flush=True)
    print("tree", t["sha"][:12], flush=True)

    c = api("POST", "/repos/%s/%s/git/commits" % (OWNER, REPO), {
        "message": MSG,
        "tree": t["sha"],
        "parents": [parent],
        "author": {"name": "clx464453418", "email": "clx464453418@users.noreply.github.com"},
        "committer": {"name": "clx464453418", "email": "clx464453418@users.noreply.github.com"},
    })
    print("commit", c["sha"][:12], flush=True)

    api("PATCH", "/repos/%s/%s/git/refs/heads/%s" % (OWNER, REPO, BRANCH),
        {"sha": c["sha"], "force": False})
    print("完成：https://github.com/%s/%s" % (OWNER, REPO), flush=True)


if __name__ == "__main__":
    main()
