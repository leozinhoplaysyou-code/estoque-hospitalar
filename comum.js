// ============================================================
// comum.js — estado compartilhado e utilitários dos módulos
// ============================================================
import { writeBatch } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

export const app = {
  db: null,
  items: [],
  historyStart: null,        // Date do último reinício de histórico (ou null)
  getResponsible: () => 'Não informado',
  showToast: () => {},
  render: () => {},
  watchers: new Set()        // janelas abertas que se atualizam com o banco
};

export const UNITS = [
  ['un', 'Unidade (un)', 'unidade', 'unidades'],
  ['cx', 'Caixa (cx)', 'caixa', 'caixas'],
  ['pct', 'Pacote (pct)', 'pacote', 'pacotes'],
  ['frasco', 'Frasco', 'frasco', 'frascos'],
  ['rolo', 'Rolo', 'rolo', 'rolos'],
  ['par', 'Par', 'par', 'pares']
];

export function qtyText(qty, unit) {
  const u = UNITS.find(x => x[0] === unit);
  return `${qty.toLocaleString('pt-BR')} ${u ? (qty === 1 ? u[2] : u[3]) : (unit || 'un')}`;
}

export function unitOptions(selected = 'un') {
  return UNITS.map(([v, label]) => `<option value="${v}" ${v === selected ? 'selected' : ''}>${label}</option>`).join('');
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function norm(text) {
  return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export function slug(text) {
  return norm(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Data local no formato AAAA-MM-DD (sem conversão para UTC)
export function localISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function toDate(value) {
  if (!value) return null;
  return value.toDate ? value.toDate() : new Date(value);
}

export function writeError(error) {
  console.error('Erro ao gravar no banco:', error);
  app.showToast(error?.code === 'permission-denied'
    ? 'O banco recusou a gravação. Confira as regras do Firestore (veja o LEIA-ME).'
    : 'Não foi possível salvar. Tente novamente.', 'error', 6000);
}

// Grava várias operações juntas. Não espera o servidor: o Firestore aplica
// na hora no cache local (funciona offline) e sincroniza quando houver rede.
// ops: ['set' | 'merge' | 'update' | 'delete', ref, dados]
export function save(ops, successMessage) {
  try {
    for (let i = 0; i < ops.length; i += 450) {
      const batch = writeBatch(app.db);
      ops.slice(i, i + 450).forEach(([type, ref, data]) => {
        if (type === 'delete') batch.delete(ref);
        else if (type === 'update') batch.update(ref, data);
        else if (type === 'merge') batch.set(ref, data, { merge: true });
        else batch.set(ref, data);
      });
      batch.commit().catch(writeError);
    }
    if (successMessage) app.showToast(successMessage, 'success');
    return true;
  } catch (error) {
    writeError(error);
    return false;
  }
}

// Janela no mesmo padrão visual dos modais existentes
export function openModal(title, bodyHtml, { onClose } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay modal-active';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <div class="modal-content">
      <div class="modal-handle sm:hidden"></div>
      <div class="flex items-center justify-between gap-3 mb-4">
        <h2 class="text-lg font-bold text-slate-800">${esc(title)}</h2>
        <button type="button" data-close class="p-2 hover:bg-slate-100 rounded-xl text-slate-400" aria-label="Fechar">✕</button>
      </div>
      <div data-body>${bodyHtml}</div>
    </div>`;
  document.body.appendChild(overlay);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    overlay.remove();
    onClose?.();
  };
  overlay.addEventListener('click', e => {
    if (e.target === overlay || e.target.closest('[data-close]')) close();
  });
  return { el: overlay, body: overlay.querySelector('[data-body]'), close };
}

export const BTN_PRIMARY = 'flex-1 py-3 px-4 rounded-xl bg-hospital-600 text-white font-semibold hover:bg-hospital-700 transition text-sm';
export const BTN_SECONDARY = 'flex-1 py-3 px-4 rounded-xl border-2 border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 transition text-sm';
export const BTN_DANGER = 'flex-1 py-3 px-4 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700 transition text-sm';

// Confirmação: resolve true/false
export function confirmDialog(title, message, okLabel = 'Confirmar', { danger = false } = {}) {
  return new Promise(resolve => {
    let result = false;
    const m = openModal(title, `
      <p class="text-sm text-slate-600 mb-5 whitespace-pre-line">${esc(message)}</p>
      <div class="flex gap-3">
        <button type="button" data-close class="${BTN_SECONDARY}">CANCELAR</button>
        <button type="button" data-ok class="${danger ? BTN_DANGER : BTN_PRIMARY}">${esc(okLabel)}</button>
      </div>`, { onClose: () => resolve(result) });
    m.body.querySelector('[data-ok]').addEventListener('click', () => { result = true; m.close(); });
  });
}

export function emptyState(title, subtitle = '') {
  return `<div class="col-span-full text-center py-10">
    <p class="text-slate-400 font-medium">${esc(title)}</p>
    ${subtitle ? `<p class="text-sm text-slate-400 mt-1">${esc(subtitle)}</p>` : ''}
  </div>`;
}
