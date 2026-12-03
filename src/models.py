"""Data models for the City Traffic Flow Solver."""

from dataclasses import dataclass
from typing import Optional


EXTERNAL_NODE = "EXTERNAL"


@dataclass(frozen=True)
class Junction:
    """Represents a traffic junction (node) in the city road network."""

    id: str
    name: str


@dataclass(frozen=True)
class Road:
    """Represents a directed road (edge) between junctions or external boundaries."""

    id: str
    name: str
    from_junction: str
    to_junction: str
    is_known: bool
    flow: Optional[float] = None
