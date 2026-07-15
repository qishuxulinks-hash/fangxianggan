#!/usr/bin/env python3
"""方向感 — 最小后端代理。仅代理 LLM API 调用，保护 API Key。"""

import http.server
import http.client
import json
import os
import mimetypes
from pathlib import Path
from urllib.parse import urlparse

PORT = 8080
DEEPSEEK_HOST = "api.deepseek.com"
DEEPSEEK_PATH = "/v1/chat/completions"
API_KEY = os.environ.get("DEEPSEEK_API_KEY", "").strip()

HTML_DIR = Path(__file__).parent


class ProxyHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(HTML_DIR), **kwargs)

    # --- CORS ---
    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    # --- API 代理 ---
    def do_POST(self):
        if self.path == "/api/analyze":
            return self._proxy_api()
        # 其他 POST 返回 404
        self.send_response(404)
        self.end_headers()
        self.wfile.write(b'{"error":"Not found"}')

    def _proxy_api(self):
        if not API_KEY:
            self._json_error(500, "服务器未配置 DEEPSEEK_API_KEY 环境变量")
            return

        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)

        try:
            conn = http.client.HTTPSConnection(DEEPSEEK_HOST, timeout=120)
            conn.request(
                "POST",
                DEEPSEEK_PATH,
                body=body,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {API_KEY}",
                },
            )
            resp = conn.getresponse()
            data = resp.read()
            self.send_response(resp.status)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(data)
            conn.close()
        except Exception as e:
            self._json_error(502, f"代理请求失败: {str(e)[:300]}")

    def _json_error(self, code, msg):
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()
        self.wfile.write(json.dumps({"error": msg}, ensure_ascii=False).encode())

    # --- 日志 ---
    def log_message(self, fmt, *args):
        # 静默 favicon 和静态资源日志
        if args and ("favicon" in str(args[0]) or ".css" in str(args[0]) or ".js" in str(args[0])):
            return
        print(f"[{self.log_date_time_string()}] {args[0]}")


if __name__ == "__main__":
    if not API_KEY:
        print("=" * 50)
        print("⚠️  未设置 DEEPSEEK_API_KEY 环境变量")
        print("   启动方式:")
        print("   DEEPSEEK_API_KEY=sk-xxxx python3 server.py")
        print("=" * 50)
        print()

    print(f"🧭 方向感 服务启动: http://localhost:{PORT}")
    print(f"   API 代理: POST /api/analyze → DeepSeek")
    print(f"   按 Ctrl+C 停止\n")

    http.server.HTTPServer(("0.0.0.0", PORT), ProxyHandler).serve_forever()
