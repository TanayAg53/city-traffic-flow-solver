"""Generates traffic conservation equations and augmented matrices."""

from dataclasses import dataclass
from typing import Dict, List, Tuple

from src.models import EXTERNAL_NODE, Junction, Road


@dataclass
class LinearSystem:
    """Represents the linear system A * x = b built from a traffic network."""

    junction_ids: List[str]
    junction_names: List[str]
    variable_names: List[str]
    variable_road_ids: List[str]
    matrix_a: List[List[float]]
    vector_b: List[float]
    augmented_matrix: List[List[float]]
    conservation_equations: List[str]
    standard_equations: List[str]


def _format_number(value: float) -> str:
    """Format a number cleanly without trailing .0 when it is an integer."""
    if abs(value) <= 1e-9:
        return "0"
    rounded = round(value, 6)
    if abs(rounded - round(rounded)) <= 1e-9:
        return str(int(round(rounded)))
    return f"{rounded:.6f}".rstrip("0").rstrip(".")


def _format_linear_lhs(terms: List[Tuple[float, str]]) -> str:
    """Format a list of (coefficient, symbol) pairs into a readable LHS expression."""
    parts: List[str] = []
    for coeff, symbol in terms:
        if abs(coeff) <= 1e-9:
            continue
        sign = "-" if coeff < 0 else "+"
        abs_val = abs(coeff)
        coeff_str = "" if abs(abs_val - 1.0) <= 1e-9 else f"{_format_number(abs_val)}*"
        term = f"{coeff_str}{symbol}"
        if not parts:
            parts.append(f"-{term}" if sign == "-" else term)
        else:
            parts.append(f" {sign} {term}")
    return "".join(parts) if parts else "0"


def _format_flow_sum(known_total: float, unknown_names: List[str]) -> str:
    """Format inflow or outflow sum such as '100 + x1 + x2' or '0'."""
    parts: List[str] = []
    if abs(known_total) > 1e-9:
        parts.append(_format_number(known_total))
    parts.extend(unknown_names)
    return " + ".join(parts) if parts else "0"


def build_traffic_linear_system(
    junctions: List[Junction],
    roads: List[Road],
) -> LinearSystem:
    """Build traffic conservation equations and the augmented matrix [A | b].

    For every junction J, traffic conservation requires:
        Total Inflow(J) = Total Outflow(J)

    Rearranging unknown variables to the left-hand side (LHS) and known traffic
    counts to the right-hand side (RHS):
        Outflow_unknown(J) - Inflow_unknown(J) = Inflow_known(J) - Outflow_known(J)
    """
    unknown_roads = [road for road in roads if not road.is_known]
    variable_names = [road.name for road in unknown_roads]
    variable_road_ids = [road.id for road in unknown_roads]
    var_index_by_road_id: Dict[str, int] = {
        road.id: idx for idx, road in enumerate(unknown_roads)
    }

    num_vars = len(unknown_roads)
    matrix_a: List[List[float]] = []
    vector_b: List[float] = []
    augmented_matrix: List[List[float]] = []
    conservation_equations: List[str] = []
    standard_equations: List[str] = []

    for junction in junctions:
        row = [0.0] * num_vars
        rhs = 0.0

        in_known = 0.0
        out_known = 0.0
        in_unknown: List[str] = []
        out_unknown: List[str] = []

        for road in roads:
            enters_junction = road.to_junction == junction.id
            leaves_junction = road.from_junction == junction.id

            if not enters_junction and not leaves_junction:
                continue

            if road.is_known:
                flow_val = float(road.flow) if road.flow is not None else 0.0
                if enters_junction:
                    in_known += flow_val
                    rhs += flow_val
                if leaves_junction:
                    out_known += flow_val
                    rhs -= flow_val
            else:
                col_idx = var_index_by_road_id[road.id]
                if leaves_junction:
                    row[col_idx] += 1.0
                    out_unknown.append(road.name)
                if enters_junction:
                    row[col_idx] -= 1.0
                    in_unknown.append(road.name)

        # Normalize -0.0 to 0.0
        row = [0.0 if abs(val) <= 1e-12 else val for val in row]
        rhs = 0.0 if abs(rhs) <= 1e-12 else rhs

        matrix_a.append(row)
        vector_b.append(rhs)
        augmented_matrix.append(row + [rhs])

        inflow_str = _format_flow_sum(in_known, in_unknown)
        outflow_str = _format_flow_sum(out_known, out_unknown)
        conservation_equations.append(
            f"{junction.name}: {inflow_str} = {outflow_str}"
        )

        lhs_terms = [(row[i], variable_names[i]) for i in range(num_vars)]
        lhs_str = _format_linear_lhs(lhs_terms)
        standard_equations.append(
            f"{junction.name}: {lhs_str} = {_format_number(rhs)}"
        )

    return LinearSystem(
        junction_ids=[j.id for j in junctions],
        junction_names=[j.name for j in junctions],
        variable_names=variable_names,
        variable_road_ids=variable_road_ids,
        matrix_a=matrix_a,
        vector_b=vector_b,
        augmented_matrix=augmented_matrix,
        conservation_equations=conservation_equations,
        standard_equations=standard_equations,
    )
