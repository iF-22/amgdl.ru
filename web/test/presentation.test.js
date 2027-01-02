import { test } from 'node:test'
import assert from 'node:assert/strict'
import { weekRange, numberText, goalText, progressText, quantity } from '../src/format.js'
import { targetIssue } from '../src/measurement.js'
import { describeTask } from '../src/review.js'

test('одинаковая шкала при создании и редактировании цели, с учётом уже записанных замеров',()=>{
  const goal = {value:3,target:3,mode:'manual'}
  assert.ok(targetIssue(goal))
  assert.equal(targetIssue(goal),targetIssue({...goal,baseline:3,value:10}))
  assert.equal(targetIssue({...goal,baseline:10}), '')
  assert.ok(targetIssue({...goal,baseline:10,mode:'sum'}))
  assert.equal(targetIssue({...goal,baseline:1,mode:'sum'}),'')
})

test('значение, сводка и прогресс отображают десятичную запятую и сохраняют пользовательские единицы',()=>{
  assert.equal(numberText(0),'0')
  assert.equal(numberText(''),'—')
  assert.equal(numberText(0.001),'0,001')
  assert.equal(quantity(1,'минут'),'1 минута')
  assert.equal(quantity(3,'минут'),'3 минуты')
  assert.equal(quantity(11,'страниц'),'11 страниц')
  assert.equal(quantity(21,'страниц'),'21 страница')
  assert.equal(quantity(2.5,'страниц'),'2,5 страницы')
  assert.equal(quantity(2.5,'км/ч'),'2,5 км/ч')
  assert.equal(quantity(1,'constructor'),'1 constructor')
  assert.equal(goalText({value:2.5,target:3,unit:'минут'}),'2,5 → 3 минуты')
  assert.equal(progressText({actual:2.5,target:10,unit:'страниц'}),'2,5 из 10 страниц')
  assert.equal(describeTask({days:[],start:'2026-03-05',time:'09:30'}),'Один раз · 5 марта · 09:30')
  assert.equal(describeTask({days:[0,1],time:'11:00',effort:{amount:4.5,unit:'минут'}}),'Пн, Вт · 11:00 · 4,5 минуты')
})

test('диапазон недели учитывает длину месяца, год и ширину календаря',()=>{
  const today='2027-01-02'
  assert.equal(weekRange('2026-12-28',today),'28 декабря — 3 января')
  assert.equal(weekRange('2026-12-28',today,true),'28 дек — 3 янв')
  assert.equal(weekRange('2027-01-04',today),'4–10 января')
  assert.equal(weekRange('2026-06-08',today),'8–14 июня 2026')
  assert.equal(weekRange('2027-08-30',today),'30 августа — 5 сентября')
  assert.equal(weekRange('2028-02-28',today),'28 февраля — 5 марта')
})
