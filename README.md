# RTX 5070 Ti vs RTX 3080 dashboard (standalone)

Run a local web server in this folder (browsers block `fetch` from `file://`):

    python3 -m http.server 8000

then open http://localhost:8000.

- `index.html`: page layout and styles
- `cod.js`: Call of Duty pane (calcs + charts)
- `calcs.js` / `draw.js`: 111-game pane
- `dash-shim.js`: small stand-in for the dashboard runtime (data loading, filters)
- `data/`: the benchmark datasets (JSON)
