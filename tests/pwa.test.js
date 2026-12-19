import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { monthText } from '../app/js/ui/common.js';
import { chartColors, diamondSlice } from '../app/js/ui/chart.js';
const file = (path) => readFileSync('app/' + path, 'utf8');

test('área de cada fatia acompanha o gasto mesmo ao atravessar vértices', () => {
  function area(points) {
    return points.reduce((sum, [x, y], i) => {
      const [a, b] = points[(i + 1) % points.length];
      return sum + x * b - y * a;
    }, 0) / 2;
  }
  const full = area(diamondSlice(0, 1));
  assert.ok(full > 0);
  for (const [start, end] of [[0, 0.99999], [0.99999, 1], [0.09, 0.68], [0.25, 0.5], [0.75, 1]]) {
    assert.ok(Math.abs(area(diamondSlice(start, end)) / full - (end - start)) < 1e-10);
  }
});

test('o gráfico inclui a paleta completa antes de gerar cores adicionais', () => {
  const palette = new Map([...file('css/tokens.css').matchAll(/(--rui-\w+): (#[0-9a-f]{6});/g)]
    .map(([, name, hex]) => [name, hex]));
  const tokens = { getPropertyValue: (name) => palette.get(name) };
  for (const n of [0, 1, 2, 5, 7, 8, 9, 25, 5001]) {
    const colors = chartColors(n, tokens);
    assert.equal(new Set(colors).size, n);
    if (n >= 7) for (const hex of palette.values()) assert.ok(colors.includes(hex));
  }
});

test('cache contém todos os recursos locais da PWA', () => {
  const worker = { self: { addEventListener() {} } };
  const paths = runInNewContext(file('sw.js') + '\nASSETS;', worker);
  const required = readdirSync('app', { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.endsWith('.txt') && f.name !== 'sw.js')
    .map((f) => f.parentPath.replaceAll('\\', '/').replace(/^app/, '.') + '/' + f.name);
  assert.deepEqual([...paths].sort(), ['./', ...required].sort());
});

test('identidade de instalação e dimensões dos ícones', () => {
  const manifest = JSON.parse(file('manifest.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.short_name, 'Rui');
  for (const k of ['id', 'start_url', 'scope']) assert.equal(manifest[k], './');
  for (const { src, sizes } of [
    ...manifest.icons,
    { src: 'assets/icons/icon-180.png', sizes: '180x180' },
  ]) {
    const png = readFileSync('app/' + src);
    assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), sizes);
  }
});

test('datas mensais no padrão da interface', () => {
  assert.equal(monthText('2026-12'), 'Dezembro 2026');
  assert.equal(monthText('2027-03'), 'Março 2027');
});

test('ícones dos controles estáticos no sprite local', () => {
  const sprite = file('assets/icons/carbon.svg');
  for (const [, name] of file('index.html').matchAll(/data-icon="([^"]+)"/g))
    assert.ok(sprite.includes('id="' + name + '"'), name);
});
