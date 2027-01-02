import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const worker = readFileSync(new URL('../public/sw.js',import.meta.url),'utf8')
function setup(windows=[]) {
  const events={},shown=[],opened=[]
  const self = {
    addEventListener:(type,fn)=>events[type]=fn,
    location:{origin:'https://example.test'},
    registration:{showNotification:(title,options)=>shown.push({title,...options})},
    clients:{matchAll:async()=>windows,openWindow:url=>opened.push(url)}
  }
  runInNewContext(worker,{self,URL,URLSearchParams,MessageChannel,setTimeout,clearTimeout})
  async function send(type,details) {
    let promise
    events[type]({...details,waitUntil:p=>{promise=p}})
    await promise
  }
  return {send,shown,opened}
}

test('notification opens the date of the action, including tomorrow after midnight',async()=>{
  const {send,shown,opened}=setup()
  const message={kind:'actions',day:'2027-01-04',time:'00:10',tag:'actions-2027-01-04-00:10',title:'Чтение',body:'Завтра в 00:10'}
  await send('push',{data:{json:()=>message}})
  assert.equal(shown[0].tag,message.tag)
  assert.equal(shown[0].title,message.title)
  assert.equal(shown[0].body,message.body)
  await send('notificationclick',{notification:{...shown[0],close(){}}})
  assert.deepEqual(opened,['/#notice=actions&day=2027-01-04&time=00%3A10'])
})

test('reuse the planner only when it can accept navigation without losing edits',async()=>{
  let accepted=true,focus=0,entry
  const {send,opened}=setup([{
    url:'https://example.test/#day',
    postMessage(data,[port]) {entry=data;port.postMessage(accepted);port.close()},
    focus(){focus++}
  }])
  const notification={data:{kind:'weekly',day:'2027-01-03'},close(){}}
  await send('notificationclick',{notification})
  assert.equal(entry,'notice=weekly&day=2027-01-03&time=')
  assert.equal(focus,1)
  assert.equal(opened.length,0)
  accepted=false
  await send('notificationclick',{notification})
  assert.equal(focus,1)
  assert.deepEqual(opened,['/#'+entry])
})
