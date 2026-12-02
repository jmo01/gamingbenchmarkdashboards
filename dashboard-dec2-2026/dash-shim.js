/* Minimal stand-in for the dashboard runtime so the page runs on its own. */
(function () {
  const files = {bench:'bench.json',games:'games.json',gta6:'gta6.json',pcgh_index:'pcgh_index.json',r3080_sources:'r3080_sources.json',cod_bench:'cod_bench.json',cod_pairs:'cod_pairs.json'};
  const data = {}, calcs = {}, draws = {}, onData = [], cache = {};
  let params = {};
  const get = (id) => {
    if (data[id]) return {status:'ok', data:data[id]};
    if (calcs[id]) { if (!(id in cache)) cache[id] = calcs[id].fn(...calcs[id].inputs.map((i) => get(i).data)); return {status:'ok', data:cache[id]}; }
    return {status: Object.keys(data).length ? 'missing' : 'loading', data: []};
  };
  const render = () => {
    for (const k in cache) delete cache[k];
    onData.forEach((f) => f());
    for (const [name, fn] of Object.entries(draws)) document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => { try { fn(el); } catch (e) { console.error(name, e); } });
  };
  window.dash = {
    calc(id, o) { calcs[id] = o; }, loader() {}, data: get, onData(f) { onData.push(f); },
    draw(n, f) { draws[n] = f; }, colors: ['#3b6fd8', '#d8573b'], params: () => params,
    setParams(p) { params = {...params, ...p}; render(); }, resetParams() { params = {}; render(); }, setLink() {}, refresh() {},
  };
  window.dashStart = async () => {
    await Promise.all(Object.entries(files).map(async ([k, f]) => { data[k] = await (await fetch('data/' + f)).json(); }));
    render();
    let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(render, 150); });
  };
})();
