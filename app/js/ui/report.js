import * as B from '../domain/model.js';
import { chartColors, diamondSlice } from './chart.js';
import { $, el, categoryIcon, monthText, money, bindPicker, animateMonth } from './common.js';
export function setupReport({ state, financial, readView }) {
  let reportMode = 'month';
  function resetReport() {
    reportMode = 'month';
    $('reportFrom').value = B.currentMonth();
    $('reportTo').value = B.currentMonth();
    $('reportTo').min = B.currentMonth();
    $('reportError').textContent = '';
  }
  function pct(n) {
    return n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  }
  function drawChart(chart, groups, total, colors) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 200 200');
    svg.classList.add('donut');
    svg.setAttribute('aria-hidden', 'true');
    let offset = 0;
    for (const [i, group] of groups.entries()) {
      const start = offset / total;
      offset += group.total;
      const slice = document.createElementNS(ns, 'polygon');
      slice.setAttribute('points', diamondSlice(start, offset / total).join(' '));
      slice.setAttribute('fill', colors[i]);
      const title = document.createElementNS(ns, 'title');
      title.textContent = group.category.name + ' · ' + pct(group.total / total * 100);
      slice.append(title);
      svg.append(slice);
    }
    for (const [y, label, cls] of [
      [101, String(groups.length), 'donut-count'],
      [120, groups.length === 1 ? 'categoria' : 'categorias', 'donut-caption'],
    ]) {
      const text = document.createElementNS(ns, 'text');
      text.setAttribute('x', '100');
      text.setAttribute('y', y);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('class', cls);
      text.textContent = label;
      svg.append(text);
    }
    const top = el('div', 'largest');
    top.style.setProperty('--slice', colors[0]);
    const largest = groups[0];
    top.append(
      el('div', 'label', 'Maior gasto'),
      el('strong', 'largest-name', largest.category.name),
      el('strong', 'largest-percent', pct((largest.total / total) * 100)),
      el('p', null, 'do total planejado'),
    );
    chart.append(svg, top);
  }
  function renderReport() {
    document
      .querySelectorAll('[data-report-mode]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.reportMode === reportMode)));
    $('reportFromLabel').textContent = reportMode === 'month' ? 'Mês' : 'De';
    $('reportToLabel').hidden = reportMode !== 'range';
    const from = $('reportFrom').value,
      to = reportMode === 'month' ? from : $('reportTo').value;
    for (const id of ['reportFrom', 'reportTo']) {
      const value = $(id).value;
      $(id + 'Display').textContent = B.validMonth(value) ? monthText(value) : 'Selecionar mês';
    }
    let groups;
    try {
      groups = B.report(state.data, from, to);
      const remote = readView('report:' + from + ':' + to, () => financial.analysis(from, to));
      if (remote) groups = remote.items.map(item => ({ category: item.category, total: item.amount }));
      $('reportError').textContent = '';
    } catch (err) {
      $('reportError').textContent = err.message;
      $('reportTotal').textContent = '—';
      $('reportPeriod').textContent = '';
      $('reportChart').replaceChildren();
      $('reportList').replaceChildren();
      return;
    }
    const total = groups.reduce((a, g) => a + g.total, 0);
    $('reportTotal').textContent = money(total);
    $('reportPeriod').textContent =
      from === to ? monthText(from) : monthText(from) + ' – ' + monthText(to);
    const colors = chartColors(groups.length, getComputedStyle(document.documentElement));
    const chart = $('reportChart');
    chart.replaceChildren();
    if (total) drawChart(chart, groups, total, colors);
    $('reportList').replaceChildren(
      ...(groups.length
        ? groups.map((g, i) => {
            const c = g.category,
              row = el('div', 'report-row'),
              line = el('div', 'report-line'),
              symbol = el('span', 'report-symbol');
            symbol.append(categoryIcon(c.icon));
            row.style.setProperty('--slice', colors[i]);
            const desc = el('div', 'group-desc');
            desc.append(
              el('span', 'group-name', c.name),
              el(
                'span',
                'group-note',
                pct((g.total / total) * 100) + (c.archived ? ' · Arquivada' : ''),
              ),
            );
            line.append(symbol, desc, el('strong', 'group-total', money(g.total)));
            const track = el('div', 'report-track'),
              bar = el('span');
            bar.style.width = (g.total / total) * 100 + '%';
            track.append(bar);
            row.append(line, track);
            return row;
          })
        : [el('div', 'empty', 'Nenhum gasto neste período.')]),
    );
  }
  document.querySelectorAll('[data-report-mode]').forEach(
    (b) =>
      (b.onclick = () => {
        reportMode = b.dataset.reportMode;
        $('reportTo').value = $('reportFrom').value;
        renderReport();
      }),
  );
  function changePeriod() {
    renderReport();
    animateMonth($('reportResults'));
  }
  bindPicker($('reportFrom'), () => {
    const from = $('reportFrom').value;
    $('reportTo').min = from;
    if ($('reportTo').value < from) $('reportTo').value = from;
    changePeriod();
  });
  bindPicker($('reportTo'), changePeriod);
  resetReport();
  return { renderReport, resetReport };
}
