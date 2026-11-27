"""本地静态服务器：开机后台常驻，固定地址访问。

绑定 0.0.0.0:8000，本机用 http://localhost:8000，
局域网设备用 http://192.168.1.6:8000。

运行：
    D:\\python\\python.exe scripts\\serve.py
端口可通过环境变量 GMS_PORT 覆盖。
"""
import http.server
import os
import pathlib
import socketserver
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = int(os.environ.get("GMS_PORT", "8000"))


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    """只记录错误，避免访问日志刷屏。"""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        if args and str(args[1]).startswith(("4", "5")):
            sys.stderr.write("[gms] %s - %s\n" % (self.address_string(), fmt % args))


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    os.chdir(ROOT)
    with Server(("0.0.0.0", PORT), QuietHandler) as httpd:
        print("GMS 站点已启动: http://localhost:%d" % PORT, flush=True)
        print("局域网访问: http://192.168.1.6:%d" % PORT, flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("已停止", flush=True)


if __name__ == "__main__":
    main()
