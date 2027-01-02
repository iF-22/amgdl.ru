import { computed, ref, onMounted } from 'vue'
import { api, localZone } from './api'
import { blank, dateKey } from './plan'
import { demoPlan } from './guide'

export function usePlan(dialog, notify, makeId) {
  const personal = ref(blank())
  const sample = ref(null)
  const demo = computed(()=>!!sample.value)
  const plan = computed(()=>sample.value ?? personal.value)
  const account = ref(null)
  const saving = ref(false)
  const pending = ref(true)
  const offline = ref(false)
  const unsent = ref(false)
  const conflict = ref(null)
  let generation = 0

  function enterDemo() {
    if (pending.value || saving.value) return
    generation++
    try {
      const saved = JSON.parse(localStorage.getItem('demoPlan') || 'null')
      const next = saved?.goals?.length ? saved : demoPlan(dateKey(new Date()),makeId)
      localStorage.setItem('demoPlan',JSON.stringify(next))
      sample.value=next
      return true
    } catch {
      notify('Не удалось открыть демо. Проверьте доступ к хранилищу браузера.')
      return false
    }
  }
  function exitDemo() { sample.value = null }

  // This tab keeps only unacknowledged writes, bound to the account that made them.
  const key = id=>'pendingPlan:'+id
  function acknowledge() {
    sessionStorage.removeItem(key(account.value.id))
    unsent.value = false
    conflict.value = null
    offline.value = false
  }
  function signedOut() {
    if (account.value) notify('Сеанс завершён. Войдите снова.')
    personal.value = blank()
    account.value = null
    unsent.value = false
    conflict.value = null
    offline.value = false
  }
  async function send() {
    const {id,revision} = account.value
    saving.value = true
    try {
      await api('plan',{owner:id,revision,plan:personal.value},'PUT')
      account.value.revision++
      acknowledge()
    } catch (e) {
      if (e.status===401) signedOut()
      else if (e.status===409) {
        try {
          const latest = await api('plan')
          if (latest.id===id) reconcile(latest)
          else signedOut()
        } catch { offline.value=true }
      } else {
        offline.value = true
        if (e.status) notify(e.message)
      }
    } finally { saving.value = false }
  }
  function reconcile(latest) {
    const remote = latest.plan ? JSON.parse(latest.plan) : blank()
    if (JSON.stringify(remote)===JSON.stringify(personal.value)) {
      account.value.revision=latest.revision
      acknowledge()
    } else if (latest.revision!==account.value.revision) {
      conflict.value={revision:latest.revision, plan:remote}
    }
  }
  async function resolve(useMine) {
    if (!conflict.value || saving.value) return
    account.value.revision=conflict.value.revision
    if (!useMine) {
      personal.value=conflict.value.plan
      acknowledge()
    } else {
      conflict.value=null
      await queue(personal.value)
    }
  }

  async function refresh(force = false) {
    if (saving.value || (!force && (document.hidden || dialog.value || demo.value || conflict.value))) return
    const id = ++generation
    try {
      const current = account.value
      const result = await api(!force && current && !unsent.value
        ? 'plan?since='+current.revision+'&owner='+current.id+'&notifications='+(current.notificationsVersion??0) : 'plan')
      if (id !== generation) return
      offline.value = false
      const device = result || current
      if (device?.enabled) {
        const zone = localZone()
        if (zone && zone!==device.zone) {
          api('reminder/zone',{zone},'PUT').then(()=>{device.zone=zone}).catch(()=>{})
        }
      }
      if (!result) return
      const {plan:stored, ...details} = result
      if (account.value?.id!==details.id) conflict.value=null
      const queued = JSON.parse(sessionStorage.getItem(key(details.id)) || 'null')
      if (queued) {
        personal.value = queued.plan
        account.value = {...details,revision:queued.revision}
        unsent.value=true
        reconcile(result)
        if (unsent.value && !conflict.value) await send()
      } else {
        account.value = details
        personal.value = stored ? JSON.parse(stored) : blank()
        acknowledge()
      }
    } catch (e) {
      if (id !== generation) return
      if (e.status === 401) signedOut()
      else offline.value = true
    } finally { if (id===generation) pending.value = false }
  }

  async function queue(next) {
    const {id,revision}=account.value
    sessionStorage.setItem(key(id), JSON.stringify({revision,plan:next}))
    unsent.value=true
    personal.value=next
    await send()
    return !!account.value
  }
  async function change(edit, onError = notify) {
    if (saving.value || pending.value || (!demo.value && (!account.value || conflict.value))) return false
    generation++
    const next = JSON.parse(JSON.stringify(plan.value))
    edit(next)
    try {
      if (!demo.value) return await queue(next)
      localStorage.setItem('demoPlan',JSON.stringify(next))
      sample.value=next
      return true
    } catch {
      onError('Не удалось записать изменения. Проверьте свободное место в браузере.')
      return false
    }
  }

  onMounted(() => {
    refresh(true)
    window.addEventListener('focus', () => refresh())
    window.addEventListener('online', () => refresh())
    window.addEventListener('beforeunload',event=>{
      if (unsent.value || saving.value) { event.preventDefault(); event.returnValue=true }
    })
    document.addEventListener('visibilitychange', () => refresh())
    setInterval(() => refresh(), 15000)
  })
  return { plan,account,change,refresh,pending,saving,offline,demo,enterDemo,exitDemo,unsent,conflict,resolve }
}
