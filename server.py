#!/usr/bin/env python3
"""
Local showcase server for `anagram (1).c`.
Serves static web assets and provides `/api/run-c` to execute the real
GCC-compiled `anagram (1).c` binary against live stream inputs.
"""

import json
import os
import shutil
import subprocess
import tempfile
import time
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
C_SOURCE_PATH = os.path.join(ROOT_DIR, "anagram (1).c")
BUILD_DIR = tempfile.mkdtemp(prefix="anagram_showcase_")
BINARY_NAME = "anagram.exe" if os.name == "nt" else "anagram"
BINARY_PATH = os.path.join(BUILD_DIR, BINARY_NAME)

COMPILE_STATUS = {
    "compiled": False,
    "compiler": None,
    "error": None,
}


def compile_c_program():
    gcc = shutil.which("gcc") or shutil.which("clang")
    if not gcc:
        COMPILE_STATUS["compiled"] = False
        COMPILE_STATUS["error"] = "No gcc or clang compiler found on PATH."
        return

    COMPILE_STATUS["compiler"] = os.path.basename(gcc)
    try:
        proc = subprocess.run(
            [gcc, "-O2", "-Wall", "-Wextra", C_SOURCE_PATH, "-o", BINARY_PATH],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if proc.returncode == 0:
            COMPILE_STATUS["compiled"] = True
            COMPILE_STATUS["error"] = None
        else:
            COMPILE_STATUS["compiled"] = False
            COMPILE_STATUS["error"] = proc.stderr.strip() or proc.stdout.strip()
    except Exception as exc:
        COMPILE_STATUS["compiled"] = False
        COMPILE_STATUS["error"] = str(exc)


class ShowcaseHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/health":
            self.send_json(
                HTTPStatus.OK,
                {
                    "ok": True,
                    "compiled": COMPILE_STATUS["compiled"],
                    "compiler": COMPILE_STATUS["compiler"],
                    "error": COMPILE_STATUS["error"],
                },
            )
            return

        if self.path == "/api/source":
            try:
                with open(C_SOURCE_PATH, "r", encoding="utf-8") as f:
                    source = f.read()
                self.send_json(HTTPStatus.OK, {"ok": True, "filename": "anagram (1).c", "source": source})
            except Exception as exc:
                self.send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"ok": False, "error": str(exc)})
            return

        super().do_GET()

    def do_POST(self):
        if self.path != "/api/run-c":
            self.send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "Unknown endpoint"})
            return

        if not COMPILE_STATUS["compiled"]:
            compile_c_program()
            if not COMPILE_STATUS["compiled"]:
                self.send_json(
                    HTTPStatus.SERVICE_UNAVAILABLE,
                    {"ok": False, "error": COMPILE_STATUS["error"] or "C binary not compiled"},
                )
                return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(min(length, 8 * 1024 * 1024))
            data = json.loads(raw_body.decode("utf-8"))
            stdin_text = data.get("stdin", "")
            if not stdin_text.endswith("\n"):
                stdin_text += "\n"

            t0 = time.perf_counter()
            proc = subprocess.run(
                [BINARY_PATH],
                input=stdin_text,
                capture_output=True,
                text=True,
                timeout=10,
            )
            elapsed_ms = (time.perf_counter() - t0) * 1000.0

            self.send_json(
                HTTPStatus.OK,
                {
                    "ok": proc.returncode == 0,
                    "exitCode": proc.returncode,
                    "stdout": proc.stdout.replace("\r\n", "\n"),
                    "stderr": proc.stderr.replace("\r\n", "\n"),
                    "elapsedMs": round(elapsed_ms, 3),
                },
            )
        except subprocess.TimeoutExpired:
            self.send_json(HTTPStatus.REQUEST_TIMEOUT, {"ok": False, "error": "C execution timed out (10s limit)."})
        except Exception as exc:
            self.send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": str(exc)})

    def log_message(self, format, *args):
        # Keep console clean
        pass


def main():
    compile_c_program()
    port = int(os.environ.get("PORT", "8080"))
    server = ThreadingHTTPServer(("127.0.0.1", port), ShowcaseHandler)
    status_msg = "GCC binary ready" if COMPILE_STATUS["compiled"] else f"Static mode ({COMPILE_STATUS['error']})"
    print(f"Anagram Showcase server running at http://127.0.0.1:{port} [{status_msg}]")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
    finally:
        server.server_close()
        shutil.rmtree(BUILD_DIR, ignore_errors=True)


if __name__ == "__main__":
    main()
