self.addEventListener('install', event => event.waitUntil(self.skipWaiting()))

self.addEventListener('push', event => {
  if (!event.data) return
  const {kind, day, time, title, body, tag} = event.data.json()
  event.waitUntil(self.registration.showNotification(title, {
    body, icon:'/logo-192.png', tag, data:{kind,day,time}
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const {kind,day,time} = event.notification.data || {}
  const params = new URLSearchParams({notice:kind || 'test',day:day || '',time:time || ''})
  event.waitUntil(self.clients.matchAll({ type:'window', includeUncontrolled:true }).then(async windows => {
    const app = windows.find(w => {
      const url = new URL(w.url)
      return url.origin===self.location.origin && url.pathname==='/' && url.hash!=='#start'
    })
    // Let the worker open a new window if the existing one has unsaved edits.
    if (app) {
      const {port1,port2} = new MessageChannel()
      const accepted = await new Promise(resolve=>{
        const timer = setTimeout(()=>resolve(false),750)
        port1.onmessage = event=>{ clearTimeout(timer); resolve(event.data) }
        app.postMessage(params.toString(),[port2])
      })
      port1.close()
      if (accepted) return app.focus()
    }
    return self.clients.openWindow('/#'+params)
  }))
})
