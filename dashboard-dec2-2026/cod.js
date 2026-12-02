/* Call of Duty pane: its own data (cod_bench, cod_pairs), calcs and drawings. Nothing here reads the games pane's data. */
const codSlug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const codMedian = (a) => { const s = a.filter((v) => v !== null && v !== undefined && !Number.isNaN(v)).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

dash.calc('cod_summary', {
  inputs: ['cod_bench'],
  title: 'Call of Duty: median FPS by game, resolution, settings and card',
  description: 'Release builds only (betas left out): the median of every test for that CoD game, resolution, settings group and card.',
  fn: (bench) => {
    const groups = new Map();
    for (const r of bench) {
      if (r.beta === true || r.beta === 'true') continue;
      const key = [codSlug(r.game), r.resolution, codSlug(r.class), codSlug(r.gpu)].join('_');
      if (!groups.has(key)) groups.set(key, {key, game: r.game, release: r.release, resolution: r.resolution, class: r.class, gpu: r.gpu, vendor: r.vendor, avgs: [], lows: [], outlets: new Set()});
      const g = groups.get(key);
      g.avgs.push(Number(r.avg_fps));
      if (r.low_fps !== null && r.low_fps !== undefined && r.low_fps !== '') g.lows.push(Number(r.low_fps));
      g.outlets.add(r.source);
    }
    return [...groups.values()].map((g) => ({
      key: g.key, game: g.game, release: g.release, resolution: g.resolution, class: g.class, gpu: g.gpu, vendor: g.vendor,
      median_avg: Math.round(codMedian(g.avgs) * 10) / 10, median_low: g.lows.length ? Math.round(codMedian(g.lows) * 10) / 10 : null,
      min_avg: Math.min(...g.avgs), max_avg: Math.max(...g.avgs), tests: g.avgs.length, outlets: g.outlets.size,
    }));
  },
});

dash.calc('cod_gpu_index', {
  inputs: ['cod_bench'],
  title: 'Call of Duty performance index (RTX 4070 = 100)',
  description: 'For each release-build CoD test without ray tracing that includes an RTX 4070: card FPS / RTX 4070 FPS x 100. The index is the median of those ratios per card and resolution.',
  fn: (bench) => {
    const tests = new Map();
    for (const r of bench) {
      if (r.beta === true || r.beta === 'true' || r.class === 'Ray tracing') continue;
      if (!tests.has(r.test)) tests.set(r.test, []);
      tests.get(r.test).push(r);
    }
    const acc = new Map();
    for (const rows of tests.values()) {
      const ref = rows.find((r) => r.gpu === 'RTX 4070');
      if (!ref) continue;
      for (const r of rows) {
        const key = r.resolution + '_' + codSlug(r.gpu);
        if (!acc.has(key)) acc.set(key, {key, resolution: r.resolution, gpu: r.gpu, vendor: r.vendor, ratios: [], games: new Set()});
        const a = acc.get(key);
        a.ratios.push(100 * Number(r.avg_fps) / Number(ref.avg_fps));
        a.games.add(r.game);
      }
    }
    return [...acc.values()].map((a) => ({key: a.key, resolution: a.resolution, gpu: a.gpu, vendor: a.vendor, index: Math.round(codMedian(a.ratios)), tests: a.ratios.length, games: a.games.size}));
  },
});

dash.calc('cod_kpis', {
  inputs: ['cod_bench'],
  title: 'Call of Duty dataset size',
  description: 'How many results, charts, outlets and CoD titles the compiled CoD file holds.',
  fn: (bench) => [{
    results: bench.length, tests: new Set(bench.map((r) => r.test)).size,
    outlets: new Set(bench.map((r) => r.source)).size, games: new Set(bench.map((r) => r.game)).size,
  }],
});

dash.calc('cod_by_source', {
  inputs: ['cod_bench'],
  title: 'Call of Duty results per outlet',
  description: 'Count of CoD results, charts and games per review outlet, with the oldest and newest publication dates.',
  fn: (bench) => {
    const m = new Map();
    for (const r of bench) {
      if (!m.has(r.source)) m.set(r.source, {source: r.source, results: 0, tests: new Set(), games: new Set(), first: r.date, last: r.date});
      const o = m.get(r.source);
      o.results += 1; o.tests.add(r.test); o.games.add(r.game);
      if (r.date < o.first) o.first = r.date;
      if (r.date > o.last) o.last = r.date;
    }
    return [...m.values()].sort((a, b) => b.results - a.results).map((o) => ({source: o.source, results: o.results, tests: o.tests.size, games: o.games.size, first: o.first, last: o.last}));
  },
});

dash.calc('cod_swap', {
  inputs: ['cod_pairs'],
  title: 'Call of Duty: RTX 5070 Ti vs RTX 3080 per game',
  description: 'Release-build CoD tests only. Per game, resolution and settings group: the median RTX 5070 Ti and RTX 3080 (10 GB) FPS across tests, and the median per-test gain from swapping to the 5070 Ti. A card missing from a test is estimated from the other NVIDIA cards in that test (see the cod_pairs notes).',
  fn: (pairs) => {
    const m = new Map();
    for (const r of pairs) {
      if (r.beta === true || r.beta === 'true') continue;
      const key = [codSlug(r.game), r.resolution, codSlug(r.cls)].join('_');
      if (!m.has(key)) m.set(key, {key, game: r.game, release: r.release, resolution: r.resolution, cls: r.cls, ti: [], r30: [], g: [], tiM: 0, r30M: 0});
      const o = m.get(key);
      o.ti.push(Number(r.ti_fps)); o.r30.push(Number(r.r3080_fps)); o.g.push(Number(r.ti_fps) / Number(r.r3080_fps));
      if (r.ti_basis === 'Measured') o.tiM += 1;
      if (r.r3080_basis !== 'Estimated') o.r30M += 1;
    }
    return [...m.values()].map((o) => ({
      key: o.key, game: o.game, release: o.release, resolution: o.resolution, cls: o.cls,
      rtx5070ti_fps: Math.round(codMedian(o.ti) * 10) / 10, rtx3080_fps: Math.round(codMedian(o.r30) * 10) / 10,
      gain_pct: Math.round((codMedian(o.g) - 1) * 100), tests: o.ti.length, ti_measured: o.tiM, r3080_measured: o.r30M,
    }));
  },
});

dash.calc('cod_swap_all', {
  inputs: ['cod_pairs'],
  title: 'Call of Duty: overall gain from swapping to the RTX 5070 Ti',
  description: 'Median per-test gain (5070 Ti / 3080 - 1) over every release-build CoD test, per resolution, and the same over only the tests where both cards were measured (the 12 GB 3080 scaled to 10 GB counts as measured).',
  fn: (pairs) => ['2560x1440', '3440x1440'].map((res) => {
    const rows = pairs.filter((r) => r.resolution === res && !(r.beta === true || r.beta === 'true'));
    const both = rows.filter((r) => r.ti_basis === 'Measured' && r.r3080_basis !== 'Estimated');
    const g = (a) => (a.length ? Math.round((codMedian(a.map((r) => r.ti_fps / r.r3080_fps)) - 1) * 100) : null);
    return {res, gain_pct: g(rows), tests: rows.length, games: new Set(rows.map((r) => r.game)).size, gain_both_pct: g(both), tests_both: both.length};
  }),
});

window.COD = {
  short: {'Modern Warfare (2019)': 'MW 2019', 'Black Ops Cold War': 'Cold War', 'Vanguard': 'Vanguard', 'Modern Warfare II': 'MW II', 'Warzone 2.0': 'WZ 2.0', 'Modern Warfare III': 'MW III', 'Black Ops 6': 'BO6', 'Black Ops 7': 'BO7', 'Modern Warfare 4': 'MW4'},
  order: ['RTX 3070', 'RTX 3080', 'RTX 3080 Ti', 'RX 6800 XT', 'RX 6900 XT', 'RX 7800 XT', 'RX 7900 XT', 'RX 7900 XTX', 'RTX 4070', 'RTX 4070 Ti', 'RTX 4070 Ti Super', 'RTX 4080', 'RX 9070', 'RX 9070 XT', 'RTX 5070', 'RTX 5070 Ti', 'RTX 5080'],
  CARD: {'5070ti': 'RTX 5070 Ti', '3080': 'RTX 3080'},
  params() {
    const p = dash.params() || {};
    return {game: p.cod_game || 'Modern Warfare 4', res: p.cod_res || '2560x1440', cls: p.cod_cls || 'Native', card: p.cod_card === '3080' ? '3080' : '5070ti'};
  },
  hl() { return COD.CARD[COD.params().card]; },
  other() { return COD.CARD[COD.params().card === '3080' ? '5070ti' : '3080']; },
  resLabel: (r) => (r === '3440x1440' ? '3440 × 1440' : '2560 × 1440'),
  clsLabel: (c) => ({'Native': 'native, no ray tracing', 'Upscaled': 'DLSS / FSR upscaling', 'Ray tracing': 'ray tracing on'}[c] || c),
  fmt(v) {
    if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '–';
    const n = Number(v);
    return Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1);
  },
  pct: (v) => (v === null || v === undefined ? '–' : (v >= 0 ? '+' : '−') + Math.abs(v) + '%'),
  color: (vendor) => (vendor === 'NVIDIA' ? dash.colors[0] : dash.colors[1]),
  isBeta: (r) => r.beta === true || r.beta === 'true',
  el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; },
  mark(el, source, field, where) { el.dataset.source = source; el.dataset.field = field; if (where !== undefined) el.dataset.where = where; return el; },
  pending(el, statuses) {
    if (statuses.some((s) => s === 'loading')) { el.replaceChildren(); el.classList.add('dash-skeleton'); return true; }
    el.classList.remove('dash-skeleton');
    if (statuses.some((s) => s === 'error' || s === 'missing')) { el.replaceChildren(COD.el('p', 'cod-msg', 'This chart could not load its data.')); return true; }
    if (statuses.some((s) => s !== 'ok')) { el.replaceChildren(); return true; }
    return false;
  },
  selRows() {
    const s = dash.data('cod_summary');
    if (s.status !== 'ok' || !Array.isArray(s.data)) return null;
    const p = COD.params();
    return s.data.filter((r) => r.game === p.game && r.resolution === p.res && r.class === p.cls).sort((a, b) => b.median_avg - a.median_avg);
  },
  swapRow() {
    const s = dash.data('cod_swap');
    if (s.status !== 'ok' || !Array.isArray(s.data)) return null;
    const p = COD.params();
    return s.data.find((r) => r.game === p.game && r.resolution === p.res && r.cls === p.cls) || false;
  },
  tip(wrap) {
    const t = COD.el('div', 'cod-tip');
    t.hidden = true;
    wrap.appendChild(t);
    return {
      show(lines, x, y) {
        t.replaceChildren(...lines.map(([cls, text]) => COD.el('div', cls, text)));
        t.hidden = false;
        const w = t.offsetWidth, W = wrap.clientWidth;
        t.style.left = Math.max(0, Math.min(x + 14, W - w)) + 'px';
        t.style.top = y + 'px';
      },
      hide() { t.hidden = true; },
    };
  },
  bar(x0, x1, by, bh) { const r = Math.min(4, Math.max(0, x1 - x0)); return `M${x0},${by}H${x1 - r}Q${x1},${by} ${x1},${by + r}V${by + bh - r}Q${x1},${by + bh} ${x1 - r},${by + bh}H${x0}Z`; },
};

/* controls (scoped to this pane) */
const codPane = document.getElementById('cod-pane');
codPane.querySelectorAll('[data-swatch]').forEach((e) => {
  const v = e.dataset.swatch;
  e.style.background = v === 'NVIDIA' || v === 'AMD' ? COD.color(v) : v === 'sel' ? dash.colors[0] : `color-mix(in oklab, ${dash.colors[0]} 38%, var(--color-panel))`;
});
codPane.querySelectorAll('select[data-param]').forEach((sel) => {
  sel.addEventListener('change', () => dash.setParams({[sel.dataset.param]: sel.value}));
});
codPane.querySelectorAll('button[data-card]').forEach((b) => {
  b.addEventListener('click', () => dash.setParams({cod_card: b.dataset.card}));
});
dash.onData(() => {
  const p = COD.params();
  const map = {cod_res: p.res, cod_cls: p.cls};
  codPane.querySelectorAll('select[data-param]').forEach((sel) => { if (document.activeElement !== sel) sel.value = map[sel.dataset.param]; });
  codPane.querySelectorAll('button[data-card]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.card === p.card)));
  codPane.querySelectorAll('[data-col-card]').forEach((th) => th.classList.toggle('is-sel', th.dataset.colCard === p.card));
});

dash.draw('cod-game-select', (sel) => {
  const b = dash.data('cod_bench');
  const games = b.status === 'ok' ? [...new Map(b.data.map((r) => [r.game, r.release])).entries()].sort((x, y) => (x[1] < y[1] ? 1 : -1)).map((e) => e[0]) : [];
  sel.replaceChildren(...games.map((g) => new Option(g, g)));
  sel.value = COD.params().game;
  sel.onchange = () => dash.setParams({cod_game: sel.value});
});
dash.draw('cod-sel-game', (el) => { el.textContent = COD.params().game; });
dash.draw('cod-sel-res', (el) => { el.textContent = COD.resLabel(COD.params().res); });
dash.draw('cod-sel-class', (el) => { el.textContent = COD.clsLabel(COD.params().cls); });
dash.draw('cod-sel-card', (el) => { el.textContent = COD.hl(); });
dash.draw('cod-other-card', (el) => { el.textContent = COD.other(); });

/* lede: the selected card vs the other one in the selected game */
dash.draw('cod-lede', (el) => {
  const r = COD.swapRow(), p = COD.params();
  if (r === null) { el.textContent = '…'; return; }
  if (!r) { el.textContent = `No test covers ${p.game} at ${COD.resLabel(p.res)} with ${COD.clsLabel(p.cls)}. Try another resolution or settings choice.`; return; }
  const sel = p.card === '3080' ? 'rtx3080_fps' : 'rtx5070ti_fps', oth = p.card === '3080' ? 'rtx5070ti_fps' : 'rtx3080_fps';
  const num = (field, txt) => COD.mark(COD.el('b', '', txt), 'cod_swap', field, 'key=' + r.key);
  const est = p.card === '3080' ? r.r3080_measured === 0 : r.ti_measured === 0;
  el.replaceChildren(
    document.createTextNode(`In ${p.game} at ${COD.resLabel(p.res)} (${COD.clsLabel(p.cls)}), the ${COD.hl()} averages `), num(sel, COD.fmt(r[sel])),
    document.createTextNode(` fps${est ? ' (estimated)' : ''} and the ${COD.other()} `), num(oth, COD.fmt(r[oth])),
    document.createTextNode(' fps: swapping to the RTX 5070 Ti is worth '), num('gain_pct', COD.pct(r.gain_pct)),
    document.createTextNode(` (median of ${r.tests} test${r.tests === 1 ? '' : 's'}).`));
});

['results', 'tests', 'outlets', 'games'].forEach((f) => {
  dash.draw('cod-kpi-' + f, (el) => {
    const k = dash.data('cod_kpis');
    el.textContent = k.status === 'ok' && k.data && k.data[0] ? String(k.data[0][f]) : '—';
  });
});
const codAll = () => { const a = dash.data('cod_swap_all'); return a.status === 'ok' && Array.isArray(a.data) ? a.data.find((x) => x.res === COD.params().res) : null; };
dash.draw('cod-kpi-gain', (el) => {
  const r = codAll();
  if (!r || r.gain_pct === null) { el.textContent = '—'; return; }
  el.replaceChildren(COD.mark(COD.el('span', '', COD.pct(r.gain_pct)), 'cod_swap_all', 'gain_pct', 'res=' + r.res));
});
dash.draw('cod-kpi-gain-note', (el) => {
  const r = codAll();
  if (!r) { el.textContent = '—'; return; }
  const m = (f, txt) => COD.mark(COD.el('span', '', txt), 'cod_swap_all', f, 'res=' + r.res);
  const parts = [document.createTextNode('median of '), m('tests', String(r.tests)), document.createTextNode(` CoD tests across ${r.games} titles; `)];
  if (r.tests_both) parts.push(m('gain_both_pct', COD.pct(r.gain_both_pct)), document.createTextNode(' in the '), m('tests_both', String(r.tests_both)), document.createTextNode(` that measured both cards`));
  else parts.push(document.createTextNode('none of them measured both cards, so these all lean on estimates'));
  el.replaceChildren(...parts);
});

/* upgrade check: every CoD title, selected card as bars, the other card as a tick */
dash.draw('cod-swap-chart', (el) => {
  const s = dash.data('cod_swap'), pr = dash.data('cod_pairs');
  if (COD.pending(el, [s.status, pr.status])) return;
  const p = COD.params();
  const rows = s.data.filter((r) => r.resolution === p.res && r.cls === p.cls).sort((a, b) => (a.release < b.release ? 1 : -1));
  if (!rows.length) { el.replaceChildren(COD.el('p', 'cod-msg', 'No CoD test at this resolution with these settings. Try another resolution or settings choice.')); return; }
  const sel = p.card === '3080' ? 'rtx3080_fps' : 'rtx5070ti_fps', oth = p.card === '3080' ? 'rtx5070ti_fps' : 'rtx3080_fps';
  const isEst = (d) => (p.card === '3080' ? d.r3080_measured === 0 : d.ti_measured === 0);
  const wrap = COD.el('div'); wrap.style.position = 'relative'; el.replaceChildren(wrap);
  const W = Math.max(280, el.clientWidth), rowH = 32, top = 22, H = top + rows.length * rowH + 6;
  const svg = d3.select(wrap).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', `${COD.hl()} vs ${COD.other()} median FPS per Call of Duty game at ${COD.resLabel(p.res)}, ${COD.clsLabel(p.cls)}`);
  const lbl = svg.append('g').selectAll('text').data(rows).join('text')
    .attr('class', (d) => 'cod-lbl' + (d.game === p.game ? ' is-hl' : '')).attr('y', (d, i) => top + i * rowH + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d.game);
  let labelW = 0;
  lbl.each(function () { labelW = Math.max(labelW, this.getComputedTextLength()); });
  labelW = Math.min(Math.ceil(labelW) + 12, Math.max(110, W * 0.36));
  lbl.attr('x', labelW - 10);
  const probe = svg.append('text').attr('class', 'cod-val').text('000 fps · +00%');
  const valW = Math.ceil(probe.node().getComputedTextLength()) + 14; probe.remove();
  const maxV = d3.max(rows, (d) => Math.max(d.rtx5070ti_fps, d.rtx3080_fps));
  const x = d3.scaleLinear().domain([0, maxV]).nice().range([labelW, Math.max(labelW + 60, W - valW)]);
  const ticks = x.ticks(Math.max(2, Math.floor((W - labelW - valW) / 80)));
  svg.insert('g', ':first-child').selectAll('line').data(ticks).join('line')
    .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top - 4).attr('y2', H - 6).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text').attr('class', 'cod-tick').attr('x', (t) => x(t)).attr('y', 10).attr('text-anchor', 'middle').text((t) => t);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${top + i * rowH})`);
  g.filter((d) => d.game === p.game).append('rect').attr('x', 0).attr('y', 1).attr('width', W).attr('height', rowH - 2).attr('rx', 4)
    .style('fill', 'var(--color-fg)').style('fill-opacity', 0.06);
  const bh = 13, by = (rowH - bh) / 2;
  g.append('path').attr('d', (d) => COD.bar(x(0), Math.max(x(0) + 1, x(d[sel])), by, bh))
    .style('fill', (d) => (isEst(d) ? `color-mix(in oklab, ${dash.colors[0]} 38%, var(--color-panel))` : dash.colors[0]));
  g.append('line').attr('x1', (d) => x(d[oth])).attr('x2', (d) => x(d[oth])).attr('y1', by - 4).attr('y2', by + bh + 4)
    .style('stroke', 'var(--color-fg)').style('stroke-width', 2.5).style('stroke-linecap', 'round');
  const vt = g.append('text').attr('class', 'cod-val').attr('y', rowH / 2).attr('dy', '0.35em').attr('x', (d) => x(Math.max(d[sel], d[oth])) + 8);
  vt.append('tspan').style('font-weight', 'var(--cds-font-weight-medium)').text((d) => COD.fmt(d[sel]) + ' fps');
  vt.append('tspan').attr('class', 'muted').text((d) => ' · ' + COD.pct(d.gain_pct));
  const tip = COD.tip(wrap);
  const show = (event, d) => {
    const tests = pr.data.filter((r) => !COD.isBeta(r) && r.game === d.game && r.resolution === p.res && r.cls === p.cls);
    const [mx] = d3.pointer(event, wrap);
    tip.show([['t', d.game],
      ['', `RTX 5070 Ti ${COD.fmt(d.rtx5070ti_fps)} fps · RTX 3080 ${COD.fmt(d.rtx3080_fps)} fps · swap gain ${COD.pct(d.gain_pct)}`],
      ['m', `${d.tests} test${d.tests === 1 ? '' : 's'}: 5070 Ti measured in ${d.ti_measured}, 3080 measured in ${d.r3080_measured}; the rest estimated.`]]
      .concat(tests.slice(0, 6).map((r) => ['m', `${r.source} · ${r.preset} · ${COD.fmt(r.ti_fps)}${r.ti_basis === 'Measured' ? '' : ' (est.)'} vs ${COD.fmt(r.r3080_fps)}${r.r3080_basis === 'Measured' ? '' : r.r3080_basis === 'Estimated' ? ' (est.)' : ' (12 GB, scaled)'}`])),
    mx, top + (rows.indexOf(d) + 1) * rowH);
  };
  g.append('rect').attr('x', 0).attr('width', W).attr('height', rowH).style('fill', 'transparent').style('cursor', 'pointer')
    .on('pointerenter', show).on('pointermove', show).on('click', (event, d) => { show(event, d); dash.setParams({cod_game: d.game}); }).on('pointerleave', () => tip.hide());
});

/* test by test: both cards in every test of the selected game */
dash.draw('cod-pairs-rows', (tb) => {
  const pr = dash.data('cod_pairs');
  const msg = (t) => { const tr = document.createElement('tr'), td = COD.el('td', '', t); td.colSpan = 9; tr.appendChild(td); tb.replaceChildren(tr); };
  if (pr.status !== 'ok') { msg(pr.status === 'loading' ? 'Loading…' : 'The comparison could not load.'); return; }
  const p = COD.params();
  const order = {'Native': 0, 'Upscaled': 1, 'Ray tracing': 2};
  const rows = pr.data.filter((r) => r.game === p.game && r.resolution === p.res)
    .sort((a, b) => order[a.cls] - order[b.cls] || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  if (!rows.length) { msg('No test of this game at this resolution has either card.'); return; }
  const tag = (basis) => (basis === 'Measured' ? '' : basis === 'Estimated' ? ' est.' : ' 12 GB→10 GB');
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = r.id;
    const src = COD.el('td');
    if (/^https?:\/\//.test(String(r.url))) { const a = COD.el('a', '', r.source); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; src.appendChild(a); } else src.textContent = r.source;
    const ti = COD.el('td', 'num' + (p.card === '5070ti' ? ' is-sel' : '') + (r.ti_basis === 'Measured' ? '' : ' is-est'), COD.fmt(r.ti_fps));
    if (r.ti_basis !== 'Measured') ti.appendChild(COD.el('span', 'cod-tag', ' est.'));
    const r3 = COD.el('td', 'num' + (p.card === '3080' ? ' is-sel' : '') + (r.r3080_basis === 'Measured' ? '' : ' is-est'), COD.fmt(r.r3080_fps));
    if (r.r3080_basis !== 'Measured') r3.appendChild(COD.el('span', 'cod-tag', tag(r.r3080_basis)));
    tr.append(COD.el('td', '', r.cls + (COD.isBeta(r) ? ' · beta' : '')), COD.el('td', 'wrap', r.preset + (r.upscaling && r.upscaling !== 'Native' ? ' · ' + r.upscaling : '')), src, COD.el('td', '', r.date),
      ti, r3, COD.el('td', 'num', COD.pct(r.gain_pct)), COD.el('td', 'wrap', [r.ti_note, r.r3080_note].filter(Boolean).join(' ') || 'Both cards measured in this test.'));
    return tr;
  }));
});

/* the original CoD views, with the selected card highlighted */
dash.draw('cod-lede-has', (el) => {
  const rows = COD.selRows();
  if (!rows || !rows.length) { el.textContent = 'No release-build test with these settings.'; return; }
  const hl = COD.hl(), top = rows[0];
  const parts = [document.createTextNode('Fastest here: '), COD.mark(COD.el('b', '', top.gpu), 'cod_summary', 'gpu', 'key=' + top.key),
    document.createTextNode(' at '), COD.mark(COD.el('b', '', COD.fmt(top.median_avg)), 'cod_summary', 'median_avg', 'key=' + top.key), document.createTextNode(' fps median')];
  const r = rows.find((x) => x.gpu === hl);
  if (!r) parts.push(document.createTextNode(`. No outlet tested the ${hl} in this game with these settings; the estimate is in the upgrade check above.`));
  else if (r !== top) parts.push(document.createTextNode(`; the highlighted ${hl} gets `), COD.mark(COD.el('b', '', COD.fmt(r.median_avg)), 'cod_summary', 'median_avg', 'key=' + r.key), document.createTextNode(' fps.'));
  else parts.push(document.createTextNode(', and that is the highlighted card.'));
  el.replaceChildren(...parts);
});

dash.draw('cod-rank-note', (el) => {
  const b = dash.data('cod_bench');
  if (b.status !== 'ok') { el.textContent = '—'; return; }
  const p = COD.params();
  const names = [...new Set(b.data.filter((r) => !COD.isBeta(r) && r.game === p.game && r.resolution === p.res && r.class === p.cls).map((r) => r.source))].sort();
  el.textContent = names.length ? names.join(', ') + '.' : 'none.';
});

dash.draw('cod-rank-chart', (el) => {
  const s = dash.data('cod_summary'), b = dash.data('cod_bench');
  if (COD.pending(el, [s.status, b.status])) return;
  const p = COD.params(), hl = COD.hl(), ot = COD.other();
  const rows = COD.selRows();
  if (!rows.length) { el.replaceChildren(COD.el('p', 'cod-msg', 'No release-build test covers this game at this resolution with these settings. Try another resolution or settings choice.')); return; }
  const byGpu = d3.group(b.data.filter((r) => !COD.isBeta(r) && r.game === p.game && r.resolution === p.res && r.class === p.cls), (r) => r.gpu);
  const wrap = COD.el('div'); wrap.style.position = 'relative'; el.replaceChildren(wrap);
  const W = Math.max(260, el.clientWidth), rowH = 30, top = 22, H = top + rows.length * rowH + 6;
  const svg = d3.select(wrap).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', `Median average FPS by graphics card in ${p.game} at ${COD.resLabel(p.res)}, ${COD.clsLabel(p.cls)}`);
  const lbl = svg.append('g').selectAll('text').data(rows).join('text')
    .attr('class', (d) => 'cod-lbl' + (d.gpu === hl || d.gpu === ot ? ' is-hl' : '')).attr('y', (d, i) => top + i * rowH + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d.gpu);
  let labelW = 0;
  lbl.each(function () { labelW = Math.max(labelW, this.getComputedTextLength()); });
  labelW = Math.ceil(labelW) + 12;
  lbl.attr('x', labelW - 10);
  const probe = svg.append('text').attr('class', 'cod-val').text('000.0 / 000.0');
  const valW = Math.ceil(probe.node().getComputedTextLength()) + 14; probe.remove();
  const x = d3.scaleLinear().domain([0, d3.max(rows, (d) => Math.max(d.median_avg, d.max_avg))]).nice().range([labelW, Math.max(labelW + 60, W - valW)]);
  const ticks = x.ticks(Math.max(2, Math.floor((W - labelW - valW) / 80)));
  svg.insert('g', ':first-child').selectAll('line').data(ticks).join('line')
    .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top - 4).attr('y2', H - 6).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text').attr('class', 'cod-tick').attr('x', (t) => x(t)).attr('y', 10).attr('text-anchor', 'middle').text((t) => t);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${top + i * rowH})`);
  g.filter((d) => d.gpu === hl || d.gpu === ot).append('rect').attr('x', 0).attr('y', 1).attr('width', W).attr('height', rowH - 2).attr('rx', 4)
    .style('fill', 'var(--color-fg)').style('fill-opacity', (d) => (d.gpu === hl ? 0.09 : 0.035));
  const bh = 12, by = (rowH - bh) / 2;
  g.append('path').attr('d', (d) => COD.bar(x(0), Math.max(x(0) + 1, x(d.median_avg)), by, bh)).style('fill', (d) => COD.color(d.vendor));
  g.each(function (d) {
    d3.select(this).selectAll('circle').data(byGpu.get(d.gpu) || []).join('circle').attr('cx', (r) => x(Number(r.avg_fps))).attr('cy', rowH / 2).attr('r', 4)
      .style('fill', 'var(--color-panel)').style('stroke', 'var(--color-fg)').style('stroke-width', 1.5).style('fill-opacity', 0.9);
  });
  const vt = g.append('text').attr('class', 'cod-val').attr('y', rowH / 2).attr('dy', '0.35em').attr('x', (d) => x(Math.max(d.median_avg, d.max_avg)) + 8);
  vt.append('tspan').style('font-weight', 'var(--cds-font-weight-medium)').text((d) => COD.fmt(d.median_avg));
  vt.append('tspan').attr('class', 'muted').text((d) => (d.median_low === null ? '' : ' / ' + COD.fmt(d.median_low)));
  const tip = COD.tip(wrap);
  const show = (event, d) => {
    const pts = (byGpu.get(d.gpu) || []).slice().sort((a1, a2) => a2.avg_fps - a1.avg_fps);
    const [mx] = d3.pointer(event, wrap);
    tip.show([['t', d.gpu], ['', `Median ${COD.fmt(d.median_avg)} fps average` + (d.median_low === null ? '' : `, ${COD.fmt(d.median_low)} fps 1% low / min`)],
      ['m', `${d.tests} test${d.tests === 1 ? '' : 's'} from ${d.outlets} outlet${d.outlets === 1 ? '' : 's'}:`]]
      .concat(pts.slice(0, 8).map((r) => ['m', `${r.source} · ${r.preset} · ${COD.fmt(r.avg_fps)}` + (r.low_fps === null ? '' : ` / ${COD.fmt(r.low_fps)}`) + ` (${String(r.date).slice(0, 4)})`])),
    mx, top + rows.indexOf(d) * rowH + rowH);
  };
  g.append('rect').attr('x', 0).attr('width', W).attr('height', rowH).style('fill', 'transparent')
    .on('pointerenter', show).on('pointermove', show).on('click', show).on('pointerleave', () => tip.hide());
});

dash.draw('cod-heatmap', (el) => {
  const s = dash.data('cod_summary'), ix = dash.data('cod_gpu_index');
  if (COD.pending(el, [s.status])) return;
  const p = COD.params(), hl = COD.hl(), ot = COD.other();
  const rows = s.data.filter((r) => r.resolution === p.res && r.class === p.cls);
  if (!rows.length) { el.replaceChildren(COD.el('p', 'cod-msg', 'No release-build tests at this resolution with these settings.')); return; }
  const games = [...new Map(rows.map((r) => [r.game, r.release])).entries()].sort((a, b) => (a[1] < b[1] ? -1 : 1)).map((e) => e[0]);
  const idx = new Map(ix.status === 'ok' && Array.isArray(ix.data) ? ix.data.filter((r) => r.resolution === p.res).map((r) => [r.gpu, r.index]) : []);
  const gpus = COD.order.filter((gn) => rows.some((r) => r.gpu === gn)).sort((a, b) => (idx.get(b) ?? -1) - (idx.get(a) ?? -1) || COD.order.indexOf(a) - COD.order.indexOf(b));
  const cell = new Map(rows.map((r) => [r.game + '|' + r.gpu, r]));
  const colMax = new Map(games.map((gm) => [gm, d3.max(rows.filter((r) => r.game === gm), (r) => r.median_avg)]));
  const wrap = COD.el('div'); wrap.style.position = 'relative'; el.replaceChildren(wrap);
  const avail = Math.max(260, el.clientWidth);
  const svg = d3.select(wrap).append('svg');
  const lbl = svg.append('g').selectAll('text').data(gpus).join('text')
    .attr('class', (d) => 'cod-lbl' + (d === hl || d === ot ? ' is-hl' : '')).attr('text-anchor', 'end').attr('dy', '0.35em').text((d) => d);
  let labelW = 0;
  lbl.each(function () { labelW = Math.max(labelW, this.getComputedTextLength()); });
  labelW = Math.ceil(labelW) + 14;
  const cw = Math.max(52, Math.min(96, (avail - labelW) / games.length)), ch = 26, top = 30;
  const W = labelW + cw * games.length, H = top + ch * gpus.length + 2;
  svg.attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Median average FPS for each card in each Call of Duty game at ${COD.resLabel(p.res)}, ${COD.clsLabel(p.cls)}`);
  lbl.attr('x', labelW - 10).attr('y', (d, i) => top + i * ch + ch / 2);
  const head = svg.append('g').selectAll('g').data(games).join('g').style('cursor', 'pointer').on('click', (event, gm) => dash.setParams({cod_game: gm}));
  head.append('rect').attr('x', (d, i) => labelW + i * cw).attr('y', 0).attr('width', cw).attr('height', top - 4).style('fill', 'transparent');
  head.append('text').attr('class', 'cod-tick').attr('x', (d, i) => labelW + i * cw + cw / 2).attr('y', top - 10).attr('text-anchor', 'middle')
    .style('font-weight', (d) => (d === p.game ? 'var(--cds-font-weight-medium)' : null)).style('fill', (d) => (d === p.game ? 'var(--color-fg)' : null)).text((d) => COD.short[d] || d);
  const cells = [];
  gpus.forEach((gpu, i) => games.forEach((gm, j) => cells.push({gpu, game: gm, i, j, r: cell.get(gm + '|' + gpu) || null})));
  const cg = svg.append('g').selectAll('g').data(cells).join('g').attr('transform', (d) => `translate(${labelW + d.j * cw},${top + d.i * ch})`);
  cg.append('rect').attr('x', 1).attr('y', 1).attr('width', cw - 2).attr('height', ch - 2).attr('rx', 3).style('fill', (d) => {
    if (!d.r) return 'transparent';
    const t = Math.max(0, Math.min(1, (d.r.median_avg / colMax.get(d.game) - 0.4) / 0.6));
    return `color-mix(in oklab, var(--color-fg) ${Math.round(5 + 33 * t)}%, var(--color-panel))`;
  });
  cg.append('text').attr('class', 'cod-val').attr('x', cw / 2).attr('y', ch / 2).attr('dy', '0.35em').attr('text-anchor', 'middle')
    .style('font-weight', (d) => (d.gpu === hl ? 'var(--cds-font-weight-medium)' : null)).style('fill', (d) => (d.r ? null : 'var(--cds-text-secondary)'))
    .text((d) => (d.r ? COD.fmt(Math.round(d.r.median_avg)) : '·'));
  const gi = games.indexOf(p.game);
  if (gi >= 0) svg.append('rect').attr('x', labelW + gi * cw + 0.5).attr('y', top - 2).attr('width', cw - 1).attr('height', ch * gpus.length + 3)
    .attr('rx', 4).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.5);
  [[hl, 0.09], [ot, 0.035]].forEach(([gn, op]) => {
    const hi = gpus.indexOf(gn);
    if (hi >= 0) svg.insert('rect', ':first-child').attr('x', 0).attr('y', top + hi * ch).attr('width', W).attr('height', ch).attr('rx', 4).style('fill', 'var(--color-fg)').style('fill-opacity', op);
  });
  const tip = COD.tip(wrap);
  cg.filter((d) => d.r).append('rect').attr('width', cw).attr('height', ch).style('fill', 'transparent')
    .on('pointerenter pointermove click', (event, d) => {
      const [mx] = d3.pointer(event, wrap);
      tip.show([['t', `${d.gpu} · ${d.game}`], ['', `Median ${COD.fmt(d.r.median_avg)} fps average` + (d.r.median_low === null ? '' : `, ${COD.fmt(d.r.median_low)} fps 1% low / min`)],
        ['m', `Range ${COD.fmt(d.r.min_avg)}–${COD.fmt(d.r.max_avg)} fps over ${d.r.tests} test${d.r.tests === 1 ? '' : 's'} from ${d.r.outlets} outlet${d.r.outlets === 1 ? '' : 's'}`]], mx, top + (d.i + 1) * ch);
    }).on('pointerleave', () => tip.hide());
});

dash.draw('cod-index-chart', (el) => {
  const ix = dash.data('cod_gpu_index');
  if (COD.pending(el, [ix.status])) return;
  const p = COD.params(), hl = COD.hl(), ot = COD.other();
  const rows = ix.data.filter((r) => r.resolution === p.res).sort((a, b) => b.index - a.index);
  if (!rows.length) { el.replaceChildren(COD.el('p', 'cod-msg', 'No tests at this resolution include an RTX 4070.')); return; }
  const wrap = COD.el('div'); wrap.style.position = 'relative'; el.replaceChildren(wrap);
  const W = Math.max(260, el.clientWidth), rowH = 28, top = 22, H = top + rows.length * rowH + 6;
  const svg = d3.select(wrap).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Call of Duty performance index by card at ${COD.resLabel(p.res)}, RTX 4070 = 100`);
  const lbl = svg.append('g').selectAll('text').data(rows).join('text')
    .attr('class', (d) => 'cod-lbl' + (d.gpu === hl || d.gpu === ot ? ' is-hl' : '')).attr('y', (d, i) => top + i * rowH + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d.gpu);
  let labelW = 0;
  lbl.each(function () { labelW = Math.max(labelW, this.getComputedTextLength()); });
  labelW = Math.ceil(labelW) + 12;
  lbl.attr('x', labelW - 10);
  const probe = svg.append('text').attr('class', 'cod-val').text('000 · 00 tests');
  const valW = Math.ceil(probe.node().getComputedTextLength()) + 14; probe.remove();
  const x = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.index)]).nice().range([labelW, Math.max(labelW + 60, W - valW)]);
  const ticks = x.ticks(Math.max(2, Math.floor((W - labelW - valW) / 80)));
  svg.insert('g', ':first-child').selectAll('line').data(ticks).join('line').attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top - 4).attr('y2', H - 6).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text').attr('class', 'cod-tick').attr('x', (t) => x(t)).attr('y', 10).attr('text-anchor', 'middle').text((t) => t);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${top + i * rowH})`);
  g.filter((d) => d.gpu === hl || d.gpu === ot).append('rect').attr('x', 0).attr('y', 1).attr('width', W).attr('height', rowH - 2).attr('rx', 4)
    .style('fill', 'var(--color-fg)').style('fill-opacity', (d) => (d.gpu === hl ? 0.09 : 0.035));
  const bh = 12, by = (rowH - bh) / 2;
  g.append('path').attr('d', (d) => COD.bar(x(0), Math.max(x(0) + 1, x(d.index)), by, bh)).style('fill', (d) => COD.color(d.vendor));
  svg.append('line').attr('x1', x(100)).attr('x2', x(100)).attr('y1', top - 4).attr('y2', H - 6).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3').style('stroke-width', 1.5);
  const vt = g.append('text').attr('class', 'cod-val').attr('y', rowH / 2).attr('dy', '0.35em').attr('x', (d) => x(d.index) + 8);
  vt.append('tspan').style('font-weight', 'var(--cds-font-weight-medium)').text((d) => d.index);
  vt.append('tspan').attr('class', 'muted').text((d) => ` · ${d.tests} test${d.tests === 1 ? '' : 's'}`);
  const tip = COD.tip(wrap);
  g.append('rect').attr('x', 0).attr('width', W).attr('height', rowH).style('fill', 'transparent')
    .on('pointerenter pointermove click', (event, d) => {
      const [mx] = d3.pointer(event, wrap);
      tip.show([['t', d.gpu], ['', `Index ${d.index} (RTX 4070 = 100)`], ['m', `Median of ${d.tests} test${d.tests === 1 ? '' : 's'} across ${d.games} game${d.games === 1 ? '' : 's'}`]], mx, top + (rows.indexOf(d) + 1) * rowH);
    }).on('pointerleave', () => tip.hide());
});

dash.draw('cod-results-rows', (tb) => {
  const b = dash.data('cod_bench');
  const msg = (t) => { const tr = document.createElement('tr'), td = COD.el('td', '', t); td.colSpan = 9; tr.appendChild(td); tb.replaceChildren(tr); };
  if (b.status !== 'ok') { msg(b.status === 'loading' ? 'Loading…' : b.status === 'error' ? 'The results could not load.' : '—'); return; }
  const p = COD.params(), hl = COD.hl();
  const clsOrder = {'Native': 0, 'Upscaled': 1, 'Ray tracing': 2};
  const rows = b.data.filter((r) => r.game === p.game && r.resolution === p.res)
    .sort((a, c) => (clsOrder[a.class] - clsOrder[c.class]) || (a.date < c.date ? 1 : a.date > c.date ? -1 : 0) || String(a.test).localeCompare(String(c.test)) || c.avg_fps - a.avg_fps);
  if (!rows.length) { msg('No results for this game at this resolution.'); return; }
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = r.id;
    if (r.gpu === hl) tr.className = 'is-hl';
    const src = COD.el('td');
    if (/^https?:\/\//.test(String(r.url))) { const a = COD.el('a', '', r.source); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; src.appendChild(a); } else src.textContent = r.source;
    tr.append(COD.el('td', '', r.gpu), COD.el('td', 'num', COD.fmt(r.avg_fps)), COD.el('td', 'num', COD.fmt(r.low_fps)), COD.el('td', '', r.class + (COD.isBeta(r) ? ' · beta' : '')),
      COD.el('td', '', r.preset), COD.el('td', '', r.upscaling), src, COD.el('td', '', r.date), COD.el('td', 'wrap', r.scene));
    return tr;
  }));
});

dash.draw('cod-source-rows', (tb) => {
  const s = dash.data('cod_by_source');
  if (s.status !== 'ok' || !Array.isArray(s.data)) { tb.replaceChildren(); return; }
  tb.replaceChildren(...s.data.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = r.source;
    tr.append(COD.el('td', '', r.source), COD.el('td', 'num', String(r.results)), COD.el('td', 'num', String(r.tests)), COD.el('td', 'num', String(r.games)), COD.el('td', '', r.first), COD.el('td', '', r.last));
    return tr;
  }));
});
