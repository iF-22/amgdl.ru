import { addDays, occurs, parseDay, weekday, dateKey } from './plan.js'

export const frequencies = {
  week:'Раз в неделю', month:'Раз в месяц', quarter:'Раз в квартал', event:'По событию'
}
export const automatic = goal => goal.mode === 'sum'
export const cadence = goal => frequencies[goal.frequency] || frequencies.week
const normal = value => String(value ?? '').toLowerCase().trim().replace(/\s+/g,' ')
export const matchesUnit = (task,goal) => Boolean(task.effort && normal(task.effort.unit) === normal(goal.unit))
export const contributes = (task,goal) => task.goal === goal.id && matchesUnit(task,goal) && task.contributes !== false
export const rounded = value => Number(value.toFixed(6))

// All sums are derived, never incremented on save or stored as another measurement.
export function resultAt(plan,goal,through) {
  if (!automatic(goal)) return goal.value
  let value = goal.baseline ?? 0
  for (const task of plan.tasks) {
    if (!contributes(task,goal)) continue
    for (const [key,[actual]] of Object.entries(task.entries ?? {})) {
      if (key<=through) value += actual
    }
  }
  return rounded(value)
}

function monthsAfter(anchor, months) {
  const d = parseDay(anchor)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth()+months)
  d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
  return dateKey(d)
}

export function defaultCheck(today,frequency,due) {
  if (frequency==='event') return ''
  const day = frequency==='month' ? monthsAfter(today,1) : frequency==='quarter'
    ? monthsAfter(today,3) : addDays(today,6-weekday(today))
  return due && due<day ? due : day
}

// Anchor to the chosen date, so January 31 → February 28 → March 31.
export function checkOnOrAfter(goal,from) {
  if (automatic(goal) || goal.frequency==='event' || from>goal.due) return null
  const anchor = goal.firstCheck
  if (!anchor) return defaultCheck(from,goal.frequency,goal.due)
  if (from<=anchor) return anchor>goal.due ? goal.due : anchor
  const a = parseDay(anchor), b = parseDay(from)
  let date
  if (goal.frequency==='month' || goal.frequency==='quarter') {
    const stride = goal.frequency==='quarter'?3:1
    const elapsed = (b.getFullYear()-a.getFullYear())*12 + b.getMonth()-a.getMonth()
    const months = Math.floor(elapsed/stride)*stride
    date = monthsAfter(anchor,months)
    if (date<from) date = monthsAfter(anchor,months+stride)
  } else {
    date = addDays(from,(weekday(anchor)-weekday(from)+7)%7)
  }
  return date>goal.due ? goal.due : date
}

export function nextCheck(plan, goal, today) {
  const monday = addDays(today,-weekday(today))
  const current = plan.reviews[monday]?.checks?.[goal.id]
  if (automatic(goal) || goal.frequency==='event') return null
  if (current?.unit===goal.unit && typeof current.actual==='number')
    return checkOnOrAfter(goal,addDays(monday,7))
  const scheduled = checkOnOrAfter(goal,monday)
  if (scheduled && scheduled<today) return today
  return scheduled
}

export function clash(a,b) {
  if (a.goal!==b.goal || normal(a.title)!==normal(b.title) || (a.time||'')!==(b.time||'')) return false
  const start = a.start>b.start ? a.start : b.start
  for(let i=0;i<7;i++) {
    const key = addDays(start,i)
    if (occurs(a,key) && occurs(b,key)) return true
  }
  return false
}
export const duplicateMessage = 'На это время уже есть такое действие. Измените его или выберите другое время.'

// A measurement can reach the target. Only the starting point defines the scale.
export function targetIssue(goal) {
  const start = goal.baseline ?? goal.value
  if (automatic(goal) && goal.target<=start)
    return 'Для суммы действий цель должна быть больше исходного значения.'
  if (goal.target===start) return 'Начальный и желаемый результаты должны различаться.'
  return ''
}
