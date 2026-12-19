import * as B from '../domain/model.js';
import { $, el, svgIcon, categoryIcon, monthText, money, short, notify, bindPicker } from './common.js';

export function setupPlan({ state, financial, mutate, readView, updateStatus, openEntry, selectMonth }) {
  function renderEntryRow(kind, e) {
    const btn = el('button', 'line');
    btn.type = 'button';
    const d = el('div', 'desc');
    d.append(
      el('div', 'name', e.name),
      el(
        'div',
        'sub',
        e.frequency === 'monthly'
          ? 'Mensal · ' + monthText(e.start) + (e.end ? ' até ' + monthText(e.end) : '')
          : 'Pontual',
      ),
    );
    const val = el('span', 'value', money(e.amount));
    val.append(svgIcon('chevron--right'));
    btn.append(d, val);
    btn.onclick = () => openEntry(kind, e);
    const row = el('div', 'line entry-row');
    const paid = B.isMarked(e, state.month);
    row.classList.toggle('is-paid', paid);
    const label = el('label', 'paid-toggle');
    const check = el('input');
    check.dataset.entry = e.id;
    check.type = 'checkbox';
    check.checked = paid;
    check.setAttribute(
      'aria-label',
      (kind === 'income' ? 'Recebido: ' : 'Pago: ') + e.name + ' — ' + monthText(state.month),
    );
    const revision = state.revision, month = state.month;
    check.onchange = async () => {
      try {
        const checked = check.checked;
        check.checked = paid;
        await mutate(revision, async () => {
          const version = await financial.occurrenceVersion(e.id, month);
          return () => financial.mark(e.id, month, checked, version);
        });
        const updated = Array.from(document.querySelectorAll('[data-entry]')).find(
          (node) => node.dataset.entry === e.id,
        );
        updated?.focus({ preventScroll: true });
      } catch (err) {
        check.checked = paid;
        notify(err.message);
      }
    };
    label.append(check);
    row.append(label, btn);
    return row;
  }
  function renderGroup(g, kind) {
    const c = g.category,
      group = el('div', 'category-group'),
      head = el('button', 'group-head');
    head.type = 'button';
    const key = kind + ':' + c.id,
      open = state.expanded.has(key);
    head.setAttribute('aria-expanded', String(open));
    const done = B.completed(g, state.month);
    head.classList.toggle('completed', done);
    if (done)
      head.setAttribute(
        'aria-label',
        c.name +
          (c.archived ? ', categoria arquivada' : '') +
          ', ' +
          money(g.total) +
          (kind === 'income' ? ', tudo recebido' : ', tudo pago'),
      );
    const symbol = el('span', 'category-symbol');
    symbol.append(categoryIcon(c.icon));
    const desc = el('span', 'group-desc');
    desc.append(el('span', 'group-name', c.name));
    if (c.archived) desc.append(el('span', 'group-note', 'Categoria arquivada'));
    const total = el('span', 'group-total', money(g.total)),
      arrow = svgIcon('chevron--down');
    arrow.classList.add('group-arrow');
    head.append(symbol, desc, total, arrow);
    const content = el('div', 'group-entries');
    content.hidden = !open;
    function populate() {
      if (!content.childElementCount) content.append(...g.entries.map((e) => renderEntryRow(kind, e)));
    }
    if (open) populate();
    head.onclick = () => {
      if (state.expanded.has(key)) state.expanded.delete(key);
      else state.expanded.add(key);
      populate();
      content.hidden = !state.expanded.has(key);
      head.setAttribute('aria-expanded', String(state.expanded.has(key)));
      updateStatus();
    };
    group.append(head, content);
    return group;
  }

  let renderedDay;
  let blocks = [];
  function renderWeeks() {
    const today = B.localDay();
    renderedDay = today;
    $('weeks').replaceChildren(
      ...blocks.map((w, i) => {
        const line = el('div', 'week');
        const name = el('span', 'name', 'Semana ' + (i + 1));
        if (w.from <= today && today <= w.to) {
          line.classList.add('current-week');
          line.setAttribute('aria-current', 'date');
          name.append(el('span', 'current-week-label', 'Atual'));
        }
        const dates = short(w.from) + ' – ' + short(w.to);
        const bar = el('progress');
        bar.max = 1;
        bar.value = B.weekProgress(w);
        bar.setAttribute('aria-label', 'Tempo decorrido na semana ' + (i + 1) + ', ' + dates);
        const heading = el('div', 'week-heading');
        heading.append(name, el('span', 'value', money(w.amount)));
        line.append(heading, el('span', 'sub', dates), bar);
        return line;
      }),
    );
  }
  function refresh() {
    if (document.hidden || state.page !== 'plan') return;
    if (renderedDay !== B.localDay()) renderWeeks();
    else
      $('weeks')
        .querySelectorAll('progress')
        .forEach((bar, i) => {
          bar.value = B.weekProgress(blocks[i]);
        });
    $('today').disabled = state.month === B.currentMonth();
  }
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pageshow', refresh);
  $('prev').onclick = () => selectMonth(B.shiftedMonth(state.month, -1));
  $('next').onclick = () => selectMonth(B.shiftedMonth(state.month, 1));
  $('today').onclick = () => selectMonth(B.currentMonth());
  bindPicker($('month'), () => {
    selectMonth($('month').value);
    $('month').value = state.month;
  });
  function empty(kind) {
    const isIncome = kind === 'income';
    const box = el('div', 'empty');
    box.append(
      svgIcon(isIncome ? 'arrow--up' : 'arrow--down'),
      el('p', null, isIncome ? 'Nenhuma entrada neste mês.' : 'Nenhum gasto fixo neste mês.'),
    );
    return box;
  }
  return function renderPlan() {
    const { month, data } = state;
    $('month').value = month;
    $('monthname').textContent = monthText(month);
    $('today').disabled = month === B.currentMonth();
    $('prev').disabled = !B.shiftedMonth(month, -1);
    $('next').disabled = !B.shiftedMonth(month, 1);
    const local = B.totals(data, month);
    const remote = readView('plan:' + month, () => financial.planning(month));
    const { entries } = local;
    const { balance, income, expense } = remote || local;
    const period = remote?.period || data.periods[month] || B.monthPeriod(month);
    blocks = remote?.blocks || B.weeks(period, balance);
    const pose = !entries.length ? '06' : balance < 0 ? '04' : balance > 0 ? '11' : '03';
    $('pose').src = 'assets/Rui_pose_' + pose + '.png';
    const summary = document.querySelector('.hero');
    const longest = Math.max(...[balance, income, expense].map((value) => money(value).length));
    summary.classList.toggle('long-amount', longest > 12);
    summary.classList.toggle('extra-long-amount', longest > 16);
    document.body.classList.toggle('deficit', balance < 0);
    document.body.classList.toggle('neutral', balance === 0);
    document.body.classList.toggle('positive', balance > 0);
    $('balance').textContent = money(balance);
    $('incomeTotal').textContent = money(income);
    $('expenseTotal').textContent = money(expense);
    $('periodLabel').textContent =
      blocks.length +
      (blocks.length === 1 ? ' semana' : ' semanas') +
      ' · ' +
      short(period.from) +
      ' a ' +
      short(period.to);
    $('weeklyHero').textContent = entries.length
      ? money(Math.round(balance / blocks.length)) + ' por semana'
      : 'Adicione suas entradas e gastos fixos para começar.';
    renderWeeks();
    for (const kind of ['income', 'expense']) {
      const groups = B.grouped(data, entries, kind);
      $(kind + 'List').replaceChildren(
        ...(groups.length ? groups.map((g) => renderGroup(g, kind)) : [empty(kind)]),
      );
    }
  };
}
