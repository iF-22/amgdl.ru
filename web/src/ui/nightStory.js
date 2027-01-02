// The same coordinates as the painting and the fragment shader.
const stars = [
  [772.3,142.7,.00,.21], [985.2,219,.09,.24], [1032.1,82.1,.21,.26],
  [1066.1,50.7,.30,.16], [1334.2,106.8,.41,.21], [1407.6,133.9,.52,.23],
  [1477.8,184,.61,.20], [1598.3,46.1,.69,.17], [1731,231.8,.77,.23]
]
const full = {left:0, top:0, right:2170, bottom:725, shade:0}

export function nightLayout(crop = full) {
  const {left,top,right,bottom,shade=left,title,scale=1} = crop
  const clear = Math.max(left,shade)
  const visible = (x,y)=>x>=clear && x<=right && y>=top && y<=bottom &&
    !(title && x>=title.left && x<=title.right && y>=title.top && y<=title.bottom)

  // Keep the glints on the actual dots. Close gaps left by cropped stars,
  // preserving the individual lengths and the order along the sky.
  const glints = new Float32Array(stars.length*4)
  let span = 0, count = 0
  for (const [x,y,start,length] of stars) {
    if (!visible(x,y)) continue
    const at = Math.min(start, Math.max(0,span-.09))
    glints.set([x,y,at,length],4*count++)
    span = Math.max(span,at+length)
  }

  // The leading bird travels from -42 to 2440. Enter through the shaded
  // area, and wait for the last bird (three gaps of 68) to clear the edge.
  const heading = title && title.top<360 && title.bottom>275 ? title.right : left
  const entry = Math.max(left-42,clear-105,Math.min(heading,1050)-145)
  const flight = [(entry+42)/2482, (right+42+204+36)/2482]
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
    mist:visible(1100,512) || visible(1410,532),
    gust:visible(1120,637), water:visible(1184,634),
    boat:visible(1325,611), bite:visible(1436,554),
    meteor:visible(1050,202),
    pine:visible(1548,180) || visible(1590,164) || visible(1817,259) || visible(1971,348) || visible(1889,425)
  }
  return {glints,span,flight,entry,tipFlex,small,travel,available}
}

const handoffs = {
  gust:  {boat:.43},
  mist:  {boat:.55, pine:.66, gust:.82, bite:.84},
  water: {boat:.50, bite:.83},
  boat:  {pine:.52},
  birds: {moon:.35, pine:.64},
  stars: {moon:.33},
  moon:  {water:.50, mist:.37}
}
const seconds = {gust:5.7, mist:10.8, water:8.6, boat:6.5, pine:5.8, birds:12, stars:9, moon:11.5, bite:3.43, meteor:1.4}
const windPath = ['gust','boat','pine']

// The wind is indivisible, even when it follows the mist. A bite belongs
// at the water's edge and never interrupts a moving boat.
const paths = []
function extend(path) {
  if (path.at(-1)==='gust') {
    if (path.length===2) paths.push([path[0],...windPath])
    return
  }
  if (path.length>=2) paths.push(path)
  if (path.length===4) return
  for (const name of Object.keys(handoffs[path.at(-1)] ?? {})) extend([...path,name])
}
for (const name of ['mist','water','birds','stars','moon']) extend([name])
paths.push(windPath)

// Successive pairs share one movement. While A and B play, the end of A
// is the exact start of C. Keep the flock on its independent flight clock.
function plan(path,random,layout = nightLayout(),tail) {
  const pace = .92 + .16*random()
  const scene = path.map(name=>{
    const scale = name==='bite' ? 1+.36*layout.small : name==='moon' ? 1-.27*layout.small : 1
    const period = seconds[name]*scale*pace*(.96 + .08*random())
    return [name,0,0,{period}]
  })
  let at = tail?.[2] ?? leadTime(path,layout)
  for (let i=0; i<scene.length; i++) {
    const cue = scene[i], [name,from,,motion] = cue
    const next = scene[i+1], after = scene[i+2]
    if (!next) {
      cue[2] = from + (at-from)/(.75+.10*random())
      break
    }
    next[1] = at
    if (name==='birds') {
      motion.flight = layout.flight
      cue[2] = Math.max(at,from+motion.period*(layout.flight[1]-layout.flight[0]))
    } else {
      // Share the time between the end of this movement and the buildup
      // of the next. Reserve the crest of the gust for the first roll.
      const remaining = motion.period*(name==='stars' ? layout.span : 1) - (at-from)
      const delay = after ? handoffs[next[0]]?.[after[0]] ?? .5 : .8
      const target = next[3].period*delay
      let overlap = Math.max(.74*target,Math.min(1.24*target,(remaining+target)/2))
      if (next[0]==='gust') overlap = target
      if (name==='gust') overlap = motion.period*(1-handoffs.gust.boat)
      cue[2] = at+overlap
    }
    at = cue[2]
  }
  return scene
}

function leadTime([first,second],layout) {
  if (first==='birds') {
    const [enter,exit] = layout.flight
    const crossing = handoffs.birds[second] ?? .5
    return seconds.birds*Math.max(.1,Math.min(.5*(exit-enter),crossing-enter))
  }
  const span = first==='stars' ? layout.span : 1
  return seconds[first]*span*(handoffs[first]?.[second] ?? .5)
}

function sampleCue(frame,[name,from,to,motion],age) {
  const flight = motion?.flight
  // At an exact handoff use the first half-frame of the incoming motion.
  const elapsed = age===from ? 1/120 : age-from
  const u = elapsed/(to-from)
  if (age<from || age>=to) frame[name] = 0
  else if (name==='bite' || name==='meteor') frame[name] = seconds[name]*u
  else if (flight) frame[name] = flight[0] + elapsed/motion.period
  else if (name==='water' || name==='pine') {
    const fade = Math.min(1, u*3, (1-u)*2.4)
    frame[name] = fade * fade * (3 - 2*fade)
  } else frame[name] = u
}

export function sampleEpisode(frame,scene,age,tail) {
  for (const cue of scene) sampleCue(frame,cue,age)
  if (tail && age<tail[2]) sampleCue(frame,tail,age)
  return frame
}

// Choose among the least recently seen details before breaking ties by
// direction. Otherwise the most varied routes can hide a detail for minutes.
function balance(paths,recent) {
  const last = new Map()
  recent.forEach((path,i)=>path.forEach(name=>last.set(name,i+1)))
  const missed = name=>recent.length-(last.get(name) ?? 0)
  // There are only two wind routes. Space them out so both don't get
  // excluded by the twelve-story history at the same time.
  if (last.has('gust') && missed('gust')<5) {
    const calm = paths.filter(path=>!path.includes('gust'))
    if (calm.length) paths = calm
  }
  function priority(name) {
    const wait = name==='pine' || name==='moon' ? 2 : 3
    return missed(name)>=wait ? missed(name) : 0
  }
  const longest = Math.max(...paths.flat().map(priority))
  return longest ? paths.filter(path=>path.some(name=>priority(name)===longest)) : paths
}

export function createNightSequence(random = Math.random,crop) {
  const between = (min,max)=>min + random() * (max-min)
  const pick = list=>list[Math.floor(random()*list.length)]
  const recent = []
  let nextBite = 0, nextMeteor = between(180,378)
  let current, pending, layout = nightLayout(crop)

  function choosePath(time,outgoing) {
    const previous = recent.at(-1) ?? []
    const visible = paths.filter(path=>path[0]!==outgoing && path.every(name=>layout.available[name]) &&
      !(path[0]==='gust' && outgoing==='water'))
    const eligible = visible.filter(([first,second])=>first!==previous[0] && first!==previous.at(-2) && second!==outgoing)
    // On very small crops there may be fewer than twelve possible routes.
    const options = eligible.length ? eligible : visible
    if (!options.length) {
      const singles = ['water','mist','moon','pine','boat','birds'].filter(name=>layout.available[name])
      const first = pick(singles.filter(name=>name!==outgoing)) ?? outgoing
      return [first,pick(singles.filter(name=>name!==first))].filter(Boolean)
    }
    const unseen = options.filter(path=>!recent.includes(path))
    const pool = unseen.length ? unseen : options
    let preferred
    if (!recent.length) {
      preferred = pool.filter(path=>path===windPath || path.at(-1)==='bite')
    } else if (recent.length===1) {
      // Show both the sky and the angler early, in either order.
      const missing = ['moon','bite','pine'].filter(name=>layout.available[name] && !previous.includes(name))
      preferred = pool.filter(path=>missing.every(name=>path.includes(name)) &&
        !(previous.includes('bite') && path.includes('bite')))
    } else if (recent.length>=4 && !recent.some(path=>path.includes('gust')) &&
      pool.some(path=>path.includes('gust'))) {
      preferred = pool.filter(path=>path.includes('gust'))
    } else {
      preferred = pool.filter(path=>path.includes('bite')===(time>=nextBite && layout.available.bite))
    }
    const available = balance(preferred.length ? preferred : pool,recent)
    const newLinks = available.filter(path=>!path.some((name,i)=>
      i>0 && previous.some((source,j)=>source===path[i-1] && previous[j+1]===name)))
    const fresh = newLinks.filter(path=>!previous.includes(path[0]) &&
      path.at(-1)!==previous.at(-1) && path[0]!==recent.at(-2)?.[0])
    const choices = fresh.length ? fresh : newLinks.length ? newLinks : available
    const opener = pick([...new Set(choices.map(path=>path[0]))])
    const variants = choices.filter(path=>path[0]===opener)
    const distinct = variants.filter(path=>path.every(name=>!previous.includes(name)))
    return pick(distinct.length ? distinct : variants)
  }

  // The first frame opens mid-pair, just as if another story preceded it.
  function opening(path) {
    const names = ['mist','moon','water','pine']
    const options = names.filter(name=>layout.available[name] && name!==path[0] && name!==path[1] &&
      !(name==='water' && path[0]==='gust'))
    const distinct = options.filter(name=>!path.includes(name))
    const name = pick(distinct.length ? distinct : options) ?? path[1]
    const end = Math.min(5.5,Math.max(2.4,leadTime(path,layout)))
    return [name,end-Math.min(seconds[name],2*end),end]
  }

  function choose(time) {
    const start = current ? time : time-.9
    let tail
    if (current?.outgoing) {
      const [name,from,to,motion] = current.outgoing
      tail = [name,current.start+from-start,current.start+to-start,motion]
    }
    const path = pending ?? choosePath(time,tail?.[0])
    if (path.length<2) {
      // A sliver of the illustration may not contain two animatable objects.
      const scene = path.map(name=>[name,0,seconds[name]])
      current = {start,scene,next:start+(scene[0]?.[2] ?? 1)}
      pending = null
      return current
    }
    recent.push(path)
    if (recent.length>12) recent.shift()
    tail ??= opening(path)
    const scene = plan(path,random,layout,tail)
    const bite = scene.find(([name])=>name==='bite')
    if (bite) nextBite = start + bite[1] + between(17,25)
    const outgoing = scene.at(-1)
    let change = scene.at(-2)[2]

    // Let a shooting star take one turn alongside the last movement.
    if (start+change>=nextMeteor && layout.available.meteor) {
      scene.push(['meteor',change,change+seconds.meteor])
      nextMeteor = start+change + between(180,370)
      change += seconds.meteor
      outgoing[2] += seconds.meteor
    }
    // Look ahead before the last movement starts. Align the boat with
    // the wave and the moonlight with the flock crossing the moon.
    const next = start+change
    pending = choosePath(next,outgoing[0])
    if (pending[0]==='gust' || pending[0]==='birds') {
      outgoing[2] = change+leadTime(pending,layout)
    } else if (pending[0]==='mist') {
      // Give the mist room to develop before a short gust or a bite.
      const lead = pending[1]==='gust' ? 4 : pending[1]==='bite' ? 3 : 1.8
      outgoing[2] = Math.max(outgoing[2],change+lead)
    }
    current = {scene,start,next,tail,outgoing}
    return current
  }

  choose.layout = layout
  choose.resize = (crop,time)=>{
    layout = choose.layout = nightLayout(crop)
    if (!current) return
    if (!current.outgoing) {
      current.next = time
      return
    }
    const age = time-current.start
    const {scene,tail} = current
    if (pending?.some(name=>!layout.available[name])) pending = null
    const cues = tail ? [tail,...scene] : scene
    const visible = cue=>layout.available[cue[0]]
    let rebuild = cues.some(cue=>cue[2]>age && !visible(cue))
    // The flight clock survives a resize. Only the cue taking its place
    // needs a new start time; the other movement keeps its own end time.
    const flight = cues.find(([,,end,motion])=>motion?.flight && age<end)
    if (flight) {
      const motion = flight[3]
      motion.flight = [motion.flight[0],layout.flight[1]]
      const end = flight[1]+motion.period*(motion.flight[1]-motion.flight[0])
      flight[2] = end
      if (flight!==scene[0] || !tail || end<=tail[2] || end>=scene[1][2]) rebuild = true
      else {
        const change = Math.max(age,end)
        const following = scene[2]
        if (following) following[1] = change
        if (following?.[0]==='meteor') {
          following[2] = change+seconds.meteor
          if (following[2]>=scene[1][2]) rebuild = true
          else current.next = current.start+following[2]
        } else if (!following) current.next = current.start+change
      }
    }
    if (!rebuild) return
    // The crop lost an object or reversed the order of the next two exits.
    // Keep what is visible and fill the first free slot immediately.
    const keep = cues.filter(cue=>visible(cue) && cue[1]<=age && cue[2]>age).sort((a,b)=>a[2]-b[2])
    current.scene = keep
    current.tail = null
    current.outgoing = keep.at(-1)
    current.next = keep.length===2 ? current.start+keep[0][2] : time
    pending = null
  }
  return choose
}

export function createNightStory(random = Math.random) {
  const choose = createNightSequence(random)
  const frame = {water:0, gust:0, boat:0, pine:0, birds:0, moon:0, mist:0, stars:0, bite:0, meteor:0}
  let episode, time = 0
  function story(now) {
    time = now
    if (!episode) episode = choose(now)
    while (now>=episode.next) episode = choose(episode.next)
    for (const name in frame) frame[name] = 0
    return sampleEpisode(frame,episode.scene,now-episode.start,episode.tail)
  }
  story.layout = choose.layout
  story.resize = crop=>{
    choose.resize(crop,time)
    story.layout = choose.layout
  }
  return story
}
