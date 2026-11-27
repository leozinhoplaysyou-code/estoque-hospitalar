// ============================================================
// login.js — acesso por e-mail e senha (Firebase Authentication)
// ============================================================
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { waitForPendingWrites } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { app, confirmDialog } from './comum.js';

const $ = id => document.getElementById(id);
let auth = null;

const ERRORS = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/user-disabled': 'Este acesso foi desativado.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
  'auth/network-request-failed': 'Sem conexão. O primeiro acesso precisa de internet.',
  'auth/operation-not-allowed': 'Ative o login por E-mail/senha no console do Firebase.'
};

function show(view, message = '') {
  $('login-screen').classList.toggle('hidden', view === 'app');
  $('login-loading').classList.toggle('hidden', view !== 'loading');
  $('login-form').classList.toggle('hidden', view !== 'form');
  $('login-blocked').classList.toggle('hidden', view !== 'blocked');
  $('login-message').textContent = message;
  $('btn-logout').classList.toggle('hidden', view !== 'app');
}

// Usuário entrou, mas as regras do banco não o liberam
export function showBlocked() {
  if (!auth?.currentUser) return;
  $('login-uid').textContent = auth.currentUser.uid;
  $('login-email-current').textContent = auth.currentUser.email || '';
  show('blocked');
}

async function logout() {
  // Avisa se ainda houver alterações que não chegaram ao servidor
  const synced = await Promise.race([
    waitForPendingWrites(app.db).then(() => true, () => false),
    new Promise(resolve => setTimeout(() => resolve(false), 3000))
  ]);
  const message = synced
    ? 'Deseja sair deste aparelho?'
    : 'Há alterações ainda não sincronizadas. Conecte à internet antes de sair.\n\nSe sair agora, elas só serão enviadas quando este mesmo usuário entrar novamente neste aparelho.';
  if (!await confirmDialog('Sair', message, synced ? 'Sair' : 'Sair mesmo assim', { danger: !synced })) return;
  await signOut(auth);
}

export function initLogin(firebaseApp, onEnter) {
  auth = getAuth(firebaseApp);
  auth.languageCode = 'pt-BR';
  let entered = false;
  show('loading');

  onAuthStateChanged(auth, user => {
    if (user) {
      show('app');
      if (!entered) { entered = true; onEnter(); }
    } else if (entered) {
      location.reload(); // limpa os dados da tela ao sair
    } else {
      show('form');
    }
  });

  $('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('login-email').value.trim();
    const password = $('login-password').value;
    if (!email || !password) return show('form', 'Informe e-mail e senha.');
    $('btn-login').disabled = true;
    $('login-message').textContent = '';
    try {
      await signInWithEmailAndPassword(auth, email, password);
      $('login-password').value = '';
    } catch (error) {
      console.warn('Falha no login:', error.code);
      show('form', ERRORS[error.code] || 'Não foi possível entrar. Tente novamente.');
    } finally {
      $('btn-login').disabled = false;
    }
  });

  $('btn-forgot').addEventListener('click', async () => {
    const email = $('login-email').value.trim();
    if (!email) return show('form', 'Digite seu e-mail e toque novamente em "Esqueci minha senha".');
    try {
      await sendPasswordResetEmail(auth, email);
      show('form', 'Se o e-mail estiver cadastrado, você receberá um link para trocar a senha.');
    } catch (error) {
      show('form', ERRORS[error.code] || 'Não foi possível enviar o e-mail.');
    }
  });

  $('btn-logout').addEventListener('click', logout);
  $('btn-blocked-logout').addEventListener('click', () => signOut(auth));
  $('btn-blocked-retry').addEventListener('click', () => location.reload());
}
