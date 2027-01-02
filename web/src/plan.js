import { Mountain, BookOpen, HeartPulse, BriefcaseBusiness, Sprout, Palette, Languages, Wallet } from 'lucide-vue-next'

export const icons = [Mountain, Languages, BookOpen, Sprout, HeartPulse, BriefcaseBusiness, Palette, Wallet]
export const weekdays = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
export const dateKey = date => [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
export const parseDay = key => new Date(key+'T12:00:00')
export function addDays(key, n) {
  const d = parseDay(key)
  d.setDate(d.getDate()+n)
  return dateKey(d)
}
export const weekday = key => (parseDay(key).getDay()+6)%7
export const mondayOf = key => addDays(key, -weekday(key))
export const formatDay = (key, options = {day:'numeric', month:'long'}) => parseDay(key).toLocaleDateString('ru-RU',options)
export const percent = (n,total) => total ? Math.min(100,Math.round(n/total*100)) : 0
export const blank = () => ({goals:[], tasks:[], reviews:{}})
export const occurs = (t,key) => !!t.entries?.[key] || !!t.done?.includes(key) || key >= t.start && (!t.until || key <= t.until) && (t.days.length ? t.days.includes(weekday(key)) : key === t.start)
// Older goals used zero as the start of the scale.
export function goalProgress({baseline = 0, value, target}) {
  if (target === baseline) return value === target ? 100 : 0
  return Math.max(0, percent(value - baseline, target - baseline))
}

// Keep the intended amount with each entry so a new target won't change recorded days.
export function effortOn(task, key) {
  if (!task.effort || task.done.includes(key)) return null
  const [actual, target] = task.entries?.[key] ?? [0,task.effort.amount]
  return {actual, target, unit:task.effort.unit}
}

function actionFraction(task, key) {
  const entry = effortOn(task,key)
  if (!entry) return task.done.includes(key) ? 1 : 0
  return entry.actual >= entry.target ? 1 : entry.actual / entry.target
}

export const isDone = (task, key) => actionFraction(task,key) === 1

// Each scheduled action owns one equal share of the day's ring.
export function dayCompletion(tasks, key) {
  const total = tasks.length
  let done = 0, partial = 0, fractions = 0
  for (const task of tasks) {
    const fraction = actionFraction(task,key)
    if (fraction === 1) done++
    else if (fraction > 0) partial++
    fractions += fraction
  }
  // Rounding must not hide a small start or close the ring prematurely.
  const progress = !fractions ? 0 : done === total ? 100 : Math.min(99,Math.max(1,percent(fractions,total)))
  return {total, done, partial, progress}
}

export function recordEffort(task, key, actual) {
  const {target} = effortOn(task,key)
  task.entries ??= {}
  task.entries[key] = [actual,target]
}

export function effortSummary(tasks, week) {
  const summary = []
  for (const task of tasks) {
    if (!task.effort) continue
    const entries = week.filter(d=>occurs(task,d.key)).map(d=>effortOn(task,d.key)).filter(Boolean)
    if (!entries.length) continue
    const total = field => Number(entries.reduce((sum,e)=>sum+e[field],0).toFixed(3))
    summary.push({
      id:task.id, title:task.title, unit:task.effort.unit,
      actual:total('actual'), target:total('target'),
      active:entries.filter(e=>e.actual>0).length, days:entries.length
    })
  }
  return summary
}
