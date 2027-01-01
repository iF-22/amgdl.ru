import { addDays, blank, recordEffort } from '../src/plan.js'
import { newGuide, appendGuide } from '../src/guide.js'
import { mondayOf } from '../src/review.js'

// Weekly manual goals from the original planner, with full and partial practice.
const examples = [
  {title:'Английский',value:3,target:20,unit:'минут',expected:5,action:'Пересказ',effort:{amount:5,unit:'мин'}},
  {title:'Чтение',value:0,target:6,unit:'книг',expected:1,action:'Читать',effort:{amount:15,unit:'стр.'}}
]
export function weekExample(today) {
  const monday = addDays(mondayOf(today),-7)
  const plan = blank()
  let counter = 0
  for (const sample of examples.slice(0,2)) {
    const guide = newGuide(monday,sample.icon,sample)
    appendGuide(plan,guide,monday,()=>String(++counter))
  }
  const [english, reading] = plan.tasks
  const checks = plan.reviews[monday].checks
  checks[english.goal].actual=3
  checks[reading.goal].actual=0
  for (let day=0;day<7;day++) {
    recordEffort(english,addDays(monday,day),5)
    if (day===1 || day===4) recordEffort(reading,addDays(monday,day),15)
  }
  return plan
}
