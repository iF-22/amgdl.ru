import test from 'node:test'
import assert from 'node:assert/strict'
import { demoPlan, examples, appendGuide, newGuide } from '../src/guide.js'
import { blank, recordEffort, occurs, isDone, addDays } from '../src/plan.js'
import { resultAt, clash, checkOnOrAfter, nextCheck } from '../src/measurement.js'
import { weeklyGoal, applyReview, initialCheck, saveMeasurement } from '../src/review.js'

const today = '2027-01-04'
function fixture() {
  let n=0
  const plan=blank()
  for (const sample of examples) appendGuide(plan,newGuide(today,sample.icon,sample),today,()=>String(++n))
  const [english,book]=plan.goals
  const [practice,read]=plan.tasks
  return {plan,english,book,practice,read}
}

test('the local demo starts with a single book and no other activity',()=>{
  let n=0
  const demo = demoPlan(today,()=>String(++n))
  assert.equal(demo.goals.length,1)
  assert.equal(demo.goals[0].example,true)
  assert.equal(demo.goals[0].unit,'страниц')
  assert.equal(demo.tasks.length,1)
  assert.equal(demo.tasks[0].goal,demo.goals[0].id)
  assert.deepEqual(blank(),{goals:[],tasks:[],reviews:{}})
})

test('two goal templates have distinct methods and no recorded activity',()=>{
  const {plan,english,book,practice,read}=fixture()
  assert.equal(plan.goals.length,2)
  assert.equal(plan.tasks.length,2)
  assert.equal(practice.effort,null)
  assert.equal(book.unit,'страниц')
  assert.equal(english.frequency,'month')
  assert.equal(nextCheck(plan,english,today),'2027-02-04')
  assert.equal(nextCheck(plan,book,today),null)
  assert.equal(resultAt(plan,book,today),0)
  assert(!isDone(read,today))
  read.effort.amount=20
  assert.equal(fixture().read.effort.amount,10)
})

test('correcting a day replaces the quantity, including partial and excess pages',()=>{
  const {plan,book,read}=fixture()
  book.baseline=40
  recordEffort(read,today,6)
  assert(!isDone(read,today))
  assert.equal(resultAt(plan,book,today),46)
  recordEffort(read,today,10)
  assert(isDone(read,today))
  const tomorrow=addDays(today,1)
  recordEffort(read,tomorrow,14)
  plan.tasks.push({...read,effort:{unit:'мин',amount:10}}, {...read,goal:'other'})
  read.days=[2]
  assert(occurs(read,today))
  assert.equal(resultAt(plan,book,today),50)
  assert.equal(resultAt(plan,book,tomorrow),64)
  recordEffort(read,today,0)
  assert.equal(resultAt(plan,book,tomorrow),54)
  assert(!isDone(read,today))
})

test('a weekly decision never writes an automatic measurement or repeats history',()=>{
  const {plan,book,read}=fixture()
  recordEffort(read,today,6)
  const info=weeklyGoal(plan,book,today,today)
  assert.equal(info.canMeasure,false)
  assert.equal(info.check.actual,6)
  assert.throws(()=>saveMeasurement(plan,book.id,today,{actual:100},today))
  applyReview(plan,book.id,today,today,{mode:'edit',sourceId:read.id,check:initialCheck(info),
    intention:{...read,effort:{amount:15,unit:'страниц'}}},()=> 'replacement')
  assert.equal(plan.reviews[today].checks[book.id].actual,undefined)
  const next=addDays(today,7)
  recordEffort(plan.tasks.at(-1),next,15)
  assert.equal(resultAt(plan,book,next),21)
  assert.equal(weeklyGoal(plan,book,today,next).check.actual,6)
})

test('manual outcomes are independent of practice and optional between scheduled checks',()=>{
  const {plan,english,practice}=fixture()
  practice.done.push(today)
  const info=weeklyGoal(plan,english,today,today)
  assert.equal(info.canMeasure,false)
  assert.equal(info.nextCheck,null)
  assert(info.canPlan)
  applyReview(plan,english.id,today,today,{mode:'keep',check:initialCheck(info)},()=>null)
  assert.equal(resultAt(plan,english,today),3)
  assert.equal(plan.reviews[today].checks[english.id].actual,undefined)
  english.frequency='event'
  assert.equal(nextCheck(plan,english,today),null)
  assert(weeklyGoal(plan,english,today,today).canMeasure)
  for(const actual of [7,8]) saveMeasurement(plan,english.id,today,{actual,unit:english.unit},today)
  assert.equal(resultAt(plan,english,today),8)
})

test('month end, leap year, quarter, week, deadline and legacy schedules',()=>{
  const g={firstCheck:'2028-01-31',frequency:'month',due:'2028-07-12'}
  assert.equal(checkOnOrAfter(g,'2028-02-01'),'2028-02-29')
  assert.equal(checkOnOrAfter(g,'2028-03-01'),'2028-03-31')
  g.frequency='quarter'
  assert.equal(checkOnOrAfter(g,'2028-02-01'),'2028-04-30')
  assert.equal(checkOnOrAfter(g,'2028-05-01'),g.due)
  assert.equal(checkOnOrAfter(g,'2028-07-13'),null)
  g.frequency='week'
  assert.equal(checkOnOrAfter(g,'2028-02-01'),'2028-02-07')
  assert.equal(checkOnOrAfter({due:g.due},today),'2027-01-10')
})

test('overlapping duplicates are rejected, disjoint days and different times remain possible',()=>{
  const {plan,book,read}=fixture()
  const a={...read,days:[0]}, b={...read,title:'  '+read.title.toUpperCase()+'  '}
  assert(clash(a,b))
  assert(!clash(a,{...b,days:[1]}))
  assert(!clash(a,{...b,time:'12:00'}))
  assert.throws(()=>applyReview(plan,book.id,today,today,{mode:'add',check:{},intention:b},()=> 'duplicate'), /уже есть/)
  assert.equal(plan.tasks.length,2)
})
