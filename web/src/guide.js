import { addDays, weekday, blank } from './plan.js'

import { automatic, defaultCheck } from './measurement.js'

export const everyDay = [0, 1, 2, 3, 4, 5, 6]
export const newIntention = () => ({ title: '', time: '', days: [...everyDay] })
export const examples = [
  {
    label:'Английский', icon:1, frequency:'month',
    title:'Говорить по-английски без переводчика', value:3, target:20, unit:'минут',
    action:'После завтрака 5 минут рассказывать о вчерашнем дне по-английски', time:'08:30'
  },
  {
    label:'Чтение', icon:2, mode:'sum',
    title:'Прочитать книгу', value:0, target:300, unit:'страниц',
    action:'Почитать книгу после ужина', time:'19:30', effort:{amount:10,unit:'страниц'}
  }
]

export function starterPlan(today, makeId) {
  const plan = blank()
  for (const sample of examples) {
    const guide = newGuide(today,sample.icon,sample)
    guide.goal.example = true
    appendGuide(plan,guide,today,makeId)
  }
  return plan
}

export function newGuide(today, icon, example) {
  const { label, action, time, expected, effort, title, mode, frequency = 'week', value, target, unit } = example ?? {}
  return {
    version:2, step: 0, example: label, expected: expected ?? '',
    goal: {
      icon: example?.icon ?? icon, title: title ?? '', mode:mode ?? 'manual',
      value:value ?? 0, target:target ?? '', unit:unit ?? '', due:addDays(today,example?.mode==='sum'?29:90),
      frequency, firstCheck:defaultCheck(today,frequency)
    },
    intentions: [{...newIntention(), title: action ?? '', time: time ?? '', effort: effort ? {...effort} : null}]
  }
}

export function firstDay(days, today) {
  const offsets = days.map(day => (day - weekday(today) + 7) % 7)
  return days.length ? addDays(today, Math.min(...offsets)) : null
}

// Use the existing weekly review, even when the first scheduled day falls next week.
export function firstReview(today, due, intentions) {
  const first = intentions.map(t => firstDay(t.days, today)).sort()[0]
  const sunday = addDays(first, 6 - weekday(first))
  return { first, monday: addDays(sunday, -6), date: due < sunday ? due : sunday }
}

export function appendGuide(plan, guide, today, makeId) {
  const {goal, intentions, expected} = guide
  const {first, date} = firstReview(today, goal.due, intentions)
  const id = makeId()
  plan.goals.push({...goal, id, baseline: goal.value})
  for (const task of intentions) {
    plan.tasks.push({...task, goal: id, id: makeId(), start: today, done: []})
  }
  if (automatic(goal) || goal.frequency==='event') return
  const when = goal.firstCheck && goal.firstCheck >= first ? goal.firstCheck : date
  const report = plan.reviews[addDays(when,-weekday(when))] ??= {}
  const checks = report.checks ??= {}
  checks[id] = {expected, actual: '', unit: goal.unit, lesson: '', adjust: '', date:when}
}
