"""Unit tests for Stage 1: conservation equations, augmented matrix, and RREF."""

import unittest

from src.equations import build_traffic_linear_system
from src.models import EXTERNAL_NODE, Junction, Road
from src.rref import compute_rref, solve_augmented_matrix, verify_solution_against_system


class TestMathEngine(unittest.TestCase):
    def test_unique_solution_four_junction_network_with_dependent_equation(self):
        """4 junctions with balanced external flows produce 4 equations (rank 3) and 3 unknowns."""
        junctions = [
            Junction("J1", "A"),
            Junction("J2", "B"),
            Junction("J3", "C"),
            Junction("J4", "D"),
        ]
        # Network:
        # External -> A: 300, External -> C: 200 (Total in = 500)
        # B -> External: 350, D -> External: 150 (Total out = 500)
        # Unknowns: x1 (A->B), x2 (A->D), x3 (C->B)
        # Known internal: C->D = 100
        # Equations:
        # A: x1 + x2 = 300
        # B: -x1 - x3 = -350  => x1 + x3 = 350
        # C: x3 + 100 = 200   => x3 = 100
        # D: -x2 = 100 - 150  => -x2 = -50 => x2 = 50
        # Solution: x3 = 100, x1 = 250, x2 = 50
        roads = [
            Road("R1", "ext_A", EXTERNAL_NODE, "J1", True, 300),
            Road("R2", "ext_C", EXTERNAL_NODE, "J3", True, 200),
            Road("R3", "B_ext", "J2", EXTERNAL_NODE, True, 350),
            Road("R4", "D_ext", "J4", EXTERNAL_NODE, True, 150),
            Road("R5", "x1", "J1", "J2", False),
            Road("R6", "x2", "J1", "J4", False),
            Road("R7", "x3", "J3", "J2", False),
            Road("R8", "C_to_D", "J3", "J4", True, 100),
        ]

        system = build_traffic_linear_system(junctions, roads)
        self.assertEqual(system.variable_names, ["x1", "x2", "x3"])
        self.assertEqual(
            system.augmented_matrix,
            [
                [1.0, 1.0, 0.0, 300.0],
                [-1.0, 0.0, -1.0, -350.0],
                [0.0, 0.0, 1.0, 100.0],
                [0.0, -1.0, 0.0, -50.0],
            ],
        )

        result = solve_augmented_matrix(
            system.matrix_a,
            system.vector_b,
            system.augmented_matrix,
            system.variable_names,
        )
        self.assertEqual(result.status, "unique")
        self.assertEqual(result.rank_a, 3)
        self.assertEqual(result.rank_augmented, 3)
        self.assertTrue(result.is_verified)
        self.assertEqual(result.warnings, [])
        self.assertAlmostEqual(result.unique_solution["x1"], 250.0)
        self.assertAlmostEqual(result.unique_solution["x2"], 50.0)
        self.assertAlmostEqual(result.unique_solution["x3"], 100.0)

    def test_infinitely_many_solutions_roundabout(self):
        """A 4-junction loop with 4 unknown roads yields rank 3 < 4 (1 free variable)."""
        junctions = [
            Junction("J1", "A"),
            Junction("J2", "B"),
            Junction("J3", "C"),
            Junction("J4", "D"),
        ]
        # A: ext 200 in, x1 out (A->B), ext 100 out => x1 = 100? Let's make a true cycle:
        # A: 400 in, x1 (A->B) out, x4 (D->A) in => x1 - x4 = 400
        # B: x1 in, x2 (B->C) out, 200 out => -x1 + x2 = -200
        # C: x2 in, x3 (C->D) out, 100 in => -x2 + x3 = 100
        # D: x3 in, x4 (D->A) out, 300 out => -x3 + x4 = -300
        roads = [
            Road("R1", "in_A", EXTERNAL_NODE, "J1", True, 400),
            Road("R2", "out_B", "J2", EXTERNAL_NODE, True, 200),
            Road("R3", "in_C", EXTERNAL_NODE, "J3", True, 100),
            Road("R4", "out_D", "J4", EXTERNAL_NODE, True, 300),
            Road("R5", "x1", "J1", "J2", False),
            Road("R6", "x2", "J2", "J3", False),
            Road("R7", "x3", "J3", "J4", False),
            Road("R8", "x4", "J4", "J1", False),
        ]

        system = build_traffic_linear_system(junctions, roads)
        result = solve_augmented_matrix(
            system.matrix_a,
            system.vector_b,
            system.augmented_matrix,
            system.variable_names,
        )

        self.assertEqual(result.status, "infinite")
        self.assertEqual(result.rank_a, 3)
        self.assertEqual(len(result.free_columns), 1)
        self.assertTrue(result.is_verified)
        self.assertIsNotNone(result.parametric_solution)
        self.assertIsNotNone(result.sample_solution)

        # Verify parametric relation also holds for arbitrary free variable t = 75
        t = 75.0
        custom_assignment = {"x1": 400.0 + t, "x2": 200.0 + t, "x3": 300.0 + t, "x4": t}
        residuals, ok = verify_solution_against_system(
            system.matrix_a, system.vector_b, system.variable_names, custom_assignment
        )
        self.assertTrue(ok)
        self.assertEqual(residuals, [0.0, 0.0, 0.0, 0.0])

    def test_inconsistent_system(self):
        """Imbalanced external flows (500 in vs 400 out) yield an inconsistent system."""
        junctions = [Junction("J1", "A"), Junction("J2", "B")]
        roads = [
            Road("R1", "in_A", EXTERNAL_NODE, "J1", True, 500),
            Road("R2", "x1", "J1", "J2", False),
            Road("R3", "out_B", "J2", EXTERNAL_NODE, True, 400),
        ]

        system = build_traffic_linear_system(junctions, roads)
        result = solve_augmented_matrix(
            system.matrix_a,
            system.vector_b,
            system.augmented_matrix,
            system.variable_names,
        )

        self.assertEqual(result.status, "inconsistent")
        self.assertLess(result.rank_a, result.rank_augmented)
        self.assertTrue(len(result.inconsistent_row_indices) > 0)
        self.assertFalse(result.is_verified)

    def test_numerical_precision_and_partial_pivoting(self):
        """Near-zero pivot and decimal arithmetic should still produce exact RREF."""
        aug = [
            [1e-13, 1.0, 0.3],
            [1.0, 2.0, 0.1 + 0.2 + 0.4],  # 0.7000000000000001
        ]
        rref, pivots = compute_rref(aug, 2)
        self.assertEqual(pivots, [0, 1])
        # x2 = 0.3, x1 + 2*0.3 = 0.7 => x1 = 0.1
        self.assertAlmostEqual(rref[0][2], 0.1, places=9)
        self.assertAlmostEqual(rref[1][2], 0.3, places=9)

    def test_negative_calculated_flow_produces_warning(self):
        """Mathematically valid solution with negative flow triggers a physical warning."""
        junctions = [Junction("J1", "A"), Junction("J2", "B")]
        roads = [
            Road("R1", "in_A", EXTERNAL_NODE, "J1", True, 50),
            Road("R2", "out_A", "J1", EXTERNAL_NODE, True, 80),
            Road("R3", "x1", "J1", "J2", False),
            Road("R4", "in_B", EXTERNAL_NODE, "J2", True, 30),
        ]
        # A: 50 = 80 + x1 => x1 = -30
        # B: x1 + 30 = 0 => x1 = -30
        system = build_traffic_linear_system(junctions, roads)
        result = solve_augmented_matrix(
            system.matrix_a,
            system.vector_b,
            system.augmented_matrix,
            system.variable_names,
        )
        self.assertEqual(result.status, "unique")
        self.assertAlmostEqual(result.unique_solution["x1"], -30.0)
        self.assertTrue(result.is_verified)
        self.assertEqual(len(result.warnings), 1)


if __name__ == "__main__":
    unittest.main()
