"""Built-in example networks for quick testing and hackathon demonstration."""

from typing import Any, Dict, List

from src.models import EXTERNAL_NODE


DEMO_PRESETS: List[Dict[str, Any]] = [
    {
        "id": "unique_city_grid",
        "title": "1. Unique Solution (4-Junction Grid)",
        "description": "Balanced 4-junction city network with 3 unknown internal roads (4 equations, rank 3).",
        "junctions": [
            {"id": "J1", "name": "A"},
            {"id": "J2", "name": "B"},
            {"id": "J3", "name": "C"},
            {"id": "J4", "name": "D"},
        ],
        "roads": [
            {"id": "R1", "name": "In_North_A", "from_junction": EXTERNAL_NODE, "to_junction": "J1", "is_known": True, "flow": 300},
            {"id": "R2", "name": "In_West_C", "from_junction": EXTERNAL_NODE, "to_junction": "J3", "is_known": True, "flow": 200},
            {"id": "R3", "name": "Out_East_B", "from_junction": "J2", "to_junction": EXTERNAL_NODE, "is_known": True, "flow": 350},
            {"id": "R4", "name": "Out_South_D", "from_junction": "J4", "to_junction": EXTERNAL_NODE, "is_known": True, "flow": 150},
            {"id": "R5", "name": "C_to_D", "from_junction": "J3", "to_junction": "J4", "is_known": True, "flow": 100},
            {"id": "R6", "name": "x1", "from_junction": "J1", "to_junction": "J2", "is_known": False, "flow": None},
            {"id": "R7", "name": "x2", "from_junction": "J1", "to_junction": "J4", "is_known": False, "flow": None},
            {"id": "R8", "name": "x3", "from_junction": "J3", "to_junction": "J2", "is_known": False, "flow": None},
        ],
    },
    {
        "id": "infinite_loop",
        "title": "2. Infinitely Many Solutions (One-Way Loop)",
        "description": "4-junction one-way loop with 4 unknown roads (rank 3 < 4 unknowns -> 1 free variable).",
        "junctions": [
            {"id": "J1", "name": "A"},
            {"id": "J2", "name": "B"},
            {"id": "J3", "name": "C"},
            {"id": "J4", "name": "D"},
        ],
        "roads": [
            {"id": "R1", "name": "In_A", "from_junction": EXTERNAL_NODE, "to_junction": "J1", "is_known": True, "flow": 400},
            {"id": "R2", "name": "Out_B", "from_junction": "J2", "to_junction": EXTERNAL_NODE, "is_known": True, "flow": 200},
            {"id": "R3", "name": "In_C", "from_junction": EXTERNAL_NODE, "to_junction": "J3", "is_known": True, "flow": 100},
            {"id": "R4", "name": "Out_D", "from_junction": "J4", "to_junction": EXTERNAL_NODE, "is_known": True, "flow": 300},
            {"id": "R5", "name": "x1", "from_junction": "J1", "to_junction": "J2", "is_known": False, "flow": None},
            {"id": "R6", "name": "x2", "from_junction": "J2", "to_junction": "J3", "is_known": False, "flow": None},
            {"id": "R7", "name": "x3", "from_junction": "J3", "to_junction": "J4", "is_known": False, "flow": None},
            {"id": "R8", "name": "x4", "from_junction": "J4", "to_junction": "J1", "is_known": False, "flow": None},
        ],
    },
    {
        "id": "inconsistent_counts",
        "title": "3. Inconsistent System (No Solution)",
        "description": "500 vehicles enter the network while only 400 exit, violating flow conservation.",
        "junctions": [
            {"id": "J1", "name": "A"},
            {"id": "J2", "name": "B"},
        ],
        "roads": [
            {"id": "R1", "name": "In_A", "from_junction": EXTERNAL_NODE, "to_junction": "J1", "is_known": True, "flow": 500},
            {"id": "R2", "name": "x1", "from_junction": "J1", "to_junction": "J2", "is_known": False, "flow": None},
            {"id": "R3", "name": "Out_B", "from_junction": "J2", "to_junction": EXTERNAL_NODE, "is_known": True, "flow": 400},
        ],
    },
]
