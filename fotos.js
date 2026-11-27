// ============================================================
// fotos.js — foto por câmera ou galeria, com confirmação
// ============================================================
import { app, openModal, BTN_PRIMARY, BTN_SECONDARY } from './comum.js';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];

export function compressPhoto(file, maxWidth = 400, maxHeight = 400, quality = 0.6) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => resolve(drawCompressed(img, img.width, img.height, maxWidth, maxHeight, quality));
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function drawCompressed(source, width, height, maxWidth = 400, maxHeight = 400, quality = 0.6) {
  const ratio = Math.min(1, maxWidth / width, maxHeight / height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // fundo branco para PNG/WEBP transparentes
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

// Cria o campo de foto dentro de "container"; devolve { get, set }
export function photoField(container) {
  let value = '';
  const small = 'text-sm font-medium py-2.5 px-3 rounded-xl text-center transition border';
  container.innerHTML = `
    <label class="form-label">Foto do Item</label>
    <div class="flex items-center gap-4">
      <div class="w-20 h-20 flex-shrink-0 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden border-2 border-dashed border-slate-300">
        <img data-preview alt="Prévia da foto" class="w-full h-full object-cover hidden">
        <span data-placeholder class="text-2xl">📷</span>
      </div>
      <div class="flex-1 flex flex-col gap-2">
        <button type="button" data-add class="${small} bg-hospital-50 hover:bg-hospital-100 text-hospital-700 border-hospital-200">📷 Adicionar foto</button>
        <div data-choices class="hidden flex-col gap-2">
          <button type="button" data-camera class="${small} bg-hospital-50 text-hospital-700 border-hospital-200">📸 Tirar foto</button>
          <button type="button" data-gallery class="${small} bg-hospital-50 text-hospital-700 border-hospital-200">🖼️ Escolher da galeria</button>
        </div>
        <button type="button" data-remove class="${small} bg-red-50 text-red-600 border-red-100 hidden">🗑️ Remover foto</button>
        <p class="text-xs text-slate-400">JPG, PNG ou WEBP, comprimida automaticamente</p>
      </div>
    </div>
    <input type="file" data-input-camera accept="image/*" capture="environment" class="hidden">
    <input type="file" data-input-gallery accept="${ACCEPT.join(',')}" class="hidden">`;
  const q = s => container.querySelector(s);
  const choices = show => {
    q('[data-choices]').classList.toggle('hidden', !show);
    q('[data-choices]').classList.toggle('flex', show);
  };
  const set = photo => {
    value = photo || '';
    q('[data-preview]').classList.toggle('hidden', !value);
    q('[data-placeholder]').classList.toggle('hidden', !!value);
    if (value) q('[data-preview]').src = value; else q('[data-preview]').removeAttribute('src');
    q('[data-add]').textContent = value ? '🔄 Substituir foto' : '📷 Adicionar foto';
    q('[data-remove]').classList.toggle('hidden', !value);
    choices(false);
  };

  const confirmPhoto = (photo, retry) => {
    const m = openModal('Usar esta foto?', `
      <img src="${photo}" alt="Foto escolhida" class="w-full max-h-[50vh] object-contain rounded-xl bg-slate-100 mb-4">
      <div class="flex gap-3">
        <button type="button" data-retry class="${BTN_SECONDARY}">Trocar</button>
        <button type="button" data-ok class="${BTN_PRIMARY}">Usar esta foto</button>
      </div>`);
    m.body.querySelector('[data-ok]').addEventListener('click', () => { set(photo); m.close(); });
    m.body.querySelector('[data-retry]').addEventListener('click', () => { m.close(); retry(); });
  };

  const fromInput = (input, retry) => async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!ACCEPT.includes(file.type)) return app.showToast('Use uma imagem JPG, PNG ou WEBP.', 'error');
    try { confirmPhoto(await compressPhoto(file), retry); }
    catch { app.showToast('Erro ao carregar foto.', 'error'); }
  };

  const pickGallery = () => q('[data-input-gallery]').click();
  const takePhoto = () => {
    // Celular/tablet: câmera nativa. Computador: webcam dentro do app.
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (touch || !navigator.mediaDevices?.getUserMedia) return q('[data-input-camera]').click();
    openWebcam(photo => confirmPhoto(photo, takePhoto), pickGallery);
  };

  q('[data-input-camera]').addEventListener('change', fromInput(q('[data-input-camera]'), takePhoto));
  q('[data-input-gallery]').addEventListener('change', fromInput(q('[data-input-gallery]'), pickGallery));
  q('[data-add]').addEventListener('click', () => choices(q('[data-choices]').classList.contains('hidden')));
  q('[data-camera]').addEventListener('click', takePhoto);
  q('[data-gallery]').addEventListener('click', pickGallery);
  q('[data-remove]').addEventListener('click', () => set(''));
  return { get: () => value, set };
}

function openWebcam(onPhoto, pickGallery) {
  let stream = null;
  let closed = false;
  const stop = () => stream?.getTracks().forEach(t => t.stop());
  const m = openModal('Tirar foto', `
    <video autoplay playsinline muted class="w-full rounded-xl bg-slate-900 mb-4" style="min-height:200px"></video>
    <div class="flex gap-3">
      <button type="button" data-file class="${BTN_SECONDARY}">Escolher arquivo</button>
      <button type="button" data-shot class="${BTN_PRIMARY}" disabled>📸 Capturar</button>
    </div>`, { onClose: () => { closed = true; stop(); } });
  const video = m.body.querySelector('video');
  const shot = m.body.querySelector('[data-shot]');
  video.addEventListener('loadeddata', () => { shot.disabled = false; });
  shot.addEventListener('click', () => {
    const photo = drawCompressed(video, video.videoWidth, video.videoHeight);
    m.close();
    onPhoto(photo);
  });
  m.body.querySelector('[data-file]').addEventListener('click', () => { m.close(); pickGallery(); });
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    .then(s => { stream = s; if (closed) stop(); else video.srcObject = s; })
    .catch(() => {
      if (closed) return;
      m.close();
      app.showToast('Câmera indisponível ou sem permissão. Escolha uma imagem.', 'warning', 5000);
    });
}
