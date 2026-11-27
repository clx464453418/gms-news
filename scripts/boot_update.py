"""开机更新引导：调用 fetch_news.py 全量更新，并把输出写入日志。

由启动文件夹的 VBS 隐藏窗口调用。失败不影响服务启动
（VBS 不检查退出码，始终会继续启动 serve.py）。
"""
import datetime
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LOG = ROOT / "logs" / "boot.log"
PY = r"D:\python\python.exe"
SCRIPT = ROOT / "scripts" / "fetch_news.py"


def main():
    LOG.parent.mkdir(parents=True, exist_ok=True)
    ts = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with LOG.open("a", encoding="utf-8") as f:
        f.write("\n[%s] 开机更新开始\n" % ts)
        try:
            r = subprocess.run(
                [PY, str(SCRIPT), "--all-body", "--limit", "30"],
                cwd=str(ROOT), stdout=f, stderr=subprocess.STDOUT,
                timeout=900,
            )
            f.write("[%s] 更新结束，退出码 %d\n" % (ts, r.returncode))
            return r.returncode
        except Exception as e:
            f.write("[%s] 更新异常: %s: %s\n" % (ts, type(e).__name__, e))
            return 1


if __name__ == "__main__":
    sys.exit(main())
