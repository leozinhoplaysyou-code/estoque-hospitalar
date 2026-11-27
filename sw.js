const CACHE_NAME = 'hospital-estoque-v3';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './comum.js',
  './categorias.js',
  './catalogo.js',
  './fotos.js',
  './itens-base.js',
  './pedidos.js',
  './relatorios.js',
  './reinicio.js',
  './xlsx.js',
  './login.js',
  './manifest.json',
  'https://cdn.tailwindcss.com',
  'https://cdn.jsdelivr.net/npm/chart.js@4'
];

const LOCAL_ASSETS = STATIC_ASSETS.filter(url => url.startsWith('./'));
const EXTERNAL_ASSETS = [
  ...STATIC_ASSETS.filter(url => !url.startsWith('./')),
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      // Arquivos do app direto da rede (ignora o cache HTTP do navegador)
      await cache.addAll(LOCAL_ASSETS.map(url => new Request(url, { cache: 'reload' })));
      await Promise.all(EXTERNAL_ASSETS.map(url =>
        cache.add(url).catch(err => console.warn('Falha ao cachear:', url, err))));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  // Envios (login, renovação de sessão) vão direto para a rede
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Network-first for Firebase/Firestore
  if (url.hostname.includes('firestore.googleapis.com') ||
      url.hostname.includes('firebase') ||
      url.hostname.includes('gstatic.com/firebasejs')) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
    return;
  }

  // Network-first for BrasilAPI
  if (url.hostname.includes('brasilapi.com.br')) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Arquivos do próprio app: rede primeiro (para receber atualizações), cache offline
  if (url.origin === self.location.origin && event.request.method === 'GET') {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then(response => {
          if (response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then(cached =>
          cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
    );
    return;
  }

  // Cache-first for static assets
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        if (event.request.destination === 'document') {
          return caches.match('./index.html');
        }
      });
    })
  );
});
