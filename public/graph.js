/**
 * Interactive Cytoscape.js graph controller for the City Traffic Flow Solver.
 */
(function (global) {
  const EXTERNAL_NODE = "EXTERNAL";

  function formatGraphNumber(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return String(value ?? "");
    if (Math.abs(num) <= 1e-9) return "0";
    const rounded = Math.round(num * 1e6) / 1e6;
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
  }

  class TrafficGraphController {
    constructor(containerEl, emptyOverlayEl, onSelectElement) {
      this.containerEl = containerEl;
      this.emptyOverlayEl = emptyOverlayEl;
      this.onSelectElement = onSelectElement;
      this.cy = null;
      this.lastTopologyKey = "";
      this._initCytoscape();
    }

    _initCytoscape() {
      if (typeof global.cytoscape !== "function") {
        if (this.emptyOverlayEl) {
          this.emptyOverlayEl.textContent =
            "Cytoscape.js library could not be loaded. Check your network connection or refresh.";
          this.emptyOverlayEl.classList.remove("d-none");
        }
        return;
      }

      this.cy = global.cytoscape({
        container: this.containerEl,
        elements: [],
        wheelSensitivity: 0.25,
        minZoom: 0.35,
        maxZoom: 2.5,
        style: [
          {
            selector: 'node[kind="junction"]',
            style: {
              "shape": "ellipse",
              "width": 52,
              "height": 52,
              "background-color": "#0f294a",
              "border-width": 2.5,
              "border-color": "#2563eb",
              "label": "data(label)",
              "color": "#ffffff",
              "font-size": 14,
              "font-weight": 700,
              "text-valign": "center",
              "text-halign": "center",
              "text-wrap": "wrap",
              "text-max-width": 44,
            },
          },
          {
            selector: 'node[kind="external"]',
            style: {
              "shape": "round-rectangle",
              "width": 34,
              "height": 24,
              "background-color": "#eef2f7",
              "border-width": 1.5,
              "border-style": "dashed",
              "border-color": "#64748b",
              "label": "data(label)",
              "color": "#475569",
              "font-size": 10,
              "font-weight": 600,
              "text-valign": "center",
              "text-halign": "center",
            },
          },
          {
            selector: "edge",
            style: {
              "width": 2.8,
              "curve-style": "bezier",
              "control-point-step-size": 36,
              "target-arrow-shape": "triangle",
              "arrow-scale": 1.15,
              "label": "data(label)",
              "font-size": 11.5,
              "font-weight": 600,
              "text-background-color": "#ffffff",
              "text-background-opacity": 0.92,
              "text-background-padding": "3px",
              "text-border-color": "#cbd5e1",
              "text-border-width": 1,
              "text-border-opacity": 0.85,
              "text-rotation": "none",
              "color": "#0f294a",
              "line-color": "#2563eb",
              "target-arrow-color": "#2563eb",
            },
          },
          {
            selector: "edge.known",
            style: {
              "line-color": "#1d4ed8",
              "target-arrow-color": "#1d4ed8",
              "color": "#1e3a8a",
            },
          },
          {
            selector: "edge.unknown",
            style: {
              "line-color": "#d97706",
              "target-arrow-color": "#d97706",
              "line-style": "dashed",
              "color": "#b45309",
            },
          },
          {
            selector: "edge.calculated",
            style: {
              "line-color": "#15803d",
              "target-arrow-color": "#15803d",
              "line-style": "solid",
              "color": "#166534",
            },
          },
          {
            selector: "edge.inconsistent",
            style: {
              "line-color": "#dc2626",
              "target-arrow-color": "#dc2626",
              "line-style": "dashed",
              "color": "#991b1b",
            },
          },
          {
            selector: "node:selected",
            style: {
              "border-width": 4,
              "border-color": "#d97706",
            },
          },
          {
            selector: "edge:selected",
            style: {
              "width": 4.5,
              "line-color": "#0f294a",
              "target-arrow-color": "#0f294a",
            },
          },
        ],
      });

      this.cy.on("tap", "node", (evt) => {
        const node = evt.target;
        if (node.data("kind") === "junction") {
          this.onSelectElement?.({ type: "junction", id: node.id() });
        } else {
          this.onSelectElement?.({
            type: "external",
            roadId: node.data("roadId"),
          });
        }
      });

      this.cy.on("tap", "edge", (evt) => {
        const edge = evt.target;
        this.onSelectElement?.({ type: "road", id: edge.id() });
      });

      this.cy.on("tap", (evt) => {
        if (evt.target === this.cy) {
          this.onSelectElement?.(null);
        }
      });
    }

    _computeTopologyKey(junctions, roads) {
      const jPart = junctions.map((j) => j.id).sort().join(",");
      const rPart = roads
        .map((r) => `${r.id}:${r.from_junction}->${r.to_junction}`)
        .sort()
        .join(",");
      return `${jPart}|${rPart}`;
    }

    _resolveEdgePresentation(road, solveResult) {
      if (road.is_known) {
        const raw = road.flow;
        const valText = raw !== null && raw !== undefined && String(raw).trim() !== ""
          ? formatGraphNumber(raw)
          : "?";
        return {
          label: `${road.name}: ${valText}`,
          classes: "known",
        };
      }

      if (!solveResult || !solveResult.ok) {
        return {
          label: `${road.name}: ?`,
          classes: "unknown",
        };
      }

      if (solveResult.status === "unique" && solveResult.unique_solution) {
        const val = solveResult.unique_solution[road.name];
        return {
          label: `${road.name} = ${formatGraphNumber(val)}`,
          classes: "calculated",
        };
      }

      if (solveResult.status === "infinite" && solveResult.parametric_solution) {
        const freeNames = (solveResult.free_columns || []).map(
          (idx) => solveResult.variable_names[idx]
        );
        if (freeNames.includes(road.name)) {
          return {
            label: `${road.name} (free)`,
            classes: "unknown",
          };
        }
        const expr = solveResult.parametric_solution.find((p) => p.variable === road.name);
        return {
          label: expr ? expr.expression_text : `${road.name} (param)`,
          classes: "calculated",
        };
      }

      return {
        label: `${road.name} (no sol.)`,
        classes: "inconsistent",
      };
    }

    render(junctions, roads, solveResult = null, forceLayout = false) {
      if (!this.cy) return;

      const hasElements = junctions.length > 0 || roads.length > 0;
      if (this.emptyOverlayEl) {
        this.emptyOverlayEl.classList.toggle("d-none", hasElements);
      }

      if (!hasElements) {
        this.cy.elements().remove();
        this.lastTopologyKey = "";
        return;
      }

      const validJunctionIds = new Set(junctions.map((j) => j.id));
      const newTopologyKey = this._computeTopologyKey(junctions, roads);
      const topologyChanged = newTopologyKey !== this.lastTopologyKey;

      // Save existing positions if topology is unchanged
      const savedPositions = {};
      if (!topologyChanged && !forceLayout) {
        this.cy.nodes().forEach((n) => {
          savedPositions[n.id()] = { ...n.position() };
        });
      }

      const elements = [];

      for (const j of junctions) {
        const item = {
          group: "nodes",
          data: {
            id: j.id,
            label: j.name,
            kind: "junction",
          },
        };
        if (savedPositions[j.id]) {
          item.position = savedPositions[j.id];
        }
        elements.push(item);
      }

      for (const r of roads) {
        const fromValid = r.from_junction === EXTERNAL_NODE || validJunctionIds.has(r.from_junction);
        const toValid = r.to_junction === EXTERNAL_NODE || validJunctionIds.has(r.to_junction);
        if (!fromValid || !toValid) continue;

        let sourceId = r.from_junction;
        let targetId = r.to_junction;

        if (r.from_junction === EXTERNAL_NODE) {
          sourceId = `EXT_IN_${r.id}`;
          const extNode = {
            group: "nodes",
            data: { id: sourceId, label: "Ext", kind: "external", roadId: r.id },
          };
          if (savedPositions[sourceId]) extNode.position = savedPositions[sourceId];
          elements.push(extNode);
        }

        if (r.to_junction === EXTERNAL_NODE) {
          targetId = `EXT_OUT_${r.id}`;
          const extNode = {
            group: "nodes",
            data: { id: targetId, label: "Ext", kind: "external", roadId: r.id },
          };
          if (savedPositions[targetId]) extNode.position = savedPositions[targetId];
          elements.push(extNode);
        }

        const presentation = this._resolveEdgePresentation(r, solveResult);
        elements.push({
          group: "edges",
          data: {
            id: r.id,
            source: sourceId,
            target: targetId,
            label: presentation.label,
          },
          classes: presentation.classes,
        });
      }

      this.cy.elements().remove();
      this.cy.add(elements);

      if (topologyChanged || forceLayout) {
        this.lastTopologyKey = newTopologyKey;
        this.runAutoLayout();
      }
    }

    runAutoLayout() {
      if (!this.cy || this.cy.nodes().length === 0) return;
      const nodeCount = this.cy.nodes().length;

      const layoutOptions =
        nodeCount <= 2
          ? { name: "grid", rows: 1, fit: true, padding: 60, animate: false }
          : {
              name: "cose",
              animate: false,
              fit: true,
              padding: 42,
              nodeRepulsion: 7500,
              idealEdgeLength: 120,
              edgeElasticity: 80,
              gravity: 0.35,
              numIter: 400,
            };

      this.cy.layout(layoutOptions).run();
    }

    fit() {
      if (!this.cy || this.cy.elements().length === 0) return;
      this.cy.fit(undefined, 36);
    }
  }

  global.TrafficGraphController = TrafficGraphController;
})(window);
