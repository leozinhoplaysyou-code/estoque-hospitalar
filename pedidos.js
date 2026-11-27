// ============================================================
// pedidos.js — pedidos de materiais (coleção "orders")
// ============================================================
import { collection, doc, Timestamp, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { app, esc, norm, toDate, qtyText, save, openModal, confirmDialog, emptyState, BTN_PRIMARY, BTN_SECONDARY } from './comum.js';

let orders = [];
let statusFilter = '';

export function setOrderDocs(docs) {
  orders = docs.sort((a, b) => (b.number - a.number) || (toDate(b.createdAt) - toDate(a.createdAt)));
}

const orderLabel = n => `Pedido #${String(n).padStart(3, '0')}`;
const dateTime = v => v ? `${toDate(v).toLocaleDateString('pt-BR')} ${toDate(v).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '-';

export function renderOrders() {
  const list = document.getElementById('orders-list');
  if (!list) return;
  document.querySelectorAll('[data-order-filter]').forEach(b => {
    const on = b.dataset.orderFilter === statusFilter;
    b.className = `flex-1 py-2 rounded-xl text-sm font-semibold ${on ? 'bg-hospital-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`;
  });
  const found = orders.filter(o => !statusFilter || o.status === statusFilter);
  list.innerHTML = found.length ? found.map(o => {
    const done = o.status === 'entregue';
    return `
    <div class="suggestion-card mb-3" style="border-left-color:${done ? 'var(--success)' : '#EAB308'}">
      <div class="flex items-center justify-between gap-2 mb-2">
        <h3 class="font-semibold text-slate-800">${orderLabel(o.number)}</h3>
        <span class="badge ${done ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${done ? '🟢 ENTREGUE' : '🟡 PENDENTE'}</span>
      </div>
      <table class="w-full text-sm mb-2">
        <thead><tr class="text-xs text-slate-400 text-left"><th class="py-1 font-medium">Item</th><th class="py-1 font-medium text-right">Quantidade</th></tr></thead>
        <tbody>${(o.items || []).map(i => `<tr class="border-t border-slate-100"><td class="py-1.5 pr-2">${esc(i.name)}</td><td class="py-1.5 text-right whitespace-nowrap">${esc(qtyText(i.quantity, i.unit))}</td></tr>`).join('')}</tbody>
      </table>
      <p class="text-xs text-slate-500">Pedido em ${dateTime(o.createdAt)} · ${esc(o.createdBy || '-')}</p>
      ${done ? `<p class="text-xs text-emerald-700">Entregue em ${dateTime(o.deliveredAt)} · ${esc(o.deliveredBy || '-')}</p>` : ''}
      ${o.note ? `<p class="text-xs text-slate-600 mt-1">📝 ${esc(o.note)}</p>` : ''}
      ${done ? '' : `<button data-deliver="${esc(o.id)}" class="${BTN_PRIMARY} w-full mt-3">✓ CONFIRMAR ENTREGA</button>`}
    </div>`;
  }).join('') : emptyState('Nenhum pedido encontrado', statusFilter ? '' : 'Toque em "Novo pedido" para registrar o primeiro.');
}

function newOrder() {
  if (!app.items.length) return app.showToast('Cadastre itens no estoque antes de criar um pedido.', 'warning');
  const chosen = new Map(); // itemId -> quantidade
  const m = openModal('Novo pedido', `
    <label class="form-label" for="order-search">Selecione os itens do estoque</label>
    <input type="search" id="order-search" class="form-input mb-2" placeholder="Buscar item...">
    <div data-options class="max-h-44 overflow-y-auto rounded-xl border border-slate-100 mb-3"></div>
    <div data-chosen class="mb-3"></div>
    <label class="form-label" for="order-note">Observação</label>
    <textarea id="order-note" class="form-input mb-4" rows="2"></textarea>
    <div class="flex gap-3">
      <button type="button" data-close class="${BTN_SECONDARY}">Cancelar</button>
      <button type="button" data-save class="${BTN_PRIMARY}">Salvar pedido</button>
    </div>`);
  const $ = s => m.body.querySelector(s);
  const drawOptions = () => {
    const term = norm($('#order-search').value);
    const found = app.items.filter(i => !chosen.has(i.id) && (!term || norm(i.name).includes(term)));
    $('[data-options]').innerHTML = found.length ? found.map(i => `
      <button type="button" data-pick="${esc(i.id)}" class="w-full flex justify-between gap-2 text-left px-3 py-2.5 text-sm border-b border-slate-50 hover:bg-hospital-50">
        <span>+ ${esc(i.name)}</span><span class="text-slate-400 whitespace-nowrap">atual: ${i.currentStock || 0} ${esc(i.unit)}</span>
      </button>`).join('') : '<p class="text-sm text-slate-400 p-3 text-center">Nenhum item disponível.</p>';
  };
  const drawChosen = () => {
    $('[data-chosen]').innerHTML = [...chosen].map(([id, qty]) => {
      const i = app.items.find(x => x.id === id);
      return i ? `<div class="flex items-center gap-2 mb-2">
        <span class="flex-1 text-sm font-medium">${esc(i.name)} <span class="text-slate-400">(${esc(i.unit)})</span></span>
        <input type="number" min="1" step="1" inputmode="numeric" data-qty="${esc(id)}" value="${esc(qty)}" class="form-input py-2 text-center" style="width:90px" aria-label="Quantidade de ${esc(i.name)}">
        <button type="button" data-unpick="${esc(id)}" class="p-2 rounded-lg bg-red-50 text-red-500" aria-label="Remover">✕</button>
      </div>` : '';
    }).join('');
  };
  drawOptions();
  $('#order-search').addEventListener('input', drawOptions);
  m.body.addEventListener('input', e => { if (e.target.dataset.qty) chosen.set(e.target.dataset.qty, e.target.value); });
  m.body.addEventListener('click', e => {
    const pick = e.target.closest('[data-pick]');
    const unpick = e.target.closest('[data-unpick]');
    if (pick) chosen.set(pick.dataset.pick, 1);
    if (unpick) chosen.delete(unpick.dataset.unpick);
    if (pick || unpick) { drawChosen(); drawOptions(); }
    if (!e.target.closest('[data-save]')) return;
    const lines = [...chosen].map(([id, qty]) => {
      const i = app.items.find(x => x.id === id);
      return i && { itemId: id, name: i.name, unit: i.unit || 'un', category: i.category || '', quantity: Number(qty) };
    }).filter(Boolean);
    if (!lines.length) return app.showToast('Adicione pelo menos um item.', 'error');
    if (lines.some(l => !Number.isInteger(l.quantity) || l.quantity <= 0)) return app.showToast('Informe quantidades inteiras maiores que zero.', 'error');
    const number = orders.reduce((max, o) => Math.max(max, o.number || 0), 0) + 1;
    const ok = save([['set', doc(collection(app.db, 'orders')), {
      number, items: lines, note: $('#order-note').value.trim(), status: 'pendente',
      createdAt: Timestamp.now(), createdBy: app.getResponsible(), deliveredAt: null, deliveredBy: ''
    }]], `${orderLabel(number)} salvo.`);
    if (ok) m.close();
  });
}

export function initOrders() {
  document.getElementById('btn-new-order').addEventListener('click', newOrder);
  document.getElementById('section-pedidos').addEventListener('click', async e => {
    const filter = e.target.closest('[data-order-filter]');
    if (filter) { statusFilter = filter.dataset.orderFilter; return renderOrders(); }
    const btn = e.target.closest('[data-deliver]');
    if (!btn) return;
    const order = orders.find(o => o.id === btn.dataset.deliver);
    if (!order || order.status === 'entregue') return;
    if (!await confirmDialog('Confirmar entrega', `Confirmar a entrega do ${orderLabel(order.number)}?\n\nAs quantidades dos itens serão adicionadas automaticamente ao estoque.`, 'CONFIRMAR ENTREGA')) return;
    const currentOrder = orders.find(o => o.id === order.id);
    if (!currentOrder || currentOrder.status === 'entregue') return;

    const ops = [
      ['update', doc(app.db, 'orders', currentOrder.id), {
        status: 'entregue', deliveredAt: Timestamp.now(), deliveredBy: app.getResponsible()
      }]
    ];
    const stockById = new Map();
    let missingCount = 0;

    for (const line of (currentOrder.items || [])) {
      const qty = Number(line.quantity);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      const item = app.items.find(i => i.id === line.itemId);
      if (!item) {
        missingCount++;
        continue;
      }
      const before = stockById.has(item.id) ? stockById.get(item.id) : (item.currentStock || 0);
      const after = before + qty;
      stockById.set(item.id, after);
      ops.push([
        'set',
        doc(collection(app.db, 'movements')),
        app.movementData({ ...item, name: item.name || line.name }, item.id, 'entrada', qty, before, after, '', `Entrega do ${orderLabel(currentOrder.number)}`)
      ]);
    }

    for (const [itemId, after] of stockById) {
      ops.push(['update', doc(app.db, 'items', itemId), { currentStock: after, updatedAt: serverTimestamp() }]);
    }

    const msg = missingCount > 0
      ? `${orderLabel(currentOrder.number)} entregue. Estoque atualizado (${missingCount} item(ns) não encontrado(s) no cadastro).`
      : `${orderLabel(currentOrder.number)} marcado como entregue e estoque atualizado.`;
    save(ops, msg);
  });
}
