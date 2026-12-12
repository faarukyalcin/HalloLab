# Optional local speech recognition service (Lynote uses the same whisper.cpp engine).
# Run whisper-server separately on loopback; no recordings are persisted here.
import os
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

UPSTREAM = "http://127.0.0.1:8080/inference"
ORIGIN = os.environ.get("MAYA_ORIGIN", "http://localhost:8000")
MAX_BYTES = 12 * 1024 * 1024

class Handler(BaseHTTPRequestHandler):
    def cors(self):
        self.send_header("Access-Control-Allow-Origin", ORIGIN)
        self.send_header("Vary", "Origin")
    def do_OPTIONS(self):
        if self.headers.get("Origin") != ORIGIN:
            self.send_error(403); return
        self.send_response(204)
        self.cors()
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
    def do_POST(self):
        if self.path != "/transcribe" or self.headers.get("Origin") != ORIGIN:
            self.send_error(403); return
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_error(400); return
        ctype = self.headers.get("Content-Type", "")
        if not 0 < n <= MAX_BYTES or not ctype.startswith("multipart/form-data;"):
            self.send_error(400); return
        try:
            req = urllib.request.Request(UPSTREAM, data=self.rfile.read(n), headers={"Content-Type": ctype}, method="POST")
            with urllib.request.urlopen(req, timeout=120) as result:
                body = result.read(1024 * 1024)
            self.send_response(200)
            self.cors()
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(body)
        except Exception:
            self.send_response(502)
            self.cors()
            self.end_headers()

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
