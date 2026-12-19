// Ao alterar arquivos do app, atualize a versão e a lista do cache.
const CACHE = 'rui-shell-v50';
const ASSETS = [
  './',
  './assets/Rui_assinatura_claro.png',
  './assets/Rui_assinatura_escuro.png',
  './assets/Rui_pose_01.png',
  './assets/Rui_pose_03.png',
  './assets/Rui_pose_04.png',
  './assets/Rui_pose_05.png',
  './assets/Rui_pose_06.png',
  './assets/Rui_pose_08.png',
  './assets/Rui_pose_10.png',
  './assets/Rui_pose_11.png',
  './assets/Rui_pose_12.png',
  './assets/fontes/Outfit-Variable.ttf',
  './assets/grafite_mineral_C_losango.svg',
  './assets/icons/carbon.svg',
  './assets/icons/icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/lavanda_noturna_A_facetas.svg',
  './assets/rubi_noturno_A_facetas.svg',
  './assets/turquesa_noturna_A_facetas.svg',
  './css/access.css',
  './css/base.css',
  './css/forms.css',
  './css/plan.css',
  './css/tokens.css',
  './index.html',
  './js/app.js',
  './js/domain/dates.js',
  './js/domain/icons.js',
  './js/domain/model.js',
  './js/persistence/local.js',
  './js/persistence/api.js',
  './js/persistence/financial-api.js',
  './js/state/store.js',
  './js/state/remote-session.js',
  './js/ui/access.js',
  './js/ui/backup.js',
  './js/ui/categories.js',
  './js/ui/chart.js',
  './js/ui/common.js',
  './js/ui/forms.js',
  './js/ui/icon-map.js',
  './js/ui/plan.js',
  './js/ui/report.js',
  './manifest.webmanifest',
];
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((path) => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});
// Ativa o novo shell imediatamente para impedir novas aberturas de versões legadas.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => (/^orcamento-v\d+$/.test(k) || k.startsWith('rui-shell-')) && k !== CACHE)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const path = new URL(request.url).pathname;
  if (path.includes('/api/') || path.includes('/_dev/')) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request.mode === 'navigate' ? './index.html' : request);
      return hit || fetch(request);
    })(),
  );
});
