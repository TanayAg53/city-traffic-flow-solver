"""Gaussian elimination to RREF, solution classification, and verification."""

from dataclasses import dataclass
from typing import Dict, List, Optional

from src.equations import _format_number


DEFAULT_EPSILON = 1e-9


@dataclass
class ParametricExpression:
    """Represents a variable as constant + sum(coeff * free_var)."""

    variable: str
    constant: float
    free_coefficients: Dict[str, float]
    expression_text: str


@dataclass
class RREFResult:
    """Result of Gaussian elimination (RREF) and solution analysis."""

    rref_matrix: List[List[float]]
    pivot_columns: List[int]
    free_columns: List[int]
    rank_a: int
    rank_augmented: int
    status: str  # "unique", "infinite", or "inconsistent"
    unique_solution: Optional[Dict[str, float]]
    parametric_solution: Optional[List[ParametricExpression]]
    sample_solution: Optional[Dict[str, float]]
    inconsistent_row_indices: List[int]
    verification_residuals: List[float]
    is_verified: bool
    warnings: List[str]


def compute_rref(
    augmented_matrix: List[List[float]],
    num_variables: int,
    epsilon: float = DEFAULT_EPSILON,
) -> tuple[List[List[float]], List[int]]:
    """Compute Reduced Row Echelon Form (RREF) using partial pivoting.

    Returns (rref_matrix, pivot_columns) where pivot_columns only includes
    pivots found within the coefficient columns [0, num_variables).
    """
    matrix = [[float(val) for val in row] for row in augmented_matrix]
    num_rows = len(matrix)
    if num_rows == 0:
        return matrix, []

    num_cols = num_variables + 1
    pivot_columns: List[int] = []
    pivot_row = 0

    for col in range(num_variables):
        if pivot_row >= num_rows:
            break

        # Partial pivoting: select row with largest absolute value in this column
        best_row = max(range(pivot_row, num_rows), key=lambda r: abs(matrix[r][col]))
        if abs(matrix[best_row][col]) <= epsilon:
            for r in range(pivot_row, num_rows):
                matrix[r][col] = 0.0
            continue

        if best_row != pivot_row:
            matrix[pivot_row], matrix[best_row] = matrix[best_row], matrix[pivot_row]

        # Scale pivot row so the pivot entry equals 1
        pivot_val = matrix[pivot_row][col]
        for c in range(col, num_cols):
            matrix[pivot_row][c] /= pivot_val
            if abs(matrix[pivot_row][c]) <= epsilon:
                matrix[pivot_row][c] = 0.0
        matrix[pivot_row][col] = 1.0

        # Eliminate this column from all other rows (above and below)
        for r in range(num_rows):
            if r == pivot_row:
                continue
            factor = matrix[r][col]
            if abs(factor) <= epsilon:
                matrix[r][col] = 0.0
                continue
            for c in range(col, num_cols):
                matrix[r][c] -= factor * matrix[pivot_row][c]
                if abs(matrix[r][c]) <= epsilon:
                    matrix[r][c] = 0.0
            matrix[r][col] = 0.0

        pivot_columns.append(col)
        pivot_row += 1

    # Final cleanup of near-zero noise and -0.0
    for r in range(num_rows):
        for c in range(num_cols):
            if abs(matrix[r][c]) <= epsilon:
                matrix[r][c] = 0.0

    return matrix, pivot_columns


def _format_parametric_expression(
    constant: float,
    free_coefficients: Dict[str, float],
    epsilon: float,
) -> str:
    """Format 'constant + c1*x_f1 + ...' cleanly for display."""
    terms: List[str] = []
    if abs(constant) > epsilon:
        terms.append(_format_number(constant))

    for var_name, coeff in free_coefficients.items():
        if abs(coeff) <= epsilon:
            continue
        sign = "-" if coeff < 0 else "+"
        abs_coeff = abs(coeff)
        coeff_str = "" if abs(abs_coeff - 1.0) <= epsilon else f"{_format_number(abs_coeff)}*"
        term = f"{coeff_str}{var_name}"
        if not terms:
            terms.append(f"-{term}" if sign == "-" else term)
        else:
            terms.append(f" {sign} {term}")

    return "".join(terms) if terms else "0"


def verify_solution_against_system(
    matrix_a: List[List[float]],
    vector_b: List[float],
    variable_names: List[str],
    assignment: Dict[str, float],
    epsilon: float = DEFAULT_EPSILON,
) -> tuple[List[float], bool]:
    """Substitute variable values back into A * x = b and check residuals."""
    residuals: List[float] = []
    all_ok = True

    for row, rhs in zip(matrix_a, vector_b):
        lhs = sum(
            coeff * assignment[var_name]
            for coeff, var_name in zip(row, variable_names)
        )
        residual = lhs - rhs
        if abs(residual) <= epsilon:
            residual = 0.0
        else:
            all_ok = False
        residuals.append(residual)

    return residuals, all_ok


def solve_augmented_matrix(
    matrix_a: List[List[float]],
    vector_b: List[float],
    augmented_matrix: List[List[float]],
    variable_names: List[str],
    epsilon: float = DEFAULT_EPSILON,
) -> RREFResult:
    """Run RREF, classify solution type, extract solution, and verify residuals."""
    num_vars = len(variable_names)
    rref_matrix, pivot_columns = compute_rref(augmented_matrix, num_vars, epsilon)
    rank_a = len(pivot_columns)

    free_columns = [c for c in range(num_vars) if c not in pivot_columns]

    # Check rows below rank_a for [0 ... 0 | non-zero]
    inconsistent_rows: List[int] = []
    for r in range(rank_a, len(rref_matrix)):
        if abs(rref_matrix[r][num_vars]) > epsilon:
            inconsistent_rows.append(r)

    rank_augmented = rank_a + (1 if inconsistent_rows else 0)
    warnings: List[str] = []

    if inconsistent_rows:
        return RREFResult(
            rref_matrix=rref_matrix,
            pivot_columns=pivot_columns,
            free_columns=free_columns,
            rank_a=rank_a,
            rank_augmented=rank_augmented,
            status="inconsistent",
            unique_solution=None,
            parametric_solution=None,
            sample_solution=None,
            inconsistent_row_indices=inconsistent_rows,
            verification_residuals=[],
            is_verified=False,
            warnings=warnings,
        )

    if not free_columns:
        unique_sol: Dict[str, float] = {}
        for row_idx, col_idx in enumerate(pivot_columns):
            val = rref_matrix[row_idx][num_vars]
            val = 0.0 if abs(val) <= epsilon else val
            var_name = variable_names[col_idx]
            unique_sol[var_name] = val
            if val < -epsilon:
                warnings.append(
                    f"Road '{var_name}' has negative calculated flow ({_format_number(val)}), "
                    "which is mathematically valid for the linear system but physically invalid "
                    "for a one-way road."
                )

        # Preserve original variable order
        ordered_sol = {name: unique_sol[name] for name in variable_names}
        residuals, verified = verify_solution_against_system(
            matrix_a, vector_b, variable_names, ordered_sol, epsilon
        )
        return RREFResult(
            rref_matrix=rref_matrix,
            pivot_columns=pivot_columns,
            free_columns=free_columns,
            rank_a=rank_a,
            rank_augmented=rank_augmented,
            status="unique",
            unique_solution=ordered_sol,
            parametric_solution=None,
            sample_solution=ordered_sol,
            inconsistent_row_indices=[],
            verification_residuals=residuals,
            is_verified=verified,
            warnings=warnings,
        )

    # Infinitely many solutions: build parametric form and verify with a sample
    pivot_row_by_col = {col_idx: row_idx for row_idx, col_idx in enumerate(pivot_columns)}
    parametric_list: List[ParametricExpression] = []
    sample_sol: Dict[str, float] = {}

    for col_idx, var_name in enumerate(variable_names):
        if col_idx in pivot_row_by_col:
            row_idx = pivot_row_by_col[col_idx]
            const_val = rref_matrix[row_idx][num_vars]
            const_val = 0.0 if abs(const_val) <= epsilon else const_val
            free_coeffs: Dict[str, float] = {}
            for free_col in free_columns:
                coeff = -rref_matrix[row_idx][free_col]
                coeff = 0.0 if abs(coeff) <= epsilon else coeff
                if abs(coeff) > epsilon:
                    free_coeffs[variable_names[free_col]] = coeff

            expr_text = _format_parametric_expression(const_val, free_coeffs, epsilon)
            parametric_list.append(
                ParametricExpression(
                    variable=var_name,
                    constant=const_val,
                    free_coefficients=free_coeffs,
                    expression_text=f"{var_name} = {expr_text}",
                )
            )
            sample_sol[var_name] = const_val
        else:
            parametric_list.append(
                ParametricExpression(
                    variable=var_name,
                    constant=0.0,
                    free_coefficients={var_name: 1.0},
                    expression_text=f"{var_name} is a free variable",
                )
            )
            sample_sol[var_name] = 0.0

    residuals, verified = verify_solution_against_system(
        matrix_a, vector_b, variable_names, sample_sol, epsilon
    )

    return RREFResult(
        rref_matrix=rref_matrix,
        pivot_columns=pivot_columns,
        free_columns=free_columns,
        rank_a=rank_a,
        rank_augmented=rank_augmented,
        status="infinite",
        unique_solution=None,
        parametric_solution=parametric_list,
        sample_solution=sample_sol,
        inconsistent_row_indices=[],
        verification_residuals=residuals,
        is_verified=verified,
        warnings=warnings,
    )
