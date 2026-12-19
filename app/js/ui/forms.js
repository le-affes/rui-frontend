import * as B from '../domain/model.js';
import { $, el, monthText, notify, bindPicker } from './common.js';
export function setupForms({ state, financial, mutate, reviewRevision, updateStatus }) {
  let entryRevision, periodRevision, entryMonth, periodMonth, openedEntry;
  function fillEntryCategories(preferred) {
    const kind = $('kind').value;
    const opts = state.data.categories.filter(
      (c) => c.kind === kind && (!c.archived || c.id === preferred),
    );
    opts.push(B.other(kind));
    opts.sort(
      (a, b) =>
        a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }) || a.id.localeCompare(b.id),
    );
    $('entryCategory').replaceChildren(
      ...opts.map((c) => {
        const o = el('option', null, c.name + (c.archived ? ' (arquivada)' : ''));
        o.value = c.id;
        return o;
      }),
    );
    $('entryCategory').value = opts.some((c) => c.id === preferred) ? preferred : B.other(kind).id;
  }
  $('kind').onchange = () => fillEntryCategories($('entryCategory').value);
  function syncMonthDisplay(id) {
    const value = $(id).value;
    $(id + 'Display').textContent = B.validMonth(value)
      ? monthText(value)
      : id === 'endMonth'
        ? 'Sem término'
        : 'Selecionar mês';
  }

  for (const id of ['startMonth', 'endMonth']) {
    $(id).addEventListener('input', () => syncMonthDisplay(id));
    bindPicker($(id), () => syncMonthDisplay(id));
  }
  function updateFrequency() {
    $('endLabel').hidden = $('frequency').value !== 'monthly';
  }
  $('frequency').onchange = updateFrequency;
  function openEntry(kind, e) {
    if (document.querySelector('#retryWrite:not([hidden])')) return;
    entryRevision = state.revision;
    entryMonth = state.month;
    openedEntry = e;
    $('entryTitle').textContent = e ? 'Editar lançamento' : 'Novo lançamento';
    $('entryId').value = e?.id || '';
    $('name').value = e?.name || '';
    $('amount').value = e ? (e.amount / 100).toFixed(2).replace('.', ',') : '';
    $('kind').value = kind;
    fillEntryCategories(e?.categoryId);
    $('frequency').value = e?.frequency || 'once';
    $('startMonth').value = e?.start || state.month;
    $('endMonth').value = e?.end || '';
    syncMonthDisplay('startMonth');
    syncMonthDisplay('endMonth');
    $('deleteEntry').hidden = !e;
    const recurring = e?.frequency === 'monthly';
    $('deleteEntry').textContent = recurring
      ? 'Excluir apenas de ' + monthText(state.month)
      : 'Excluir lançamento';
    $('deleteSeries').hidden = !recurring;
    $('entryError').textContent = '';
    updateFrequency();
    $('entryDialog').showModal();
    updateStatus();
  }
  $('entryDialog').addEventListener('close', () => { if (!$('entryDialog').open) openedEntry = null; });
  document.querySelectorAll('[data-add]').forEach((x) => (x.onclick = () => openEntry(x.dataset.add)));
  document
    .querySelectorAll('[data-close]')
    .forEach((x) => (x.onclick = () => $(x.dataset.close).close()));
  $('entryForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const id = $('entryId').value,
        frequency = $('frequency').value,
        entry = {
          id,
          name: $('name').value.trim(),
          amount: B.parseAmount($('amount').value),
          kind: $('kind').value,
          frequency,
          start: $('startMonth').value,
          end: frequency === 'monthly' ? $('endMonth').value : '',
        };
      entry.categoryId = $('entryCategory').value;
      B.saveEntry(state.data, { ...entry, id: id || 'draft' });
      const current = state.data.entries.find(item => item.id === id);
      entryRevision = reviewRevision(entryRevision, id ? (current ? current.name + ', R$ ' + (current.amount / 100).toFixed(2) +
        ', ' + current.kind + ', ' + current.frequency + ', ' + current.start + '–' + (current.end || 'sem término') +
        ', categoria ' + B.categoryOf(state.data, current).name : 'lançamento excluído') : 'novo lançamento');
      await mutate(entryRevision, async () => {
        const version = id ? await financial.entryVersion(id) : await financial.creationVersion();
        return () => id ? financial.updateEntry(id, version, entry) : financial.createEntry(entry, version);
      }, () => {
        state.expanded.add(entry.kind + ':' + B.categoryOf(state.data, entry).id);
        $('entryDialog').close();
        notify('Lançamento salvo.', { brief: true });
      });
    } catch (err) {
      $('entryError').textContent = err.message;
    }
  };
  async function deleteEntry(all) {
    const entry = openedEntry;
    if (!entry) return;
    const onlyMonth = entry.frequency === 'monthly' && !all;
    const message = onlyMonth
      ? 'Excluir este lançamento apenas de ' +
        monthText(entryMonth) +
        '? Os demais meses serão mantidos.'
      : entry.frequency === 'monthly'
        ? 'Excluir este lançamento de todos os meses em que ele aparece?'
        : 'Excluir este lançamento?';
    if (!confirm(message)) return;
    try {
      const current = state.data.entries.find(e => e.id === entry.id);
      if (!current || current.frequency !== entry.frequency)
        throw new Error('O lançamento foi alterado ou excluído. Reabra-o para revisar a exclusão.');
      entryRevision = reviewRevision(entryRevision, current ? current.name + ', ' + current.frequency : 'lançamento excluído');
      await mutate(entryRevision, async () => {
        const version = onlyMonth ? await financial.occurrenceVersion(entry.id, entryMonth) : await financial.entryVersion(entry.id);
        return () => onlyMonth ? financial.deleteOccurrence(entry.id, entryMonth, version) : financial.deleteEntry(entry.id, version);
      }, () => $('entryDialog').close());
    } catch (err) { $('entryError').textContent = err.message; }
  }
  $('deleteEntry').onclick = () => deleteEntry(false);
  $('deleteSeries').onclick = () => deleteEntry(true);
  $('periodEdit').onclick = () => {
    periodRevision = state.revision;
    periodMonth = state.month;
    const p = state.data.periods[state.month] || B.monthPeriod(state.month);
    $('from').value = p.from;
    $('to').value = p.to;
    $('periodError').textContent = '';
    $('periodDialog').showModal();
    updateStatus();
  };
  $('periodForm').onsubmit = async (e) => {
    e.preventDefault();
    const p = { from: $('from').value, to: $('to').value };
    if (!B.validPeriod(p)) {
      $('periodError').textContent = 'Escolha um período válido de até 366 dias.';
      return;
    }
    await savePeriod(p);
  };
  async function savePeriod(period) {
    try {
      const current = state.data.periods[periodMonth] || B.monthPeriod(periodMonth);
      periodRevision = reviewRevision(periodRevision, current.from + ' a ' + current.to);
      await mutate(periodRevision, async () => {
        const { revision } = await financial.periodVersion(periodMonth);
        return () => financial.setPeriod(periodMonth, revision, period);
      }, () => $('periodDialog').close());
    } catch (err) { $('periodError').textContent = err.message; }
  }
  $('resetPeriod').onclick = () => savePeriod(null);
  return openEntry;
}
