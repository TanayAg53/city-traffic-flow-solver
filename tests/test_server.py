"""Integration tests for HTTP server handler endpoints and static file serving."""

import io
import json
import unittest

from server import TrafficSolverHandler


class _DummySocket:
    def makefile(self, *args, **kwargs):
        return io.BytesIO()


def _dispatch_request(method: str, path: str, body: bytes = b"") -> tuple[int, dict, bytes]:
    """Invoke TrafficSolverHandler directly without opening a TCP socket."""
    headers = {}
    if body:
        headers["Content-Length"] = str(len(body))
        headers["Content-Type"] = "application/json"

    handler = TrafficSolverHandler.__new__(TrafficSolverHandler)
    handler.path = path
    handler.command = method
    handler.request_version = "HTTP/1.1"
    handler.headers = headers
    handler.rfile = io.BytesIO(body)
    handler.wfile = io.BytesIO()
    handler.close_connection = True

    recorded_status = {"code": 0}
    recorded_headers = {}

    def fake_send_response(code, message=None):
        recorded_status["code"] = int(code)

    def fake_send_header(keyword, value):
        recorded_headers[keyword] = value

    def fake_end_headers():
        return None

    def fake_send_error(code, message=None, explain=None):
        recorded_status["code"] = int(code)

    handler.send_response = fake_send_response
    handler.send_header = fake_send_header
    handler.end_headers = fake_end_headers
    handler.send_error = fake_send_error

    if method == "GET":
        handler.do_GET()
    elif method == "POST":
        handler.do_POST()

    return recorded_status["code"], recorded_headers, handler.wfile.getvalue()


class TestServerIntegration(unittest.TestCase):
    def test_index_static_and_presets_endpoints(self):
        status, headers, body = _dispatch_request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("text/html", headers["Content-Type"])
        self.assertIn("City Traffic Flow Solver", body.decode("utf-8"))

        status, headers, body = _dispatch_request("GET", "/api/presets")
        self.assertEqual(status, 200)
        payload = json.loads(body.decode("utf-8"))
        self.assertEqual(len(payload["presets"]), 3)

        status, _, _ = _dispatch_request("GET", "/nonexistent.js")
        self.assertEqual(status, 404)

    def test_solve_endpoint_valid_and_invalid_payloads(self):
        _, _, presets_body = _dispatch_request("GET", "/api/presets")
        preset = json.loads(presets_body.decode("utf-8"))["presets"][0]

        payload = json.dumps({"junctions": preset["junctions"], "roads": preset["roads"]}).encode("utf-8")
        status, _, body = _dispatch_request("POST", "/api/solve", payload)
        self.assertEqual(status, 200)
        result = json.loads(body.decode("utf-8"))
        self.assertTrue(result["ok"])
        self.assertEqual(result["status"], "unique")
        self.assertTrue(result["verification"]["is_verified"])

        # Invalid JSON returns 400
        status, _, body = _dispatch_request("POST", "/api/solve", b"{bad-json")
        self.assertEqual(status, 400)
        err_res = json.loads(body.decode("utf-8"))
        self.assertFalse(err_res["ok"])


if __name__ == "__main__":
    unittest.main()
