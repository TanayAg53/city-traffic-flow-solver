"""Unit tests for Stage 2: Priority 3 error handling and solver orchestration."""

import math
import unittest

from src.models import EXTERNAL_NODE
from src.presets import DEMO_PRESETS
from src.solver import solve_traffic_network


class TestValidationAndSolver(unittest.TestCase):
    def test_empty_junctions_and_roads(self):
        res = solve_traffic_network([], [])
        self.assertFalse(res["ok"])
        self.assertEqual(len(res["errors"]), 2)

    def test_empty_names_and_missing_known_flow(self):
        junctions = [{"id": "J1", "name": "   "}]
        roads = [
            {"id": "R1", "name": "", "from_junction": EXTERNAL_NODE, "to_junction": "J1", "is_known": True, "flow": ""},
        ]
        res = solve_traffic_network(junctions, roads)
        self.assertFalse(res["ok"])
        self.assertTrue(any("empty name" in err.lower() for err in res["errors"]))

    def test_invalid_numbers_and_negative_counts(self):
        junctions = [{"id": "J1", "name": "A"}, {"id": "J2", "name": "B"}]
        roads = [
            {"id": "R1", "name": "r1", "from_junction": EXTERNAL_NODE, "to_junction": "J1", "is_known": True, "flow": "abc"},
            {"id": "R2", "name": "r2", "from_junction": "J1", "to_junction": "J2", "is_known": True, "flow": -10},
            {"id": "R3", "name": "r3", "from_junction": "J2", "to_junction": EXTERNAL_NODE, "is_known": True, "flow": math.inf},
            {"id": "R4", "name": "x1", "from_junction": "J1", "to_junction": EXTERNAL_NODE, "is_known": False},
        ]
        res = solve_traffic_network(junctions, roads)
        self.assertFalse(res["ok"])
        joined = " | ".join(res["errors"])
        self.assertIn("invalid number", joined.lower())
        self.assertIn("negative traffic count", joined.lower())
        self.assertIn("finite number", joined.lower())

    def test_duplicate_and_invalid_junction_references(self):
        junctions = [
            {"id": "J1", "name": "Main"},
            {"id": "J2", "name": "main"},  # duplicate case-insensitive
        ]
        roads = [
            {"id": "R1", "name": "Road1", "from_junction": "J1", "to_junction": "J1", "is_known": False},
            {"id": "R2", "name": "Road2", "from_junction": "J999", "to_junction": "J1", "is_known": False},
            {"id": "R3", "name": "Road3", "from_junction": EXTERNAL_NODE, "to_junction": EXTERNAL_NODE, "is_known": False},
        ]
        res = solve_traffic_network(junctions, roads)
        self.assertFalse(res["ok"])
        joined = " | ".join(res["errors"])
        self.assertIn("duplicate junction name", joined.lower())
        self.assertIn("same junction", joined.lower())
        self.assertIn("unknown start junction", joined.lower())
        self.assertIn("external to external", joined.lower())

    def test_disconnected_network_and_isolated_junction(self):
        junctions = [
            {"id": "J1", "name": "A"},
            {"id": "J2", "name": "B"},
            {"id": "J3", "name": "C"},
        ]
        roads = [
            {"id": "R1", "name": "in_A", "from_junction": EXTERNAL_NODE, "to_junction": "J1", "is_known": True, "flow": 100},
            {"id": "R2", "name": "x1", "from_junction": "J1", "to_junction": "J2", "is_known": False},
        ]
        res = solve_traffic_network(junctions, roads)
        self.assertFalse(res["ok"])
        joined = " | ".join(res["errors"])
        self.assertIn("isolated junction", joined.lower())
        self.assertIn("disconnected road network", joined.lower())

    def test_zero_unknown_variables(self):
        junctions = [{"id": "J1", "name": "A"}, {"id": "J2", "name": "B"}]
        roads = [
            {"id": "R1", "name": "in_A", "from_junction": EXTERNAL_NODE, "to_junction": "J1", "is_known": True, "flow": 100},
            {"id": "R2", "name": "A_B", "from_junction": "J1", "to_junction": "J2", "is_known": True, "flow": 100},
            {"id": "R3", "name": "out_B", "from_junction": "J2", "to_junction": EXTERNAL_NODE, "is_known": True, "flow": 100},
        ]
        res = solve_traffic_network(junctions, roads)
        self.assertFalse(res["ok"])
        self.assertTrue(any("zero unknown" in err.lower() for err in res["errors"]))

    def test_simple_two_junction_demo_example(self):
        """2-junction demo (100 = 60 + x) solves R3 to 40 vehicles/hour with 0 residual."""
        junctions = [{"id": "J1", "name": "A"}, {"id": "J2", "name": "B"}]
        roads = [
            {"id": "R1", "name": "R1", "from_junction": "J2", "to_junction": "J1", "is_known": True, "flow": 100},
            {"id": "R2", "name": "R2", "from_junction": "J1", "to_junction": "J2", "is_known": True, "flow": 60},
            {"id": "R3", "name": "R3", "from_junction": "J1", "to_junction": "J2", "is_known": False, "flow": None},
        ]
        res = solve_traffic_network(junctions, roads)
        self.assertTrue(res["ok"])
        self.assertEqual(res["status"], "unique")
        self.assertAlmostEqual(res["unique_solution"]["R3"], 40.0)
        self.assertTrue(res["verification"]["is_verified"])

    def test_all_demo_presets_solve_as_expected(self):
        expected_statuses = {
            "unique_city_grid": "unique",
            "infinite_loop": "infinite",
            "inconsistent_counts": "inconsistent",
        }
        for preset in DEMO_PRESETS:
            res = solve_traffic_network(preset["junctions"], preset["roads"])
            self.assertTrue(res["ok"], f"Preset {preset['id']} failed validation: {res.get('errors')}")
            self.assertEqual(res["status"], expected_statuses[preset["id"]])


if __name__ == "__main__":
    unittest.main()
