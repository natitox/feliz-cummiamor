'use strict';

/* sw.js — cache conservador para GitHub Pages.
   Objetivo: evitar mezclas raras de versiones viejas con nuevas.
   Estrategia:
   - navegación y assets locales importantes: network first
   - fallback a caché si no hay red
   - no interceptar llamadas a Firebase / Google APIs */

const CACHE_NAME = 'cartas-nupi-v21-widget';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css?v=10',
  './script.js?v=15',
  './firebase-integration.js?v=15','./encuentro.css?v=15',
  './natito-editor.js?v=12',
  './page-content.js?v=11',
  './photo-upload-config.js?v=7',
  './photo-formats.js?v=7',
  './photo-upload.js?v=12',
  './photo-converter.worker.js?v=6',
  './polish.css?v=11',
  './firebase-config.js?v=7',
  './rincon.css?v=13','./menu-ilustrado.webp','./tiempo.js?v=7','./rincon.js?v=14','./recuerdos.js?v=12',
  './dibujos.js?v=21','./dibujos.css?v=18','./stickers.js?v=15','./Dibujitos.scriptable.js?v=21',
  './vendor/leaflet/leaflet.js','./vendor/leaflet/leaflet.css',
  './vendor/fonts/caveat-latin-wght-normal.woff2',
  './vendor/fonts/playfair-display-latin-wght-normal.woff2',
  './vendor/fonts/playfair-display-latin-wght-italic.woff2',
  './login.html',
  './avisos.js?v=21','./ranita-vaquera.webp','./manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE_ASSETS.map(asset => cache.add(asset)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('cartas-nupi-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

function isCoreLocalAsset(url) {
  if (url.origin !== self.location.origin) return false;
  return /\.(?:html|css|m?js|json)$/.test(url.pathname) ||
         url.pathname.endsWith('/');
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  // Firebase, ImgBB y sus imágenes siempre usan la red normal del navegador.
  if (url.origin !== self.location.origin) return;

  if (event.request.mode === 'navigate' || isCoreLocalAsset(url)) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(event.request, { cache: 'no-store' });
        if (fresh && fresh.status === 200 && fresh.type === 'basic') {
          const cache = await caches.open(CACHE_NAME);
          cache.put(event.request, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (error) {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const fallback = await cache.match('./index.html');
        if (fallback && event.request.mode === 'navigate') return fallback;
        throw error;
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response && response.status === 200 && response.type === 'basic') {
      const cache = await caches.open(CACHE_NAME);
      cache.put(event.request, response.clone()).catch(() => {});
    }
    return response;
  })());
});

self.addEventListener('message', event => {
  const data = event.data || {};

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

});

const textosAviso = {
  dibujos:'Te hicieron un dibujito 🎨',
  chat:'Tienes un mensaje nuevo 💬',
  cartas:'Te escribieron una carta 💌',
  fotos:'Hay una foto nueva en el álbum 📷',
  favoritos:'Una foto recibió un corazón ❤️',
  capsulas:'Ya puedes abrir una cápsula del tiempo ⏳',
  aniversario:'¡Hoy cumplimos otro mes juntos! 💕',
  prueba:'Ya puedes recibir notificaciones en este dispositivo 💌'
};
self.addEventListener('push',event=>{
  let kind;
  try{kind=event.data.json().kind;}catch{}
  if(!Object.hasOwn(textosAviso,kind))kind='inicio';
  event.waitUntil(self.registration.showNotification('Nuestro rincón',{
    body:textosAviso[kind]||'Tienes novedades en nuestro rincón.',
    icon:'./img/favicon.png',tag:'rincon-'+kind,data:{kind}
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const id=event.notification.data;
  const kind=Object.hasOwn(textosAviso,id?.kind)?id.kind:id?.chat?'chat':'inicio';
  event.waitUntil((async()=>{
    const target=new URL('./index.html',self.registration.scope);
    target.hash='aviso-'+kind;
    const list=await self.clients.matchAll({type:'window'});
    const existing=list.find(c=>c.url.startsWith(self.registration.scope)&&
      ['index.html',''].includes(new URL(c.url).pathname.split('/').pop()));
    if(existing){
      await existing.focus();
      existing.postMessage({type:'RINCON_OPEN',kind});
    }else await self.clients.openWindow(target.href);
  })());
});
