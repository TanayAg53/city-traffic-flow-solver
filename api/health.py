"""Vercel Serverless Function for GET /api/health."""

from http import HTTPStatus
from http.server import BaseHTTPRequestHandler
from pathlib import Path
import sys

ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from src.http_helpers import write_json_response


class handler(BaseHTTPRequestHandler):
    """Handles GET /api/health on Vercel."""

    def do_GET(self):
        write_json_response(self, HTTPStatus.OK, {"status": "ok"})
