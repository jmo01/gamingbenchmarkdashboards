/* Games pane: controls are scoped to #games-pane so they never touch the Call of Duty pane. */
const gamesPane = document.getElementById('games-pane');
gamesPane.querySelectorAll('[data-swatch]').forEach((e) => {
  e.style.background = e.dataset.swatch === 'bar' ? dash.colors[0] : e.dataset.swatch === 'bar-mid' ? `color-mix(in oklab, ${dash.colors[0]} 62%, var(--color-panel))` : `color-mix(in oklab, ${dash.colors[0]} 35%, var(--color-panel))`;
});
gamesPane.querySelectorAll('[data-tier]').forEach((e) => {
  e.style.background = PC.tierFill({'-1': 20, 0: 45, 1: 75, 2: 100, 3: 180, 4: 300}[e.dataset.tier]);
});
gamesPane.querySelectorAll('select[data-param]').forEach((sel) => {
  sel.addEventListener('change', () => dash.setParams({[sel.dataset.param]: sel.value}));
});
gamesPane.querySelectorAll('button[data-card]').forEach((b) => {
  b.addEventListener('click', () => dash.setParams({card: b.dataset.card}));
});
dash.onData(() => {
  const p = PC.params();
  gamesPane.querySelectorAll('select[data-param]').forEach((sel) => { if (document.activeElement !== sel) sel.value = p[sel.dataset.param]; });
  gamesPane.querySelectorAll('button[data-card]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.card === p.card)));
  gamesPane.querySelectorAll('[data-col-card]').forEach((th) => th.classList.toggle('is-sel', th.dataset.colCard === p.card));
});

const MINE_ORDER = ['Call of Duty: Modern Warfare 4', 'Call of Duty: Black Ops 7', 'Cyberpunk 2077', 'Horizon Forbidden West', 'Atomic Heart', "Baldur's Gate 3", 'The Witcher 3 Remastered (v5.0)', 'The Witcher 3 (next-gen 4.0x)', 'Fortnite'];

function fitLabel(textSel, maxW) {
  textSel.each(function () {
    const full = this.textContent;
    if (this.getComputedTextLength() <= maxW) return;
    let s = full;
    while (s.length > 4 && this.getComputedTextLength() > maxW) { s = s.slice(0, -1); this.textContent = s + '…'; }
  });
}
function vlines(svg, x, top, bottom, values, maxX) {
  const g = svg.append('g');
  values.filter((v) => v <= maxX).forEach((v) => {
    g.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', top).attr('y2', bottom)
      .style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3').style('stroke-width', 1.2);
    g.append('text').attr('class', 'pc-tick').attr('x', x(v)).attr('y', top - 4).attr('text-anchor', 'middle').text(v);
  });
}

dash.draw('sel-res', (el) => { el.textContent = PC.resLabel(PC.params().res); });
dash.draw('sel-cls', (el) => { el.textContent = PC.clsLabel(PC.params().cls); });
dash.draw('sel-cls-short', (el) => { el.textContent = PC.params().cls; });
dash.draw('sel-grp', (el) => { el.textContent = PC.GROUPS[PC.params().grp] || 'games'; });

function ovRow(other) {
  const o = dash.data('overview');
  if (o.status !== 'ok' || !Array.isArray(o.data)) return null;
  const p = PC.params();
  const card = (p.card === '3080') !== !!other ? '3080' : '5070ti';
  return o.data.find((r) => r.key === [p.res, PC.slug(p.cls), p.grp, card].join('_')) || null;
}
dash.draw('lede-switch', () => {
  const r = ovRow(false);
  const none = !!r && !r.games;
  document.querySelectorAll('#lede').forEach((e) => { e.hidden = none; });
  document.querySelectorAll('#lede-none').forEach((e) => { e.hidden = !none; });
});
dash.draw('lede-none-text', (el) => {
  const p = PC.params();
  el.textContent = p.card === '3080' && p.cls === 'Frame generation'
    ? 'Frame generation results exist only for the RTX 5070 Ti: DLSS frame generation needs an RTX 40 or 50 card. Switch the card or pick another settings group.'
    : `No ${PC.GROUPS[p.grp] || 'games'} have results with these settings. Try another settings group.`;
});
dash.draw('card-name', (el) => { el.textContent = PC.card(); });
dash.draw('other-card-name', (el) => { el.textContent = PC.otherCard(); });
dash.draw('lede-other', (el) => {
  const r = ovRow(true), me = ovRow(false);
  if (!r || r.median_fps === null || !r.games) { el.replaceChildren(document.createTextNode(PC.params().card === '3080' ? 'The RTX 3080 has no comparable results with these settings.' : 'The RTX 3080 can\'t be compared with these settings.')); return; }
  const m = (field, txt) => PC.mark(PC.el('b', '', txt), 'overview', field, 'key=' + r.key);
  el.replaceChildren(document.createTextNode(`On the ${PC.otherCard()} the same games come out at `), m('median_fps', PC.fmt(r.median_fps)),
    document.createTextNode(' fps typical, with '), m('at144', String(r.at144)), document.createTextNode(' clearing 144 fps and '),
    m('under60', String(r.under60)), document.createTextNode(' under 60.'));
  if (me && !me.games) el.replaceChildren(document.createTextNode('With frame generation on, only the RTX 5070 Ti has results (DLSS frame generation needs an RTX 40 or 50 card).'));
});
[['lede-games', 'games'], ['lede-median', 'median_fps'], ['lede-144', 'at144'], ['lede-240', 'at240'], ['lede-under60', 'under60']].forEach(([name, field]) => {
  dash.draw(name, (el) => {
    const r = ovRow();
    if (!r || r[field] === null) { el.textContent = '—'; return; }
    el.replaceChildren(PC.mark(PC.el('span', '', PC.fmt(r[field])), 'overview', field, 'key=' + r.key));
  });
});

['results', 'games', 'outlets'].forEach((f) => {
  dash.draw('kpi-' + f, (el) => {
    const k = dash.data('kpis');
    el.textContent = k.status === 'ok' && k.data && k.data[0] ? String(k.data[0][f]) : '—';
  });
});
dash.draw('kpi-uplift', (el) => {
  const u = dash.data('uplift_all');
  const r = u.status === 'ok' && Array.isArray(u.data) ? u.data.find((x) => x.res === PC.params().res) : null;
  if (!r || r.vs3080_pct === null) { el.textContent = '—'; return; }
  el.replaceChildren(PC.mark(PC.el('span', '', '+' + r.vs3080_pct + '%'), 'uplift_all', 'vs3080_pct', 'res=' + r.res));
});
dash.draw('kpi-uplift-n', (el) => {
  const u = dash.data('uplift_all');
  const r = u.status === 'ok' && Array.isArray(u.data) ? u.data.find((x) => x.res === PC.params().res) : null;
  if (!r) { el.textContent = '—'; return; }
  el.replaceChildren(PC.mark(PC.el('span', '', String(r.tests)), 'uplift_all', 'tests', 'res=' + r.res));
});
dash.draw('kpi-uw', (el) => {
  const u = dash.data('uw_overall');
  if (u.status !== 'ok' || !u.data || !u.data[0]) { el.textContent = '—'; return; }
  el.replaceChildren(PC.mark(PC.el('span', '', u.data[0].median_pct + '%'), 'uw_overall', 'median_pct', undefined));
  el.firstChild.dataset.row = '0';
});
dash.draw('kpi-uw-n', (el) => {
  const u = dash.data('uw_overall');
  if (u.status !== 'ok' || !u.data || !u.data[0]) { el.textContent = '—'; return; }
  const s = PC.mark(PC.el('span', '', String(u.data[0].games)), 'uw_overall', 'games', undefined); s.dataset.row = '0';
  el.replaceChildren(s);
});

function refFps(el, key) {
  const s = dash.data('summary');
  if (s.status !== 'ok' || !Array.isArray(s.data)) { el.textContent = '—'; return; }
  const r = s.data.find((x) => x.key === key);
  if (!r) { el.textContent = '—'; return; }
  const f = PC.params().card === '3080' ? 'rtx3080_fps' : 'median_fps';
  el.replaceChildren(PC.mark(PC.el('span', '', PC.fmt(r[f])), 'summary', f, 'key=' + r.key));
}
dash.draw('ref-rdr', (el) => refFps(el, 'red-dead-redemption-2_' + PC.params().res + '_native-max'));
dash.draw('ref-gtav', (el) => refFps(el, 'gta-v-enhanced_' + PC.params().res + '_ray-tracing-native'));

dash.draw('mine-heat', (el) => {
  const s = dash.data('summary'), b = dash.data('bench');
  if (PC.pending(el, [s.status, b.status])) return;
  const p = PC.params(), is30 = p.card === '3080';
  const rows = s.data.filter((r) => r.res === p.res && r.group === 'Your games');
  const games = MINE_ORDER.filter((g) => rows.some((r) => r.game === g));
  if (!games.length) { el.replaceChildren(PC.el('p', 'pc-msg', 'No results for your games at this resolution.')); return; }
  const cell = new Map(rows.map((r) => [r.game + '|' + r.cls, r]));
  const wrap = PC.el('div'); wrap.style.position = 'relative'; el.replaceChildren(wrap);
  const avail = Math.max(300, el.clientWidth);
  const svg = d3.select(wrap).append('svg');
  const labelW = Math.min(PC.labelWidth(svg, games, 'pc-lbl') + 14, Math.max(120, avail * 0.36));
  const cols = PC.CLASSES;
  const cw = Math.max(58, Math.min(110, (avail - labelW) / cols.length)), ch = 30, top = 40;
  const W = labelW + cw * cols.length, H = top + ch * games.length + 2;
  svg.attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Median ${PC.card()} FPS for your games at ${PC.resLabel(p.res)} by settings group`);
  fitLabel(svg.append('g').selectAll('text').data(games).join('text').attr('class', 'pc-lbl').attr('x', labelW - 10)
    .attr('y', (d, i) => top + i * ch + ch / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d), labelW - 12);
  const hg = svg.append('g').selectAll('g').data(cols).join('g').attr('transform', (d, j) => `translate(${labelW + j * cw + cw / 2},0)`);
  hg.each(function (d) {
    const words = PC.SHORT[d].split(' ');
    const t = d3.select(this).append('text').attr('class', 'pc-tick').attr('text-anchor', 'middle').attr('y', words.length > 1 ? 14 : 28);
    words.forEach((w, i) => t.append('tspan').attr('x', 0).attr('dy', i ? '1.15em' : 0).text(w));
    if (d === p.cls) t.style('fill', 'var(--color-fg)').style('font-weight', 'var(--cds-font-weight-medium)');
  });
  const cells = [];
  games.forEach((g, i) => cols.forEach((c, j) => { const r = cell.get(g + '|' + c) || null; cells.push({g, c, i, j, r, v: r ? PC.sval(r) : null}); }));
  const cg = svg.append('g').selectAll('g').data(cells).join('g').attr('transform', (d) => `translate(${labelW + d.j * cw},${top + d.i * ch})`);
  cg.append('rect').attr('x', 1).attr('y', 1).attr('width', cw - 2).attr('height', ch - 2).attr('rx', 3)
    .style('fill', (d) => (d.v !== null ? PC.tierFill(d.v) : 'transparent'))
    .style('stroke', (d) => (d.v !== null ? 'none' : 'var(--color-border-line)')).style('stroke-dasharray', '2 3');
  cg.append('text').attr('class', 'pc-val').attr('x', cw / 2).attr('y', ch / 2).attr('dy', '0.35em').attr('text-anchor', 'middle')
    .style('fill', (d) => (d.v !== null ? null : 'var(--cds-text-secondary)'))
    .style('font-style', (d) => (d.v !== null && PC.sest(d.r) ? 'italic' : null))
    .text((d) => (d.v !== null ? PC.fmt(Math.round(d.v)) + (PC.sest(d.r) ? '*' : '') : d.r && is30 ? 'n/a' : ''));
  const ci = cols.indexOf(p.cls);
  if (ci >= 0) svg.append('rect').attr('x', labelW + ci * cw + 0.5).attr('y', top - 2).attr('width', cw - 1).attr('height', ch * games.length + 3)
    .attr('rx', 4).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.2);
  const tip = PC.tip(wrap);
  cg.filter((d) => d.r).append('rect').attr('width', cw).attr('height', ch).style('fill', 'transparent')
    .on('pointerenter pointermove click', (event, d) => {
      const tests = b.data.filter((x) => x.game === d.g && x.res === p.res && x.cls === d.c).sort((a, c) => c.avg_fps - a.avg_fps);
      const [mx] = d3.pointer(event, wrap);
      tip.show([['t', `${d.g} · ${d.c}`],
        ['', `RTX 5070 Ti ${PC.fmt(d.r.median_fps)} fps · RTX 3080 ${d.r.rtx3080_fps === null ? 'n/a' : PC.fmt(d.r.rtx3080_fps) + ' fps'}` + (d.r.gain_pct === null ? '' : ` · swap gain ${PC.pct(d.r.gain_pct)}`)],
        ['m', `${d.r.tests} test${d.r.tests === 1 ? '' : 's'}; 3080 measured in the same test in ${d.r.rtx3080_same_tests}:`]]
        .concat(tests.slice(0, 7).map((x) => ['m', `${x.source} · ${x.preset} · ${PC.fmt(x.avg_fps)} vs ${x.r3080_fps === null ? 'n/a' : PC.fmt(x.r3080_fps)}${x.kind === 'estimated' ? ' (ultrawide est.)' : ''}`])), mx, top + (d.i + 1) * ch);
    }).on('pointerleave', () => tip.hide());
  svg.append('text').attr('class', 'pc-tick').attr('x', 0).attr('y', H + 14)
    .text(is30 ? '* no test of this game ran both cards with these settings: estimated from the 5070 Ti result (see the results table)' : '* estimated for 3440 × 1440 from 1440p and 4K results');
  svg.attr('height', H + 20);
});

dash.draw('gta-chart', (el) => {
  const g6 = dash.data('gta6');
  if (PC.pending(el, [g6.status])) return;
  const p = PC.params(), card = PC.card(), other = PC.otherCard();
  const rows = g6.data.filter((r) => r.res === p.res && r.card === card);
  const oth = new Map(g6.data.filter((r) => r.res === p.res && r.card === other).map((r) => [r.scenario, r]));
  if (!rows.length) { el.replaceChildren(PC.el('p', 'pc-msg', 'No projection for this resolution.')); return; }
  const wrap = PC.el('div'); wrap.style.position = 'relative'; el.replaceChildren(wrap);
  const W = Math.max(280, el.clientWidth), rowH = 50, top = 20, H = top + rows.length * rowH + 4;
  const svg = d3.select(wrap).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', `Projected GTA 6 frame rates on a 7800X3D and ${card} at ${PC.resLabel(p.res)}`);
  const probe = svg.append('text').attr('class', 'pc-val').text('000–000 (most likely 000)');
  const valW = Math.min(W * 0.45, probe.node().getComputedTextLength() + 12); probe.remove();
  const x = d3.scaleLinear().domain([0, 250]).range([0, W - 8]);
  vlines(svg, x, top, H, [60, 144, 240], 250);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${top + i * rowH})`);
  g.append('text').attr('class', 'pc-lbl').attr('x', 0).attr('y', 14).text((d) => d.scenario);
  const ok = g.filter((d) => d.mid !== null);
  ok.append('rect').attr('x', (d) => x(d.low)).attr('y', 22).attr('width', (d) => Math.max(2, x(d.high) - x(d.low))).attr('height', 14).attr('rx', 3)
    .style('fill', 'color-mix(in oklab, var(--color-fg) 22%, var(--color-panel))');
  ok.append('line').attr('x1', (d) => x(d.mid)).attr('x2', (d) => x(d.mid)).attr('y1', 19).attr('y2', 39).style('stroke', 'var(--color-fg)').style('stroke-width', 2.5);
  g.filter((d) => oth.get(d.scenario) && oth.get(d.scenario).mid !== null).append('circle').attr('cx', (d) => x(oth.get(d.scenario).mid)).attr('cy', 29).attr('r', 4.5)
    .style('fill', 'var(--color-panel)').style('stroke', 'var(--color-fg)').style('stroke-width', 1.5);
  ok.append('text').attr('class', 'pc-val').attr('y', 29).attr('dy', '0.35em')
    .attr('x', (d) => (x(d.high) + 8 + valW < W ? x(d.high) + 8 : Math.max(0, x(d.low) - 8)))
    .attr('text-anchor', (d) => (x(d.high) + 8 + valW < W ? 'start' : 'end'))
    .text((d) => `${d.low}–${d.high} (most likely ${d.mid})`);
  g.filter((d) => d.mid === null).append('text').attr('class', 'pc-val').attr('x', 0).attr('y', 29).attr('dy', '0.35em').style('fill', 'var(--cds-text-secondary)')
    .text('Not available on the RTX 3080: DLSS frame generation needs an RTX 40 or 50 card');
  const tip = PC.tip(wrap);
  g.append('rect').attr('x', 0).attr('width', W).attr('height', rowH).style('fill', 'transparent')
    .on('pointerenter pointermove click', (event, d) => {
      const [mx] = d3.pointer(event, wrap), o = oth.get(d.scenario);
      tip.show([['t', `${d.scenario} · ${card}`], ['', d.mid === null ? 'Not available' : `${d.low}–${d.high} fps, most likely ${d.mid}`],
        ['', o ? `${other}: ${o.mid === null ? 'not available' : `${o.low}–${o.high} fps, most likely ${o.mid}`}` : ''], ['m', d.basis]], mx, top + (rows.indexOf(d) + 1) * rowH);
    }).on('pointerleave', () => tip.hide());
});

dash.draw('rank-chart', (el) => {
  const s = dash.data('summary'), b = dash.data('bench');
  if (PC.pending(el, [s.status, b.status])) return;
  const p = PC.params(), is30 = p.card === '3080';
  const rows = s.data.filter((r) => r.res === p.res && r.cls === p.cls && PC.inGroup(r, p.grp) && PC.sval(r) !== null).sort((a, c) => PC.sval(c) - PC.sval(a));
  if (!rows.length) {
    el.replaceChildren(PC.el('p', 'pc-msg', is30 && p.cls === 'Frame generation' ? 'Frame generation results only exist for the RTX 5070 Ti: DLSS frame generation needs an RTX 40 or 50 card. Switch the card or the settings group.' : 'No tests for these games with these settings. Try another settings group.'));
    return;
  }
  const tests = d3.group(b.data.filter((r) => r.res === p.res && r.cls === p.cls && PC.bval(r) !== null), (r) => r.game);
  const wrap = PC.el('div'); wrap.style.position = 'relative'; el.replaceChildren(wrap);
  const W = Math.max(280, el.clientWidth), rowH = 26, top = 22, H = top + rows.length * rowH + 6;
  const svg = d3.select(wrap).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', `Median ${PC.card()} FPS per game at ${PC.resLabel(p.res)}, ${PC.clsLabel(p.cls)}, with the ${PC.otherCard()} marked`);
  const labelW = Math.min(PC.labelWidth(svg, rows.map((r) => r.game), 'pc-lbl') + 12, Math.max(110, W * 0.38));
  const probe = svg.append('text').attr('class', 'pc-val').text('000 · +00%');
  const valW = Math.ceil(probe.node().getComputedTextLength()) + 14; probe.remove();
  const maxV = d3.max(rows, (d) => Math.max(PC.sval(d), PC.sval(d, true) || 0, ...(tests.get(d.game) || []).map(PC.bval)));
  const cap = Math.max(260, Math.min(maxV, 420));
  const x = d3.scaleLinear().domain([0, cap]).range([labelW, Math.max(labelW + 60, W - valW)]);
  const cx = (v) => x(Math.min(v, cap));
  vlines(svg, x, top, H - 4, [60, 144, 240], cap);
  fitLabel(svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'pc-lbl').attr('x', labelW - 10)
    .attr('y', (d, i) => top + i * rowH + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d.game), labelW - 12);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${top + i * rowH})`);
  const bh = 11, by = (rowH - bh) / 2;
  g.append('rect').attr('x', x(0)).attr('y', by).attr('height', bh).attr('rx', 3).attr('width', (d) => Math.max(1, cx(PC.sval(d)) - x(0)))
    .style('fill', (d) => (PC.sest(d) ? `color-mix(in oklab, ${dash.colors[0]} 35%, var(--color-panel))` : dash.colors[0]));
  g.filter((d) => PC.sval(d) > cap).append('text').attr('class', 'pc-val').attr('x', cx(cap) - 4).attr('y', rowH / 2).attr('dy', '0.35em')
    .attr('text-anchor', 'end').style('fill', 'var(--color-panel)').text('»');
  g.each(function (d) {
    d3.select(this).selectAll('circle').data(tests.get(d.game) || []).join('circle').attr('cx', (r) => cx(PC.bval(r))).attr('cy', rowH / 2).attr('r', 3.4)
      .style('fill', (r) => (PC.bmeasured(r) ? 'var(--color-fg)' : 'var(--color-panel)')).style('stroke', 'var(--color-fg)').style('stroke-width', 1.2).style('fill-opacity', 0.85);
  });
  g.filter((d) => PC.sval(d, true) !== null).append('line').attr('x1', (d) => cx(PC.sval(d, true))).attr('x2', (d) => cx(PC.sval(d, true)))
    .attr('y1', by - 4).attr('y2', by + bh + 4).style('stroke', 'var(--color-fg)').style('stroke-width', 2.5).style('stroke-linecap', 'round');
  const vt = g.append('text').attr('class', 'pc-val').attr('y', rowH / 2).attr('dy', '0.35em')
    .attr('x', (d) => cx(Math.max(PC.sval(d), PC.sval(d, true) || 0, ...(tests.get(d.game) || []).map(PC.bval))) + 8);
  vt.append('tspan').style('font-weight', 'var(--cds-font-weight-medium)').text((d) => PC.fmt(PC.sval(d)));
  vt.append('tspan').attr('class', 'muted').text((d) => (d.gain_pct === null ? '' : ' · ' + PC.pct(d.gain_pct)));
  const tip = PC.tip(wrap);
  const show = (event, d) => {
    const pts = (tests.get(d.game) || []).slice().sort((a, c) => c.avg_fps - a.avg_fps);
    const [mx] = d3.pointer(event, wrap);
    tip.show([['t', d.game],
      ['', `RTX 5070 Ti ${PC.fmt(d.median_fps)} fps` + (d.median_low === null ? '' : ` (1% low / min ${PC.fmt(d.median_low)})`)],
      ['', `RTX 3080 ${d.rtx3080_fps === null ? 'n/a' : PC.fmt(d.rtx3080_fps) + ' fps'}` + (d.rtx3080_low === null ? '' : ` (1% low / min ${PC.fmt(d.rtx3080_low)})`) + (d.gain_pct === null ? '' : ` · swap gain ${PC.pct(d.gain_pct)}`)],
      ['m', `${d.tests} test${d.tests === 1 ? '' : 's'} from ${d.outlets} outlet${d.outlets === 1 ? '' : 's'}; 3080 measured alongside in ${d.rtx3080_same_tests}${d.rx9070xt_fps ? ` · RX 9070 XT ${PC.fmt(d.rx9070xt_fps)}` : ''}`]]
      .concat(pts.slice(0, 7).map((r) => ['m', `${r.source} · ${r.preset} · ${PC.fmt(r.avg_fps)} vs ${r.r3080_fps === null ? 'n/a' : PC.fmt(r.r3080_fps)}${r.r3080_basis && !/^Same/.test(r.r3080_basis) ? ' (3080 est.)' : ''}`])),
    mx, top + rows.indexOf(d) * rowH + rowH);
  };
  g.append('rect').attr('x', 0).attr('width', W).attr('height', rowH).style('fill', 'transparent')
    .on('pointerenter', show).on('pointermove', show).on('click', (event, d) => { show(event, d); dash.setParams({game: d.game}); }).on('pointerleave', () => tip.hide());
});

function hbars(el, rows, opts) {
  const wrap = PC.el('div'); wrap.style.position = 'relative'; el.replaceChildren(wrap);
  const W = Math.max(260, el.clientWidth), rowH = 22, top = 18, H = top + rows.length * rowH + 4;
  const svg = d3.select(wrap).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', opts.aria);
  const labelW = Math.min(PC.labelWidth(svg, rows.map((r) => r.game), 'pc-lbl') + 12, Math.max(100, W * 0.42));
  const x = d3.scaleLinear().domain(opts.domain).range([labelW, W - 52]);
  if (opts.ref !== undefined) {
    svg.append('line').attr('x1', x(opts.ref)).attr('x2', x(opts.ref)).attr('y1', top - 4).attr('y2', H).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    svg.append('text').attr('class', 'pc-tick').attr('x', x(opts.ref)).attr('y', top - 6).attr('text-anchor', 'middle').text(opts.refLabel);
  }
  fitLabel(svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'pc-lbl').attr('x', labelW - 10)
    .attr('y', (d, i) => top + i * rowH + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((d) => d.game), labelW - 12);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${top + i * rowH})`);
  g.append('rect').attr('x', (d) => Math.min(x(opts.base), x(opts.value(d)))).attr('y', 5).attr('height', rowH - 10).attr('rx', 3)
    .attr('width', (d) => Math.max(1, Math.abs(x(opts.value(d)) - x(opts.base)))).style('fill', (d) => opts.color(d));
  g.append('text').attr('class', 'pc-val').attr('y', rowH / 2).attr('dy', '0.35em').attr('x', (d) => Math.max(x(opts.value(d)), x(opts.base)) + 6).text((d) => opts.label(d));
  const tip = PC.tip(wrap);
  g.append('rect').attr('x', 0).attr('width', W).attr('height', rowH).style('fill', 'transparent')
    .on('pointerenter pointermove click', (event, d) => { const [mx] = d3.pointer(event, wrap); tip.show(opts.tip(d), mx, top + (rows.indexOf(d) + 1) * rowH); })
    .on('pointerleave', () => tip.hide());
}

dash.draw('uplift-chart', (el) => {
  const u = dash.data('uplift'), gm = dash.data('games');
  if (PC.pending(el, [u.status, gm.status])) return;
  const p = PC.params();
  const grp = new Map(gm.data.map((r) => [r.game, r.group]));
  const rows = u.data.filter((r) => r.res === p.res && r.cls === p.cls && r.vs3080_pct !== null && PC.inGroup({group: grp.get(r.game)}, p.grp)).sort((a, c) => c.vs3080_pct - a.vs3080_pct);
  if (!rows.length) { el.replaceChildren(PC.el('p', 'pc-msg', p.cls === 'Frame generation' ? 'Frame generation isn\'t compared: DLSS frame generation needs an RTX 40 or 50 card.' : 'No results with these settings. Try another settings group.')); return; }
  const shade = {'Same test': dash.colors[0], 'Game ratio': `color-mix(in oklab, ${dash.colors[0]} 62%, var(--color-panel))`, 'Typical gap': `color-mix(in oklab, ${dash.colors[0]} 35%, var(--color-panel))`};
  const how = {'Same test': 'measured on both cards in the same test', 'Game ratio': 'estimated from this game\'s 3080-to-5070 Ti ratio in other tests', 'Typical gap': 'estimated from the typical 3080-to-5070 Ti gap (no test of this game ran both)'};
  hbars(el, rows, {
    aria: `Gain from swapping the RTX 3080 for the RTX 5070 Ti per game at ${PC.resLabel(p.res)}, ${PC.clsLabel(p.cls)}`,
    domain: [Math.min(0, d3.min(rows, (r) => r.vs3080_pct)), Math.max(100, d3.max(rows, (r) => r.vs3080_pct))], base: 0,
    value: (d) => d.vs3080_pct, color: (d) => shade[d.basis], label: (d) => PC.pct(d.vs3080_pct),
    tip: (d) => [['t', d.game], ['', `${PC.pct(d.vs3080_pct)} with the RTX 5070 Ti`], ['m', `${how[d.basis]}; ${d.tests_3080} test${d.tests_3080 === 1 ? '' : 's'}` + (d.vs9070xt_pct !== null ? ` · 5070 Ti ${PC.pct(d.vs9070xt_pct)} vs RX 9070 XT` : '')]],
  });
});

dash.draw('uw-chart', (el) => {
  const u = dash.data('uw_cost'), o = dash.data('uw_overall');
  if (PC.pending(el, [u.status])) return;
  const rows = u.data.slice().sort((a, c) => c.uw_pct - a.uw_pct);
  if (!rows.length) { el.replaceChildren(PC.el('p', 'pc-msg', 'No measured ultrawide results.')); return; }
  const med = o.status === 'ok' && o.data && o.data[0] ? o.data[0].median_pct : undefined;
  hbars(el, rows, {
    aria: 'Share of the 2560 × 1440 frame rate kept at 3440 × 1440, per game', domain: [0, 100], base: 0, ref: med, refLabel: med !== undefined ? 'median ' + med + '%' : '',
    value: (d) => d.uw_pct, color: () => `color-mix(in oklab, ${dash.colors[0]} 70%, var(--color-panel))`, label: (d) => d.uw_pct + '%',
    tip: (d) => [['t', d.game], ['', `Keeps ${d.uw_pct}% of its 2560 × 1440 frame rate`], ['m', `${d.tests} measured test${d.tests === 1 ? '' : 's'} · ${d.settings}`]],
  });
});

dash.draw('vram-list', (ul) => {
  const v = dash.data('vram');
  if (v.status !== 'ok' || !Array.isArray(v.data)) { ul.replaceChildren(); return; }
  ul.replaceChildren(...v.data.map((r, i) => {
    const li = document.createElement('li');
    const num = (val, field) => { const s = PC.el('b', '', PC.fmt(val)); s.dataset.source = 'vram'; s.dataset.field = field; s.dataset.row = String(i); return s; };
    li.append(document.createTextNode(`${r.game} (${r.preset.replace(/ \+ .*$/, '')}): RTX 3080 `), num(r.rtx3080_1440, 'rtx3080_1440'),
      document.createTextNode(' fps at 2560 × 1440 → '), num(r.rtx3080_uw, 'rtx3080_uw'), document.createTextNode(' fps at 3440 × 1440, vs '),
      num(r.rtx5070ti_uw, 'rtx5070ti_uw'), document.createTextNode(' fps on the RTX 5070 Ti.'));
    return li;
  }));
});

dash.draw('game-select', (sel) => {
  const b = dash.data('bench'), gm = dash.data('games');
  const p = PC.params();
  if (b.status !== 'ok' || gm.status !== 'ok') { sel.replaceChildren(new Option(p.game, p.game)); return; }
  const have = new Set(b.data.map((r) => r.game));
  const groups = ['Your games', 'Most played / multiplayer', '2026 releases', 'Other AAA'];
  sel.replaceChildren(...groups.map((gname) => {
    const og = document.createElement('optgroup'); og.label = gname;
    gm.data.filter((r) => r.group === gname && have.has(r.game)).map((r) => r.game).sort((a, c) => a.localeCompare(c)).forEach((g) => og.appendChild(new Option(g, g)));
    return og;
  }));
  sel.value = p.game;
  sel.onchange = () => dash.setParams({game: sel.value});
});

dash.draw('results-rows', (tb) => {
  const b = dash.data('bench');
  const msg = (t) => { const tr = document.createElement('tr'), td = PC.el('td', '', t); td.colSpan = 15; tr.appendChild(td); tb.replaceChildren(tr); };
  if (b.status !== 'ok') { msg(b.status === 'loading' ? 'Loading…' : b.status === 'error' ? 'The results could not load.' : '—'); return; }
  const p = PC.params(), is30 = p.card === '3080';
  const order = Object.fromEntries(PC.CLASSES.map((c, i) => [c, i]));
  const rows = b.data.filter((r) => r.game === p.game).sort((a, c) => (a.res === c.res ? 0 : a.res === p.res ? -1 : 1) || order[a.cls] - order[c.cls] || c.avg_fps - a.avg_fps);
  if (!rows.length) { msg('No results for this game.'); return; }
  const short = {'Same test': 'Same test', 'Same test, 12 GB card scaled': 'Same test (12 GB, scaled)', 'Game ratio': 'Est. from this game', 'Typical gap': 'Est. from typical gap', 'Not compared': 'Not compared'};
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = r.id;
    const src = PC.el('td');
    if (/^https?:\/\//.test(String(r.url))) { const a = PC.el('a', '', r.source); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; src.appendChild(a); } else src.textContent = r.source;
    const r30est = r.r3080_basis === 'Game ratio' || r.r3080_basis === 'Typical gap';
    const gain = r.r3080_fps ? Math.round((r.avg_fps / r.r3080_fps - 1) * 100) : null;
    tr.append(PC.el('td', '', PC.resLabel(r.res) + (r.kind === 'estimated' ? ' (est.)' : '')), PC.el('td', '', r.cls), PC.el('td', 'wrap', r.preset), PC.el('td', '', r.upscaling),
      PC.el('td', 'num' + (is30 ? '' : ' is-sel'), PC.fmt(r.avg_fps)), PC.el('td', 'num' + (is30 ? '' : ' is-sel'), PC.fmt(r.low_fps)),
      PC.el('td', 'num' + (is30 ? ' is-sel' : '') + (r30est ? ' is-est' : ''), PC.fmt(r.r3080_fps)), PC.el('td', 'num' + (is30 ? ' is-sel' : ''), PC.fmt(r.r3080_low)),
      PC.el('td', 'num', gain === null ? '–' : PC.pct(gain)), PC.el('td', '', short[r.r3080_basis] || '–'), PC.el('td', 'num', PC.fmt(r.x9070_fps)),
      src, PC.el('td', '', r.date), PC.el('td', 'wrap', [r.note, r.r3080_note].filter(Boolean).join(' ')));
    return tr;
  }));
});

dash.draw('r3080-src-rows', (tb) => {
  const s = dash.data('r3080_sources');
  if (s.status !== 'ok' || !Array.isArray(s.data)) { tb.replaceChildren(); return; }
  tb.replaceChildren(...s.data.map((r) => {
    const tr = document.createElement('tr');
    tr.dataset.key = r.id;
    const src = PC.el('td'); const a = PC.el('a', '', 'GameGPU'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; src.appendChild(a);
    tr.append(PC.el('td', '', r.game), PC.el('td', 'wrap', r.label), src, PC.el('td', '', r.date), PC.el('td', '', r.ref_card),
      PC.el('td', 'num', r.r3080_1440 + ' vs ' + r.ref_1440), PC.el('td', 'num', r.ratio_1440.toFixed(2)), PC.el('td', 'num', r.ratio_uw.toFixed(2)), PC.el('td', 'wrap', r.method));
    return tr;
  }));
});

dash.draw('source-rows', (tb) => {
  const s = dash.data('by_source');
  if (s.status !== 'ok' || !Array.isArray(s.data)) { tb.replaceChildren(); return; }
  tb.replaceChildren(...s.data.map((r) => {
    const tr = document.createElement('tr');
    tr.append(PC.el('td', '', r.source), PC.el('td', 'num', String(r.results)), PC.el('td', 'num', String(r.tests)), PC.el('td', 'num', String(r.games)), PC.el('td', '', r.first), PC.el('td', '', r.last));
    return tr;
  }));
});
