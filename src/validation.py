"""Input and graph validation for the City Traffic Flow Solver."""

from collections import deque
import math
from typing import Any, Dict, List, Set, Tuple

from src.models import EXTERNAL_NODE, Junction, Road


class ValidationError(Exception):
    """Raised when network inputs contain one or more validation errors."""

    def __init__(self, errors: List[str]):
        self.errors = errors
        super().__init__("; ".join(errors))


def parse_and_validate_network(
    raw_junctions: List[Dict[str, Any]],
    raw_roads: List[Dict[str, Any]],
) -> Tuple[List[Junction], List[Road]]:
    """Parse raw JSON/dict inputs and validate all Priority 3 rules.

    Checks:
      - Non-empty junctions and roads
      - Non-empty, non-duplicate junction and road names/IDs
      - Valid junction references (no unknown IDs, no self-loops, no EXTERNAL->EXTERNAL)
      - Valid non-negative finite numbers for known traffic flows
      - Connected network (no isolated junctions or disconnected components)
      - At least one unknown road variable to solve
    """
    errors: List[str] = []

    if not isinstance(raw_junctions, list) or len(raw_junctions) == 0:
        errors.append("Please add at least one junction before solving.")
    if not isinstance(raw_roads, list) or len(raw_roads) == 0:
        errors.append("Please add at least one road before solving.")

    if errors:
        raise ValidationError(errors)

    junctions: List[Junction] = []
    seen_junction_ids: Set[str] = set()
    seen_junction_names: Set[str] = set()
    junction_name_by_id: Dict[str, str] = {}

    for idx, item in enumerate(raw_junctions, start=1):
        j_id = str(item.get("id", "")).strip()
        j_name = str(item.get("name", "")).strip()

        if not j_id:
            errors.append(f"Junction #{idx} is missing an internal ID.")
            continue
        if not j_name:
            errors.append(f"Junction #{idx} cannot have an empty name.")
            continue
        if j_name.upper() == EXTERNAL_NODE:
            errors.append(f"Junction name '{j_name}' is reserved for external boundary roads.")
            continue

        if j_id in seen_junction_ids:
            errors.append(f"Duplicate junction ID '{j_id}'.")
            continue
        lower_name = j_name.lower()
        if lower_name in seen_junction_names:
            errors.append(f"Duplicate junction name '{j_name}'. Junction names must be unique.")
            continue

        seen_junction_ids.add(j_id)
        seen_junction_names.add(lower_name)
        junction_name_by_id[j_id] = j_name
        junctions.append(Junction(id=j_id, name=j_name))

    roads: List[Road] = []
    seen_road_ids: Set[str] = set()
    seen_road_names: Set[str] = set()

    for idx, item in enumerate(raw_roads, start=1):
        r_id = str(item.get("id", "")).strip()
        r_name = str(item.get("name", "")).strip()
        from_j = str(item.get("from_junction", "")).strip()
        to_j = str(item.get("to_junction", "")).strip()
        is_known = bool(item.get("is_known", False))
        raw_flow = item.get("flow")

        if not r_id:
            errors.append(f"Road #{idx} is missing an internal ID.")
            continue
        if not r_name:
            errors.append(f"Road #{idx} cannot have an empty name.")
            continue
        if r_id in seen_road_ids:
            errors.append(f"Duplicate road ID '{r_id}'.")
            continue
        lower_r_name = r_name.lower()
        if lower_r_name in seen_road_names:
            errors.append(f"Duplicate road name '{r_name}'. Road names must be unique.")
            continue

        # Validate endpoints
        if not from_j or not to_j:
            errors.append(f"Road '{r_name}' must specify both a start and end junction.")
            continue

        if from_j != EXTERNAL_NODE and from_j not in seen_junction_ids:
            errors.append(f"Road '{r_name}' references an unknown start junction '{from_j}'.")
            continue
        if to_j != EXTERNAL_NODE and to_j not in seen_junction_ids:
            errors.append(f"Road '{r_name}' references an unknown end junction '{to_j}'.")
            continue

        if from_j == EXTERNAL_NODE and to_j == EXTERNAL_NODE:
            errors.append(
                f"Road '{r_name}' cannot connect External to External. At least one end must be a junction."
            )
            continue
        if from_j == to_j:
            j_label = junction_name_by_id.get(from_j, from_j)
            errors.append(f"Road '{r_name}' cannot start and end at the same junction '{j_label}'.")
            continue

        # Validate known/unknown flow value
        parsed_flow = None
        if is_known:
            if raw_flow is None or (isinstance(raw_flow, str) and raw_flow.strip() == ""):
                errors.append(f"Road '{r_name}' is marked as Known but has an empty traffic count.")
                continue
            if isinstance(raw_flow, bool):
                errors.append(f"Road '{r_name}' has an invalid traffic count.")
                continue
            try:
                parsed_flow = float(raw_flow)
            except (TypeError, ValueError):
                errors.append(f"Road '{r_name}' has an invalid number '{raw_flow}' for traffic count.")
                continue

            if not math.isfinite(parsed_flow):
                errors.append(f"Road '{r_name}' traffic count must be a finite number.")
                continue
            if parsed_flow < 0:
                errors.append(
                    f"Road '{r_name}' has a negative traffic count ({parsed_flow}). "
                    "Traffic counts must be 0 or greater."
                )
                continue

        seen_road_ids.add(r_id)
        seen_road_names.add(lower_r_name)
        roads.append(
            Road(
                id=r_id,
                name=r_name,
                from_junction=from_j,
                to_junction=to_j,
                is_known=is_known,
                flow=parsed_flow,
            )
        )

    if errors:
        raise ValidationError(errors)

    # Check unknown variable count
    unknown_count = sum(1 for road in roads if not road.is_known)
    if unknown_count == 0:
        errors.append(
            "There are zero unknown traffic variables to solve. "
            "Mark at least one road as Unknown."
        )

    # Check isolated junctions and network connectivity
    adjacency: Dict[str, Set[str]] = {j.id: set() for j in junctions}
    incident_count: Dict[str, int] = {j.id: 0 for j in junctions}

    for road in roads:
        if road.from_junction != EXTERNAL_NODE:
            incident_count[road.from_junction] += 1
        if road.to_junction != EXTERNAL_NODE:
            incident_count[road.to_junction] += 1
        if road.from_junction != EXTERNAL_NODE and road.to_junction != EXTERNAL_NODE:
            adjacency[road.from_junction].add(road.to_junction)
            adjacency[road.to_junction].add(road.from_junction)

    isolated = [j.name for j in junctions if incident_count[j.id] == 0]
    if isolated:
        errors.append(
            "Isolated junction(s) with no connected roads: " + ", ".join(isolated) + "."
        )

    if len(junctions) > 1:
        components: List[List[str]] = []
        visited: Set[str] = set()
        for j in junctions:
            if j.id in visited:
                continue
            comp: List[str] = []
            queue = deque([j.id])
            visited.add(j.id)
            while queue:
                curr = queue.popleft()
                comp.append(junction_name_by_id[curr])
                for nxt in adjacency[curr]:
                    if nxt not in visited:
                        visited.add(nxt)
                        queue.append(nxt)
            components.append(comp)

        if len(components) > 1:
            comp_desc = " | ".join("[" + ", ".join(c) + "]" for c in components)
            errors.append(
                f"Disconnected road network detected ({len(components)} separate groups: {comp_desc}). "
                "Connect all junctions into a single network."
            )

    if errors:
        raise ValidationError(errors)

    return junctions, roads
