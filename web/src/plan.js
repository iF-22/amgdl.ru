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
export const formatDay = (key, options = {day:'numeric', month:'long'}) => parseDay(key).toLocaleDateString('ru-RU',options)
export const percent = (n,total) => total ? Math.min(100,Math.round(n/total*100)) : 0
export const blank = () => ({goals:[], tasks:[], reviews:{}})
export const occurs = (t,key) => key >= t.start && (t.days.length ? t.days.includes(weekday(key)) : key === t.start)
export function example(today) {
  const start = addDays(today,-21)
  const goals = [
    {id:'run',icon:0,title:'Пробежать полумарафон',vision:'Бегать легко и регулярно', approach:'Чередовать короткие пробежки с одной длинной в неделю. Измерять самую длинную дистанцию без остановок.', value:12, target:21.1, unit:'км'},
    {id:'english',icon:1,title:'Беседа на английском',vision:'Свободно общаться в путешествиях', approach:'Обсуждать услышанное с собеседником. Замерять время разговора без перехода на русский.', value:8, target:20, unit:'мин'},
    {id:'read',icon:2,title:'Прочитать 24 книги',vision:'Больше читать и применять новые идеи', approach:'Выделять время после обеда и записывать одну полезную мысль из каждой книги.', value:6,target:24,unit:'книг'}
  ].map(g => ({...g, due:addDays(today,180)}))
  const tasks = [
    ['Утренняя пробежка 3 км','run','07:00'],
    ['Обсудить утро на английском','english','09:00'],
    ['Прочитать 20 страниц','read','13:30'],
    ['Пересказать подкаст на английском','english','18:00'],
    ['Сделать растяжку 15 минут','run','21:00']
  ].map(([title,goal,time],i) => ({
    id:'sample'+i, title,goal,time,start, days:[0,1,2,3,4,5,6],
    done: Array.from({length:22},(_,j) => j).filter(j => i < (j===0 ? 2 : [5,4,5,3,5,4,2][j%7])).map(j=>addDays(today,-j))
  }))
  const monday = addDays(today,-weekday(today))
  const reviews = {
    [monday]: {checks:{
      english:{expected:10,actual:8,unit:'мин',lesson:'Когда не хватает слова, сразу перехожу на русский.',adjust:'Попробую сначала объяснить слово по-английски.'},
      run:{expected:12,actual:12,unit:'км'},
      read:{expected:7,actual:'',unit:'книг'}
    }}
  }
  return {goals, tasks, reviews}
}
