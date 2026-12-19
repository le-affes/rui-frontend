import { iconMap } from './icon-map.js';
export const $ = (id) => document.getElementById(id);
let toastTimer;
let toastFade;
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = (n) => currency.format(n / 100);
const monthNames = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
export const monthText = (m) => {
    const name = monthNames.format(new Date(m + '-01T00:00:00Z'));
    const year = m.slice(0, 4);
    return name.charAt(0).toLocaleUpperCase('pt-BR') + name.slice(1) + ' ' + year;
  },
  short = (s) => s.slice(8, 10) + '/' + s.slice(5, 7);
export function notify(text, { brief = false } = {}) {
  const toast = $('toast');
  clearTimeout(toastTimer);
  toastFade?.cancel();
  toast.classList.toggle('brief', brief);
  toast.textContent = text;
  const duration = brief ? 1800 : 5000;
  if (brief && toast.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    toastFade = toast.animate([{ opacity: 1 }, { opacity: 0 }], {
      delay: duration - 200,
      duration: 200,
      easing: 'ease-out',
      fill: 'forwards',
    });
  }
  toastTimer = setTimeout(() => {
    toast.textContent = '';
    toastFade?.cancel();
    toastFade = null;
  }, duration);
}
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function svgIcon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.classList.add('vector-icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', 'assets/icons/carbon.svg#' + name);
  svg.append(use);
  return svg;
}
export const categoryIcon = (name) => svgIcon(iconMap[name]);

export function animateMonth(element, direction = 1) {
  if (!element.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const animation of element.getAnimations()) {
    if (animation.id === 'month') animation.cancel();
  }
  element.animate(
    [
      { opacity: 0.5, transform: 'translateX(' + 8 * direction + 'px)' },
      { opacity: 1, transform: 'none' },
    ],
    { id: 'month', duration: 200, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
  );
}

export function bindPicker(input, onChange) {
  input.addEventListener('change', onChange);
  // Navegadores sem seletor de mês tratam o controle como texto.
  if (input.type === 'text') {
    input.classList.add('month-fallback');
    input.placeholder = 'AAAA-MM';
    input.title = 'Digite o ano e o mês no formato AAAA-MM';
    input.maxLength = 7;
    input.pattern = '[0-9]{4}-(0[1-9]|1[0-2])';
    input.addEventListener('focus', () => input.select());
    return;
  }
  input.addEventListener('click', () => {
    try {
      input.showPicker?.();
    } catch {
      /* O controle nativo continua disponível. */
    }
  });
}
