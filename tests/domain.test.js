import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../app/js/domain/model.js';
import { iconMap } from '../app/js/ui/icon-map.js';
import { localRepository, parseBackup, exportBackup, key } from '../app/js/persistence/local.js';
import { createStore } from '../app/js/state/store.js';
import { readFileSync } from 'node:fs';

const prev = '2026-11',
  month = '2026-12',
  next = '2027-01';
const recurring = (id, amount, categoryId = 'home', kind = 'expense') => ({
  id,
  name: id,
  start: prev,
  end: '',
  frequency: 'monthly',
  amount,
  kind,
  categoryId,
});
const fixture = () =>
  B.validate({
    version: 1,
    periods: { [month]: { from: '2026-12-06', to: '2027-01-02' } },
    entries: [
      recurring('Salário', 500000, 'salary', 'income'),
      recurring('Água', 12122),
      recurring('Aluguel', 150000),
      { ...recurring('Médico', 80000, 'health'), excludedMonths: [month] },
      { ...recurring('Passagem', 32000, 'travel'), frequency: 'once' },
    ],
  });

test('valores em centavos e limites de entrada', () => {
  for (const [s, n] of [
    ['1.002,07', 100207],
    ['1.000', 100000],
    ['0,01', 1],
    ['1.1', 110],
    ['10.000.000.000,00', 1e12],
  ])
    assert.equal(B.parseAmount(s), n);
  for (const s of ['0', '-1', '0,123', 'NaN', '1,000.00', '10.000.000.000,01'])
    assert.throws(() => B.parseAmount(s));
});
test('totais, conclusão mensal e ausência de impacto nos cálculos', () => {
  let s = fixture();
  const groups = () => B.grouped(s, B.totals(s, month).entries, 'expense');
  const before = B.totals(s, month);
  assert.deepEqual([before.income, before.expense, before.balance], [500000, 162122, 337878]);
  s = B.setReceived(s, 'Salário', month, true);
  s = B.setPaid(s, 'Água', month, true);
  assert.equal(B.completed(groups()[0], month), false);
  s = B.setPaid(s, 'Aluguel', month, true);
  assert.equal(B.completed(groups()[0], month), true);
  assert.equal(B.completed(groups()[0], next), false);
  assert.equal(B.completed(B.grouped(s, s.entries, 'income')[0], month), true);
  assert.equal(B.totals(s, month).balance, before.balance);
  assert.equal(B.report(s, month, month)[0].total, before.expense);
  assert.throws(() => B.setPaid(s, 'Médico', month, true));
});
test('edição da série, remoção mensal e exclusão integral', () => {
  let s = B.removeEntry(B.setPaid(fixture(), 'Água', month, true), 'Água', month);
  s = B.saveEntry(s, { ...recurring('Água', 17555), end: next });
  const a = s.entries.find((x) => x.id === 'Água');
  assert.deepEqual(a.paidMonths, []);
  assert.deepEqual(
    [prev, month, next, '2027-02'].map((m) => B.active(a, m)),
    [true, false, true, false],
  );
  assert.equal(
    B.removeEntry(s, 'Água', prev, true).entries.some((x) => x.id === 'Água'),
    false,
  );
});
test('ordenação de grupos e itens não muta lançamentos', () => {
  const s = fixture();
  const groups = B.grouped(s, s.entries, 'expense');
  assert.deepEqual(
    groups.map((g) => g.total),
    [162122, 80000, 32000],
  );
  assert.deepEqual(
    groups[0].entries.map((e) => e.name),
    ['Aluguel', 'Água'],
  );
  assert.equal(s.entries[1].name, 'Água');
});
test('arquivo, categoria Outros, edição, relatórios inclusivos', () => {
  const s = fixture(),
    a = B.archiveCategory(s, 'home');
  assert.deepEqual(
    B.report(a, prev, next).map((g) => g.total),
    [486366, 160000, 32000],
  );
  const c = B.report(a, prev, next)[0].category;
  assert.deepEqual([c.name, c.icon, c.archived], ['Casa', 'house', true]);
  assert.throws(() => B.saveCategory(a, { ...c, archived: false }));
  assert.throws(() => B.saveEntry(a, recurring('Teste', 500)));
  const renamed = B.saveCategory(s, { ...c, archived: false, name: 'Moradia' });
  assert.equal(B.categoryOf(renamed, s.entries[1]).name, 'Moradia');
  assert.equal(B.categoryOf(s, { kind: 'expense' }).name, 'Outros');
  assert.throws(() => B.report(s, next, prev));
});
test('cada dia aparece uma vez e o rateio fecha, inclusive no déficit', () => {
  const iso = (i) => new Date(Date.UTC(2024, 1, 27 + i)).toISOString().slice(0, 10);
  for (let days = 1; days <= 366; days++) {
    for (const value of [-12233, 0, 2, 99349]) {
      const w = B.weeks({ from: iso(0), to: iso(days - 1) }, value);
      assert.equal(w.length, Math.ceil(days / 7));
      assert.equal(
        w.reduce((sum, x) => sum + x.amount, 0),
        value,
      );
      w.forEach((x, i) => {
        assert.equal(x.from, iso(i * 7));
        assert.equal(x.to, iso(Math.min(days - 1, i * 7 + 6)));
        assert.ok(Math.abs(x.amount - value / w.length) < 1);
      });
    }
  }
  assert.equal(B.monthPeriod('2024-02').to, '2024-02-29');
  assert.equal(B.monthPeriod('2025-02').to, '2025-02-28');
  for (const p of [
    { from: iso(0), to: iso(366) },
    { from: iso(1), to: iso(0) },
    { from: '2025-02-29', to: '2025-03-01' },
  ])
    assert.throws(() => B.weeks(p, 0));
});
test('blocos curtos e tempo local, inclusive dias com mudança de horário', () => {
  const old = process.env.TZ;
  try {
    for (const zone of ['America/Sao_Paulo', 'America/New_York', 'Pacific/Auckland']) {
      process.env.TZ = zone;
      const [first, last] = B.weeks({ from: '2026-12-28', to: '2027-01-05' }, 100);
      const progress = (w, day, hour = 0) => B.weekProgress(w, new Date(2027, 0, day, hour));
      assert.equal(progress(first, 4), 1);
      assert.equal(progress(last, 3), 0);
      assert.equal(progress(last, 4), 0);
      assert.equal(progress(last, 4, 12), 0.25);
      assert.equal(progress(last, 5, 12), 0.75);
      assert.equal(progress(last, 6), 1);
    }
    process.env.TZ = 'America/New_York';
    for (const [date, m, d, p] of [
      ['2026-03-08', 2, 8, 11 / 23],
      ['2026-11-01', 10, 1, 13 / 25],
    ]) {
      assert.equal(B.weekProgress({ from: date, to: date }, new Date(2026, m, d, 12)), p);
    }
  } finally {
    if (old === undefined) delete process.env.TZ;
    else process.env.TZ = old;
  }
});
test('dados legados, round-trip e proteção contra gravação após falha', () => {
  const raw = {
    version: 1,
    entries: [{ id: 'a', name: 'Item', amount: 100, start: month, kind: 'income', frequency: 'once' }],
    periods: {},
  };
  const decoded = parseBackup(JSON.stringify(raw));
  assert.equal(B.categoryOf(decoded, decoded.entries[0]).name, 'Outros');
  assert.deepEqual(parseBackup(exportBackup(fixture())), fixture());
  assert.throws(() => parseBackup('{"version":2}'));
  const mem = new Map([[key, 'quebrado']]);
  const repo = localRepository(() => ({ getItem: (k) => mem.get(k), setItem: (k, v) => mem.set(k, v) }));
  const store = createStore(repo);
  store.commit(fixture());
  assert.ok(store.state.storageError);
  assert.equal(mem.get('meu-orcamento-v1'), 'quebrado');
});
test('trocar de mês ou tela recolhe grupos, atualizar marcações preserva expansão', () => {
  const store = createStore({ read: fixture, write() {} });
  store.state.expanded.add('home');
  store.commit(B.setPaid(store.state.data, 'Água', month, true));
  assert.equal(store.state.expanded.size, 1);
  store.selectMonth(B.shiftedMonth(store.state.month, 1));
  assert.equal(store.state.expanded.size, 0);
  store.state.expanded.add('home');
  store.navigate('report');
  assert.equal(store.state.expanded.size, 0);
});
test('133 opções e Outros possuem símbolos Carbon disponíveis localmente', () => {
  const sprite = readFileSync('app/assets/icons/carbon.svg', 'utf8');
  assert.equal(new Set(B.ICONS).size, 134);
  for (const id of B.ICONS) assert.ok(sprite.includes('id="' + iconMap[id] + '"'), id);
});
