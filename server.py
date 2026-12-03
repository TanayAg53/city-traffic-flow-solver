"""Lightweight Python HTTP server for the City Traffic Flow Solver."""

from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Tuple

from src.http_helpers import handle_solve_request, write_json_response
from src.presets import DEMO_PRESETS


PROJECT_ROOT = Path(__file__).resolve().parent
STATIC_DIR = PROJECT_ROOT / "public"

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
}


class TrafficSolverHandler(BaseHTTPRequestHandler):
    """Serves static UI files and JSON API endpoints (/api/presets, /api/solve)."""

    def log_message(self, format: str, *args) -> None:
        # Keep console output concise during demonstrations.
        return

    def _send_static_file(self, rel_path: str) -> None:
        safe_rel = rel_path.lstrip("/") or "index.html"
        file_path = (STATIC_DIR / safe_rel).resolve()

        if not str(file_path).startswith(str(STATIC_DIR.resolve())) or not file_path.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return

        content = file_path.read_bytes()
        content_type = CONTENT_TYPES.get(file_path.suffix.lower(), "application/octet-stream")
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path == "/api/presets":
            write_json_response(self, HTTPStatus.OK, {"presets": DEMO_PRESETS})
            return
        if path == "/api/health":
            write_json_response(self, HTTPStatus.OK, {"status": "ok"})
            return
        if path == "/":
            self._send_static_file("index.html")
            return
        self._send_static_file(path)

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0]
        if path != "/api/solve":
            write_json_response(self, HTTPStatus.NOT_FOUND, {"ok": False, "errors": ["Endpoint not found."]})
            return

        status_code, payload = handle_solve_request(self.headers, self.rfile)
        write_json_response(self, status_code, payload)


def create_server(host: str = "127.0.0.1", port: int = 8000) -> Tuple[ThreadingHTTPServer, int]:
    """Create and bind the HTTP server, returning (server, bound_port)."""
    server = ThreadingHTTPServer((host, port), TrafficSolverHandler)
    return server, server.server_address[1]


def main() -> None:
    host = "127.0.0.1"
    port = 8000
    server, bound_port = create_server(host, port)
    print(f"City Traffic Flow Solver running at http://{host}:{bound_port}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
