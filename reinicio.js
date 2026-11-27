// ============================================================
// reinicio.js — inicia um novo período de histórico (protegido)
// Não apaga nem altera itens ou estoque: grava a data de início em
// settings/app e o app passa a ignorar movimentações anteriores.
// ============================================================
import { doc, Timestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { app, save, openModal, confirmDialog, BTN_PRIMARY, BTN_SECONDARY } from './comum.js';

// Somente o resumo criptográfico (SHA-256) da senha
const PASSWORD_HASH = '7da065200c4c30a0dede3a26f20def69d20eb5b212f69f2e09cb2028c133c06c';

async function sha256(text) {
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function askPassword() {
  return new Promise(resolve => {
    let result = false;
    const m = openModal('Senha de autorização', `
      <form novalidate>
        <label class="form-label" for="reset-password">Digite a senha para continuar</label>
        <input type="password" id="reset-password" class="form-input mb-4" inputmode="numeric" autocomplete="off">
        <div class="flex gap-3">
          <button type="button" data-close class="${BTN_SECONDARY}">CANCELAR</button>
          <button type="submit" class="${BTN_PRIMARY}">CONTINUAR</button>
        </div>
      </form>`, { onClose: () => resolve(result) });
    const input = m.body.querySelector('input');
    setTimeout(() => input.focus(), 100);
    m.body.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        result = await sha256(input.value) === PASSWORD_HASH;
        if (!result) app.showToast('Senha incorreta. Nenhum dado foi alterado.', 'error', 4000);
      } catch {
        app.showToast('Não foi possível validar a senha. Abra o app por HTTPS.', 'error', 5000);
      }
      m.close();
    });
  });
}

export async function resetHistory() {
  if (!await confirmDialog('⚠️ ATENÇÃO',
    'Esta operação irá reiniciar o histórico utilizado para os relatórios.\nO estoque atual, os itens cadastrados, as categorias e os pedidos NÃO serão apagados.',
    'CONTINUAR')) return;
  if (!await askPassword()) return;
  if (!await confirmDialog('⚠️ CONFIRMAÇÃO FINAL', 'Deseja realmente iniciar um novo período de histórico?', 'REINICIAR HISTÓRICO', { danger: true })) return;
  save([['merge', doc(app.db, 'settings', 'app'), {
    historyStartAt: Timestamp.now(), historyResetBy: app.getResponsible()
  }]], 'Novo período de histórico iniciado.');
}
