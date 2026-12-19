export const validMonth = (s) =>
  typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s) && +s.slice(0, 4) >= 1900;
const date = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
  const t = Date.parse(s + 'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s ? t : NaN;
};
const fmt = (t) => new Date(t).toISOString().slice(0, 10),
  day = 86400000;
export function monthPeriod(m) {
  if (!validMonth(m)) throw Error('Mês inválido.');
  const [y, n] = m.split('-').map(Number);
  return { from: m + '-01', to: fmt(Date.UTC(y, n, 0)) };
}
export function validPeriod(p) {
  return (
    p &&
    Number.isFinite(date(p.from)) &&
    Number.isFinite(date(p.to)) &&
    date(p.to) >= date(p.from) &&
    date(p.to) - date(p.from) < 366 * day
  );
}
export function weeks(p, total) {
  if (!validPeriod(p)) throw Error('Período inválido.');
  const start = date(p.from),
    end = date(p.to);
  const n = Math.ceil((end - start + day) / (7 * day));
  const base = Math.trunc(total / n),
    remainder = total - base * n;
  return Array.from({ length: n }, (_, i) => ({
    from: fmt(start + i * 7 * day),
    to: fmt(Math.min(end, start + (i * 7 + 6) * day)),
    amount: base + (i < Math.abs(remainder) ? Math.sign(remainder) : 0),
  }));
}
export function monthIndex(m) {
  return Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1;
}

export function localDay(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export const currentMonth = () => localDay().slice(0, 7);
export function shiftedMonth(m, delta) {
  const [y, n] = m.split('-').map(Number);
  const result = new Date(Date.UTC(y, n - 1 + delta, 1)).toISOString().slice(0, 7);
  return validMonth(result) ? result : null;
}
// A data civil define o bloco. Só a medida do tempo decorrido usa instantes locais.
// Construa cada limite separadamente para respeitar dias de 23 e 25 horas.
function midnight(s, offset = 0) {
  const [y, m, d] = s.split('-').map(Number);
  const instant = new Date(0);
  instant.setFullYear(y, m - 1, d + offset);
  instant.setHours(0, 0, 0, 0);
  return instant.getTime();
}
export function weekProgress({ from, to }, now = Date.now()) {
  const start = midnight(from),
    until = midnight(to, 1);
  if (now >= until) return 1;
  if (now <= start) return 0;
  return (now - start) / (until - start);
}
