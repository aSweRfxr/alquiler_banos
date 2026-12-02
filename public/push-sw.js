// Se importa dentro del service worker de la PWA: muestra las notificaciones push.
self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data ? e.data.json() : {}
  } catch (err) {
    d = { body: e.data ? e.data.text() : '' }
  }
  e.waitUntil(
    self.registration.showNotification(d.title || 'Baños Móviles', {
      body: d.body || '',
      tag: d.tag,
      icon: './pwa-192.png',
      badge: './pwa-192.png',
      data: { url: d.url || './' }
    })
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    (async () => {
      const abiertas = await clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const c of abiertas) {
        if ('focus' in c) return c.focus()
      }
      return clients.openWindow(self.registration.scope)
    })()
  )
})
