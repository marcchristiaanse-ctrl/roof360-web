// Roof360 service worker: alleen voor pushmeldingen (werkbon wacht op acceptatie). Geen cache, de app blijft
// altijd de nieuwste versie laden.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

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
  const doel = new URL(e.notification.data?.url || '', self.registration.scope).href;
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
