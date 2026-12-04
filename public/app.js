const EXTERNAL_NODE = "EXTERNAL";

const state = {
  junctions: [],
  roads: [],
  nextJunctionNum: 1,
  nextRoadNum: 1,
  presets: [],
  lastSolveResult: null,
};

// DOM references
const statJunctions = document.getElementById("statJunctions");
const statRoads = document.getElementById("statRoads");
const statUnknowns = document.getElementById("statUnknowns");

const presetSelect = document.getElementById("presetSelect");
const loadPresetBtn = document.getElementById("loadPresetBtn");
const clearAllBtn = document.getElementById("clearAllBtn");

const cyContainer = document.getElementById("cyContainer");
const cyEmptyOverlay = document.getElementById("cyEmptyOverlay");
const fitGraphBtn = document.getElementById("fitGraphBtn");
const relayoutGraphBtn = document.getElementById("relayoutGraphBtn");
const selectionDetails = document.getElementById("selectionDetails");

const junctionForm = document.getElementById("junctionForm");
const junctionNameInput = document.getElementById("junctionNameInput");
const junctionFeedback = document.getElementById("junctionFeedback");
const junctionsTableBody = document.getElementById("junctionsTableBody");

const roadForm = document.getElementById("roadForm");
const roadNameInput = document.getElementById("roadNameInput");
const roadFromSelect = document.getElementById("roadFromSelect");
const roadToSelect = document.getElementById("roadToSelect");
const roadTypeSelect = document.getElementById("roadTypeSelect");
const roadFlowInput = document.getElementById("roadFlowInput");
const roadFeedback = document.getElementById("roadFeedback");
const roadsTableBody = document.getElementById("roadsTableBody");

const solveBtn = document.getElementById("solveBtn");
const solveSpinner = document.getElementById("solveSpinner");
const solveBtnText = document.getElementById("solveBtnText");
const errorBox = document.getElementById("errorBox");
const errorList = document.getElementById("errorList");

const classificationBannerWrap = document.getElementById("classificationBannerWrap");
const statusBanner = document.getElementById("statusBanner");
const warningsBox = document.getElementById("warningsBox");
const warningsList = document.getElementById("warningsList");

const equationsEmpty = document.getElementById("equationsEmpty");
const equationsContent = document.getElementById("equationsContent");
const conservationEqList = document.getElementById("conservationEqList");
const standardEqList = document.getElementById("standardEqList");
const augmentedMatrixContainer = document.getElementById("augmentedMatrixContainer");
const rrefMatrixContainer = document.getElementById("rrefMatrixContainer");

const resultsEmpty = document.getElementById("resultsEmpty");
const resultsContent = document.getElementById("resultsContent");
const solutionExplanation = document.getElementById("solutionExplanation");
const resultsTableBody = document.getElementById("resultsTableBody");

const verificationSummary = document.getElementById("verificationSummary");
const verificationEmpty = document.getElementById("verificationEmpty");
const verificationContent = document.getElementById("verificationContent");
const verificationTableBody = document.getElementById("verificationTableBody");

const graphController = new window.TrafficGraphController(
  cyContainer,
  cyEmptyOverlay,
  handleGraphSelection
);

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatNum(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value ?? "");
  if (Math.abs(num) <= 1e-9) return "0";
  const rounded = Math.round(num * 1e6) / 1e6;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function setFeedback(element, message, kind = "error") {
  element.textContent = message;
  element.className = "feedback-line";
  if (message) {
    element.classList.add(`feedback-${kind}`);
  }
}

function updateStats() {
  statJunctions.textContent = String(state.junctions.length);
  statRoads.textContent = String(state.roads.length);
  statUnknowns.textContent = String(state.roads.filter((r) => !r.is_known).length);
}

function junctionLabel(id) {
  if (id === EXTERNAL_NODE) return "External";
  const found = state.junctions.find((j) => j.id === id);
  return found ? found.name : id;
}

function buildNodeOptionsHtml(selectedValue) {
  const options = [
    `<option value="${EXTERNAL_NODE}" ${selectedValue === EXTERNAL_NODE ? "selected" : ""}>External (Outside)</option>`,
  ];
  for (const j of state.junctions) {
    const sel = selectedValue === j.id ? "selected" : "";
    options.push(`<option value="${escapeHtml(j.id)}" ${sel}>${escapeHtml(j.name)}</option>`);
  }
  return options.join("");
}

function renderDropdowns() {
  const prevFrom = roadFromSelect.value || EXTERNAL_NODE;
  const prevTo = roadToSelect.value || (state.junctions[0] ? state.junctions[0].id : EXTERNAL_NODE);
  roadFromSelect.innerHTML = buildNodeOptionsHtml(prevFrom);
  roadToSelect.innerHTML = buildNodeOptionsHtml(prevTo);
}

function handleGraphSelection(selection) {
  if (!selection) {
    selectionDetails.innerHTML =
      '<span class="text-muted">Click a junction or road on the graph to view its details.</span>';
    return;
  }

  if (selection.type === "junction") {
    const j = state.junctions.find((item) => item.id === selection.id);
    if (!j) return;
    const incoming = state.roads.filter((r) => r.to_junction === j.id).map((r) => r.name);
    const outgoing = state.roads.filter((r) => r.from_junction === j.id).map((r) => r.name);

    let extra = "";
    if (state.lastSolveResult && state.lastSolveResult.ok) {
      const idx = state.junctions.findIndex((item) => item.id === j.id);
      const eqText = idx >= 0 ? state.lastSolveResult.conservation_equations[idx] : "";
      if (eqText) {
        extra = ` &bull; <strong>Equation:</strong> <code>${escapeHtml(eqText)}</code>`;
      }
    }

    selectionDetails.innerHTML =
      `<strong>Junction ${escapeHtml(j.name)}</strong> (${escapeHtml(j.id)}) &bull; ` +
      `Incoming: ${incoming.length ? escapeHtml(incoming.join(", ")) : "None"} &bull; ` +
      `Outgoing: ${outgoing.length ? escapeHtml(outgoing.join(", ")) : "None"}${extra}`;
    return;
  }

  const roadId = selection.id || selection.roadId;
  const road = state.roads.find((r) => r.id === roadId);
  if (!road) return;

  const fromLabel = junctionLabel(road.from_junction);
  const toLabel = junctionLabel(road.to_junction);
  let statusText = road.is_known ? `Known (${formatNum(road.flow)})` : "Unknown (Unsolved)";

  if (!road.is_known && state.lastSolveResult && state.lastSolveResult.ok) {
    const res = state.lastSolveResult;
    if (res.status === "unique" && res.unique_solution) {
      statusText = `Calculated = ${formatNum(res.unique_solution[road.name])}`;
    } else if (res.status === "infinite" && res.parametric_solution) {
      const freeNames = (res.free_columns || []).map((i) => res.variable_names[i]);
      if (freeNames.includes(road.name)) {
        statusText = "Free variable (not uniquely determined)";
      } else {
        const expr = res.parametric_solution.find((p) => p.variable === road.name);
        statusText = expr ? `Parametric (${expr.expression_text})` : "Parametric";
      }
    } else if (res.status === "inconsistent") {
      statusText = "Inconsistent system (no solution)";
    }
  }

  selectionDetails.innerHTML =
    `<strong>Road ${escapeHtml(road.name)}</strong> (${escapeHtml(road.id)}) &bull; ` +
    `Route: ${escapeHtml(fromLabel)} &rarr; ${escapeHtml(toLabel)} &bull; ` +
    `Flow: <strong>${escapeHtml(statusText)}</strong>`;
}

function syncGraph(forceLayout = false) {
  graphController.render(state.junctions, state.roads, state.lastSolveResult, forceLayout);
}

function clearSolveOutputs() {
  state.lastSolveResult = null;
  errorBox.classList.add("d-none");
  classificationBannerWrap.classList.add("d-none");
  warningsBox.classList.add("d-none");

  equationsEmpty.classList.remove("d-none");
  equationsContent.classList.add("d-none");

  resultsEmpty.classList.remove("d-none");
  resultsContent.classList.add("d-none");

  verificationSummary.innerHTML = "";
  verificationEmpty.classList.remove("d-none");
  verificationContent.classList.add("d-none");
}

function renderJunctions() {
  updateStats();
  if (state.junctions.length === 0) {
    junctionsTableBody.innerHTML =
      '<tr><td colspan="3" class="text-center text-muted py-2">No junctions yet.</td></tr>';
    renderDropdowns();
    return;
  }

  junctionsTableBody.innerHTML = state.junctions
    .map(
      (j) => `
      <tr data-junction-id="${escapeHtml(j.id)}">
        <td class="text-muted fw-semibold">${escapeHtml(j.id)}</td>
        <td>
          <input type="text" class="form-control form-control-sm junction-name-edit" value="${escapeHtml(j.name)}" aria-label="Edit junction ${escapeHtml(j.id)}" />
        </td>
        <td>
          <div class="d-flex gap-1">
            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2 save-junction-btn">Rename</button>
            <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2 delete-junction-btn">Remove</button>
          </div>
        </td>
      </tr>`
    )
    .join("");

  renderDropdowns();
}

function renderRoads() {
  updateStats();
  if (state.roads.length === 0) {
    roadsTableBody.innerHTML =
      '<tr><td colspan="5" class="text-center text-muted py-2">No roads yet.</td></tr>';
    return;
  }

  roadsTableBody.innerHTML = state.roads
    .map((r) => {
      const flowDisabled = r.is_known ? "" : "disabled";
      const flowVal = r.is_known && r.flow !== null && r.flow !== undefined ? escapeHtml(r.flow) : "";
      const routeText = `${junctionLabel(r.from_junction)} → ${junctionLabel(r.to_junction)}`;
      return `
      <tr data-road-id="${escapeHtml(r.id)}">
        <td class="fw-semibold">${escapeHtml(r.name)}</td>
        <td class="small text-muted text-nowrap">${escapeHtml(routeText)}</td>
        <td>
          <select class="app-select road-type-edit" aria-label="Flow type for ${escapeHtml(r.name)}">
            <option value="unknown" ${!r.is_known ? "selected" : ""}>Unknown</option>
            <option value="known" ${r.is_known ? "selected" : ""}>Known</option>
          </select>
        </td>
        <td>
          <input type="text" class="form-control form-control-sm road-flow-edit" value="${flowVal}" placeholder="N/A" ${flowDisabled} aria-label="Traffic count for ${escapeHtml(r.name)}" />
        </td>
        <td>
          <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2 delete-road-btn">Remove</button>
        </td>
      </tr>`;
    })
    .join("");
}

function showErrors(errors) {
  errorList.innerHTML = errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("");
  errorBox.classList.remove("d-none");
}

function setLoading(isLoading) {
  solveBtn.disabled = isLoading;
  if (isLoading) {
    solveSpinner.classList.remove("d-none");
    solveBtnText.textContent = "Solving...";
  } else {
    solveSpinner.classList.add("d-none");
    solveBtnText.textContent = "Solve Traffic Flow";
  }
}

function renderEquationsList(container, equations) {
  container.innerHTML = equations
    .map((eqStr) => {
      const colonIdx = eqStr.indexOf(":");
      if (colonIdx === -1) {
        return `<div class="equation-item">${escapeHtml(eqStr)}</div>`;
      }
      const junctionPart = eqStr.slice(0, colonIdx).trim();
      const mathPart = eqStr.slice(colonIdx + 1).trim();
      return `
        <div class="equation-item">
          <span class="equation-junction-badge">Junction ${escapeHtml(junctionPart)}</span>
          <span>${escapeHtml(mathPart)}</span>
        </div>`;
    })
    .join("");
}

function renderMatrixTable(container, matrix, variableNames, rowLabels) {
  if (!matrix || matrix.length === 0) {
    container.innerHTML = "<p class='small text-muted mb-0'>Empty matrix</p>";
    return;
  }

  const headers = [
    "<th>Row</th>",
    ...variableNames.map((v) => `<th>${escapeHtml(v)}</th>`),
    '<th class="rhs-col">RHS</th>',
  ].join("");

  const rowsHtml = matrix
    .map((row, idx) => {
      const label = rowLabels && rowLabels[idx] ? escapeHtml(rowLabels[idx]) : `R${idx + 1}`;
      const cells = row
        .map((val, colIdx) => {
          const cls = colIdx === row.length - 1 ? ' class="rhs-col"' : "";
          return `<td${cls}>${escapeHtml(formatNum(val))}</td>`;
        })
        .join("");
      return `<tr><th>${label}</th>${cells}</tr>`;
    })
    .join("");

  container.innerHTML = `<table class="matrix-table"><thead><tr>${headers}</tr></thead><tbody>${rowsHtml}</tbody></table>`;
}

function computeJunctionTotals(assignment) {
  return state.junctions.map((junction) => {
    let totalIn = 0;
    let totalOut = 0;

    for (const road of state.roads) {
      const flowVal = road.is_known ? Number(road.flow) : Number(assignment[road.name]);
      if (!Number.isFinite(flowVal)) continue;
      if (road.to_junction === junction.id) {
        totalIn += flowVal;
      }
      if (road.from_junction === junction.id) {
        totalOut += flowVal;
      }
    }

    return {
      junctionName: junction.name,
      totalIn,
      totalOut,
      difference: totalIn - totalOut,
    };
  });
}

function renderResultsTable(data) {
  const freeNames = (data.free_columns || []).map((idx) => data.variable_names[idx]);

  resultsTableBody.innerHTML = state.roads
    .map((road) => {
      const roadLabel = `${road.id} (${road.name})`;
      const fromLabel = junctionLabel(road.from_junction);
      const toLabel = junctionLabel(road.to_junction);
      let flowCell = "";
      let typeBadge = "";

      if (road.is_known) {
        flowCell = escapeHtml(formatNum(road.flow));
        typeBadge = '<span class="flow-badge flow-badge-known">Known</span>';
      } else if (data.status === "unique" && data.unique_solution) {
        flowCell = escapeHtml(formatNum(data.unique_solution[road.name]));
        typeBadge = '<span class="flow-badge flow-badge-calculated">Calculated</span>';
      } else if (data.status === "infinite" && data.parametric_solution) {
        if (freeNames.includes(road.name)) {
          flowCell = "Any value (e.g. 0)";
          typeBadge = '<span class="flow-badge flow-badge-free">Free variable</span>';
        } else {
          const expr = data.parametric_solution.find((p) => p.variable === road.name);
          const sampleVal = data.sample_solution ? formatNum(data.sample_solution[road.name]) : "";
          flowCell = expr
            ? `${escapeHtml(expr.expression_text)} <span class="text-muted small">(Sample: ${escapeHtml(sampleVal)})</span>`
            : escapeHtml(sampleVal);
          typeBadge = '<span class="flow-badge flow-badge-calculated">Calculated</span>';
        }
      } else {
        flowCell = '<span class="text-white fw-semibold">No valid solution</span>';
        typeBadge = '<span class="flow-badge flow-badge-error">Inconsistent</span>';
      }

      return `
        <tr>
          <td class="fw-semibold">${escapeHtml(roadLabel)}</td>
          <td>${escapeHtml(fromLabel)}</td>
          <td>${escapeHtml(toLabel)}</td>
          <td>${flowCell}</td>
          <td>${typeBadge}</td>
        </tr>`;
    })
    .join("");
}

function renderSolveOutputs(data) {
  state.lastSolveResult = data;
  errorBox.classList.add("d-none");
  classificationBannerWrap.classList.remove("d-none");

  if (data.status === "unique") {
    statusBanner.className = "alert alert-success mb-2";
    statusBanner.innerHTML =
      `<strong>Unique Solution:</strong> Every unknown road flow has one exact solution (rank = ${data.rank_a} = ${data.variable_names.length} unknowns).`;
    solutionExplanation.textContent =
      "All conservation equations are consistent and determine one unique flow value for every unknown road.";
  } else if (data.status === "infinite") {
    const freeNames = (data.free_columns || []).map((idx) => data.variable_names[idx]);
    statusBanner.className = "alert alert-infinite mb-2";
    statusBanner.innerHTML =
      `<strong>Infinitely Many Solutions:</strong> Free variable(s): <strong>${escapeHtml(freeNames.join(", "))}</strong> (rank = ${data.rank_a} &lt; ${data.variable_names.length} unknowns).`;
    solutionExplanation.textContent =
      `The free variable(s) (${freeNames.join(", ")}) are not uniquely determined by conservation alone; choosing a value for them fixes the remaining calculated flows.`;
  } else {
    statusBanner.className = "alert alert-danger mb-2";
    statusBanner.innerHTML =
      `<strong>Inconsistent System (No Solution):</strong> rank(A) = ${data.rank_a} &lt; rank([A|b]) = ${data.rank_augmented}.`;
    solutionExplanation.textContent =
      "No valid traffic assignment exists because the known inflows and outflows contradict each other (RREF contains a row of 0 = non-zero).";
  }

  if (data.warnings && data.warnings.length > 0) {
    warningsList.innerHTML = data.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("");
    warningsBox.classList.remove("d-none");
  } else {
    warningsBox.classList.add("d-none");
  }

  // E. Generated Equations & Matrices
  equationsEmpty.classList.add("d-none");
  equationsContent.classList.remove("d-none");
  renderEquationsList(conservationEqList, data.conservation_equations);
  renderEquationsList(standardEqList, data.standard_equations);
  renderMatrixTable(augmentedMatrixContainer, data.augmented_matrix, data.variable_names, data.junction_names);
  renderMatrixTable(
    rrefMatrixContainer,
    data.rref_matrix,
    data.variable_names,
    data.rref_matrix.map((_, idx) => `R${idx + 1}`)
  );

  // G. Results Table
  resultsEmpty.classList.add("d-none");
  resultsContent.classList.remove("d-none");
  renderResultsTable(data);

  // H. Verification Table
  verificationEmpty.classList.add("d-none");
  verificationContent.classList.remove("d-none");

  if (data.status === "inconsistent") {
    verificationSummary.innerHTML =
      '<span class="flow-badge flow-badge-error">Not Verified (Inconsistent System)</span>';
    verificationTableBody.innerHTML =
      '<tr><td colspan="5" class="text-center text-white py-2">Conservation cannot be satisfied simultaneously at all junctions because the linear system has no solution.</td></tr>';
  } else {
    const assignment = data.status === "unique" ? data.unique_solution : data.sample_solution;
    const totals = computeJunctionTotals(assignment);
    const backendVerified = Boolean(data.verification && data.verification.is_verified);
    let allRowsVerified = backendVerified;

    const rowsHtml = totals
      .map((item, idx) => {
        const residual = data.verification.residuals[idx];
        const rowOk = backendVerified && Math.abs(item.difference) <= 1e-9 && Math.abs(residual) <= 1e-9;
        if (!rowOk) allRowsVerified = false;
        const badge = rowOk
          ? '<span class="flow-badge flow-badge-calculated">Verified</span>'
          : '<span class="flow-badge flow-badge-error">Mismatch</span>';

        return `
          <tr>
            <td class="fw-semibold">${escapeHtml(item.junctionName)}</td>
            <td>${escapeHtml(formatNum(item.totalIn))}</td>
            <td>${escapeHtml(formatNum(item.totalOut))}</td>
            <td>${escapeHtml(formatNum(item.difference))}</td>
            <td>${badge}</td>
          </tr>`;
      })
      .join("");

    verificationSummary.innerHTML = allRowsVerified
      ? '<span class="flow-badge flow-badge-calculated">All Junctions Verified</span>'
      : '<span class="flow-badge flow-badge-error">Verification Mismatch</span>';
    verificationTableBody.innerHTML = rowsHtml;
  }

  // Synchronize interactive graph with solved values
  syncGraph(false);
}

// Junction Events
junctionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = junctionNameInput.value.trim();
  if (!name) {
    setFeedback(junctionFeedback, "Junction name cannot be empty.", "error");
    return;
  }
  if (name.toUpperCase() === EXTERNAL_NODE) {
    setFeedback(junctionFeedback, "'EXTERNAL' is reserved for boundary roads.", "error");
    return;
  }
  if (state.junctions.some((j) => j.name.toLowerCase() === name.toLowerCase())) {
    setFeedback(junctionFeedback, `Junction '${name}' already exists.`, "error");
    return;
  }

  const id = `J${state.nextJunctionNum++}`;
  state.junctions.push({ id, name });
  junctionNameInput.value = "";
  setFeedback(junctionFeedback, `Added junction '${name}'.`, "success");
  clearSolveOutputs();
  renderJunctions();
  renderRoads();
  syncGraph();
});

function commitJunctionRename(row, jId) {
  const newName = row.querySelector(".junction-name-edit").value.trim();
  if (!newName) {
    setFeedback(junctionFeedback, "Junction name cannot be empty.", "error");
    return;
  }
  if (newName.toUpperCase() === EXTERNAL_NODE) {
    setFeedback(junctionFeedback, "'EXTERNAL' is reserved for boundary roads.", "error");
    return;
  }
  if (state.junctions.some((j) => j.id !== jId && j.name.toLowerCase() === newName.toLowerCase())) {
    setFeedback(junctionFeedback, `Duplicate junction name '${newName}'.`, "error");
    return;
  }

  const target = state.junctions.find((j) => j.id === jId);
  if (target) target.name = newName;
  setFeedback(junctionFeedback, `Renamed junction to '${newName}'.`, "success");
  clearSolveOutputs();
  renderJunctions();
  renderRoads();
  syncGraph();
}

junctionsTableBody.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.classList.contains("junction-name-edit")) {
    event.preventDefault();
    const row = event.target.closest("tr[data-junction-id]");
    if (row) commitJunctionRename(row, row.dataset.junctionId);
  }
});

junctionsTableBody.addEventListener("click", (event) => {
  const row = event.target.closest("tr[data-junction-id]");
  if (!row) return;
  const jId = row.dataset.junctionId;

  if (event.target.classList.contains("save-junction-btn")) {
    commitJunctionRename(row, jId);
  } else if (event.target.classList.contains("delete-junction-btn")) {
    const target = state.junctions.find((j) => j.id === jId);
    const label = target ? target.name : jId;
    state.junctions = state.junctions.filter((j) => j.id !== jId);
    const removedRoads = state.roads.filter(
      (r) => r.from_junction === jId || r.to_junction === jId
    ).length;
    state.roads = state.roads.filter(
      (r) => r.from_junction !== jId && r.to_junction !== jId
    );
    const msg = removedRoads > 0
      ? `Removed junction '${label}' and ${removedRoads} connected road(s).`
      : `Removed junction '${label}'.`;
    setFeedback(junctionFeedback, msg, "info");
    clearSolveOutputs();
    renderJunctions();
    renderRoads();
    syncGraph();
    handleGraphSelection(null);
  }
});

// Road Events
roadTypeSelect.addEventListener("change", () => {
  const isKnown = roadTypeSelect.value === "known";
  roadFlowInput.disabled = !isKnown;
  if (!isKnown) roadFlowInput.value = "";
});

roadForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const name = roadNameInput.value.trim();
  const from_junction = roadFromSelect.value;
  const to_junction = roadToSelect.value;
  const is_known = roadTypeSelect.value === "known";
  const rawFlow = roadFlowInput.value.trim();

  if (!name) {
    setFeedback(roadFeedback, "Road name cannot be empty.", "error");
    return;
  }
  if (state.roads.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
    setFeedback(roadFeedback, `Road '${name}' already exists.`, "error");
    return;
  }
  if (from_junction === EXTERNAL_NODE && to_junction === EXTERNAL_NODE) {
    setFeedback(roadFeedback, "A road cannot connect External to External.", "error");
    return;
  }
  if (from_junction === to_junction) {
    setFeedback(roadFeedback, `Source and destination cannot be the same junction (${junctionLabel(from_junction)}).`, "error");
    return;
  }

  let flow = null;
  if (is_known) {
    if (rawFlow === "") {
      setFeedback(roadFeedback, "Enter a traffic count for a Known road.", "error");
      return;
    }
    const parsed = Number(rawFlow);
    if (!Number.isFinite(parsed)) {
      setFeedback(roadFeedback, `Invalid number '${rawFlow}'.`, "error");
      return;
    }
    if (parsed < 0) {
      setFeedback(roadFeedback, "Traffic count cannot be negative.", "error");
      return;
    }
    flow = parsed;
  }

  const id = `R${state.nextRoadNum++}`;
  state.roads.push({ id, name, from_junction, to_junction, is_known, flow });
  roadNameInput.value = "";
  roadFlowInput.value = "";
  setFeedback(roadFeedback, `Added road '${name}'.`, "success");
  clearSolveOutputs();
  renderRoads();
  syncGraph();
});

roadsTableBody.addEventListener("input", (event) => {
  const row = event.target.closest("tr[data-road-id]");
  if (!row) return;
  const road = state.roads.find((r) => r.id === row.dataset.roadId);
  if (!road) return;

  if (event.target.classList.contains("road-flow-edit")) {
    road.flow = event.target.value;
    clearSolveOutputs();
    syncGraph();
  }
});

roadsTableBody.addEventListener("change", (event) => {
  const row = event.target.closest("tr[data-road-id]");
  if (!row) return;
  const road = state.roads.find((r) => r.id === row.dataset.roadId);
  if (!road) return;

  if (event.target.classList.contains("road-type-edit")) {
    road.is_known = event.target.value === "known";
    if (!road.is_known) road.flow = null;
    clearSolveOutputs();
    renderRoads();
    syncGraph();
  }
});

roadsTableBody.addEventListener("click", (event) => {
  if (!event.target.classList.contains("delete-road-btn")) return;
  const row = event.target.closest("tr[data-road-id]");
  if (!row) return;
  const rId = row.dataset.roadId;
  const target = state.roads.find((r) => r.id === rId);
  state.roads = state.roads.filter((r) => r.id !== rId);
  setFeedback(roadFeedback, `Removed road '${target ? target.name : rId}'.`, "info");
  clearSolveOutputs();
  renderRoads();
  syncGraph();
  handleGraphSelection(null);
});

// Graph Controls
fitGraphBtn.addEventListener("click", () => graphController.fit());
relayoutGraphBtn.addEventListener("click", () => graphController.runAutoLayout());

// Solve Traffic Flow
solveBtn.addEventListener("click", async () => {
  if (state.junctions.length === 0 || state.roads.length === 0) {
    const errs = [];
    if (state.junctions.length === 0) errs.push("Please add at least one junction before solving.");
    if (state.roads.length === 0) errs.push("Please add at least one road before solving.");
    showErrors(errs);
    return;
  }

  setLoading(true);
  try {
    const response = await fetch("/api/solve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        junctions: state.junctions,
        roads: state.roads,
      }),
    });
    const data = await response.json();
    if (!data.ok) {
      clearSolveOutputs();
      showErrors(data.errors || ["Failed to solve network."]);
      return;
    }
    renderSolveOutputs(data);
  } catch (err) {
    showErrors([`Server request failed: ${err.message}`]);
  } finally {
    setLoading(false);
  }
});

// Presets & Reset
async function loadPresets() {
  try {
    const response = await fetch("/api/presets");
    const data = await response.json();
    state.presets = data.presets || [];
    for (const preset of state.presets) {
      const opt = document.createElement("option");
      opt.value = preset.id;
      opt.textContent = preset.title;
      presetSelect.appendChild(opt);
    }
  } catch (err) {
    console.error("Failed to load presets", err);
  }
}

loadPresetBtn.addEventListener("click", () => {
  const chosenId = presetSelect.value;
  if (!chosenId) {
    setFeedback(junctionFeedback, "Select a sample scenario first.", "info");
    return;
  }
  const preset = state.presets.find((p) => p.id === chosenId);
  if (!preset) return;

  state.junctions = preset.junctions.map((j) => ({ ...j }));
  state.roads = preset.roads.map((r) => ({ ...r }));
  state.nextJunctionNum = state.junctions.length + 1;
  state.nextRoadNum = state.roads.length + 1;

  setFeedback(junctionFeedback, `Loaded: ${preset.title}`, "success");
  setFeedback(roadFeedback, "");
  clearSolveOutputs();
  renderJunctions();
  renderRoads();
  syncGraph(true);
  handleGraphSelection(null);
});

clearAllBtn.addEventListener("click", () => {
  state.junctions = [];
  state.roads = [];
  state.nextJunctionNum = 1;
  state.nextRoadNum = 1;
  presetSelect.value = "";
  setFeedback(junctionFeedback, "Network reset.", "info");
  setFeedback(roadFeedback, "");
  clearSolveOutputs();
  renderJunctions();
  renderRoads();
  syncGraph(true);
  handleGraphSelection(null);
});

renderJunctions();
renderRoads();
syncGraph(true);
loadPresets();
