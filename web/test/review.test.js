import test from 'node:test'
import assert from 'node:assert/strict'
import { weekExample } from './weekFixture.js'
import { weeklyGoal, applyReview, initialCheck, feedback, saveMeasurement } from '../src/review.js'
import { occurs, recordEffort } from '../src/plan.js'

const monday='2026-12-28', next='2027-01-04'
function fixture() {
  const plan=weekExample(next)
  const goal=plan.goals[0]
  const info=weeklyGoal(plan,goal,monday,next)
  const draft={
    mode:'edit',sourceId:info.available[0].id,
    intention:{title:info.available[0].title,days:[0,2,4],time:'12:00',effort:{amount:10,unit:'мин'}},
    nextExpected:6,check:{...initialCheck(info),adjust:'Проверить длинные занятия'}
  }
  return {plan,goal,info,draft}
}

test('complete practice without movement is different from missing, partial and declining measurements',()=>{
  const {plan,goal,info}=fixture()
  assert.equal(info.completed,7)
  assert.equal(info.rows[0].effort.actual,35)
  assert.equal(feedback(info,3,5)[0],'Показатель без изменений')
  assert.equal(feedback(info,'',5)[0],'Нет замера')
  assert.equal(feedback(info,4,5)[0],'Есть продвижение')
  assert.equal(feedback(info,2,5)[0],'Показатель отдалился от цели')
  const other=weeklyGoal(plan,plan.goals[1],monday,next)
  assert.equal(feedback(other,0,1)[0],'План выполнен частично')
  goal.baseline=90
  goal.target=30
  assert.equal(feedback(weeklyGoal(plan,goal,monday,next),70,80)[0],'Ориентир достигнут')
})

test('the first review changes only the next week and carries the question and target forward',()=>{
  const {plan,goal,draft,info}=fixture()
  const other=structuredClone(plan.tasks[1])
  applyReview(plan,goal.id,monday,'2027-01-03',draft,()=> 'new')
  assert.equal(occurs(plan.tasks[0],next),false)
  assert.equal(occurs(plan.tasks[2],next),true)
  assert.equal(occurs(plan.tasks[2],'2027-01-05'),false)
  assert.deepEqual(plan.tasks[1],other)
  const old=weeklyGoal(plan,goal,monday,next)
  assert.deepEqual(old.rows[0].effort,info.rows[0].effort)
  const following=weeklyGoal(plan,goal,next,next)
  assert.equal(following.before,3)
  assert.equal(following.experiment,draft.check.adjust)
  assert.equal(following.check.expected,6)
  assert.equal(following.rows[0].effort.target,30)
  assert.equal(following.rows[0].effort.actual,0)
})

test('revisiting a review replaces a scheduled version without duplicating it',()=>{
  const {plan,goal,draft}=fixture()
  applyReview(plan,goal.id,monday,next,draft,()=> 'v2')
  draft.mode='replace'
  draft.sourceId='v2'
  draft.intention.title='Обсудить выходные'
  applyReview(plan,goal.id,monday,next,draft,()=> 'v3')
  assert.deepEqual(plan.tasks.filter(t=>t.goal===goal.id && occurs(t,next)).map(t=>t.id),['v3'])
  assert.equal(plan.tasks.length,3)
})

test('a late review starts after all logged dates, including partial work',()=>{
  const {plan,goal,draft}=fixture()
  recordEffort(plan.tasks[0],next,2)
  applyReview(plan,goal.id,monday,next,draft,()=> 'new')
  assert.equal(plan.tasks[0].until,next)
  assert.equal(plan.tasks[2].start,'2027-01-05')
  assert.equal(occurs(plan.tasks[0],next),true)
  assert.deepEqual(plan.tasks[0].entries[next],[2,5])
  const newer=weeklyGoal(plan,goal,next,next)
  assert.equal(newer.rows[0].effort.actual,2)
})

test('later measurements survive edits to the past and protect the following check',()=>{
  const {plan,goal,draft}=fixture()
  saveMeasurement(plan,goal.id,next,{actual:8,expected:7,unit:goal.unit},next)
  saveMeasurement(plan,goal.id,monday,{actual:0,expected:5,unit:goal.unit},next)
  assert.equal(goal.value,8)
  const info=weeklyGoal(plan,goal,monday,next)
  assert.equal(info.canPlan,false)
  assert.throws(()=>applyReview(plan,goal.id,monday,next,draft,()=> 'new'))
  assert.equal(plan.reviews[next].checks[goal.id].expected,7)
})

test('keeping a plan does not create daily tasks, adding creates a single extra one',()=>{
  for(const mode of ['keep','add']) {
    const {plan,goal,draft}=fixture()
    applyReview(plan,goal.id,monday,next,{...draft,mode},()=> 'new')
    assert.equal(plan.tasks.length,mode==='keep'?2:3)
    assert.equal(plan.tasks[0].until,undefined)
    assert.equal(plan.reviews[next].checks[goal.id].expected,6)
  }
})

test('weekly changes keep an action excluded from reminders',()=>{
  const {plan,goal,draft}=fixture()
  draft.intention.remind=false
  applyReview(plan,goal.id,monday,next,draft,()=> 'quiet')
  assert.equal(plan.tasks.find(t=>t.id==='quiet').remind,false)
})
