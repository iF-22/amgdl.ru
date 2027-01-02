import { quantity } from './format.js'
import { addDays, weekday, isDone, occurs, effortOn, effortSummary, weekdays, formatDay } from './plan.js'

import { automatic, checkOnOrAfter, resultAt, clash, duplicateMessage } from './measurement.js'

export const hasValue = value => typeof value === 'number' && Number.isFinite(value)
export const mondayOf = key => addDays(key, -weekday(key))
export const actions = {
  keep: 'Оставить как есть', edit: 'Изменить нагрузку или время',
  replace: 'Заменить действие', add: 'Добавить действие'
}

export function describeTask(task) {
  const days = !task.days.length && task.start ? 'Один раз · '+formatDay(task.start)
    : task.days.length === 7 ? 'Каждый день' : weekdays.filter((_,i)=>task.days.includes(i)).join(', ')
  return [days, task.time, task.effort && quantity(task.effort.amount,task.effort.unit)].filter(Boolean).join(' · ')
}

export function weeklyGoal(plan, goal, monday, today) {
  const sum = automatic(goal)
  const record = plan.reviews[monday]?.checks?.[goal.id] ?? {}
  const saved = !sum && monday>=mondayOf(today) && record.unit && record.unit!==goal.unit
    ? {...record,unit:goal.unit,actual:'',expected:''} : record
  const previous = plan.reviews[addDays(monday,-7)]?.checks?.[goal.id]
  const experiment = previous?.adjust || previous?.decision?.title
  const unit = sum || monday>=mondayOf(today) ? goal.unit : saved.unit ?? goal.unit
  const week = weekdays.map((_,i)=>({key:addDays(monday,i)}))
  const last = week[6].key
  const scheduledDate = checkOnOrAfter(goal,monday)
  const scheduled = !!scheduledDate && scheduledDate<=last
  const canMeasure = !sum && (scheduled || goal.frequency==='event' || hasValue(saved.actual))
  const check = sum
    ? {...saved, unit, expected:'', actual:monday>today?'':resultAt(plan,goal,last<today?last:today)}
    : {...saved,date:hasValue(saved.actual) ? saved.date : scheduled ? scheduledDate : undefined}
  const prior = sum ? addDays(monday,-7) : Object.keys(plan.reviews).sort().reverse().find(key => {
    const entry = plan.reviews[key].checks?.[goal.id]
    return key < monday && entry?.unit === unit && hasValue(entry.actual)
  })
  const before = sum ? resultAt(plan,goal,addDays(monday,-1)) : prior ? plan.reviews[prior].checks[goal.id].actual : unit === goal.unit ? goal.baseline : null
  const direction = unit !== goal.unit ? 0 : Math.sign(goal.target - (goal.baseline ?? before ?? 0))
  const tasks = plan.tasks.filter(t=>t.goal === goal.id)
  const efforts = effortSummary(tasks,week)
  const rows = []
  let due = 0, completed = 0, active = 0
  for (const task of tasks) {
    const scheduled = week.filter(d=>occurs(task,d.key))
    if (!scheduled.length) continue
    const elapsed = scheduled.filter(d=>d.key<=today)
    const count = elapsed.filter(d=>isDone(task,d.key)).length
    due += elapsed.length
    completed += count
    active += elapsed.filter(d=>isDone(task,d.key) || effortOn(task,d.key)?.actual > 0).length
    rows.push({task, days:scheduled.length, count, effort:efforts.find(e=>e.id===task.id)})
  }
  const next = addDays(monday,7)
  const start = next < today ? today : next
  const nextDate = checkOnOrAfter(goal,next)
  const nextCheck = nextDate && nextDate<=addDays(next,6)
    ? {...plan.reviews[next]?.checks?.[goal.id],date:nextDate} : null
  // Only versions running at the change date can be revised here.
  const available = tasks.filter(t=>t.days.length && t.start<=start && !t.until)
  return {
    goal, monday, last, sum, canMeasure, scheduled, scheduledDate, tasks, check, experiment, before, prior, unit, direction, rows, active, due, completed,
    next, start, nextCheck, available, future:monday>today, ongoing:last>today,
    canPlan:monday<=today && start<=addDays(next,6) && unit===goal.unit && !hasValue(nextCheck?.actual)
  }
}

export function feedback(info, actual, expected) {
  const {before, direction, due, completed, active, ongoing} = info
  if (info.sum) return [
    actual>=info.goal.target ? 'Цель достигнута' : 'Сумма действий',
    'Результат уже включает записанный объём. Подходит ли вам текущий темп?'
  ]
  if (!hasValue(actual) && !info.canMeasure) return ['Между проверками','Оцените, как прошла практика. Вывод о результате можно сделать после следующего замера.']
  if (!hasValue(actual)) return ['Нет замера', 'Проверьте сам результат цели. Если данных пока нет, запланируйте замер.']
  const change = hasValue(before) ? (actual-before)*direction : null
  if (direction && hasValue(expected) && (actual-expected)*direction >= 0)
    return ['Ориентир достигнут', 'Что помогло? Сохраните работающий подход, если нагрузка вам подходит.']
  if (change > 0)
    return ['Есть продвижение', 'Что сработало? Проверьте, реалистичен ли темп и достаточно ли времени прошло.']
  if (!due || !active)
    return ['Мало данных', 'Нет отметок о практике. Вспомните, что удалось сделать и что помешало начать.']
  if (completed < due)
    return ['План выполнен частично', 'Что мешало повторять действие? Попробуйте уменьшить объём или выбрать более удобное время.']
  if (!direction || change === null)
    return ['Первый замер', 'Сохраните показатель для сравнения и решите, когда повторить замер.']
  return [change === 0 ? 'Показатель без изменений' : 'Показатель отдалился от цели',
    ongoing ? 'Неделя ещё идёт. Проверьте, достаточно ли времени прошло, чтобы увидеть эффект.' :
      'Действия выполнены. Дайте результату время или проверьте другой способ. Какое одно действие стоит заменить?']
}

export function initialCheck(info) {
  return {expected:'',actual:'',unit:info.unit,lesson:'',adjust:'',date:info.last,...info.check}
}

export function saveMeasurement(plan, goalId, monday, check, today) {
  if (automatic(plan.goals.find(g=>g.id===goalId))) throw new Error('Automatic goal')
  const report = plan.reviews[monday] ??= {}
  const checks = report.checks ??= {}
  const goal = plan.goals.find(g=>g.id===goalId)
  const previous = checks[goalId]
  checks[goalId] = {...check}
  if (monday > today || check.unit !== goal.unit) return
  const latest = Object.keys(plan.reviews).sort().reverse().find(key=>{
    const entry = plan.reviews[key].checks?.[goalId]
    return key <= today && entry?.unit === goal.unit && hasValue(entry.actual)
  })
  if (latest === monday) goal.value = check.actual
  else if (hasValue(previous?.actual) && !hasValue(check.actual) && (!latest || latest<monday) && goal.value===previous.actual)
    goal.value = latest ? plan.reviews[latest].checks[goalId].actual : goal.baseline ?? goal.value
}

export function effectiveStart(task, start) {
  if (!task) return start
  return [...task.done, ...Object.keys(task.entries ?? {})]
    .reduce((date, key) => key >= date ? addDays(key,1) : date, start)
}

// A correction creates a dated successor. Recorded days always belong to their original task.
export function applyReview(plan, goalId, monday, today, draft, makeId) {
  const goal = plan.goals.find(g=>g.id===goalId)
  const info = weeklyGoal(plan,goal,monday,today)
  const {mode, sourceId, intention, nextExpected, check} = draft
  if (!info.canPlan || !Object.hasOwn(actions,mode)) throw new Error('Review is no longer current')
  const decision = mode==='keep' && check.decision ? check.decision : {mode, start:info.start, next:info.next}
  if (mode!=='keep') {
    const original = mode==='add' ? null : info.available.find(t=>t.id===sourceId)
    const start = effectiveStart(original, info.start)
    decision.start = start
    if ((mode!=='add' && !original) || start>addDays(info.next,6)) throw new Error('Cannot replace recorded days')
    if (!intention.title.trim() || !intention.days.length || !intention.days.some(d=>d>=weekday(start)))
      throw new Error('No action scheduled for this week')
    const successor = {
      id:makeId(), goal:goalId, title:intention.title.trim(), time:intention.time, days:[...intention.days],
      remind:intention.remind, effort:intention.effort ? {...intention.effort} : null, start, done:[]
    }
    if (plan.tasks.some(t=>t!==original && clash(t,successor))) throw new Error(duplicateMessage)
    if (mode!=='add') {
      if (original.start===start) plan.tasks.splice(plan.tasks.indexOf(original),1)
      else original.until = addDays(start,-1)
    }
    plan.tasks.push(successor)
    decision.title = successor.title
    decision.schedule = describeTask(successor)
  }
  if (info.sum || !info.canMeasure) {
    const current = plan.reviews[monday] ??= {}
    const entries = current.checks ??= {}
    entries[goalId] = {...entries[goalId],lesson:check.lesson,adjust:check.adjust,decision}
  } else saveMeasurement(plan,goalId,monday,{...check,decision},today)
  if (!info.nextCheck) return
  const report = plan.reviews[info.next] ??= {}
  const checks = report.checks ??= {}
  checks[goalId] = {
    actual:'',lesson:'',adjust:'',date:addDays(info.next,6), ...info.nextCheck,
    expected:nextExpected ?? '', unit:goal.unit
  }
}
