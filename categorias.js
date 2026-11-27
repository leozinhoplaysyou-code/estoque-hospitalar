// ============================================================
// categorias.js — categorias de materiais
// Padrões ficam no código; criações, edições e exclusões vão para a
// coleção "categories" (um documento por categoria alterada).
// ============================================================
import { collection, doc } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { app, esc, norm, save, openModal, BTN_PRIMARY, BTN_SECONDARY, BTN_DANGER } from './comum.js';
import { DEFAULT_CATEGORIES } from './catalogo.js';
import { getBaseItems, baseItemOp } from './itens-base.js';

let overrides = {};
export const NONE = '__none__';

export function setCategoryDocs(docs) {
  overrides = Object.fromEntries(docs.map(d => [d.id, d]));
}

export function getCategories() {
  const map = new Map(DEFAULT_CATEGORIES.map(c => [c.id, { ...c }]));
  Object.values(overrides).forEach(d => map.set(d.id, { ...map.get(d.id), ...d }));
  return [...map.values()].filter(c => !c.deleted && c.name);
}

// Inclui nomes usados por itens que não estejam na lista, para nada ficar oculto
export function getCategoryNames() {
  const names = getCategories().map(c => c.name);
  app.items.forEach(i => { if (i.category && !names.includes(i.category)) names.push(i.category); });
  return names;
}

export const categoryNameById = id => getCategories().find(c => c.id === id)?.name || '';
export const categoryIdByName = name => getCategories().find(c => c.name === name)?.id || '';
export const categoryIcon = name => getCategories().find(c => c.name === name)?.icon || '';

const COLORS = {
  'Descartáveis': ['bg-blue-100', 'text-blue-700', '#3B82F6'],
  'Curativos': ['bg-purple-100', 'text-purple-700', '#8B5CF6'],
  'EPIs': ['bg-amber-100', 'text-amber-700', '#F59E0B'],
  'Medicamentos': ['bg-emerald-100', 'text-emerald-700', '#059669'],
  'Outros': ['bg-slate-100', 'text-slate-600', '#94A3B8']
};
const PALETTE = [
  ['bg-blue-100', 'text-blue-700', '#3B82F6'], ['bg-purple-100', 'text-purple-700', '#8B5CF6'],
  ['bg-amber-100', 'text-amber-700', '#F59E0B'], ['bg-emerald-100', 'text-emerald-700', '#059669'],
  ['bg-rose-100', 'text-rose-700', '#E11D48'], ['bg-cyan-100', 'text-cyan-700', '#0891B2'],
  ['bg-indigo-100', 'text-indigo-700', '#4F46E5'], ['bg-lime-100', 'text-lime-700', '#65A30D']
];

export function categoryColor(name) {
  if (!name) return { bg: 'bg-slate-100', text: 'text-slate-600', hex: '#94A3B8' };
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0);
  const [bg, text, hex] = COLORS[name] || PALETTE[hash % PALETTE.length];
  return { bg, text, hex };
}

export function categoryBadge(name) {
  const c = categoryColor(name);
  return `<span class="badge ${c.bg} ${c.text}">${esc(`${categoryIcon(name)} ${name || 'Sem categoria'}`.trim())}</span>`;
}

export function categoryOptions(selected = '', { all = false } = {}) {
  const names = getCategoryNames();
  const opt = (value, label) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
  return (all ? opt('', 'Todas as categorias') + opt(NONE, 'Sem categoria') : opt('', 'Sem categoria')) +
    names.map(n => opt(n, `${categoryIcon(n)} ${n}`.trim())).join('');
}

// Atualiza um <select> mantendo a escolha atual
export function refreshSelect(select, options) {
  if (!select || select.dataset.html === options.all) return;
  const value = select.value;
  select.innerHTML = options.all;
  select.dataset.html = options.all;
  select.value = [...select.options].some(o => o.value === value) ? value : '';
}

export function matchesCategory(itemCategory, filter) {
  if (!filter) return true;
  if (filter === NONE) return !itemCategory;
  return itemCategory === filter;
}

// ---------------- Telas ----------------
export function openCategories() {
  let draw = () => {};
  const m = openModal('Categorias', `
    <button type="button" data-new class="${BTN_PRIMARY} w-full mb-3">+ Nova categoria</button>
    <div data-list class="space-y-2"></div>`, { onClose: () => app.watchers.delete(draw) });
  const list = m.body.querySelector('[data-list]');
  draw = () => {
    const base = getBaseItems();
    const known = getCategories();
    list.innerHTML = known.map(c => {
      const count = app.items.filter(i => i.category === c.name).length;
      const baseCount = base.filter(b => b.categoryId === c.id).length;
      return `<div class="rounded-xl border border-slate-100 p-3">
        <p class="text-sm font-semibold text-slate-800">${esc(`${c.icon || ''} ${c.name}`.trim())}</p>
        ${c.description ? `<p class="text-xs text-slate-500">${esc(c.description)}</p>` : ''}
        <p class="text-xs text-slate-400 mb-2">${count} no estoque · ${baseCount} itens-base</p>
        <div class="flex gap-2 text-xs font-semibold">
          <button type="button" data-view="${esc(c.id)}" class="px-3 py-2 rounded-lg bg-hospital-50 text-hospital-700">Ver itens</button>
          <button type="button" data-edit="${esc(c.id)}" class="px-3 py-2 rounded-lg bg-slate-100 text-slate-600">Editar</button>
          <button type="button" data-delete="${esc(c.id)}" class="px-3 py-2 rounded-lg bg-red-50 text-red-600">Excluir</button>
        </div>
      </div>`;
    }).join('');
  };
  draw();
  app.watchers.add(draw);
  m.body.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-new')) editCategory(null);
    if (b.dataset.view) viewCategory(b.dataset.view);
    if (b.dataset.edit) editCategory(b.dataset.edit);
    if (b.dataset.delete) deleteCategory(b.dataset.delete);
  });
}

function viewCategory(id) {
  const c = getCategories().find(x => x.id === id);
  if (!c) return;
  const stock = app.items.filter(i => i.category === c.name);
  const base = getBaseItems().filter(b => b.categoryId === id);
  const ul = (list, extra) => list.length
    ? `<ul class="text-sm text-slate-700 divide-y divide-slate-100">${list.map(i => `<li class="py-1.5 flex justify-between gap-2"><span>${esc(i.name)}</span><span class="text-slate-400">${esc(extra(i))}</span></li>`).join('')}</ul>`
    : '<p class="text-sm text-slate-400">Nenhum item.</p>';
  openModal(`${c.icon || ''} ${c.name}`.trim(), `
    <h3 class="text-sm font-semibold text-slate-700 mb-1">No estoque (${stock.length})</h3>
    ${ul(stock, i => `${i.currentStock || 0} ${i.unit || 'un'}`)}
    <h3 class="text-sm font-semibold text-slate-700 mt-4 mb-1">Itens-base (${base.length})</h3>
    ${ul(base, i => i.unit || 'un')}`);
}

function editCategory(id) {
  const current = id ? getCategories().find(c => c.id === id) : {};
  if (!current) return;
  const m = openModal(id ? 'Editar categoria' : 'Nova categoria', `
    <form class="space-y-3" novalidate>
      <div><label class="form-label" for="cat-name">Nome *</label>
        <input id="cat-name" class="form-input" maxlength="60" value="${esc(current.name)}" placeholder="Ex: Materiais odontológicos"></div>
      <div><label class="form-label" for="cat-icon">Ícone (emoji, opcional)</label>
        <input id="cat-icon" class="form-input" maxlength="8" value="${esc(current.icon)}" placeholder="🦷"></div>
      <div><label class="form-label" for="cat-desc">Descrição (opcional)</label>
        <input id="cat-desc" class="form-input" maxlength="200" value="${esc(current.description)}"></div>
      <div class="flex gap-3 pt-2">
        <button type="button" data-close class="${BTN_SECONDARY}">Cancelar</button>
        <button type="submit" class="${BTN_PRIMARY}">Salvar categoria</button>
      </div>
    </form>`);
  m.body.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    const name = m.body.querySelector('#cat-name').value.trim();
    if (!name) return app.showToast('Informe o nome da categoria.', 'error');
    const duplicate = getCategoryNames().some(n => norm(n) === norm(name) && n !== current.name);
    if (duplicate) return app.showToast('Já existe uma categoria com esse nome.', 'error');
    const ref = id ? doc(app.db, 'categories', id) : doc(collection(app.db, 'categories'));
    const ops = [['merge', ref, {
      name,
      icon: m.body.querySelector('#cat-icon').value.trim(),
      description: m.body.querySelector('#cat-desc').value.trim(),
      deleted: false
    }]];
    // Renomear: atualiza os itens do estoque junto
    if (id && name !== current.name) {
      app.items.filter(i => i.category === current.name)
        .forEach(i => ops.push(['update', doc(app.db, 'items', i.id), { category: name }]));
    }
    if (save(ops, 'Categoria salva.')) m.close();
  });
}

function deleteCategory(id) {
  const c = getCategories().find(x => x.id === id);
  if (!c) return;
  const stock = app.items.filter(i => i.category === c.name);
  const base = getBaseItems().filter(b => b.categoryId === id);
  const linked = stock.length + base.length;
  const others = getCategories().filter(x => x.id !== id);
  const m = openModal('Excluir categoria', `
    <p class="text-sm text-slate-600 mb-3">Excluir <strong>${esc(c.name)}</strong>?</p>
    ${linked ? `
      <p class="alert-banner alert-banner-warning">Esta categoria tem ${stock.length} item(ns) no estoque e ${base.length} item(ns)-base. Nenhum item será apagado: transfira-os para outra categoria ou deixe-os temporariamente sem categoria.</p>
      <label class="form-label" for="cat-target">Destino dos itens</label>
      <select id="cat-target" class="form-input mb-4">
        <option value="">Deixar sem categoria</option>
        ${others.map(o => `<option value="${esc(o.id)}">Transferir para ${esc(o.name)}</option>`).join('')}
      </select>` : ''}
    <div class="flex gap-3">
      <button type="button" data-close class="${BTN_SECONDARY}">Cancelar</button>
      <button type="button" data-ok class="${BTN_DANGER}">Excluir categoria</button>
    </div>`);
  m.body.querySelector('[data-ok]').addEventListener('click', () => {
    const targetId = m.body.querySelector('#cat-target')?.value || '';
    const targetName = categoryNameById(targetId);
    const ops = [['merge', doc(app.db, 'categories', id), { name: c.name, deleted: true }]];
    stock.forEach(i => ops.push(['update', doc(app.db, 'items', i.id), { category: targetName }]));
    base.forEach(b => ops.push(baseItemOp({ ...b, categoryId: targetId })));
    if (save(ops, 'Categoria excluída. Os itens foram preservados.')) m.close();
  });
}
