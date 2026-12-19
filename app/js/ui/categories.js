import * as B from '../domain/model.js';
import { iconNames } from '../domain/icons.js';
import { $, el, svgIcon, categoryIcon, notify } from './common.js';
export function setupCategories({ state, financial, mutate, reviewRevision, updateStatus }) {
  let selectedIcon = 'tag';
  let categoryRevision;
  function actionIcon(icon, label, fn) {
    const b = el('button', 'category-action');
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.append(svgIcon(icon));
    b.onclick = fn;
    if (icon === 'trash-can') b.dataset.write = '';
    return b;
  }
  function renderCategories() {
    const income = state.categoryKind === 'income';
    $('categoryPanel').className = 'panel category-panel ' + state.categoryKind;
    $('categoryHeading').textContent = income ? 'Categorias de entradas' : 'Categorias de gastos';
    document
      .querySelectorAll('[data-category-kind]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.categoryKind === state.categoryKind)),
      );
    const rows = state.data.categories
      .filter((c) => c.kind === state.categoryKind && !c.archived)
      .map((c) => {
        const row = el('div', 'category-row'),
          symbol = el('span', 'category-symbol');
        symbol.append(categoryIcon(c.icon));
        row.append(
          symbol,
          el('span', 'category-name', c.name),
          actionIcon('edit', 'Editar ' + c.name, () => openCategory(c)),
          actionIcon('trash-can', 'Excluir ' + c.name, async () => {
            if (
              confirm(
                'Excluir ' +
                  c.name +
                  ' do cadastro? A categoria não ficará disponível para novos lançamentos. Os registros existentes e os relatórios serão preservados.',
              )
            )
              try {
                await mutate(state.revision, async () => {
                  const revision = await financial.categoryVersion(c.id);
                  return () => financial.archiveCategory(c.id, revision);
                });
              } catch (err) { notify(err.message); }
          }),
        );
        return row;
      });
    const other = el('div', 'category-row'),
      symbol = el('span', 'category-symbol'),
      desc = el('span', 'category-name');
    symbol.append(categoryIcon('ellipsis'));
    desc.append(el('span', null, 'Outros'), el('span', 'group-note', 'Sem categoria atribuída'));
    other.append(symbol, desc, svgIcon('locked'));
    $('categoryList').replaceChildren(...rows, other);
  }
  const normalizeIconSearch = (s) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR');
  function renderIconPicker() {
    const picker = $('iconPicker'),
      query = normalizeIconSearch($('iconSearch').value.trim());
    const matches = B.ICONS.filter(
      (x) => x !== 'ellipsis' && (!query || normalizeIconSearch(iconNames[x] + ' ' + x).includes(query)),
    );
    picker.replaceChildren(
      ...matches.map((icon) => {
        const b = el('button', 'picker-icon');
        b.type = 'button';
        b.title = iconNames[icon];
        b.setAttribute('aria-label', iconNames[icon]);
        b.setAttribute('aria-pressed', String(icon === selectedIcon));
        b.append(categoryIcon(icon));
        b.onclick = () => {
          selectedIcon = icon;
          for (const x of picker.children) x.setAttribute('aria-pressed', String(x === b));
        };
        return b;
      }),
    );
    $('iconEmpty').hidden = matches.length > 0;
  }
  $('iconSearch').oninput = () => {
    renderIconPicker();
    $('iconPicker').scrollTop = 0;
  };
  function openCategory(c) {
    if (document.querySelector('#retryWrite:not([hidden])')) return;
    categoryRevision = state.revision;
    $('categoryTitle').textContent = c ? 'Editar categoria' : 'Nova categoria';
    $('categoryType').textContent =
      state.categoryKind === 'income' ? 'Categoria de entrada' : 'Categoria de gasto';
    $('categoryId').value = c?.id || '';
    $('categoryName').value = c?.name || '';
    selectedIcon = c?.icon || 'tag';
    $('iconSearch').value = '';
    $('categoryError').textContent = '';
    renderIconPicker();
    $('categoryDialog').showModal();
    updateStatus();
    $('iconPicker').scrollTop = 0;
    const selected = $('iconPicker').querySelector('[aria-pressed=true]');
    if (selected) {
      const grid = $('iconPicker');
      grid.scrollTop = Math.max(
        0,
        selected.offsetTop - grid.clientHeight / 2 + selected.offsetHeight / 2,
      );
    }
  }
  $('newCategory').onclick = () => openCategory();
  document.querySelectorAll('[data-category-kind]').forEach(
    (b) =>
      (b.onclick = () => {
        state.categoryKind = b.dataset.categoryKind;
        renderCategories();
        updateStatus();
      }),
  );
  $('categoryForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const id = $('categoryId').value,
        previous = state.data.categories.find((c) => c.id === id);
      const color =
        previous?.color ||
        B.COLORS[
          state.data.categories.filter((c) => c.kind === state.categoryKind).length % B.COLORS.length
        ];
      const category = {
          id: id || 'draft',
          name: $('categoryName').value.trim(),
          icon: selectedIcon,
          kind: state.categoryKind,
          color,
          archived: false,
      };
      B.saveCategory(state.data, category);
      categoryRevision = reviewRevision(categoryRevision, previous ? previous.name + ', ' + previous.icon :
        id ? 'categoria indisponível' : 'nova categoria');
      await mutate(categoryRevision, async () => {
        const version = id ? await financial.categoryVersion(id) : await financial.creationVersion();
        return () => id ? financial.updateCategory(id, version, category) : financial.createCategory(category, version);
      }, () => {
        $('categoryDialog').close();
        notify('Categoria salva.');
      });
    } catch (err) {
      $('categoryError').textContent = err.message;
    }
  };
  return renderCategories;
}
