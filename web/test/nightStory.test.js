import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createNightSequence, createNightStory, nightLayout, sampleEpisode } from '../src/ui/nightStory.js'

const phone = {left:284,top:0,right:1726,bottom:725,shade:760,title:{left:356,top:286,right:973,bottom:439}}
const portrait = {left:480,top:0,right:2150,bottom:725,shade:781,scale:.2145,title:{left:564,top:-30,right:1280,bottom:147}}
const landscape = {left:0,top:116,right:2170,bottom:682,shade:716,title:{left:89,top:331,right:615,bottom:467}}
const desktop = {left:0,top:157,right:2170,bottom:667,shade:330}
const seeded = seed=>()=> (seed = seed * 16807 % 2147483647) / 2147483647

test('exactly two movements play while the angler and meteor keep their own clocks',()=>{
  const story = createNightStory(seeded(134))
  story.resize(portrait)
  const seen = new Set()
  const last = {bite:0, meteor:0}
  let previous = []
  for (let tick=0; tick<36000; tick++) {
    const time = tick / 10
    const frame = story(time)
    const active = Object.keys(frame).filter(name=>frame[name]>0)
    assert.equal(active.length,2,'active movements at '+time)
    assert.ok(!frame.bite || !frame.boat)
    for (const name of active) {
      seen.add(name)
      if (name in last) {
        if (!previous.includes(name)) {
          const interval = time - last[name]
          const [min,max] = name==='meteor' ? [180,420] : last.bite===0 ? [4,31] : [17,90]
          assert.ok(interval>=min && interval<=max, name+' after '+interval+' s')
          last[name] = time
        }
      } else assert.ok(frame[name]<=1)
    }
    previous = active
  }
  assert.deepEqual([...seen].sort(),['birds','bite','boat','gust','meteor','mist','moon','pine','stars','water'])
})

test('the phone opens on a varied pair with both movements in progress',()=>{
  const first = new Set(), pairs = new Set()
  for (const seed of [.01,.3,.4,.5,.75,.95]) {
    const {scene,start,tail} = createNightSequence(()=>seed,portrait)(0)
    const frame = sampleEpisode({},scene,-start,tail)
    const active = Object.keys(frame).filter(key=>frame[key]>0)
    assert.deepEqual(new Set(active),new Set([tail[0],scene[0][0]]))
    assert.equal(active.length,2)
    pairs.add(active.sort().join(' '))
    first.add(scene[0][0])
  }
  assert.equal(pairs.size,6)
  assert.deepEqual([...first].sort(),['birds','gust','mist','moon','stars','water'])
})

test('the first two stories include the moon, a bite and any visible pine',()=>{
  const narrow = {...phone,right:1583}
  const beyondPine = {...phone,right:1531}
  for (const crop of [narrow,phone,portrait,landscape,desktop,beyondPine]) {
    const regular = ['boat','mist','birds','stars','water','moon','bite']
    if (crop!==beyondPine) regular.push('pine','gust')
    for (let seed=1; seed<=100; seed++) {
      const choose = createNightSequence(seeded(seed*10273),crop)
      const seen = new Set()
      let time = 0, stories = 0
      while (stories<7) {
        const {scene,next} = choose(time)
        time = next
        if (scene.length===1) continue
        for (const [name] of scene) seen.add(name)
        if (++stories===2) {
          assert.equal(seen.has('pine'),crop!==beyondPine)
          assert.ok(seen.has('moon') && seen.has('bite'))
        }
      }
      assert.deepEqual(seen,new Set(regular))
    }
  }
})

test('the exposed pine tip bends further when the other branches leave the frame',()=>{
  const extra = crop=>nightLayout(crop).tipFlex
  assert.equal(extra(desktop),0)
  assert.equal(extra(landscape),0)
  assert.ok(extra({...phone,right:1824})>0 && extra({...phone,right:1824})<extra(phone))
  assert.equal(extra(phone),1)
})

test('tilt respects the space around the pine and caps movement on wider headers',()=>{
  for (const scale of [.18,portrait.scale,.23,.3655,.415,1]) {
    const {travel} = nightLayout({...portrait,scale})
    assert.ok(travel<=32)
    assert.ok(travel*scale<=7)
    assert.ok(travel*scale>5)
  }
})

test('a flock crosses the sky once and leaves it empty on either side of the cue',()=>{
  const scene = [['birds',2,14]]
  const frame = {}
  const positions = [0,1.99,5,8,11,14,16].map(t=>sampleEpisode(frame,scene,t).birds)
  assert.deepEqual(positions,[0,0,.25,.5,.75,0,0])
})

test('a breeze travels from water to boat to pine without moving all three together',()=>{
  const {scene,tail,start,next} = createNightSequence(()=>.99)(0)
  const beats = []
  for (let tick=0; tick/10<next-start; tick++) {
    const state = sampleEpisode({},scene,tick/10,tail)
    const active = Object.keys(state).filter(key=>state[key]>0).sort().join(' ')
    if (active!==beats.at(-1)) beats.push(active)
  }
  assert.deepEqual(beats,['gust moon','boat gust','boat pine'])
})

test('each handoff replaces one detail and preserves the other at the exact boundary',()=>{
  const choose = createNightSequence(seeded(86),portrait)
  const story = createNightStory(seeded(86))
  const active = time=>Object.entries(story(time)).filter(([,v])=>v>0).map(([k])=>k)
  story.resize(portrait)
  let time = 0, pair = active(0)
  const pairs = new Set()
  for (let i=0; i<500; i++) {
    const {scene,start,next} = choose(time)
    for (const at of [...scene.slice(1).map(c=>start+c[1]),next]) {
      assert.equal(active(at-.0001).length,2)
      assert.equal(active(at).length,2)
      const incoming = active(at+.0001)
      assert.equal(incoming.length,2)
      assert.equal(incoming.filter(key=>pair.includes(key)).length,1)
      pairs.add(incoming.join(' '))
      pair = incoming
    }
    time = next
  }
  assert.ok(pairs.size>=30)
})

test('a story can bring back the mist and still avoids repeating the last twelve paths',()=>{
  const choose = createNightSequence(seeded(1653),portrait)
  const seen = new Map(), recent = []
  let time = 0, previous = [], recurringMist = 0, usualOverlap = 0
  for (let i=0; i<2000; i++) {
    const {scene,start,next,tail,outgoing} = choose(time)
    if (i===0) assert.ok(start<time)
    else assert.equal(start,time)
    assert.ok(tail[1]<0 && tail[2]>0)
    assert.equal(tail[2],scene[1][1])
    assert.equal(scene[0][1],0)
    const [,from,to] = outgoing
    const passed = (next-start-from)/(to-from)
    if (passed>=.75 && passed<=.85) usualOverlap++
    assert.ok(passed>0 && passed<1)
    time = next

    const path = scene.filter(([name])=>name!=='meteor').map(([name])=>name)
    const key = path.join(' ')
    if (path.includes('gust')) assert.deepEqual(path.slice(path.indexOf('gust')),['gust','boat','pine'])
    if (path.includes('stars')) assert.equal(path[path.indexOf('stars')+1],'moon')
    if (path.includes('bite')) {
      assert.equal(path.at(-1),'bite')
      assert.ok(['water','mist'].includes(path.at(-2)))
      assert.ok(!path.includes('boat'))
    }
    if (path.includes('mist')) {
      if (previous.includes('mist')) recurringMist++
      const [,begin,end] = scene.find(([name])=>name==='mist')
      assert.ok(end-begin>5)
    }
    assert.ok(path.length<=4)
    assert.equal(new Set(path).size,path.length)
    assert.ok(!recent.includes(key))
    assert.notEqual(path[0],previous[0])
    assert.notEqual(path[0],previous.at(-1))
    recent.push(key)
    if (recent.length>12) recent.shift()
    previous = path
    if (seen.has(key)) assert.notDeepEqual(scene,seen.get(key))
    seen.set(key,scene)

    for (let j=1; j<scene.length; j++) {
      const [,from,to] = scene[j]
      const [,prevFrom,prevTo] = scene[j-1]
      assert.ok(prevFrom<from && from<prevTo)
      if (scene[j][0]==='meteor') assert.ok(to<prevTo && j===scene.length-1)
      else assert.ok(prevTo<to)
      if (j>=2) assert.equal(from,scene[j-2][2])
    }
  }
  assert.ok(recurringMist>0)
  assert.ok(usualOverlap>1000)
  assert.equal(seen.size,35)
  assert.ok(seen.has('mist gust boat pine'))
  assert.ok(seen.has('gust boat pine'))
  assert.ok(seen.has('stars moon water boat'))
  assert.ok(seen.has('birds moon water'))
})

test('the first light and the wind follow the positions of the birds and ripples',()=>{
  for (const speed of [0,.5,.999]) {
    const choose = createNightSequence(()=>speed)
    let time = 0
    for (let i=0; i<300; i++) {
      const {scene,next} = choose(time)
      time = next
      for (let j=1; j<scene.length; j++) {
        const [source,start,end] = scene[j-1]
        const [target,from,to] = scene[j]
        if (source==='birds' && target==='moon') {
          const crossing = start + .52*(end-start)
          assert.ok(from<crossing && crossing<to)
        }
        if (source==='gust' && target==='boat') {
          const crest = from + .1*(to-from) - start
          assert.ok(crest>.48*(end-start) && crest<.63*(end-start))
        }
      }
    }
  }
})

test('only visible stars glint, with no gaps left by the ones above the crop',()=>{
  for (const [crop,count] of [[phone,8],[portrait,6],[landscape,5],[desktop,3]]) {
    const {glints,span} = nightLayout(crop)
    let end = 0
    for (let i=0; i<count; i++) {
      const [x,y,at,length] = glints.slice(i*4,i*4+4)
      assert.ok(x>=crop.shade && x<=crop.right && y>=crop.top && y<=crop.bottom)
      assert.ok(length>0 && (i ? at<end : at===0))
      end = Math.max(end,at+length)
    }
    assert.ok(Math.abs(span-end)<1e-6)
    assert.ok(glints.slice(count*4).every(n=>n===0))
  }
})

test('the entry follows the title and shade, the exit follows the last bird',()=>{
  const withTitle = nightLayout(phone)
  const withoutTitle = nightLayout({...phone,title:null})
  assert.ok(withTitle.entry>withoutTitle.entry)
  assert.ok(withoutTitle.entry>phone.left)
  const lengths = [phone,landscape].map(crop=>{
    const {scene} = createNightSequence(()=>.40,crop)(0)
    const [name,from,to] = scene[0]
    assert.equal(name,'birds')
    const lead = age=>sampleEpisode({},scene,age).birds*2482-42
    const speed = lead(1.5)-lead(.5)
    assert.ok(Math.abs(lead(from+.001)-nightLayout(crop).entry)<1)
    assert.ok(Math.abs(lead(to-.001)-204-36-crop.right)<1)
    return {duration:to-from,speed}
  })
  assert.ok(lengths[0].duration<lengths[1].duration)
  assert.ok(Math.abs(lengths[0].speed-lengths[1].speed)<1e-6)
})

test('rotation preserves the flight clock and a flock past the edge does not return',()=>{
  const story = createNightStory(()=>.40)
  story.resize(phone)
  const first = story(0).birds
  const speed = story(1).birds-first
  assert.ok(speed>0)
  for (const [time,crop] of [[1,landscape],[2,phone],[3,landscape]]) {
    story(time)
    story.resize(crop)
    assert.ok(Math.abs(story(time).birds-first-speed*time)<1e-6)
  }
  const late = (.85-first)/speed
  assert.ok(story(late).birds>0)
  story.resize(phone)
  assert.equal(story(late).birds,0)
  story.resize(landscape)
  assert.equal(story(late+.1).birds,0)
})

test('resize during a handoff keeps the previous and upcoming stories in sync',()=>{
  const random = seeded(292)
  const story = createNightStory(seeded(134))
  story.resize(phone)
  const crops = [phone,portrait,landscape,desktop,{...phone,right:1400,top:260}]
  for (let tick=0; tick<36000; tick++) {
    if (tick===600) story.resize(landscape)
    if (tick>1200 && tick%73===0) story.resize(crops[Math.floor(random()*crops.length)])
    const active = Object.values(story(tick/60)).filter(value=>value>0)
    assert.equal(active.length,2,'number of movements at '+tick/60)
  }
})

test('cropped trees, stars and fishing tackle are excluded from new paths',()=>{
  const crop = {left:550,top:260,right:1400,bottom:690,shade:810}
  const choose = createNightSequence(seeded(715),crop)
  let time = 0
  for (let i=0; i<100; i++) {
    const {scene,next} = choose(time)
    assert.ok(scene.every(([name])=>!['stars','pine','gust','bite','meteor'].includes(name)))
    time = next
  }
})
