"""Tests for Vercel serverless API handlers (api/presets.py, api/solve.py, api/health.py)."""

import io
import json
import unittest

from api.health import handler as HealthHandler
from api.presets import handler as PresetsHandler
from api.solve import handler as SolveHandler


def _invoke_vercel_handler(handler_cls, method: str, body: bytes = b"") -> tuple[int, bytes]:
    headers = {}
    if body:
        headers["Content-Length"] = str(len(body))
        headers["Content-Type"] = "application/json"

    instance = handler_cls.__new__(handler_cls)
    instance.headers = headers
    instance.rfile = io.BytesIO(body)
    instance.wfile = io.BytesIO()
    status = {"code": 0}

    instance.send_response = lambda code, msg=None: status.__setitem__("code", int(code))
    instance.send_header = lambda k, v: None
    instance.end_headers = lambda: None

    if method == "GET":
        instance.do_GET()
    elif method == "POST":
        instance.do_POST()

    return status["code"], instance.wfile.getvalue()


class TestVercelApiHandlers(unittest.TestCase):
    def test_health_and_presets_handlers(self):
        status, body = _invoke_vercel_handler(HealthHandler, "GET")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body.decode("utf-8")), {"status": "ok"})

        status, body = _invoke_vercel_handler(PresetsHandler, "GET")
        self.assertEqual(status, 200)
        presets = json.loads(body.decode("utf-8"))["presets"]
        self.assertEqual(len(presets), 3)

    def test_solve_handler(self):
        _, presets_body = _invoke_vercel_handler(PresetsHandler, "GET")
        preset = json.loads(presets_body.decode("utf-8"))["presets"][0]
        payload = json.dumps({"junctions": preset["junctions"], "roads": preset["roads"]}).encode("utf-8")

        status, body = _invoke_vercel_handler(SolveHandler, "POST", payload)
        self.assertEqual(status, 200)
        result = json.loads(body.decode("utf-8"))
        self.assertTrue(result["ok"])
        self.assertEqual(result["status"], "unique")
        self.assertTrue(result["verification"]["is_verified"])


if __name__ == "__main__":
    unittest.main()
