self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('Амигдала', {
    body: 'Время свериться с намерениями на сегодня.',
    icon: '/logo-192.png', tag: 'daily'
  }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async windows => {
    const app = windows.find(w => new URL(w.url).origin === self.location.origin)
    if (!app) return self.clients.openWindow('/')
    app.postMessage('today')
    return app.focus()
  }))
})
