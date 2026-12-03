"""Vercel Serverless Function for POST /api/solve."""

from http.server import BaseHTTPRequestHandler
from pathlib import Path
import sys

ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from src.http_helpers import handle_solve_request, write_json_response


class handler(BaseHTTPRequestHandler):
    """Handles POST /api/solve on Vercel."""

    def do_POST(self):
        status_code, payload = handle_solve_request(self.headers, self.rfile)
        write_json_response(self, status_code, payload)
