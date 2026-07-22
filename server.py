#!/usr/bin/env python3
"""方向感 — 最小后端代理。代理 DeepSeek API 调用，保护 API Key。"""

import http.server
import http.client
import json
import os
import mimetypes
from pathlib import Path

PORT = 8080
BUILD_VERSION = "20260720-r2"
DEEPSEEK_HOST = "api.deepseek.com"
DEEPSEEK_PATH = "/v1/chat/completions"

API_KEY = os.environ.get("DEEPSEEK_API_KEY", "").strip()

HTML_DIR = Path(__file__).resolve().parent
NO_CACHE = "no-store, no-cache, must-revalidate, max-age=0"


class ProxyHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(HTML_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        if self.path == "/__build":
            self._json_response(200, {
                "build": BUILD_VERSION,
                "projectRoot": str(HTML_DIR),
                "indexPath": str(HTML_DIR / "index.html"),
                "scriptPath": str(HTML_DIR / "script.js"),
                "stylePath": str(HTML_DIR / "style.css"),
                "pythonPid": os.getpid()
            })
            return
        # 静态文件：加禁用缓存头
        super().do_GET()

    def send_header(self, keyword, value):
        super().send_header(keyword, value)
        # 对 HTML/CSS/JS 禁用缓存
        if keyword.lower() == "content-type":
            ct = value.lower()
            if any(t in ct for t in ("text/html", "text/css", "javascript", "application/javascript")):
                super().send_header("Cache-Control", NO_CACHE)
                super().send_header("Pragma", "no-cache")
                super().send_header("Expires", "0")

    def do_POST(self):
        if self.path == "/api/analyze":
            return self._proxy_api()
        self.send_response(404)
        self.end_headers()
        self.wfile.write(b'{"error":"Not found"}')

    def _proxy_api(self):
        if not API_KEY:
            self._json_error(500, "服务器未配置 DEEPSEEK_API_KEY 环境变量")
            return
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)
        import time as _time
        _t0 = _time.time()
        print(f"[api] request received, body={length} bytes")
        try:
            conn = http.client.HTTPSConnection(DEEPSEEK_HOST, timeout=90)
            conn.request("POST", DEEPSEEK_PATH, body=body, headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {API_KEY}",
            })
            resp = conn.getresponse()
            data = resp.read()
            _elapsed = int((_time.time() - _t0) * 1000)
            print(f"[api] deepseek status={resp.status} len={len(data)} time={_elapsed}ms")
            self.send_response(resp.status)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(data)
            conn.close()
        except Exception as e:
            _elapsed = int((_time.time() - _t0) * 1000)
            print(f"[api] error after {_elapsed}ms: {type(e).__name__}: {str(e)[:150]}")
            self._json_error(502, f"代理请求失败: {str(e)[:300]}")

    def _json_error(self, code, msg):
        self._json_response(code, {"error": msg})

    def _json_response(self, code, data):
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode())

    def log_message(self, fmt, *args):
        if args and ("favicon" in str(args[0]) or ".css" in str(args[0]) or ".js" in str(args[0])):
            return
        print(f"[{self.log_date_time_string()}] {args[0]}")


if __name__ == "__main__":
    if not API_KEY:
        print("⚠️  未设置 DEEPSEEK_API_KEY 环境变量")
    print(f"🧭 方向感 v{BUILD_VERSION}")
    print(f"   Project root: {HTML_DIR}")
    print(f"   Index:  {HTML_DIR / 'index.html'}")
    print(f"   Script: {HTML_DIR / 'script.js'}")
    print(f"   Style:  {HTML_DIR / 'style.css'}")
    print(f"   Server: http://127.0.0.1:{PORT}")
    print(f"   Build check: http://127.0.0.1:{PORT}/__build")
    print(f"   按 Ctrl+C 停止\n")
    http.server.HTTPServer(("0.0.0.0", PORT), ProxyHandler).serve_forever()
