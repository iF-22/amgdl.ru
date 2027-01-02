// The same coordinates as the painting and the fragment shader.
const stars = [
  [772.3,142.7,.00,.25], [1274,192,.04,.24], [985.2,219,.09,.27], [1513,70,.15,.22],
  [1032.1,82.1,.20,.27], [1382,217,.24,.26], [1066.1,50.7,.30,.22], [828,221,.35,.27],
  [1334.2,106.8,.40,.23], [1154,172,.46,.25], [1407.6,133.9,.51,.28], [949,184,.56,.25],
  [1477.8,184,.61,.26], [1315,147,.67,.22], [1598.3,46.1,.71,.24], [1731,231.8,.76,.24]
]
const full = {left:0, top:0, right:2170, bottom:725, shade:0}

// Fit the flights between the heading, the moon, the ridge and the pine.
// The upper heading's baseline stays fixed when plan sections change.
function meteorPaths(left,top,right,bottom,title) {
  const upper = title && title.bottom+6<=195
  // When the heading is too tall to fly below, use the sky to its right.
  const side = title && !upper && title.top<230
  const west = Math.max(630,left+36,side ? title.right+12 : 0)
  const east = Math.min(1460,right-16)
  const ceiling = Math.max(42,top+22,upper ? title.bottom+6 : 0)
  const floor = Math.min(412,bottom-16,!upper && title && title.right>=west ? title.top-8 : 412)
  if (ceiling>195 || ceiling>=floor) return []

  // Set the altitude above the moon at x=1190, then clip to the visible sky.
  function diagonal(height,slope) {
    const y = x=>height+(1190-x)*slope
    const start = Math.min(east,1190+(height-ceiling)/slope)
    const end = Math.max(west,1190+(height-floor)/slope)
    return [start,y(start),end,y(end)]
  }
  // The return flight towards the summit must clear the top of the disc.
  const across = Math.max(west,1190-(195-ceiling)*(east-1190)/(244-195))
  const paths = [
    diagonal(190,.36),
    diagonal(158,.23),
    diagonal(west<1060 ? 155 : 176,.64),
    west<1060 ? [west,ceiling,1060,floor] : [Math.max(1240,west),ceiling,1370,Math.min(286,floor)],
    [east,ceiling,1300,Math.min(324,floor)],
    [across,ceiling,east,Math.min(244,floor)]
  ]
  // Keep the same indices through rotation, even on a partial crop.
  return paths.map(path=>{
    const [x0,y0,x1,y1] = path
    return x0>=west && x0<=east && x1>=west && x1<=east && y1-y0>=36 &&
      Math.hypot(x1-x0,y1-y0)>=160 ? path : null
  })
}

export function nightLayout(crop = full) {
  const {left,top,right,bottom,shade=left,title,scale=1} = crop
  const clear = Math.max(left,shade)
  const visible = (x,y)=>x>=clear && x<=right && y>=top && y<=bottom &&
    !(title && x>=title.left && x<=title.right && y>=title.top && y<=title.bottom)

  // Keep neighbouring glints overlapping even when the crop hides stars.
  const glints = new Float32Array(stars.length*4)
  let span = 0, count = 0
  for (const [x,y,start,length] of stars) {
    if (!visible(x,y)) continue
    const at = Math.min(start, Math.max(0,span-.14))
    glints.set([x,y,at,length],4*count++)
    span = Math.max(span,at+length)
  }

  // The leading bird travels from -42 to 2440. Enter through the shaded
  // area, and wait for the last bird (three gaps of 68) to clear the edge.
  const heading = title && title.top<360 && title.bottom>275 ? title.right : left
  const entry = Math.max(left-42,clear-105,Math.min(heading,1050)-145)
  const flight = [(entry+42)/2482, (right+42+204+36)/2482]
  const meteors = meteorPaths(clear,top,right,bottom,title)
  const meteor = meteors.find(Boolean)
  // When the lower branches leave the frame, the top spray is the only
  // part that can convey a breeze. Blend the extra flex out on wider crops.
  const small = Math.min(1,Math.max(0,(.4-scale)/.15))
  const tipFlex = Math.min(1,Math.max(.5*small,(2000-right)/240))
  // Limit foreground travel to 7 CSS pixels, with room for the tip
  // between the star and the mountain even at the smallest scale.
  const travel = Math.min(32,7/scale)
  const available = {
    birds:visible(1190,260) || visible(1390,275),
    stars:count>0,
    moon:visible(1190,302) || visible(1274,275) || visible(1190,215),
    snow:visible(1540,244),
    mist:visible(1100,512) || visible(1410,532),
    gust:visible(1120,637), water:visible(1184,634),
    boat:visible(1325,611), bite:visible(1436,554),
    meteor:!!meteor,
    pine:visible(1548,180) || visible(1590,164) || visible(1817,259) || visible(1971,348) || visible(1889,425)
  }
  return {glints,span,flight,meteor,meteors,entry,tipFlex,small,travel,available}
}

const seconds = {gust:5.7, mist:8.6, water:8.6, boat:8.6, pine:5.8, birds:12, stars:18, moon:8.6, bite:3.43, meteor:8.6, snow:14}
const effects = Object.keys(seconds)

function shuffle(random,items) {
  const bag = [...items]
  for (let i=bag.length-1; i>0; i--) {
    const j = Math.floor(random()*(i+1))
    const name = bag[i]
    bag[i] = bag[j]
    bag[j] = name
  }
  return bag
}

function duration(name,layout) {
  if (name==='birds') return seconds.birds*(layout.flight[1]-layout.flight[0])
  if (name==='stars') return seconds.stars*layout.span
  if (name==='bite') return seconds.bite*(1+.36*layout.small)
  return seconds[name]
}

export function createNightSequence(random = Math.random,crop) {
  const sequence = {layout:nightLayout(crop), active:[], next:0, advance, resize}
  let bag = [], played = [], previous = []
  let routes = [], lastRoute

  function nextRoute(paths) {
    const visible = index=>paths[index]
    if (!routes.some(visible)) routes = shuffle(random,paths.keys())
    let at = routes.findIndex(index=>visible(index) && index!==lastRoute)
    if (at<0) at = routes.findIndex(visible)
    lastRoute = routes.splice(at,1)[0]
    return paths[lastRoute]
  }

  function draw() {
    const {layout,active} = sequence
    const visible = name=>layout.available[name]
    const free = name=>visible(name) && !active.some(cue=>cue.name===name)
    if (!effects.some(free)) return
    // Keep cropped details in the bag in case the phone rotates back.
    if (!bag.some(visible)) {
      previous = played.slice(-2)
      played = []
      bag = shuffle(random,effects)
    }
    let index = bag.findIndex(name=>free(name) && (played.length>=2 || !previous.includes(name)))
    if (index<0) index = bag.findIndex(free)
    // On a sliver of the painting the last item may still be playing
    // from the previous round. Keep a pair moving without losing the bag.
    if (index<0) return active.length<2 ? played.find(free) : undefined
    const [name] = bag.splice(index,1)
    played.push(name)
    return name
  }

  function launch(time) {
    const name = draw()
    if (!name) return false
    const {layout,active} = sequence
    const cue = {name, start:time, end:time+duration(name,layout), handoff:.75+.10*random()}
    if (name==='birds') cue.entry = layout.flight[0]
    if (name==='meteor') layout.meteor = nextRoute(layout.meteors)
    active.push(cue)
    return true
  }

  // Advance at the exact event time, even if a frame crossed several events.
  function advance() {
    const time = sequence.next
    const active = sequence.active.filter(cue=>cue.end>time && sequence.layout.available[cue.name])
    sequence.active = active
    while (active.length<2) {
      if (!launch(time)) break
    }
    if (active.length===2) {
      const first = active[0].end<=active[1].end ? active[0] : active[1]
      const at = first.start+(first.end-first.start)*first.handoff
      if (at>time) {
        sequence.next = at
        return
      }
      // A third movement may have held the slot past the handoff.
      launch(time)
    }
    sequence.next = Math.min(...active.map(cue=>cue.end))
  }

  function resize(crop,time) {
    sequence.layout = nightLayout(crop)
    if (sequence.active.some(cue=>cue.name==='meteor')) {
      const path = sequence.layout.meteors[lastRoute]
      if (path) sequence.layout.meteor = path
      else sequence.active = sequence.active.filter(cue=>cue.name!=='meteor')
    }
    // Keep the flock's entry and speed. Only its exit moves with the edge.
    const birds = sequence.active.find(cue=>cue.name==='birds')
    if (birds) birds.end = birds.start+seconds.birds*(sequence.layout.flight[1]-birds.entry)
    sequence.next = time
  }

  return sequence
}

function sample({name,start,end,entry},time) {
  // Zero means inactive to the shader, including at the exact handoff.
  const elapsed = Math.max(Number.EPSILON,time-start)
  const u = elapsed/(end-start)
  if (name==='bite') return seconds.bite*u
  if (name==='birds') return entry+elapsed/seconds.birds
  if (name==='water' || name==='pine') {
    const fade = Math.min(1, u*3, (1-u)*2.4)
    return fade * fade * (3 - 2*fade)
  }
  return u
}

export function createNightStory(random = Math.random) {
  const sequence = createNightSequence(random)
  const frame = {}
  let time = 0
  function story(now) {
    time = now
    while (now>=sequence.next) sequence.advance()
    for (const name of effects) frame[name] = 0
    for (const cue of sequence.active) frame[cue.name] = sample(cue,now)
    return frame
  }
  story.layout = sequence.layout
  story.resize = crop=>{
    sequence.resize(crop,time)
    story.layout = sequence.layout
  }
  return story
}
