import { ref, onMounted } from 'vue'
import { api } from './api'
import { blank, example, dateKey } from './plan'

export function usePlan(dialog, notify) {
  const guest = () => JSON.parse(localStorage.getItem('guestPlan') || 'null') || example(dateKey(new Date()))
  const plan = ref(guest())
  const account = ref(null)
  const saving = ref(false)
  const pending = ref(true)
  const offline = ref(false)
  let generation = 0

  async function refresh(force = false) {
    if (!force && (document.hidden || dialog.value || saving.value)) return
    const id = ++generation
    try {
      const current = account.value
      const result = await api(!force && current ? 'plan?since='+current.revision : 'plan')
      if (id !== generation) return
      offline.value = false
      if (result) {
        const {plan:stored, ...details} = result
        plan.value = stored ? JSON.parse(stored) : blank()
        account.value = details
      }
    } catch (e) {
      if (id !== generation) return
      if (e.status === 401) {
        if (account.value) {
          plan.value = guest()
          notify('Сеанс завершён. Войдите снова.')
        }
        account.value = null
        offline.value = false
      } else offline.value = true
    } finally { pending.value = false }
  }

  async function change(edit) {
    if (saving.value || pending.value) return false
    generation++
    saving.value = true
    const next = JSON.parse(JSON.stringify(plan.value))
    try {
      edit(next)
      if (account.value) {
        const {revision,email} = account.value
        await api('plan',{revision,email,plan:next},'PUT')
        account.value.revision++
        offline.value = false
      } else {
        localStorage.setItem('guestPlan',JSON.stringify(next))
      }
      plan.value = next
      return true
    } catch (e) {
      if (e.status === 409) {
        dialog.value = ''
        await refresh(true)
        notify('План изменён на другом устройстве. Проверьте обновления и повторите действие.')
      } else notify(e.status ? e.message : 'Не удалось сохранить. Проверьте соединение и повторите.')
      return false
    } finally { saving.value = false }
  }

  onMounted(() => {
    refresh(true)
    window.addEventListener('focus', () => refresh(trueIfIdle()))
    document.addEventListener('visibilitychange', () => refresh())
    setInterval(() => refresh(), 15000)
  })
  function trueIfIdle() { return !saving.value && !dialog.value && !document.hidden }
  return { plan,account,change,refresh,pending,saving,offline }
}
