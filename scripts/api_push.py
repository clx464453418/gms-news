"""通过 GitHub REST API 批量推送项目（并发上传 blob + 断点缓存）。

Token 只从环境变量 GITHUB_TOKEN 读取，不写入任何文件、不打印。
缓存文件 scripts/_github_blob_cache.json 只存 path -> sha（不含 token）。

用法：
    $env:GITHUB_TOKEN = '<token>'
    D:/python/python.exe scripts/api_push.py
"""
import base64
import concurrent.futures
import json
import os
import pathlib
import sys
import time
import urllib.error
import urllib.request

OWNER = "clx464453418"
REPO = "gmr-news"
BRANCH = "main"
API = "https://api.github.com"
ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = pathlib.Path(__file__).parent / "_github_blob_cache.json"
TOKEN = os.environ.get("GITHUB_TOKEN", "")

if not TOKEN:
    sys.exit("请先设置环境变量 GITHUB_TOKEN")

HEADERS = {
    "Authorization": "Bearer " + TOKEN,
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
    "User-Agent": "gms-news-bulk-push",
}


def api(method, path, body=None, retry=5):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method, headers=HEADERS)
    for i in range(retry):
        try:
            r = urllib.request.urlopen(req, timeout=90)
            raw = r.read().decode("utf-8", "ignore")
            return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "ignore")[:200]
            if e.code in (403, 429, 502, 503) and i < retry - 1:
                time.sleep(2 + i * 2)
                continue
            raise RuntimeError("HTTP %d %s %s" % (e.code, path, msg))
        except Exception as e:
            if i == retry - 1:
                raise RuntimeError("%s %s: %s" % (type(e).__name__, path, e))
            time.sleep(1 + i)


def collect():
    skip = {".git", ".workbuddy", "__pycache__", "node_modules"}
    out = []
    for p in sorted(ROOT.rglob("*")):
        if not p.is_file():
            continue
        if any(x in skip for x in p.parts):
            continue
        out.append((p.relative_to(ROOT).as_posix(), p))
    return out


def upload(item, cache):
    rel, p = item
    if rel in cache:
        return rel, cache[rel], True
    content = base64.b64encode(p.read_bytes()).decode("ascii")
    blob = api("POST", "/repos/%s/%s/git/blobs" % (OWNER, REPO),
               {"content": content, "encoding": "base64"})
    return rel, blob["sha"], False


def main():
    files = collect()
    print("待推送 %d 个文件，%.1f MB" % (len(files), sum(p.stat().st_size for _, p in files) / 1048576))
    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}

    tree = []
    done = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        futures = [ex.submit(upload, it, cache) for it in files]
        for f in concurrent.futures.as_completed(futures):
            rel, sha, cached = f.result()
            cache[rel] = sha
            tree.append({"path": rel, "mode": "100644", "type": "blob", "sha": sha})
            done += 1
            if done % 100 == 0 or done == len(files):
                print("  blob %d/%d" % (done, len(files)), flush=True)
                CACHE.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")

    # 分支当前 commit
    ref = api("GET", "/repos/%s/%s/git/ref/heads/%s" % (OWNER, REPO, BRANCH))
    parent = ref["object"]["sha"]
    print("父提交", parent[:12], flush=True)

    t = api("POST", "/repos/%s/%s/git/trees" % (OWNER, REPO),
            {"base_tree": parent, "tree": tree})
    print("tree", t["sha"][:12], flush=True)

    c = api("POST", "/repos/%s/%s/git/commits" % (OWNER, REPO), {
        "message": "feat: initial import of GMS Chinese news portal and HEXA planner",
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
