dash.calc('summary', {
  inputs: ['bench', 'games'],
  title: 'Median FPS per game, resolution and settings',
  description: 'For each game, resolution and settings group: the median RTX 5070 Ti average FPS across every published test, the median RTX 3080 (10 GB) FPS over the same tests (measured in the same test where possible, otherwise estimated: see each row of the results), the median per-test gain from swapping to the 5070 Ti, and the RX 9070 XT median where it was in the same test.',
  fn: (bench, games) => {
    const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const median = (a) => { const s = a.filter((v) => v !== null && v !== undefined && !Number.isNaN(v)).sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
    const r1 = (v) => (v === null ? null : Math.round(v * 10) / 10);
    const grp = new Map(games.map((g) => [g.game, g.group]));
    const m = new Map();
    for (const r of bench) {
      const key = [slug(r.game), r.res, slug(r.cls)].join('_');
      if (!m.has(key)) m.set(key, {key, game: r.game, group: grp.get(r.game) || 'Other AAA', res: r.res, cls: r.cls, avgs: [], lows: [], r30: [], r30l: [], gain: [], r30same: 0, x90: [], outlets: new Set(), measured: 0, estimated: 0});
      const g = m.get(key);
      g.avgs.push(Number(r.avg_fps));
      if (r.low_fps !== null && r.low_fps !== undefined) g.lows.push(Number(r.low_fps));
      if (r.r3080_fps !== null && r.r3080_fps !== undefined) { g.r30.push(Number(r.r3080_fps)); g.gain.push(Number(r.avg_fps) / Number(r.r3080_fps)); }
      if (r.r3080_low !== null && r.r3080_low !== undefined) g.r30l.push(Number(r.r3080_low));
      if (/^Same test/.test(r.r3080_basis || '')) g.r30same += 1;
      if (r.x9070_fps !== null && r.x9070_fps !== undefined) g.x90.push(Number(r.x9070_fps));
      g.outlets.add(r.source);
      if (r.kind === 'measured') g.measured += 1; else g.estimated += 1;
    }
    return [...m.values()].map((g) => ({
      key: g.key, game: g.game, group: g.group, res: g.res, cls: g.cls,
      median_fps: r1(median(g.avgs)), median_low: r1(median(g.lows)), min_fps: Math.min(...g.avgs), max_fps: Math.max(...g.avgs),
      tests: g.avgs.length, outlets: g.outlets.size, measured: g.measured, estimated: g.estimated,
      rtx3080_fps: r1(median(g.r30)), rtx3080_low: r1(median(g.r30l)), rtx3080_same_tests: g.r30same,
      gain_pct: g.gain.length ? Math.round((median(g.gain) - 1) * 100) : null, rx9070xt_fps: r1(median(g.x90)),
    }));
  },
});

dash.calc('overview', {
  inputs: ['summary'],
  title: 'How many games clear 60, 144 and 240 fps',
  description: 'Per resolution, settings group, game group and card (RTX 5070 Ti or RTX 3080): the number of games, the median of the per-game medians, and how many games reach 60, 144 and 240 fps (your monitor refreshes at 240 Hz).',
  fn: (summary) => {
    const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
    const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const groups = {all: () => true, mine: (r) => r.group === 'Your games', popular: (r) => r.group === 'Most played / multiplayer', new: (r) => r.group === '2026 releases', other: (r) => r.group === 'Other AAA'};
    const out = [];
    const combos = new Map();
    for (const r of summary) combos.set(r.res + '|' + r.cls, [r.res, r.cls]);
    for (const [res, cls] of combos.values()) {
      for (const [gk, test] of Object.entries(groups)) for (const [card, field] of [['5070ti', 'median_fps'], ['3080', 'rtx3080_fps']]) {
        const rows = summary.filter((r) => r.res === res && r.cls === cls && test(r) && r[field] !== null);
        const v = rows.map((r) => r[field]);
        out.push({key: [res, slug(cls), gk, card].join('_'), res, cls, grp: gk, card, games: rows.length,
          median_fps: v.length ? Math.round(median(v) * 10) / 10 : null,
          at60: v.filter((x) => x >= 60).length, at144: v.filter((x) => x >= 144).length, at240: v.filter((x) => x >= 240).length, under60: v.filter((x) => x < 60).length});
      }
    }
    return out;
  },
});

dash.calc('uplift', {
  inputs: ['bench'],
  title: 'Gain from swapping your RTX 3080 for the RTX 5070 Ti, per game',
  description: 'Per game, resolution and settings group: the median of 5070 Ti / 3080 over every test (frame-generation runs left out), with how the 3080 value was found: measured in the same test, from this game\'s ratio in other tests, or from the typical gap. Also the RX 9070 XT where it was in the same test.',
  fn: (bench) => {
    const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
    const m = new Map();
    for (const r of bench) {
      if (r.cls === 'Frame generation') continue;
      const key = slug(r.game) + '_' + r.res + '_' + slug(r.cls);
      if (!m.has(key)) m.set(key, {key, game: r.game, res: r.res, cls: r.cls, r30: [], x90: [], same: 0, game_ratio: 0, typical: 0});
      const g = m.get(key);
      if (r.r3080_fps) {
        g.r30.push(r.avg_fps / r.r3080_fps);
        if (/^Same test/.test(r.r3080_basis)) g.same += 1; else if (r.r3080_basis === 'Game ratio') g.game_ratio += 1; else g.typical += 1;
      }
      if (r.x9070_fps) g.x90.push(r.avg_fps / r.x9070_fps);
    }
    return [...m.values()].filter((g) => g.r30.length || g.x90.length).map((g) => ({
      key: g.key, game: g.game, res: g.res, cls: g.cls,
      vs3080_pct: g.r30.length ? Math.round((median(g.r30) - 1) * 100) : null, tests_3080: g.r30.length,
      basis: g.same ? 'Same test' : g.game_ratio ? 'Game ratio' : 'Typical gap', same_tests: g.same,
      vs9070xt_pct: g.x90.length ? Math.round((median(g.x90) - 1) * 100) : null, tests_9070xt: g.x90.length,
    }));
  },
});

dash.calc('uplift_all', {
  inputs: ['bench'],
  title: 'Overall RTX 5070 Ti gain over the RTX 3080',
  description: 'Median of the 5070 Ti / 3080 ratio over every test that ran both cards (frame generation left out; GameGPU\'s 12 GB 3080 scaled to 10 GB counts), per resolution, shown as a percentage gain.',
  fn: (bench) => {
    const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
    return ['2560x1440', '3440x1440'].map((res) => {
      const v = bench.filter((r) => r.res === res && r.r3080_fps && /^Same test/.test(r.r3080_basis || '') && r.cls !== 'Frame generation').map((r) => r.avg_fps / r.r3080_fps);
      const x = bench.filter((r) => r.res === res && r.x9070_fps && r.cls !== 'Frame generation').map((r) => r.avg_fps / r.x9070_fps);
      return {res, vs3080_pct: v.length ? Math.round((median(v) - 1) * 100) : null, tests: v.length, vs9070xt_pct: x.length ? Math.round((median(x) - 1) * 100) : null, tests_9070xt: x.length};
    });
  },
});

dash.calc('uw_cost', {
  inputs: ['bench'],
  title: 'What 3440 × 1440 costs vs 2560 × 1440 (measured)',
  description: 'Only tests that measured both resolutions (PC Games Hardware): RTX 5070 Ti average at 3440 × 1440 divided by its average at 2560 × 1440, median per game. Final Fantasy XVI is left out because PCGH reports identical numbers at both.',
  fn: (bench) => {
    const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
    const q = new Map(bench.filter((r) => r.res === '2560x1440').map((r) => [r.test + '|' + r.game, r]));
    const m = new Map();
    for (const r of bench) {
      if (r.res !== '3440x1440' || r.kind !== 'measured' || /same result/.test(r.note || '')) continue;
      const b = q.get(r.test + '|' + r.game);
      if (!b) continue;
      const key = slug(r.game);
      if (!m.has(key)) m.set(key, {key, game: r.game, ratios: [], cls: new Set()});
      m.get(key).ratios.push(r.avg_fps / b.avg_fps); m.get(key).cls.add(r.cls);
    }
    return [...m.values()].map((g) => ({key: g.key, game: g.game, uw_pct: Math.round(median(g.ratios) * 100), tests: g.ratios.length, settings: [...g.cls].join(', ')}));
  },
});

dash.calc('uw_overall', {
  inputs: ['uw_cost'],
  title: 'Typical ultrawide cost',
  description: 'Median across games of the measured 3440 × 1440 / 2560 × 1440 ratio, as a percentage of the 2560 × 1440 frame rate.',
  fn: (uw_cost) => {
    const s = uw_cost.map((r) => r.uw_pct).sort((x, y) => x - y), n = s.length;
    return [{median_pct: n ? Math.round(n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null, games: n, min_pct: n ? s[0] : null, max_pct: n ? s[n - 1] : null}];
  },
});

dash.calc('vram', {
  inputs: ['bench'],
  title: 'Where the 10 GB RTX 3080 falls off a cliff at 3440 × 1440',
  description: 'Measured PCGH tests where the RTX 3080 10GB loses more than half its 2560 × 1440 frame rate at 3440 × 1440 (a sign it ran out of video memory), next to the RTX 5070 Ti in the same test.',
  fn: (bench) => {
    const q = new Map(bench.filter((r) => r.res === '2560x1440').map((r) => [r.test + '|' + r.game, r]));
    return bench.filter((r) => r.res === '3440x1440' && r.kind === 'measured' && r.r3080_basis === 'Same test').map((r) => {
      const b = q.get(r.test + '|' + r.game);
      return b && b.r3080_fps && r.r3080_fps / b.r3080_fps < 0.5 ? {key: r.id, game: r.game, preset: r.preset, rtx3080_1440: b.r3080_fps, rtx3080_uw: r.r3080_fps, rtx5070ti_uw: r.avg_fps} : null;
    }).filter(Boolean).sort((a, b) => a.rtx3080_uw - b.rtx3080_uw);
  },
});

dash.calc('index_ratio', {
  inputs: ['pcgh_index'],
  title: 'PCGH 20-game index: RTX 5070 Ti vs RTX 3080 10GB',
  description: 'PC Games Hardware\'s 2026 rasterizing index (native, max details) per resolution: RTX 5070 Ti index divided by the RTX 3080 10GB index.',
  fn: (pcgh_index) => ['2560x1440', '3440x1440'].map((res) => {
    const t = pcgh_index.find((r) => r.gpu === 'RTX 5070 Ti' && r.res === res), o = pcgh_index.find((r) => r.gpu === 'RTX 3080 10GB' && r.res === res);
    return {res, ratio: t && o ? Math.round((t.index / o.index) * 100) / 100 : null};
  }),
});

dash.calc('kpis', {
  inputs: ['bench'],
  title: 'Dataset size',
  description: 'How many results, games, tests and outlets the compiled file holds.',
  fn: (bench) => [{
    results: bench.length,
    games: new Set(bench.map((r) => r.game)).size,
    tests: new Set(bench.map((r) => r.test + '|' + r.game)).size,
    outlets: new Set(bench.map((r) => r.source)).size,
    measured_uw: bench.filter((r) => r.res === '3440x1440' && r.kind === 'measured').length,
  }],
});

dash.calc('by_source', {
  inputs: ['bench'],
  title: 'Results per outlet',
  description: 'Count of results, tests and games per outlet, with the oldest and newest publication dates.',
  fn: (bench) => {
    const m = new Map();
    for (const r of bench) {
      if (!m.has(r.source)) m.set(r.source, {source: r.source, results: 0, tests: new Set(), games: new Set(), first: r.date, last: r.date});
      const o = m.get(r.source);
      o.results += 1; o.tests.add(r.test + '|' + r.game); o.games.add(r.game);
      if (r.date < o.first) o.first = r.date;
      if (r.date > o.last) o.last = r.date;
    }
    return [...m.values()].sort((a, b) => b.results - a.results).map((o) => ({source: o.source, results: o.results, tests: o.tests.size, games: o.games.size, first: o.first, last: o.last}));
  },
});

window.PC = {
  CLASSES: ['Native max', 'Native, lower preset', 'Ray tracing (native)', 'Ray tracing + upscaling', 'Path tracing', 'Upscaled (no RT)', 'Frame generation'],
  SHORT: {'Native max': 'Native max', 'Native, lower preset': 'Lower preset', 'Ray tracing (native)': 'Ray tracing', 'Ray tracing + upscaling': 'RT + upscale', 'Path tracing': 'Path tracing', 'Upscaled (no RT)': 'Upscaled', 'Frame generation': 'Frame gen'},
  GROUPS: {all: 'games', mine: 'of your games', popular: 'most-played and multiplayer games', new: '2026 releases', other: 'other AAA games'},
  GROUPNAME: {mine: 'Your games', popular: 'Most played / multiplayer', new: '2026 releases', other: 'Other AAA'},
  slug: (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  params() {
    const p = dash.params() || {};
    return {res: p.res || '3440x1440', cls: p.cls || 'Native max', grp: p.grp || 'all', game: p.game || 'Cyberpunk 2077', card: p.card === '3080' ? '3080' : '5070ti'};
  },
  CARD: {'5070ti': 'RTX 5070 Ti', '3080': 'RTX 3080'},
  card() { return PC.CARD[PC.params().card]; },
  otherCard() { return PC.CARD[PC.params().card === '3080' ? '5070ti' : '3080']; },
  /* summary-row value for the selected (or other) card */
  sval(r, other) { const c = PC.params().card; return (c === '3080') !== !!other ? r.rtx3080_fps : r.median_fps; },
  /* is the selected card's summary value estimated throughout? */
  sest(r) { return PC.params().card === '3080' ? r.rtx3080_same_tests === 0 : r.measured === 0; },
  /* bench-row value and whether it was measured, for the selected card */
  bval(r) { return PC.params().card === '3080' ? r.r3080_fps : r.avg_fps; },
  bmeasured(r) { return r.kind === 'measured' && (PC.params().card !== '3080' || /^Same test/.test(r.r3080_basis || '')); },
  pct: (v) => (v === null || v === undefined ? '–' : (v >= 0 ? '+' : '−') + Math.abs(v) + '%'),
  resLabel: (r) => (r === '3440x1440' ? '3440 × 1440' : '2560 × 1440'),
  clsLabel: (c) => ({'Native max': 'max settings at native resolution', 'Native, lower preset': 'a lower preset at native resolution', 'Ray tracing (native)': 'ray tracing at native resolution', 'Ray tracing + upscaling': 'ray tracing with DLSS / FSR upscaling', 'Path tracing': 'path tracing', 'Upscaled (no RT)': 'DLSS / FSR upscaling without ray tracing', 'Frame generation': 'frame generation on'}[c] || c),
  fmt(v) {
    if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '–';
    const n = Number(v);
    return Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1);
  },
  tier(v) { return v >= 240 ? 4 : v >= 144 ? 3 : v >= 90 ? 2 : v >= 60 ? 1 : v >= 30 ? 0 : -1; },
  tierFill(v) {
    const t = PC.tier(v);
    if (t < 0) return 'color-mix(in oklab, var(--color-bad) 28%, var(--color-panel))';
    if (t === 0) return 'color-mix(in oklab, var(--color-warn) 30%, var(--color-panel))';
    return `color-mix(in oklab, var(--color-ok) ${[0, 14, 26, 40, 56][t]}%, var(--color-panel))`;
  },
  el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; },
  mark(el, source, field, where) { el.dataset.source = source; el.dataset.field = field; if (where !== undefined) el.dataset.where = where; return el; },
  pending(el, statuses) {
    if (statuses.some((s) => s === 'loading')) { el.replaceChildren(); el.classList.add('dash-skeleton'); return true; }
    el.classList.remove('dash-skeleton');
    if (statuses.some((s) => s === 'error' || s === 'missing')) { el.replaceChildren(PC.el('p', 'pc-msg', 'This part could not load its data.')); return true; }
    if (statuses.some((s) => s !== 'ok')) { el.replaceChildren(); return true; }
    return false;
  },
  inGroup(row, grp) { return grp === 'all' || row.group === PC.GROUPNAME[grp]; },
  tip(wrap) {
    const t = PC.el('div', 'pc-tip');
    t.hidden = true;
    wrap.appendChild(t);
    return {
      show(lines, x, y) {
        t.replaceChildren(...lines.map(([cls, text]) => PC.el('div', cls, text)));
        t.hidden = false;
        const w = t.offsetWidth, W = wrap.clientWidth;
        t.style.left = Math.max(0, Math.min(x + 14, W - w)) + 'px';
        t.style.top = y + 'px';
      },
      hide() { t.hidden = true; },
    };
  },
  labelWidth(svg, labels, cls) {
    const g = svg.append('g');
    let w = 0;
    g.selectAll('text').data(labels).join('text').attr('class', cls).text((d) => d).each(function () { w = Math.max(w, this.getComputedTextLength()); });
    g.remove();
    return Math.ceil(w);
  },
};
