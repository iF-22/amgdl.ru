export async function api(path, body, method = body ? 'POST' : 'GET') {
  const response = await fetch('/api/'+path, {
    method, signal:AbortSignal.timeout(15000),
    headers: body && {'Content-Type':'application/json'},
    body: body && JSON.stringify(body)
  })
  const data = await response.json().catch(() => null)
  if (response.ok) return data
  const error = new Error(typeof data === 'string' ? data :
    response.status === 413 ? 'План слишком большой. Сократите старые записи.' :
    response.status === 429 ? 'Слишком много попыток. Подождите минуту.' :
    response.status === 401 ? 'Войдите в аккаунт заново.' : 'Сервер недоступен. Повторите попытку.')
  error.status = response.status
  throw error
}

export const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export async function setPush(enabled, account, time) {
  if (!enabled) {
    await api('reminder',{ endpoint:null },'PUT')
    if (canPush) {
      const reg = await navigator.serviceWorker.getRegistration()
      const sub = await reg?.pushManager.getSubscription()
      await sub?.unsubscribe()
    }
    return
  }
  if (await Notification.requestPermission() !== 'granted')
    throw new Error('Разрешите уведомления в настройках браузера.')
  await navigator.serviceWorker.register('/sw.js')
  const reg = await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (!account.reminder && existing) await existing.unsubscribe()
  const sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:account.publicKey })
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  await api('reminder',{endpoint:sub.endpoint, time, zone},'PUT')
}
