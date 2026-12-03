# City Traffic Flow Solver

An interactive city traffic network modeling and linear system solver built with Python (standard library) and a Cytoscape.js + Bootstrap 5 web interface.

## Features

- **Interactive Network Graph (Cytoscape.js)**: Circular junction nodes, directed road edges with flow labels, zoom/pan, automatic layout, and node/edge selection details.
- **Traffic Conservation Modeling**: Generates `Inflow = Outflow` equations and standard `Ax = b` augmented matrices for every junction.
- **Gaussian Elimination (RREF)**: Uses partial pivoting and `1e-9` numerical tolerance to classify **Unique**, **Infinitely Many** (parametric free-variable expressions), and **Inconsistent** systems.
- **Input & Graph Validation**: Rejects empty/invalid/negative inputs, duplicate names, self-loops, disconnected networks, and zero-unknown systems.
- **Conservation Verification**: Substitutes solved flows back into every junction to verify `Total Incoming = Total Outgoing` within $10^{-9}$.
- **Built-in Demo Presets**: One-click sample networks covering Unique, Infinitely Many, and Inconsistent cases.

## Project Structure

- `src/` — Core math and validation modules (`models.py`, `equations.py`, `rref.py`, `validation.py`, `solver.py`, `presets.py`, `http_helpers.py`)
- `api/` — Vercel Python serverless function endpoints (`presets.py`, `solve.py`, `health.py`)
- `public/` — Frontend assets (`index.html`, `styles.css`, `graph.js`, `app.js`)
- `server.py` — Zero-dependency local Python HTTP server
- `tests/` — Automated unit and integration test suite

## Running Locally

```powershell
python server.py
```

Or double-click `run_app.bat`, then open `http://127.0.0.1:8000/`.

## Running Tests

```powershell
python -m unittest discover -s tests -v
```

Or run `run_tests.bat`.
