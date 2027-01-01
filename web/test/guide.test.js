import test from 'node:test'
import assert from 'node:assert/strict'
import { appendGuide, newGuide, examples, firstDay, firstReview } from '../src/guide.js'
import { blank, goalProgress, occurs } from '../src/plan.js'

const today = '2027-01-03' // Sunday
const makeId = () => { let n = 0; return () => 'id' + n++ }

test('a custom draft starts empty, and choosing a template makes an editable copy', () => {
  const draft = newGuide(today, 0)
  assert.equal(draft.goal.title, '')
  assert.equal(draft.intentions[0].title, '')
  const sample = newGuide(today, 0, examples[0])
  sample.goal.title = 'Мой пример'
  sample.intentions[0].days.pop()
  const fresh = newGuide(today, 0, examples[0])
  assert.equal(fresh.goal.title, examples[0].title)
  assert.equal(fresh.intentions[0].days.length, 7)
})

test('a weekday habit entered on Sunday first appears next Monday with a matching review', () => {
  const draft = newGuide(today, 1, {...examples[0],frequency:'week'})
  draft.intentions[0].days = [0,1,2,3,4]
  const plan = blank()
  appendGuide(plan, draft, today, makeId())
  const [task] = plan.tasks
  assert.equal(task.goal,plan.goals[0].id)
  assert.equal(occurs(task, today),false)
  assert.equal(occurs(task,'2027-01-04'),true)
  assert.equal(occurs(task,'2026-12-30'),false)
  const check = plan.reviews['2027-01-04'].checks[task.goal]
  assert.equal(check.date, '2027-01-10')
  assert.equal(check.expected, draft.expected)
  assert.equal(check.actual, '')
})

test('a first review respects a short deadline and crosses year boundaries', () => {
  const items = [{days:[6]}, {days:[4]}]
  assert.deepEqual(firstReview('2026-12-31','2027-01-02', items), {
    first:'2027-01-01', monday:'2026-12-28', date:'2027-01-02'
  })
  assert.equal(firstDay([],today), null)
})

test('adding a second goal preserves a previous review and links multiple intentions', () => {
  const id = makeId()
  const plan = blank()
  const monday = '2027-02-01'
  plan.reviews[monday] = {result:'Сохраняем'}
  appendGuide(plan, newGuide(today,0,examples[0]), today, id)
  const second = newGuide(today,0,examples[1])
  second.intentions.push({title:'Записать мысль', time:'21:00', days:[6]})
  appendGuide(plan, second, today, id)
  assert.equal(plan.goals.length,2)
  assert.equal(plan.tasks.length,3)
  assert.equal(plan.tasks[2].goal,plan.goals[1].id)
  assert.equal(plan.reviews[monday].result,'Сохраняем')
  assert.equal(Object.keys(plan.reviews[monday].checks).length,1)
})

test('progress starts at the baseline and respects decreasing goals and legacy plans', () => {
  assert.equal(goalProgress({baseline:3,value:3,target:20}),0)
  assert.equal(goalProgress({baseline:90,value:60,target:30}),50)
  assert.equal(goalProgress({baseline:90,value:25,target:30}),100)
  assert.equal(goalProgress({baseline:90,value:100,target:0}),0)
  assert.equal(goalProgress({baseline:90,value:0,target:0}),100)
  assert.equal(goalProgress({value:3,target:4}),75)
})
