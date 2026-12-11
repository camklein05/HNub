// HNub service worker: shows push notifications. It does not cache anything,
// so updates to the app always load fresh.
const NOTIFY_URL = 'https://cyexeavqldkjuwmhdjhk.supabase.co/functions/v1/notify';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'HNub', {
    body: d.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    requireInteraction: !!d.sticky,
    actions: Array.isArray(d.actions) ? d.actions.slice(0, 2) : [],
    data: { url: d.url || './', answer: d.answer || null }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const data = e.notification.data || {};

  // "R u still rehearsing?" answered right on the notification (Android, computers)
  if ((e.action === 'yes' || e.action === 'no') && data.answer && data.answer.token) {
    const yes = e.action === 'yes';
    e.waitUntil(fetch(NOTIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'practice_answer', id: data.answer.id, token: data.answer.token, yes })
    }).then(r => r.json()).then(res => self.registration.showNotification(
      res && res.ok ? (yes ? 'Timer is running again 🎶' : 'Timer stopped. Nice work!') : 'Already answered',
      { body: res && res.ok ? (yes ? "We'll check in again in 30 minutes." : 'Open HNub to see the podium.') : '', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'practice-answer' }
    )).catch(() => self.registration.showNotification("Couldn't reach HNub", { body: 'Open HNub to answer.', icon: 'icon-192.png', tag: 'practice-answer', data: { url: '#practice' } })));
    return;
  }

  const url = new URL(data.url || './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    for (const w of ws) {
      if (w.url.startsWith(self.registration.scope)) { w.focus(); return w.navigate ? w.navigate(url) : null; }
    }
    return clients.openWindow(url);
  }));
});
