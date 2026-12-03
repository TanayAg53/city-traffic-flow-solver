"""High-level solver orchestrator combining validation, equations, RREF, and verification."""

from typing import Any, Dict, List

from src.equations import build_traffic_linear_system
from src.rref import solve_augmented_matrix
from src.validation import ValidationError, parse_and_validate_network


def solve_traffic_network(
    raw_junctions: List[Dict[str, Any]],
    raw_roads: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Validate network, construct equations/matrices, compute RREF, and verify output.

    Returns a JSON-serializable dictionary suitable for both API responses and tests.
    """
    try:
        junctions, roads = parse_and_validate_network(raw_junctions, raw_roads)
    except ValidationError as exc:
        return {
            "ok": False,
            "errors": exc.errors,
        }

    system = build_traffic_linear_system(junctions, roads)
    rref_result = solve_augmented_matrix(
        matrix_a=system.matrix_a,
        vector_b=system.vector_b,
        augmented_matrix=system.augmented_matrix,
        variable_names=system.variable_names,
    )

    if rref_result.status == "unique":
        summary = (
            "Unique Solution: Every unknown road flow is uniquely determined "
            f"(rank = {rref_result.rank_a} = number of unknowns)."
        )
    elif rref_result.status == "infinite":
        free_names = [system.variable_names[idx] for idx in rref_result.free_columns]
        summary = (
            f"Infinitely Many Solutions: The system is consistent with rank {rref_result.rank_a} "
            f"< {len(system.variable_names)} unknowns. Free variable(s): {', '.join(free_names)}."
        )
    else:
        row_labels = [
            system.junction_names[idx] if idx < len(system.junction_names) else f"Row {idx + 1}"
            for idx in rref_result.inconsistent_row_indices
        ]
        summary = (
            "No Solution (Inconsistent System): Traffic conservation cannot be satisfied "
            f"(rank(A) = {rref_result.rank_a} < rank([A|b]) = {rref_result.rank_augmented}). "
            f"Contradiction detected in reduced row(s): {', '.join(row_labels)}."
        )

    parametric_payload = None
    if rref_result.parametric_solution is not None:
        parametric_payload = [
            {
                "variable": expr.variable,
                "constant": expr.constant,
                "free_coefficients": expr.free_coefficients,
                "expression_text": expr.expression_text,
            }
            for expr in rref_result.parametric_solution
        ]

    return {
        "ok": True,
        "summary": summary,
        "status": rref_result.status,
        "junction_names": system.junction_names,
        "variable_names": system.variable_names,
        "conservation_equations": system.conservation_equations,
        "standard_equations": system.standard_equations,
        "augmented_matrix": system.augmented_matrix,
        "rref_matrix": rref_result.rref_matrix,
        "rank_a": rref_result.rank_a,
        "rank_augmented": rref_result.rank_augmented,
        "pivot_columns": rref_result.pivot_columns,
        "free_columns": rref_result.free_columns,
        "unique_solution": rref_result.unique_solution,
        "parametric_solution": parametric_payload,
        "sample_solution": rref_result.sample_solution,
        "verification": {
            "is_verified": rref_result.is_verified,
            "residuals": rref_result.verification_residuals,
        },
        "warnings": rref_result.warnings,
    }
