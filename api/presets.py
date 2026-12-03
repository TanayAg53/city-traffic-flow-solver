"""Vercel Serverless Function for GET /api/presets."""

from http import HTTPStatus
from http.server import BaseHTTPRequestHandler
from pathlib import Path
import sys

ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from src.http_helpers import write_json_response
from src.presets import DEMO_PRESETS


class handler(BaseHTTPRequestHandler):
    """Handles GET /api/presets on Vercel."""

    def do_GET(self):
        write_json_response(self, HTTPStatus.OK, {"presets": DEMO_PRESETS})
