import test from 'node:test'
import assert from 'node:assert/strict'
import {dayCompletion, effortOn, effortSummary, isDone, recordEffort} from '../src/plan.js'

const task = () => ({
  id:'read', title:'Почитать', start:'2027-01-04', days:[0,1,2], done:[],
  effort:{amount:15, unit:'стр.'}
})
const week = ['2027-01-04','2027-01-05','2027-01-06','2027-01-07'].map(key=>({key}))

test('partial completion counts as practice and exceeding the target keeps the actual amount',()=>{
  const read = task()
  recordEffort(read,'2027-01-04',5)
  recordEffort(read,'2027-01-05',18)
  assert.equal(isDone(read,'2027-01-04'),false)
  assert.equal(isDone(read,'2027-01-05'),true)
  assert.deepEqual(effortSummary([read],week),[
    {id:'read', title:'Почитать',actual:23,target:45,active:2,days:3,unit:'стр.'}
  ])
})

test('changing a daily target preserves recorded values and corrections replace the daily total',()=>{
  const read = task()
  recordEffort(read,'2027-01-04',5)
  read.effort.amount = 20
  recordEffort(read,'2027-01-04',15)
  assert.equal(isDone(read,'2027-01-04'),true)
  assert.equal(effortOn(read,'2027-01-05').target,20)
  assert.equal(effortSummary([read],week)[0].target,55)
})

test('simple checkmarks have no invented volume',()=>{
  const read = task()
  read.done.push('2027-01-04')
  assert.equal(effortOn(read,'2027-01-04'),null)
  assert.equal(isDone(read,'2027-01-04'),true)
  read.effort = null
  assert.deepEqual(effortSummary([read],week),[])
})

test('calendar includes the actual fraction and uses the original target after an edit',()=>{
  const key = week[0].key
  const read = task()
  assert.deepEqual(dayCompletion([],key),{total:0,done:0,partial:0,progress:0})
  assert.equal(dayCompletion([read],key).progress,0)
  recordEffort(read,key,9)
  read.effort.amount = 25
  assert.deepEqual(dayCompletion([read],key),{total:1,done:0,partial:1,progress:60})
  recordEffort(read,key,0)
  assert.equal(dayCompletion([read],key).progress,0)
})

test('calendar weights checkmarks and quantities equally and caps each action at its own share',()=>{
  const key = week[0].key
  const read = task()
  const check = {done:[]}
  recordEffort(read,key,30)
  assert.equal(dayCompletion([read,check],key).progress,50)
  check.done.push(key)
  assert.deepEqual(dayCompletion([read,check],key),{total:2,done:2,partial:0,progress:100})
  recordEffort(read,key,9)
  assert.deepEqual(dayCompletion([read,check],key),{total:2,done:1,partial:1,progress:80})
})

test('calendar reserves empty and complete rings for exact states',()=>{
  const key = week[0].key
  const read = task()
  read.effort.amount = 1000
  recordEffort(read,key,1)
  assert.equal(dayCompletion([read],key).progress,1)
  recordEffort(read,key,999)
  assert.equal(dayCompletion([read],key).progress,99)
})
