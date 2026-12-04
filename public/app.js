const EXTERNAL_NODE = "EXTERNAL";

const FRIENDLY_PRESET_LABELS = {
  unique_city_grid: "1. City Grid (Complete Data)",
  infinite_loop: "2. One-Way Loop (Needs More Data)",
  inconsistent_counts: "3. Conflicting Counts Example",
};

const state = {
  intersections: [],
  roads: [],
  nextIntersectionNum: 1,
  nextRoadNum: 1,
  presets: [],
  lastSolveResult: null,
};

// DOM references
const statIntersections = document.getElementById("statIntersections");
const statRoads = document.getElementById("statRoads");
const statUnknowns = document.getElementById("statUnknowns");

const loadDemoBtn = document.getElementById("loadDemoBtn");
const resetUnknownBtn = document.getElementById("resetUnknownBtn");
const presetSelect = document.getElementById("presetSelect");
const loadPresetBtn = document.getElementById("loadPresetBtn");
const clearAllBtn = document.getElementById("clearAllBtn");

const cyContainer = document.getElementById("cyContainer");
const cyEmptyOverlay = document.getElementById("cyEmptyOverlay");
const fitGraphBtn = document.getElementById("fitGraphBtn");
const relayoutGraphBtn = document.getElementById("relayoutGraphBtn");
const selectionDetails = document.getElementById("selectionDetails");

const intersectionForm = document.getElementById("intersectionForm");
const intersectionNameInput = document.getElementById("intersectionNameInput");
const intersectionFeedback = document.getElementById("intersectionFeedback");
const intersectionsTableBody = document.getElementById("intersectionsTableBody");

const roadForm = document.getElementById("roadForm");
const roadNameInput = document.getElementById("roadNameInput");
const roadFromSelect = document.getElementById("roadFromSelect");
const roadToSelect = document.getElementById("roadToSelect");
const roadTypeSelect = document.getElementById("roadTypeSelect");
const roadFlowInput = document.getElementById("roadFlowInput");
const roadFeedback = document.getElementById("roadFeedback");
const roadsTableBody = document.getElementById("roadsTableBody");

const calculateBtn = document.getElementById("calculateBtn");
const calculateSpinner = document.getElementById("calculateSpinner");
const calculateBtnText = document.getElementById("calculateBtnText");
const errorBox = document.getElementById("errorBox");
const errorList = document.getElementById("errorList");

const statusWrap = document.getElementById("statusWrap");
const statusBanner = document.getElementById("statusBanner");
const warningsBox = document.getElementById("warningsBox");
const warningsList = document.getElementById("warningsList");

const resultsEmpty = document.getElementById("resultsEmpty");
const resultsContent = document.getElementById("resultsContent");
const resultsExplanation = document.getElementById("resultsExplanation");
const resultsTableBody = document.getElementById("resultsTableBody");

const balanceSummary = document.getElementById("balanceSummary");
const balanceEmpty = document.getElementById("balanceEmpty");
const balanceContent = document.getElementById("balanceContent");
const balanceTableBody = document.getElementById("balanceTableBody");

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

function formatCount(value) {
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

function humanizeErrorMessage(msg) {
  let text = String(msg);
  if (text.includes("zero unknown traffic variables")) {
    return "All roads already have known traffic counts. Mark at least one road as Unknown so we can estimate its traffic.";
  }
  text = text
    .replaceAll("Junctions", "Intersections")
    .replaceAll("junctions", "intersections")
    .replaceAll("Junction", "Intersection")
    .replaceAll("junction", "intersection")
    .replaceAll("External", "Outside City")
    .replaceAll("Unknown", "Unknown");
  return text;
}

function updateStats() {
  statIntersections.textContent = String(state.intersections.length);
  statRoads.textContent = String(state.roads.length);
  statUnknowns.textContent = String(state.roads.filter((r) => !r.is_known).length);
}

function intersectionLabel(id) {
  if (id === EXTERNAL_NODE) return "Outside City";
  const found = state.intersections.find((j) => j.id === id);
  return found ? found.name : id;
}

function buildNodeOptionsHtml(selectedValue) {
  const options = [
    `<option value="${EXTERNAL_NODE}" ${selectedValue === EXTERNAL_NODE ? "selected" : ""}>Outside City</option>`,
  ];
  for (const j of state.intersections) {
    const sel = selectedValue === j.id ? "selected" : "";
    options.push(`<option value="${escapeHtml(j.id)}" ${sel}>${escapeHtml(j.name)}</option>`);
  }
  return options.join("");
}

function renderDropdowns() {
  const prevFrom = roadFromSelect.value || EXTERNAL_NODE;
  const prevTo = roadToSelect.value || (state.intersections[0] ? state.intersections[0].id : EXTERNAL_NODE);
  roadFromSelect.innerHTML = buildNodeOptionsHtml(prevFrom);
  roadToSelect.innerHTML = buildNodeOptionsHtml(prevTo);
}

function resolveRoadOutcome(road, solveResult) {
  if (road.is_known) {
    return {
      kind: "known",
      value: Number(road.flow),
      display: `${formatCount(road.flow)} vehicles/hour`,
      sourceText: "User Provided",
      badgeClass: "badge-known",
    };
  }

  if (!solveResult || !solveResult.ok) {
    return {
      kind: "unknown",
      value: null,
      display: "Unknown",
      sourceText: "Not Calculated Yet",
      badgeClass: "badge-unknown",
    };
  }

  if (solveResult.status === "unique" && solveResult.unique_solution) {
    const val = Number(solveResult.unique_solution[road.name]);
    return {
      kind: "calculated",
      value: val,
      display: `${formatCount(val)} vehicles/hour`,
      sourceText: "Calculated",
      badgeClass: "badge-calculated",
    };
  }

  if (solveResult.status === "infinite" && solveResult.parametric_solution) {
    const paramInfo = solveResult.parametric_solution.find((p) => p.variable === road.name);
    const freeNames = (solveResult.free_columns || []).map(
      (idx) => solveResult.variable_names[idx]
    );
    const isUniquelyFixed =
      paramInfo &&
      !freeNames.includes(road.name) &&
      Object.keys(paramInfo.free_coefficients || {}).length === 0;

    if (isUniquelyFixed) {
      const val = Number(paramInfo.constant);
      return {
        kind: "calculated",
        value: val,
        display: `${formatCount(val)} vehicles/hour`,
        sourceText: "Calculated",
        badgeClass: "badge-calculated",
      };
    }

    return {
      kind: "undetermined",
      value: null,
      display: "Cannot be uniquely determined",
      sourceText: "Needs More Info",
      badgeClass: "badge-unknown",
    };
  }

  return {
    kind: "conflict",
    value: null,
    display: "Conflicting traffic counts",
    sourceText: "Conflict",
    badgeClass: "badge-conflict",
  };
}

function handleGraphSelection(selection) {
  if (!selection) {
    selectionDetails.innerHTML =
      '<span class="text-muted">Click an intersection or road on the map to view its traffic details.</span>';
    return;
  }

  if (selection.type === "intersection") {
    const item = state.intersections.find((j) => j.id === selection.id);
    if (!item) return;
    const entering = state.roads.filter((r) => r.to_junction === item.id).map((r) => r.name);
    const leaving = state.roads.filter((r) => r.from_junction === item.id).map((r) => r.name);

    selectionDetails.innerHTML =
      `<strong>Intersection ${escapeHtml(item.name)}</strong> &bull; ` +
      `Roads entering: ${entering.length ? escapeHtml(entering.join(", ")) : "None"} &bull; ` +
      `Roads leaving: ${leaving.length ? escapeHtml(leaving.join(", ")) : "None"}`;
    return;
  }

  const roadId = selection.id || selection.roadId;
  const road = state.roads.find((r) => r.id === roadId);
  if (!road) return;

  const outcome = resolveRoadOutcome(road, state.lastSolveResult);
  selectionDetails.innerHTML =
    `<strong>Road ${escapeHtml(road.name)}</strong> &bull; ` +
    `${escapeHtml(intersectionLabel(road.from_junction))} &rarr; ${escapeHtml(intersectionLabel(road.to_junction))} &bull; ` +
    `Traffic: <strong>${escapeHtml(outcome.display)}</strong> (${escapeHtml(outcome.sourceText)})`;
}

function syncGraph(forceLayout = false) {
  graphController.render(state.intersections, state.roads, state.lastSolveResult, forceLayout);
}

function clearCalculatedOutputs() {
  state.lastSolveResult = null;
  errorBox.classList.add("d-none");
  statusWrap.classList.add("d-none");
  warningsBox.classList.add("d-none");

  resultsEmpty.classList.remove("d-none");
  resultsContent.classList.add("d-none");

  balanceSummary.innerHTML = "";
  balanceEmpty.classList.remove("d-none");
  balanceContent.classList.add("d-none");
}

function renderIntersections() {
  updateStats();
  if (state.intersections.length === 0) {
    intersectionsTableBody.innerHTML =
      '<tr><td colspan="3" class="text-center text-muted py-2">No intersections added yet.</td></tr>';
    renderDropdowns();
    return;
  }

  intersectionsTableBody.innerHTML = state.intersections
    .map(
      (j) => `
      <tr data-intersection-id="${escapeHtml(j.id)}">
        <td class="text-muted fw-semibold">${escapeHtml(j.id)}</td>
        <td>
          <input type="text" class="form-control form-control-sm intersection-name-edit" value="${escapeHtml(j.name)}" aria-label="Edit intersection ${escapeHtml(j.id)}" />
        </td>
        <td>
          <div class="d-flex gap-1">
            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2 save-intersection-btn">Rename</button>
            <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2 delete-intersection-btn">Remove</button>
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
      '<tr><td colspan="5" class="text-center text-muted py-2">No roads added yet.</td></tr>';
    return;
  }

  roadsTableBody.innerHTML = state.roads
    .map((r) => {
      const flowDisabled = r.is_known ? "" : "disabled";
      const flowVal = r.is_known && r.flow !== null && r.flow !== undefined ? escapeHtml(r.flow) : "";
      const routeText = `${intersectionLabel(r.from_junction)} → ${intersectionLabel(r.to_junction)}`;
      return `
      <tr data-road-id="${escapeHtml(r.id)}">
        <td class="fw-semibold">${escapeHtml(r.name)}</td>
        <td class="small text-muted text-nowrap">${escapeHtml(routeText)}</td>
        <td>
          <select class="app-select road-type-edit" aria-label="Traffic status for ${escapeHtml(r.name)}">
            <option value="unknown" ${!r.is_known ? "selected" : ""}>Unknown</option>
            <option value="known" ${r.is_known ? "selected" : ""}>Known</option>
          </select>
        </td>
        <td>
          <input type="text" class="form-control form-control-sm road-flow-edit" value="${flowVal}" placeholder="Unknown" ${flowDisabled} aria-label="Vehicles per hour for ${escapeHtml(r.name)}" />
        </td>
        <td>
          <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2 delete-road-btn">Remove</button>
        </td>
      </tr>`;
    })
    .join("");
}

function showErrors(errors) {
  errorList.innerHTML = errors
    .map((e) => `<li>${escapeHtml(humanizeErrorMessage(e))}</li>`)
    .join("");
  errorBox.classList.remove("d-none");
}

function setLoading(isLoading) {
  calculateBtn.disabled = isLoading;
  if (isLoading) {
    calculateSpinner.classList.remove("d-none");
    calculateBtnText.textContent = "Calculating...";
  } else {
    calculateSpinner.classList.add("d-none");
    calculateBtnText.textContent = "Calculate Traffic Flow";
  }
}

function renderResultsSection(data) {
  resultsEmpty.classList.add("d-none");
  resultsContent.classList.remove("d-none");

  const undeterminedRoads = [];
  const rowsHtml = state.roads
    .map((road) => {
      const outcome = resolveRoadOutcome(road, data);
      if (outcome.kind === "undetermined") {
        undeterminedRoads.push(road.name);
      }
      const routeText = `${intersectionLabel(road.from_junction)} → ${intersectionLabel(road.to_junction)}`;
      return `
        <tr>
          <td class="fw-semibold">${escapeHtml(road.name)}</td>
          <td class="small text-muted">${escapeHtml(routeText)}</td>
          <td class="fw-semibold">${escapeHtml(outcome.display)}</td>
          <td><span class="flow-badge ${outcome.badgeClass}">${escapeHtml(outcome.sourceText)}</span></td>
        </tr>`;
    })
    .join("");

  resultsTableBody.innerHTML = rowsHtml;

  if (data.status === "unique") {
    statusBanner.className = "alert alert-success mb-2";
    statusBanner.innerHTML =
      "<strong>Traffic flow calculated successfully!</strong> Every unknown road now has a traffic estimate in vehicles per hour.";
    resultsExplanation.textContent =
      "Green rows show newly calculated traffic counts; blue rows show the traffic counts you entered.";
  } else if (data.status === "infinite") {
    statusBanner.className = "alert alert-insufficient mb-2";
    const listText = undeterminedRoads.length
      ? `The following road(s) cannot be uniquely determined yet: <strong>${escapeHtml(undeterminedRoads.join(", "))}</strong>.`
      : "Some road traffic counts cannot be uniquely determined yet.";
    statusBanner.innerHTML =
      `<strong>Insufficient information:</strong> Not enough traffic counts were provided to determine every unknown road. ${listText}`;
    resultsExplanation.textContent =
      "Enter a known traffic count on one of the undetermined roads above and click Calculate Traffic Flow again.";
  } else {
    statusBanner.className = "alert alert-danger mb-2";
    statusBanner.innerHTML =
      "<strong>Conflicting information:</strong> Some of the traffic counts you entered contradict each other. Please check the incoming and outgoing traffic values.";
    resultsExplanation.textContent =
      "No traffic estimates can be shown until the conflicting counts on the roads are corrected.";
  }

  if (data.warnings && data.warnings.length > 0) {
    warningsList.innerHTML = data.warnings
      .map((w) => {
        const cleaned = String(w)
          .replace("which is mathematically valid for the linear system but physically invalid for a one-way road.", "which means traffic may actually need to flow in the opposite direction or the entered counts should be re-checked.");
        return `<li>${escapeHtml(cleaned)}</li>`;
      })
      .join("");
    warningsBox.classList.remove("d-none");
  } else {
    warningsBox.classList.add("d-none");
  }
}

function renderBalanceSection(data) {
  balanceEmpty.classList.add("d-none");
  balanceContent.classList.remove("d-none");

  if (data.status === "inconsistent") {
    balanceSummary.innerHTML =
      '<span class="flow-badge badge-conflict">Cannot Verify</span>';
    balanceTableBody.innerHTML = state.intersections
      .map(
        (item) => `
        <tr>
          <td class="fw-semibold">${escapeHtml(item.name)}</td>
          <td class="text-end text-muted">&mdash;</td>
          <td class="text-end text-muted">&mdash;</td>
          <td><span class="flow-badge badge-conflict">Cannot Verify</span></td>
        </tr>`
      )
      .join("");
    return;
  }

  const backendVerified = Boolean(data.verification && data.verification.is_verified);
  let allBalanced = backendVerified && data.status === "unique";
  let anyCannotVerify = false;

  const rowsHtml = state.intersections
    .map((item, idx) => {
      const incidentRoads = state.roads.filter(
        (r) => r.to_junction === item.id || r.from_junction === item.id
      );

      let hasUnknown = false;
      let entering = 0;
      let leaving = 0;

      for (const road of incidentRoads) {
        const outcome = resolveRoadOutcome(road, data);
        if (outcome.value === null || !Number.isFinite(outcome.value)) {
          hasUnknown = true;
          break;
        }
        if (road.to_junction === item.id) entering += outcome.value;
        if (road.from_junction === item.id) leaving += outcome.value;
      }

      if (hasUnknown) {
        anyCannotVerify = true;
        return `
          <tr>
            <td class="fw-semibold">${escapeHtml(item.name)}</td>
            <td class="text-end text-muted">&mdash;</td>
            <td class="text-end text-muted">&mdash;</td>
            <td><span class="flow-badge badge-unknown">Cannot Verify</span></td>
          </tr>`;
      }

      const residual = data.verification && data.verification.residuals
        ? Number(data.verification.residuals[idx] ?? 0)
        : 0;
      const isBalanced =
        backendVerified &&
        Math.abs(entering - leaving) <= 1e-9 &&
        Math.abs(residual) <= 1e-9;

      if (!isBalanced) allBalanced = false;

      const badge = isBalanced
        ? '<span class="flow-badge badge-calculated">Balanced</span>'
        : '<span class="flow-badge badge-conflict">Not Balanced</span>';

      return `
        <tr>
          <td class="fw-semibold">${escapeHtml(item.name)}</td>
          <td class="text-end">${escapeHtml(formatCount(entering))}</td>
          <td class="text-end">${escapeHtml(formatCount(leaving))}</td>
          <td>${badge}</td>
        </tr>`;
    })
    .join("");

  if (anyCannotVerify) {
    balanceSummary.innerHTML =
      '<span class="flow-badge badge-unknown">Cannot Verify All Intersections</span>';
  } else if (allBalanced) {
    balanceSummary.innerHTML =
      '<span class="flow-badge badge-calculated">All Intersections Balanced</span>';
  } else {
    balanceSummary.innerHTML =
      '<span class="flow-badge badge-conflict">Not Balanced</span>';
  }

  balanceTableBody.innerHTML = rowsHtml;
}

function renderAllCalculatedOutputs(data) {
  state.lastSolveResult = data;
  errorBox.classList.add("d-none");
  statusWrap.classList.remove("d-none");

  renderResultsSection(data);
  renderBalanceSection(data);
  syncGraph(false);
}

// Intersection Events
intersectionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = intersectionNameInput.value.trim();
  if (!name) {
    setFeedback(intersectionFeedback, "Please enter a name for the intersection.", "error");
    return;
  }
  if (name.toUpperCase() === EXTERNAL_NODE || name.toLowerCase() === "outside city") {
    setFeedback(intersectionFeedback, "'Outside City' is reserved for roads entering or leaving the city.", "error");
    return;
  }
  if (state.intersections.some((j) => j.name.toLowerCase() === name.toLowerCase())) {
    setFeedback(intersectionFeedback, `Intersection '${name}' already exists.`, "error");
    return;
  }

  const id = `J${state.nextIntersectionNum++}`;
  state.intersections.push({ id, name });
  intersectionNameInput.value = "";
  setFeedback(intersectionFeedback, `Added intersection '${name}'.`, "success");
  clearCalculatedOutputs();
  renderIntersections();
  renderRoads();
  syncGraph();
});

function commitIntersectionRename(row, jId) {
  const newName = row.querySelector(".intersection-name-edit").value.trim();
  if (!newName) {
    setFeedback(intersectionFeedback, "Intersection name cannot be empty.", "error");
    return;
  }
  if (newName.toUpperCase() === EXTERNAL_NODE || newName.toLowerCase() === "outside city") {
    setFeedback(intersectionFeedback, "'Outside City' is reserved for boundary roads.", "error");
    return;
  }
  if (state.intersections.some((j) => j.id !== jId && j.name.toLowerCase() === newName.toLowerCase())) {
    setFeedback(intersectionFeedback, `An intersection named '${newName}' already exists.`, "error");
    return;
  }

  const target = state.intersections.find((j) => j.id === jId);
  if (target) target.name = newName;
  setFeedback(intersectionFeedback, `Renamed intersection to '${newName}'.`, "success");
  clearCalculatedOutputs();
  renderIntersections();
  renderRoads();
  syncGraph();
}

intersectionsTableBody.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.classList.contains("intersection-name-edit")) {
    event.preventDefault();
    const row = event.target.closest("tr[data-intersection-id]");
    if (row) commitIntersectionRename(row, row.dataset.intersectionId);
  }
});

intersectionsTableBody.addEventListener("click", (event) => {
  const row = event.target.closest("tr[data-intersection-id]");
  if (!row) return;
  const jId = row.dataset.intersectionId;

  if (event.target.classList.contains("save-intersection-btn")) {
    commitIntersectionRename(row, jId);
  } else if (event.target.classList.contains("delete-intersection-btn")) {
    const target = state.intersections.find((j) => j.id === jId);
    const label = target ? target.name : jId;
    state.intersections = state.intersections.filter((j) => j.id !== jId);
    const removedRoads = state.roads.filter(
      (r) => r.from_junction === jId || r.to_junction === jId
    ).length;
    state.roads = state.roads.filter(
      (r) => r.from_junction !== jId && r.to_junction !== jId
    );
    const msg = removedRoads > 0
      ? `Removed intersection '${label}' and ${removedRoads} connected road(s).`
      : `Removed intersection '${label}'.`;
    setFeedback(intersectionFeedback, msg, "info");
    clearCalculatedOutputs();
    renderIntersections();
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
    setFeedback(roadFeedback, "Please enter a name for the road.", "error");
    return;
  }
  if (state.roads.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
    setFeedback(roadFeedback, `A road named '${name}' already exists.`, "error");
    return;
  }
  if (from_junction === EXTERNAL_NODE && to_junction === EXTERNAL_NODE) {
    setFeedback(roadFeedback, "At least one end of the road must connect to an intersection.", "error");
    return;
  }
  if (from_junction === to_junction) {
    setFeedback(
      roadFeedback,
      `A road cannot start and end at the same intersection (${intersectionLabel(from_junction)}).`,
      "error"
    );
    return;
  }

  let flow = null;
  if (is_known) {
    if (rawFlow === "") {
      setFeedback(roadFeedback, "Enter the number of vehicles per hour for a Known road.", "error");
      return;
    }
    const parsed = Number(rawFlow);
    if (!Number.isFinite(parsed)) {
      setFeedback(roadFeedback, `'${rawFlow}' is not a valid number.`, "error");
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
  clearCalculatedOutputs();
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
    clearCalculatedOutputs();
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
    clearCalculatedOutputs();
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
  clearCalculatedOutputs();
  renderRoads();
  syncGraph();
  handleGraphSelection(null);
});

// Map Controls
fitGraphBtn.addEventListener("click", () => graphController.fit());
relayoutGraphBtn.addEventListener("click", () => graphController.runAutoLayout());

// Step 3: Calculate Traffic Flow
calculateBtn.addEventListener("click", async () => {
  if (state.intersections.length === 0 || state.roads.length === 0) {
    const errs = [];
    if (state.intersections.length === 0) errs.push("Please add at least one intersection first.");
    if (state.roads.length === 0) errs.push("Please add at least one road first.");
    showErrors(errs);
    return;
  }

  setLoading(true);
  try {
    const response = await fetch("/api/solve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        junctions: state.intersections,
        roads: state.roads,
      }),
    });
    const data = await response.json();
    if (!data.ok) {
      clearCalculatedOutputs();
      showErrors(data.errors || ["Could not calculate traffic flow. Please check your inputs."]);
      return;
    }
    renderAllCalculatedOutputs(data);
  } catch (err) {
    showErrors([`Unable to reach the traffic calculator service: ${err.message}`]);
  } finally {
    setLoading(false);
  }
});

// Sample Cities & Reset
async function loadPresets() {
  try {
    const response = await fetch("/api/presets");
    const data = await response.json();
    state.presets = data.presets || [];
    for (const preset of state.presets) {
      const opt = document.createElement("option");
      opt.value = preset.id;
      opt.textContent = FRIENDLY_PRESET_LABELS[preset.id] || preset.title;
      presetSelect.appendChild(opt);
    }
  } catch (err) {
    console.error("Failed to load sample scenarios", err);
  }
}

loadDemoBtn.addEventListener("click", () => {
  state.intersections = [
    { id: "J1", name: "A" },
    { id: "J2", name: "B" },
  ];
  state.roads = [
    { id: "R1", name: "R1", from_junction: "J2", to_junction: "J1", is_known: true, flow: 100 },
    { id: "R2", name: "R2", from_junction: "J1", to_junction: "J2", is_known: true, flow: 60 },
    { id: "R3", name: "R3", from_junction: "J1", to_junction: "J2", is_known: false, flow: null },
  ];
  state.nextIntersectionNum = 3;
  state.nextRoadNum = 4;
  presetSelect.value = "";

  setFeedback(intersectionFeedback, "Loaded Demo example (R3 is Unknown). Click Calculate Traffic Flow.", "success");
  setFeedback(roadFeedback, "");
  clearCalculatedOutputs();
  renderIntersections();
  renderRoads();
  syncGraph(true);
  handleGraphSelection(null);
});

resetUnknownBtn.addEventListener("click", () => {
  clearCalculatedOutputs();
  syncGraph(false);
  handleGraphSelection(null);
  if (state.roads.length > 0) {
    setFeedback(roadFeedback, "Restored unknown road values. Click Calculate Traffic Flow to recalculate.", "info");
  }
});

loadPresetBtn.addEventListener("click", () => {
  const chosenId = presetSelect.value;
  if (!chosenId) {
    setFeedback(intersectionFeedback, "Choose a sample city from the list first.", "info");
    return;
  }
  const preset = state.presets.find((p) => p.id === chosenId);
  if (!preset) return;

  state.intersections = preset.junctions.map((j) => ({ ...j }));
  state.roads = preset.roads.map((r) => ({ ...r }));
  state.nextIntersectionNum = state.intersections.length + 1;
  state.nextRoadNum = state.roads.length + 1;

  const friendlyTitle = FRIENDLY_PRESET_LABELS[preset.id] || preset.title;
  setFeedback(intersectionFeedback, `Loaded ${friendlyTitle}.`, "success");
  setFeedback(roadFeedback, "");
  clearCalculatedOutputs();
  renderIntersections();
  renderRoads();
  syncGraph(true);
  handleGraphSelection(null);
});

clearAllBtn.addEventListener("click", () => {
  state.intersections = [];
  state.roads = [];
  state.nextIntersectionNum = 1;
  state.nextRoadNum = 1;
  presetSelect.value = "";
  setFeedback(intersectionFeedback, "Road network cleared.", "info");
  setFeedback(roadFeedback, "");
  clearCalculatedOutputs();
  renderIntersections();
  renderRoads();
  syncGraph(true);
  handleGraphSelection(null);
});

renderIntersections();
renderRoads();
syncGraph(true);
loadPresets();
