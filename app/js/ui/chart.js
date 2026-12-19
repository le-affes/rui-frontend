// Cada lado do losango corresponde a 25% da área do anel. Entre vértices,
// a área cresce linearmente com o deslocamento ao longo do lado.
const vertices = [[0, -96], [96, 0], [0, 96], [-96, 0], [0, -96]];

function point(position) {
  const side = Math.min(3, Math.floor(position));
  return vertices[side].map((v, axis) =>
    v + (vertices[side + 1][axis] - v) * (position - side));
}

export function diamondSlice(start, end) {
  const outer = [point(start * 4)];
  for (let i = Math.floor(start * 4) + 1; i < end * 4; i++) outer.push(vertices[i]);
  outer.push(point(end * 4));
  const inner = outer.map(([x, y]) => [x * 0.63, y * 0.63]).reverse();
  return [...outer, ...inner].map(([x, y]) => [100 + x, 100 + y]);
}

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map((channel) => {
    const v = parseInt(channel, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Matizes espaçados pelo ângulo áureo, com saturação moderada e dois níveis de luz.
function extraColor(index) {
  const hue = (34 + index * (360 - 137.508)) % 360;
  const light = (index % 2 ? 0.39 : 0.71) + (Math.floor(index / 200) % 32) / 255;
  const amplitude = 0.42 * Math.min(light, 1 - light);
  const channels = [0, 8, 4].map((offset) => {
    const k = (offset + hue / 30) % 12;
    const v = light - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  });
  return '#' + channels.join('');
}

export function chartColors(count, tokens) {
  if (!count) return [];
  const names = ['turquesa', 'rubi', 'lavanda', 'chumbo', 'salvia', 'grafite', 'marfim'];
  const palette = names.map((name) => tokens.getPropertyValue('--rui-' + name).trim());
  const used = new Set(palette.slice(0, count));
  for (let i = 0; used.size < count; i++) used.add(extraColor(i));
  const sorted = [...used].map((color) => ({ color, y: luminance(color) }))
    .sort((a, b) => a.y - b.y).map(({ color }) => color);
  // Intercalar as metades maximiza o menor contraste entre vizinhos, inclusive
  // no fechamento. Com quantidade ímpar, o passo de meia volta visita todas as cores.
  const half = Math.floor(count / 2);
  const cycle = sorted.map((_, i) => sorted[count % 2
    ? (i * half) % count
    : Math.floor(i / 2) + (i % 2) * half]);
  const first = cycle.indexOf(palette[0]);
  return cycle.slice(first).concat(cycle.slice(0, first));
}
