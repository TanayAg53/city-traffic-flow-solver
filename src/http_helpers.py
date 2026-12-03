"""Shared HTTP JSON parsing and response helpers for local server and Vercel handlers."""

from http import HTTPStatus
import json
from typing import Any, Callable, Tuple

from src.solver import solve_traffic_network


def write_json_response(handler: Any, status_code: int, payload: object) -> None:
    """Serialize payload as UTF-8 JSON and write standard HTTP headers and body."""
    body = json.dumps(payload).encode("utf-8")
    handler.send_response(status_code)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def handle_solve_request(headers: Any, rfile: Any) -> Tuple[int, dict]:
    """Parse POST /api/solve JSON body and invoke solve_traffic_network."""
    try:
        content_length = int(headers.get("Content-Length", "0"))
    except ValueError:
        return HTTPStatus.BAD_REQUEST, {"ok": False, "errors": ["Invalid Content-Length header."]}

    raw_body = rfile.read(content_length)
    try:
        data = json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return HTTPStatus.BAD_REQUEST, {"ok": False, "errors": ["Invalid JSON request body."]}

    if not isinstance(data, dict):
        return HTTPStatus.BAD_REQUEST, {"ok": False, "errors": ["Request body must be a JSON object."]}

    junctions = data.get("junctions", [])
    roads = data.get("roads", [])
    return HTTPStatus.OK, solve_traffic_network(junctions, roads)
