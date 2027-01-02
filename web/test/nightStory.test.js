import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createNightSequence, createNightStory, nightLayout } from '../src/ui/nightStory.js'

const phone = {left:284,top:0,right:1726,bottom:725,shade:760,title:{left:356,top:286,right:973,bottom:439}}
const portrait = {left:480,top:0,right:2150,bottom:725,shade:781,scale:.2145,title:{left:564,top:-30,right:1280,bottom:147}}
const landscape = {left:0,top:116,right:2170,bottom:682,shade:716,title:{left:89,top:331,right:615,bottom:467}}
const desktop = {left:0,top:157,right:2170,bottom:667,shade:330}
const seeded = seed=>()=> (seed = seed * 16807 % 2147483647) / 2147483647

const effects = ['birds','bite','boat','gust','meteor','mist','moon','pine','snow','stars','water']
const cropped = {left:550,top:260,right:1400,bottom:690,shade:810}
const moving = frame=>Object.keys(frame).filter(name=>frame[name]>0).sort()

test('each bag plays every visible effect once and protects both sides of the boundary',()=>{
  for (const crop of [phone,portrait,landscape,desktop,cropped]) {
    const expected = crop===cropped ? ['birds','boat','gust','mist','moon','water'] : effects
    const sequence = createNightSequence(seeded(1653),crop)
    let previous = [], bag = []
    for (let i=0; i<2000; i++) {
      const time = sequence.next
      sequence.advance()
      for (const {name,start} of sequence.active) {
        if (start!==time) continue
        if (bag.length<2) assert.ok(!previous.includes(name))
        bag.push(name)
        if (bag.length===expected.length) {
          assert.deepEqual([...bag].sort(),expected)
          previous = bag.slice(-2)
          bag = []
        }
      }
    }
  }
})

test('all pairs and triples occur, with no solo or fourth movement even at exact handoffs',()=>{
  const sequence = createNightSequence(seeded(134),portrait)
  const story = createNightStory(seeded(134))
  story.resize(portrait)
  const pairs = new Set(), triples = new Set()
  for (let i=0; i<10000; i++) {
    const time = sequence.next
    sequence.advance()
    const {active,next} = sequence
    assert.ok(next>time)
    const names = active.map(cue=>cue.name).sort()
    assert.ok(names.length===2 || names.length===3)
    assert.equal(new Set(names).size,names.length)
    assert.deepEqual(moving(story(time)),names)
    assert.deepEqual(moving(story((time+next)/2)),names)
    if (names.length===2) pairs.add(names.join(' '))
    else triples.add(names.join(' '))
  }
  assert.equal(pairs.size,55)
  assert.equal(triples.size,165)
})

test('a pair hands off at 75–85% of the first ending movement, a triple waits for a slot',()=>{
  const sequence = createNightSequence(seeded(27),portrait)
  const fractions = new Set()
  for (let i=0; i<1000; i++) {
    sequence.advance()
    const {active,next} = sequence
    const first = active.reduce((a,b)=>a.end<=b.end?a:b)
    if (active.length===3) {
      assert.equal(next,first.end)
    } else {
      const progress = (next-first.start)/(first.end-first.start)
      assert.ok(progress>=.75 && progress<=.85)
      fractions.add(Math.round(progress*100))
    }
  }
  assert.ok(fractions.size>=10)
})

test('mist and water last 8.6 s even when they finish together',()=>{
  const sequence = createNightSequence(()=>0,portrait)
  sequence.advance()
  assert.deepEqual(sequence.active.map(cue=>cue.name),['mist','water'])
  assert.ok(sequence.active.every(cue=>cue.end===8.6))
  const story = createNightStory(()=>0)
  story.resize(portrait)
  assert.equal(story(4.3).mist,.5)
  assert.equal(story(4.3).water,1)
  assert.equal(moving(story(8.59)).length,3)
  const after = story(8.6)
  assert.equal(after.water,0)
  assert.equal(after.mist,0)
  assert.equal(moving(after).length,2)
})

test('the moon, boat and meteor take 8.6 seconds, snow takes 14 and the bite keeps its own clock',()=>{
  for (const crop of [portrait,desktop]) {
    const lengths = {moon:8.6,meteor:8.6,boat:8.6,snow:14,bite:3.43*(1+.36*nightLayout(crop).small)}
    for (const name of Object.keys(lengths)) {
      const sequence = createNightSequence(seeded(712),crop)
      const story = createNightStory(seeded(712))
      story.resize(crop)
      let cue
      while (!cue && sequence.next<60) {
        sequence.advance()
        cue = sequence.active.find(c=>c.name===name)
      }
      assert.ok(cue)
      assert.ok(Math.abs(cue.end-cue.start-lengths[name])<1e-10)
      const halfway = story((cue.start+cue.end)/2)[name]
      assert.ok(Math.abs(halfway-(name==='bite'?3.43:1)/2)<1e-10)
      assert.equal(story(cue.end)[name],0)
    }
  }
})

test('snow stays in sync across rotation and another movement takes its slot when the summit disappears',()=>{
  const story = createNightStory(seeded(712))
  story.resize(portrait)
  assert.deepEqual(moving(story(0)),['moon','snow'])
  const {moon,snow} = story(3.5)
  assert.equal(snow,.25)
  story.resize(desktop)
  assert.equal(story(3.5).snow,snow)
  story.resize(cropped)
  const frame = story(3.5)
  assert.equal(story.layout.available.snow,false)
  assert.equal(frame.snow,0)
  assert.equal(frame.moon,moon)
  assert.equal(moving(frame).length,2)
})

test('all six flights descend in the visible sky clear of the moon and the title',()=>{
  const narrow = {...portrait,shade:932,title:{left:755,right:1380,top:-72,bottom:81}}
  const tallTitle = {...portrait,title:{left:550,right:1229,top:21,bottom:186}}
  const widePhone = {...portrait,left:0,shade:391,title:{left:77,right:737,top:33,bottom:194}}
  for (const crop of [phone,narrow,portrait,tallTitle,widePhone,landscape,desktop]) {
    const {available,meteors} = nightLayout(crop)
    assert.ok(available.meteor)
    assert.equal(new Set(meteors.filter(Boolean).map(path=>path.join())).size,6)
    assert.ok(meteors.some(([x0,y0,x1,y1])=>x0-x1>350 && y1-y0>110))
    assert.ok(meteors.some(([x0,,x1])=>x1>x0))
    for (const [x0,y0,x1,y1] of meteors) {
      assert.ok(y1>y0 && Math.hypot(x1-x0,y1-y0)>200)
      assert.ok(Math.min(x0,x1)>=crop.shade && Math.max(x0,x1)<=crop.right)
      assert.ok(y0>=crop.top && y1<=crop.bottom)
      for (let i=0; i<=100; i++) {
        const x = x0+(x1-x0)*i/100, y = y0+(y1-y0)*i/100
        assert.ok(Math.hypot(x-1190,y-302)>100)
        const t = crop.title
        assert.ok(!t || x<t.left || x>t.right || y<t.top || y>t.bottom)
      }
    }
  }
})

test('the meteor exhausts each shuffled set, never repeats at the boundary and keeps its route on resize',()=>{
  const seq = createNightSequence(seeded(5),portrait)
  let last
  const seen = new Set()
  for (let pass=0; pass<60; pass++) {
    const deadline = seq.next+100
    let flight
    while (!flight && seq.next<deadline) {
      const time = seq.next
      seq.advance()
      flight = seq.active.find(cue=>cue.name==='meteor' && cue.start===time)
    }
    assert.ok(flight)
    const route = seq.layout.meteors.indexOf(seq.layout.meteor)
    assert.ok(route>=0)
    assert.notEqual(route,last)
    last = route
    seen.add(route)
    if (pass%6===5) {
      assert.equal(seen.size,6)
      seen.clear()
    }
    seq.resize(pass%2 ? portrait : desktop,flight.start+.01)
    seq.advance()
    assert.ok(seq.active.includes(flight))
    assert.equal(seq.layout.meteor,seq.layout.meteors[route])
  }
})

test('switching plan sections leaves the shooting star on the same path',()=>{
  for (const [bottom,right] of [[150,1280],[165,1259],[186,1229]]) {
    const path = width=>nightLayout({...portrait,title:{...portrait.title,right:width,bottom}}).meteors
    assert.deepEqual(path(right),path(960))
  }
})

test('frame rate and repeated draws at the same time do not change the bag',()=>{
  const fast = createNightStory(seeded(777)), slow = createNightStory(seeded(777))
  fast.resize(portrait)
  slow.resize(portrait)
  for (let tick=0; tick<=3600; tick++) {
    const frame = fast(tick/60)
    if (tick%137!==0) continue
    assert.deepEqual(slow(tick/60),frame)
    slow.resize(portrait)
    assert.deepEqual(slow(tick/60),frame)
  }
})

test('the pine sways for 10 seconds, easing in and out across rotation',()=>{
  const story = createNightStory(seeded(1))
  story.resize(portrait)
  const start = story(.1).pine
  assert.ok(start>0 && start<.01)
  assert.equal(story(4).pine,1)
  story.resize(landscape)
  assert.equal(story(5).pine,1)
  const fading = story(8).pine
  assert.ok(fading>0 && fading<1)
  const end = story(9.9).pine
  assert.ok(end>0 && end<.01)
  assert.equal(story(10).pine,0)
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

test('only visible stars glint, with no gaps left by the ones above the crop',()=>{
  for (const [crop,count] of [[phone,15],[portrait,13],[landscape,11],[desktop,8]]) {
    const sequence = createNightSequence(seeded(134),crop)
    const {glints,span} = sequence.layout
    let stars
    while (!stars && sequence.next<60) {
      sequence.advance()
      stars = sequence.active.find(cue=>cue.name==='stars')
    }
    assert.ok(stars)
    let end = 0
    for (let i=0; i<count; i++) {
      const [x,y,at,length] = glints.slice(i*4,i*4+4)
      assert.ok(x>=crop.shade && x<=crop.right && y>=crop.top && y<=crop.bottom)
      const title = crop.title
      assert.ok(!title || x<title.left || x>title.right || y<title.top || y>title.bottom)
      assert.ok(length>0 && (i ? at<end : at===0))
      const seconds = (stars.end-stars.start)*length/span
      assert.ok(seconds>=3.9 && seconds<=5.1)
      end = Math.max(end,at+length)
    }
    assert.ok(Math.abs(span-end)<1e-6)
    assert.ok(glints.slice(count*4).every(n=>n===0))
  }
})

test('the flock enters past the title, flies at the same speed and leaves once',()=>{
  assert.ok(nightLayout(phone).entry>nightLayout({...phone,title:null}).entry)
  const lengths = [phone,landscape].map(crop=>{
    const story = createNightStory(seeded(1))
    story.resize(crop)
    const {entry,flight} = story.layout
    const duration = (flight[1]-flight[0])*12
    const lead = time=>story(time).birds*2482-42
    assert.ok(Math.abs(lead(.001)-entry)<1)
    const start = lead(.5)
    assert.ok(Math.abs(lead(1.5)-start-2482/12)<1e-6)
    assert.ok(Math.abs(lead(duration-.001)-204-36-crop.right)<1)
    assert.equal(story(duration).birds,0)
    return duration
  })
  assert.ok(lengths[0]<lengths[1])
})

test('rotation preserves the flight clock and a flock past the edge does not return',()=>{
  const story = createNightStory(seeded(1))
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

test('rotation removes cropped details and fills vacant slots immediately',()=>{
  const random = seeded(292)
  const story = createNightStory(seeded(134))
  const crops = [phone,portrait,landscape,desktop,cropped]
  for (let tick=0; tick<36000; tick++) {
    if (tick%73===0) story.resize(crops[Math.floor(random()*crops.length)])
    const names = moving(story(tick/60))
    assert.ok(names.length===2 || names.length===3)
    assert.ok(names.every(name=>story.layout.available[name]))
  }
})

test('an empty or single-detail crop can expand back to a running scene',()=>{
  const story = createNightStory(seeded(7))
  story.resize({left:0,top:0,right:100,bottom:100})
  assert.deepEqual(moving(story(10)),[])
  story.resize({left:1150,top:630,right:1190,bottom:660})
  assert.deepEqual(moving(story(20)),['water'])
  story.resize(portrait)
  assert.ok(moving(story(20)).length>=2)
})
