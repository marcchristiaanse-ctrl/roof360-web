// Roof360 service worker.
// 1. Pushmeldingen (werkbon wacht op acceptatie).
// 2. De app ook zonder bereik kunnen openen: de app-bestanden worden bewaard. De pagina zelf haalt hij
//    altijd eerst vers op (zodat je de nieuwste versie hebt); alleen zonder bereik de bewaarde versie.
//    Gegevens (werkbonnen) bewaart de app zelf; die gaan niet via deze cache.
const CACHE = 'roof360-app-1';
const startPagina = () => new URL('./', self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.add(new Request(startPagina(), { cache: 'reload' }))).catch(() => undefined));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('roof360-app-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const v = e.request;
  if (v.method !== 'GET' || !v.url.startsWith(self.registration.scope)) return;
  const pad = new URL(v.url).pathname;
  if (v.mode === 'navigate') {
    // Eerst vers; lukt dat niet, dan de bewaarde app (de app kiest zelf de juiste pagina).
    e.respondWith((async () => {
      try {
        const antwoord = await fetch(v);
        if (antwoord.ok) { const c = await caches.open(CACHE); await c.put(startPagina(), antwoord.clone()); }
        return antwoord;
      } catch {
        return (await caches.match(startPagina())) || Response.error();
      }
    })());
    return;
  }
  if (/\/assets\/|\.(png|svg|webmanifest|json|woff2?)$/.test(pad)) {
    // App-bestanden hebben een unieke naam per versie: eenmaal bewaard is goed.
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const oud = await c.match(v);
      if (oud) return oud;
      const antwoord = await fetch(v);
      if (antwoord.ok) {
        await c.put(v, antwoord.clone());
        const sleutels = await c.keys();
        if (sleutels.length > 120) { const oudste = sleutels.find(k => k.url !== startPagina()); if (oudste) await c.delete(oudste); }
      }
      return antwoord;
    })());
  }
});

self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Roof360', {
    body: m.body || 'Er wacht een werkbon op je.',
    icon: 'icoon-180.png',
    badge: 'icoon-180.png',
    tag: m.tag || 'roof360',
    renotify: true,
    data: { url: m.url || 'werkbonnen' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  // ?van=melding: de app opent dan deze pagina en niet het startscherm (zie main.tsx).
  const u = new URL(e.notification.data?.url || '', self.registration.scope); u.searchParams.set('van', 'melding');
  const doel = u.href;
  e.waitUntil((async () => {
    const vensters = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const v of vensters) {
      if (v.url.startsWith(self.registration.scope) && 'focus' in v) {
        await v.focus();
        if ('navigate' in v) { try { await v.navigate(doel); } catch { /* ander venster */ } }
        return;
      }
    }
    await self.clients.openWindow(doel);
  })());
});
