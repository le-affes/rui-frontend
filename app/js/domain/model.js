import { validMonth, validPeriod, monthIndex } from './dates.js';
import { ICONS } from './icons.js';
export { ICONS } from './icons.js';
export * from './dates.js';
export function parseAmount(s) {
  s = String(s).trim().replace(/\s/g, '');
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s) && !/^\d+\.\d{1,2}$/.test(s))
    throw Error('Informe um valor válido.');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const [whole, fraction = ''] = s.split('.');
  const n = Number(whole + fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(n) || n <= 0 || n > 1e12)
    throw Error('Informe um valor positivo de até R$ 10 bilhões.');
  return n;
}
export function active(e, m) {
  return (
    e.start <= m &&
    (e.frequency === 'once' ? e.start === m : (!e.end || e.end >= m) && !e.excludedMonths?.includes(m))
  );
}
export function validEntry(e) {
  return (
    e &&
    typeof e.id === 'string' &&
    e.id.length > 0 &&
    typeof e.name === 'string' &&
    e.name.trim().length > 0 &&
    e.name.length <= 100 &&
    ['income', 'expense'].includes(e.kind) &&
    ['once', 'monthly'].includes(e.frequency) &&
    Number.isSafeInteger(e.amount) &&
    e.amount > 0 &&
    e.amount <= 1e12 &&
    validMonth(e.start) &&
    (!e.end || (validMonth(e.end) && e.end >= e.start)) &&
    (e.excludedMonths === undefined ||
      (e.frequency === 'monthly' &&
        Array.isArray(e.excludedMonths) &&
        e.excludedMonths.every(validMonth) &&
        new Set(e.excludedMonths).size === e.excludedMonths.length)) &&
    (e.paidMonths === undefined ||
      (e.kind === 'expense' &&
        Array.isArray(e.paidMonths) &&
        e.paidMonths.every(validMonth) &&
        new Set(e.paidMonths).size === e.paidMonths.length)) &&
    (e.receivedMonths === undefined ||
      (e.kind === 'income' &&
        Array.isArray(e.receivedMonths) &&
        e.receivedMonths.every(validMonth) &&
        new Set(e.receivedMonths).size === e.receivedMonths.length))
  );
}
// Valores serializados no formato v1. As cores da interface são definidas no CSS.
export const COLORS = [
  '#5489b8',
  '#a18ac5',
  '#519a84',
  '#c58b69',
  '#c17886',
  '#69a7ae',
  '#8e9c62',
  '#a18b73',
];
export function defaults() {
  return [
    ['salary', 'Salário', 'briefcase', 'income'],
    ['benefits', 'Benefícios', 'ticket', 'income'],
    ['yield', 'Rendimentos', 'trending-up', 'income'],
    ['extra', 'Renda extra', 'wallet', 'income'],
    ['subscriptions', 'Assinaturas', 'repeat', 'expense'],
    ['graduation', 'Formatura', 'graduation-cap', 'expense'],
    ['home', 'Casa', 'house', 'expense'],
    ['card', 'Cartão de crédito', 'credit-card', 'expense'],
    ['health', 'Saúde', 'heart-pulse', 'expense'],
    ['travel', 'Viagem', 'plane', 'expense'],
  ].map(([id, name, icon, kind], i) => ({
    id,
    name,
    icon,
    kind,
    color: COLORS[kind === 'expense' ? i - 4 : i],
    archived: false,
  }));
}
export function other(kind) {
  return {
    id: 'other-' + kind,
    name: 'Outros',
    icon: 'ellipsis',
    kind,
    color: '#929aa7',
    archived: false,
  };
}
const reserved = (name) => name.trim().toLocaleLowerCase('pt-BR') === 'outros';
export function validCategory(c) {
  return (
    c &&
    typeof c.id === 'string' &&
    c.id.length > 0 &&
    c.id.length <= 100 &&
    !['other-income', 'other-expense'].includes(c.id) &&
    typeof c.name === 'string' &&
    c.name.trim().length > 0 &&
    c.name.length <= 60 &&
    !reserved(c.name) &&
    ICONS.includes(c.icon) &&
    c.icon !== 'ellipsis' &&
    ['income', 'expense'].includes(c.kind) &&
    COLORS.includes(c.color) &&
    typeof c.archived === 'boolean'
  );
}
export function validate(s) {
  if (
    !s ||
    s.version !== 1 ||
    !Array.isArray(s.entries) ||
    s.entries.length > 10000 ||
    !s.entries.every(validEntry) ||
    new Set(s.entries.map((e) => e.id)).size !== s.entries.length ||
    !s.periods ||
    typeof s.periods !== 'object' ||
    Array.isArray(s.periods) ||
    !Object.entries(s.periods).every(([m, p]) => validMonth(m) && validPeriod(p))
  )
    throw Error('Backup inválido.');
  const categories = s.categories === undefined ? defaults() : s.categories;
  if (
    !Array.isArray(categories) ||
    categories.length > 5000 ||
    !categories.every(validCategory) ||
    new Set(categories.map((c) => c.id)).size !== categories.length
  )
    throw Error('Categorias inválidas no backup.');
  const lookup = new Map(categories.map((c) => [c.id, c]));
  for (const e of s.entries) {
    if (
      e.categoryId != null &&
      e.categoryId !== other(e.kind).id &&
      lookup.get(e.categoryId)?.kind !== e.kind
    )
      throw Error('Categoria inválida no lançamento.');
  }
  return { version: 1, entries: s.entries, periods: s.periods, categories };
}
export function categoryOf(s, e) {
  return (s.categories || []).find((c) => c.id === e.categoryId && c.kind === e.kind) || other(e.kind);
}
function compareGroups(a, b) {
  return (
    b.total - a.total ||
    a.category.name.localeCompare(b.category.name, 'pt-BR') ||
    a.category.id.localeCompare(b.category.id)
  );
}
export function grouped(s, entries, kind) {
  const map = new Map();
  for (const e of entries) {
    if (e.kind !== kind) continue;
    const category = categoryOf(s, e);
    if (!map.has(category.id)) map.set(category.id, { category, total: 0, entries: [] });
    const g = map.get(category.id);
    g.total += e.amount;
    g.entries.push(e);
  }
  for (const g of map.values())
    g.entries.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'pt-BR'));
  return [...map.values()].sort(compareGroups);
}
export function saveCategory(s, c) {
  if (!validCategory(c) || c.archived) throw Error('Categoria inválida.');
  const old = s.categories.find((x) => x.id === c.id);
  if (old && (old.archived || old.kind !== c.kind)) throw Error('Categoria indisponível.');
  if (
    s.categories.some(
      (x) =>
        x.id !== c.id &&
        !x.archived &&
        x.kind === c.kind &&
        x.name.toLocaleLowerCase('pt-BR') === c.name.toLocaleLowerCase('pt-BR'),
    )
  )
    throw Error('Já existe uma categoria com esse nome.');
  return validate({
    ...s,
    categories: old ? s.categories.map((x) => (x.id === c.id ? c : x)) : [...s.categories, c],
  });
}
export function archiveCategory(s, id) {
  return validate({
    ...s,
    categories: s.categories.map((c) => (c.id === id ? { ...c, archived: true } : c)),
  });
}
export function report(s, from, to) {
  if (!validMonth(from) || !validMonth(to) || from > to) throw Error('Selecione um intervalo válido.');
  const map = new Map();
  for (const e of s.entries) {
    if (e.kind !== 'expense') continue;
    let count = 0;
    if (e.frequency === 'once') {
      count = e.start >= from && e.start <= to ? 1 : 0;
    } else {
      const a = e.start > from ? e.start : from,
        b = e.end && e.end < to ? e.end : to;
      if (a <= b)
        count =
          monthIndex(b) -
          monthIndex(a) +
          1 -
          (e.excludedMonths || []).filter((m) => m >= a && m <= b).length;
    }
    if (count <= 0) continue;
    const category = categoryOf(s, e);
    if (!map.has(category.id)) map.set(category.id, { category, total: 0 });
    map.get(category.id).total += e.amount * count;
  }
  return [...map.values()].sort(compareGroups);
}
export function totals(s, m) {
  const entries = s.entries.filter((e) => active(e, m));
  const income = entries.filter((e) => e.kind === 'income').reduce((a, e) => a + e.amount, 0),
    expense = entries.filter((e) => e.kind === 'expense').reduce((a, e) => a + e.amount, 0);
  return { entries, income, expense, balance: income - expense };
}
function setStatus(s, id, m, checked, kind, field) {
  if (!validMonth(m)) throw Error('Mês inválido.');
  const entry = s.entries.find((e) => e.id === id);
  if (!entry || entry.kind !== kind || !active(entry, m))
    throw Error('Lançamento não encontrado neste mês.');
  return {
    ...s,
    entries: s.entries.map((e) =>
      e.id === id
        ? {
            ...e,
            [field]: checked
              ? [...new Set([...(e[field] || []), m])]
              : (e[field] || []).filter((x) => x !== m),
          }
        : e,
    ),
  };
}
export function setPaid(s, id, m, paid) {
  return setStatus(s, id, m, paid, 'expense', 'paidMonths');
}
export function setReceived(s, id, m, received) {
  return setStatus(s, id, m, received, 'income', 'receivedMonths');
}
export function isMarked(entry, month) {
  return (entry.kind === 'expense' ? entry.paidMonths : entry.receivedMonths)?.includes(month) ?? false;
}
export function completed(group, month) {
  return group.entries.length > 0 && group.entries.every((e) => isMarked(e, month));
}
export function saveEntry(s, fields) {
  const previous = s.entries.find((e) => e.id === fields.id);
  const entry = { ...fields };
  if (entry.categoryId === other(entry.kind).id) delete entry.categoryId;
  if (categoryOf(s, entry).archived && previous?.categoryId !== entry.categoryId)
    throw Error('Categoria arquivada.');
  if (entry.frequency === 'monthly' && previous?.excludedMonths)
    entry.excludedMonths = previous.excludedMonths;
  const field = entry.kind === 'expense' ? 'paidMonths' : 'receivedMonths';
  if (previous?.[field]) entry[field] = previous[field].filter((m) => active(entry, m));
  if (!validEntry(entry)) throw Error('Verifique a descrição e os meses inicial e final.');
  const entries = s.entries.filter((x) => x.id !== entry.id);
  entries.push(entry);
  return validate({ ...s, entries });
}
export function removeEntry(s, id, month, all = false) {
  const entry = s.entries.find((e) => e.id === id);
  if (!entry || !validMonth(month)) throw Error('Lançamento ou mês inválido.');
  if (entry.frequency === 'once' || all) return { ...s, entries: s.entries.filter((e) => e.id !== id) };
  if (!active(entry, month)) return s;
  return { ...s, entries: s.entries.map((e) => (e.id === id ? withoutMonth(e, month) : e)) };
}
function withoutMonth(entry, month) {
  const next = { ...entry, excludedMonths: [...(entry.excludedMonths || []), month] };
  const field = entry.kind === 'expense' ? 'paidMonths' : 'receivedMonths';
  if (next[field]) next[field] = next[field].filter((m) => m !== month);
  return next;
}
export function setPeriod(s, month, period) {
  if (!validMonth(month) || (period && !validPeriod(period)))
    throw Error('Escolha um período válido de até 366 dias.');
  const periods = { ...s.periods };
  if (period) periods[month] = period;
  else delete periods[month];
  return { ...s, periods };
}
