// ============================================================
// itens-base.js — catálogo de materiais do almoxarifado
// O catálogo inicial fica no código; alterações vão para "baseItems".
// ============================================================
import { collection, doc } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { app, esc, norm, save, openModal, confirmDialog, emptyState, unitOptions, BTN_PRIMARY, BTN_SECONDARY } from './comum.js';
import { DEFAULT_BASE_ITEMS } from './catalogo.js';
import { categoryNameById, categoryIdByName, categoryOptions, categoryBadge, matchesCategory, refreshSelect } from './categorias.js';
import { photoField } from './fotos.js';

let overrides = {};
let addToStock = () => {};

export function setBaseItemDocs(docs) {
  overrides = Object.fromEntries(docs.map(d => [d.id, d]));
}

export function getBaseItems() {
  const map = new Map(DEFAULT_BASE_ITEMS.map(b => [b.id, { ...b }]));
  Object.values(overrides).forEach(d => map.set(d.id, { ...map.get(d.id), ...d }));
  return [...map.values()].filter(b => !b.deleted && b.name)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function baseItemOp(b) {
  return ['set', doc(app.db, 'baseItems', b.id), {
    name: b.name, categoryId: b.categoryId || '', unit: b.unit || 'un',
    minStock: b.minStock || 0, photo: b.photo || '', note: b.note || '', deleted: !!b.deleted
  }];
}

export function renderBaseItems() {
  const list = document.getElementById('base-list');
  const filter = document.getElementById('base-filter-category');
  if (!list) return;
  refreshSelect(filter, { all: categoryOptions('', { all: true }) });
  const term = norm(document.getElementById('base-search').value);
  const inStock = new Set(app.items.map(i => norm(i.name)));
  const found = getBaseItems().filter(b =>
    (!term || norm(b.name).includes(term)) && matchesCategory(categoryNameById(b.categoryId), filter.value));
  document.getElementById('base-count').textContent = `${found.length} item(ns)`;
  list.innerHTML = found.length ? found.map(b => `
    <div class="card-item p-3 flex gap-3">
      ${b.photo ? `<img src="${esc(b.photo)}" alt="" class="w-14 h-14 rounded-xl object-cover flex-shrink-0">`
        : '<div class="w-14 h-14 rounded-xl bg-hospital-50 flex items-center justify-center text-xl flex-shrink-0">📋</div>'}
      <div class="flex-1 min-w-0">
        <h3 class="font-semibold text-sm text-slate-800 leading-tight">${esc(b.name)}</h3>
        <div class="my-1">${categoryBadge(categoryNameById(b.categoryId))}</div>
        <p class="text-xs text-slate-400">${esc(b.unit)} · mín: ${b.minStock || 0}${inStock.has(norm(b.name)) ? ' · <span class="text-emerald-600 font-semibold">já no estoque</span>' : ''}</p>
        ${b.note ? `<p class="text-xs text-slate-500">${esc(b.note)}</p>` : ''}
        <div class="flex flex-wrap gap-2 mt-2 text-xs font-semibold">
          <button data-base="add" data-id="${esc(b.id)}" class="px-3 py-2 rounded-lg bg-hospital-600 text-white">+ Estoque</button>
          <button data-base="edit" data-id="${esc(b.id)}" class="px-3 py-2 rounded-lg bg-slate-100 text-slate-600">Editar</button>
          <button data-base="delete" data-id="${esc(b.id)}" class="px-3 py-2 rounded-lg bg-red-50 text-red-600">Excluir</button>
        </div>
      </div>
    </div>`).join('') : emptyState('Nenhum item-base encontrado');
}

function editBaseItem(id) {
  const b = id ? getBaseItems().find(x => x.id === id) : { unit: 'un', minStock: 0 };
  if (!b) return;
  const m = openModal(id ? 'Editar item-base' : 'Novo item-base', `
    <form class="space-y-4" novalidate>
      <div data-photo></div>
      <div><label class="form-label" for="base-name">Nome *</label>
        <input id="base-name" class="form-input" value="${esc(b.name)}"></div>
      <div class="grid grid-cols-2 gap-3">
        <div><label class="form-label" for="base-category">Categoria</label>
          <select id="base-category" class="form-input">${categoryOptions(categoryNameById(b.categoryId))}</select></div>
        <div><label class="form-label" for="base-unit">Unidade</label>
          <select id="base-unit" class="form-input">${unitOptions(b.unit)}</select></div>
      </div>
      <div><label class="form-label" for="base-min">Estoque Mínimo</label>
        <input type="number" id="base-min" class="form-input" min="0" inputmode="numeric" value="${b.minStock || 0}"></div>
      <div><label class="form-label" for="base-note">Observação</label>
        <textarea id="base-note" class="form-input" rows="2">${esc(b.note)}</textarea></div>
      <div class="flex gap-3">
        <button type="button" data-close class="${BTN_SECONDARY}">Cancelar</button>
        <button type="submit" class="${BTN_PRIMARY}">💾 Salvar</button>
      </div>
    </form>`);
  const photo = photoField(m.body.querySelector('[data-photo]'));
  photo.set(b.photo);
  const v = s => m.body.querySelector(s).value.trim();
  m.body.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    if (!v('#base-name')) return app.showToast('Informe o nome do item.', 'error');
    const op = baseItemOp({
      id: id || doc(collection(app.db, 'baseItems')).id,
      name: v('#base-name'), categoryId: categoryIdByName(v('#base-category')), unit: v('#base-unit'),
      minStock: Math.max(0, parseInt(v('#base-min')) || 0), photo: photo.get(), note: v('#base-note')
    });
    if (save([op], 'Item-base salvo.')) { m.close(); app.render(); }
  });
}

export function initBaseItems(onAddToStock) {
  addToStock = onAddToStock;
  document.getElementById('base-search').addEventListener('input', renderBaseItems);
  document.getElementById('base-filter-category').addEventListener('change', renderBaseItems);
  document.getElementById('btn-new-base').addEventListener('click', () => editBaseItem());
  document.getElementById('base-list').addEventListener('click', async e => {
    const btn = e.target.closest('[data-base]');
    if (!btn) return;
    const b = getBaseItems().find(x => x.id === btn.dataset.id);
    if (!b) return;
    if (btn.dataset.base === 'edit') return editBaseItem(b.id);
    if (btn.dataset.base === 'delete') {
      if (await confirmDialog('Excluir item-base', `Excluir "${b.name}" do catálogo?\nO estoque não é alterado.`, 'Excluir', { danger: true })) {
        save([baseItemOp({ ...b, deleted: true })], 'Item-base excluído.');
        app.render();
      }
      return;
    }
    if (app.items.some(i => norm(i.name) === norm(b.name)) &&
        !await confirmDialog('Item já cadastrado', `Já existe "${b.name}" no estoque. Cadastrar outro mesmo assim?`, 'Cadastrar outro')) return;
    addToStock({ ...b, category: categoryNameById(b.categoryId) });
  });
}
