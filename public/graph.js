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
              "background-color": "#121212",
              "border-width": 2.5,
              "border-color": "#ffffff",
              "label": "data(label)",
              "color": "#ffffff",
              "font-family": "'Open Sans', system-ui, sans-serif",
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
              "background-color": "#181818",
              "border-width": 1.5,
              "border-style": "dashed",
              "border-color": "rgba(255, 255, 255, 0.45)",
              "label": "data(label)",
              "color": "rgba(255, 255, 255, 0.85)",
              "font-family": "'Open Sans', system-ui, sans-serif",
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
              "font-family": "'Open Sans', system-ui, sans-serif",
              "font-size": 11.5,
              "font-weight": 600,
              "text-background-color": "#121212",
              "text-background-opacity": 0.95,
              "text-background-padding": "4px",
              "text-border-color": "rgba(255, 255, 255, 0.25)",
              "text-border-width": 1,
              "text-border-opacity": 0.9,
              "text-rotation": "none",
              "color": "#ffffff",
              "line-color": "#93c5fd",
              "target-arrow-color": "#93c5fd",
            },
          },
          {
            selector: "edge.known",
            style: {
              "line-color": "#93c5fd",
              "target-arrow-color": "#93c5fd",
              "color": "#ffffff",
            },
          },
          {
            selector: "edge.unknown",
            style: {
              "line-color": "#fbbf24",
              "target-arrow-color": "#fbbf24",
              "line-style": "dashed",
              "color": "#ffffff",
            },
          },
          {
            selector: "edge.calculated",
            style: {
              "line-color": "#34d399",
              "target-arrow-color": "#34d399",
              "line-style": "solid",
              "color": "#ffffff",
            },
          },
          {
            selector: "edge.inconsistent",
            style: {
              "line-color": "#df2531",
              "target-arrow-color": "#df2531",
              "line-style": "dashed",
              "color": "#ffffff",
            },
          },
          {
            selector: "node:selected",
            style: {
              "border-width": 4,
              "border-color": "#df2531",
            },
          },
          {
            selector: "edge:selected",
            style: {
              "width": 4.5,
              "line-color": "#df2531",
              "target-arrow-color": "#df2531",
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
