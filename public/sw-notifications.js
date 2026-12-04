/* Nails by Diva · Service Worker Push & Notification Handlers (Supabase Messaging) */
const resolveScopeUrl = (relativePath) => {
  try {
    return new URL(relativePath, self.registration.scope || self.location.href).href;
  } catch {
    return relativePath;
  }
};

self.addEventListener('push', (event) => {
  const scopeUrl = resolveScopeUrl('./');
  let payload = {
    title: 'Nails by Diva',
    body: 'Tienes una actualización sobre tu turno.',
    tag: 'diva-appointment-update',
    url: scopeUrl
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    const text = event.data ? event.data.text() : '';
    if (text) payload.body = text;
  }

  const iconUrl = resolveScopeUrl('./pwa-192x192.png');

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: iconUrl,
      badge: iconUrl,
      tag: payload.tag,
      renotify: true,
      data: { url: payload.url || scopeUrl }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || resolveScopeUrl('./');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
