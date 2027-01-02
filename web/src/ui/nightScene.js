import fragment from './night.frag?raw'
import { createNightStory, nightLayout } from './nightStory'

// A single triangle covers the painting. All landmarks in the fragment shader
// are measured in pixels of the original, regardless of the header crop.
const vertex = `#version 300 es
out vec2 point;
void main() {
  vec2 uv = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  point = uv * vec2(2170., 725.);
  gl_Position = vec4(uv * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`

function prepare(gl, art) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getAttachedShaders(program).map(shader=>gl.getShaderInfoLog(shader)).join(' ')
    throw new Error(log || gl.getProgramInfoLog(program))
  }
  gl.useProgram(program)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.generateMipmap(gl.TEXTURE_2D)
  const clock = gl.getUniformLocation(program, 'clock')
  const air = gl.getUniformLocation(program, 'air')
  const shore = gl.getUniformLocation(program, 'shore')
  const view = gl.getUniformLocation(program, 'view')
  const glints = gl.getUniformLocation(program, 'glints[0]')
  const meteorPath = gl.getUniformLocation(program, 'meteorPath')
  const entrance = gl.getUniformLocation(program, 'entrance')
  const tipFlex = gl.getUniformLocation(program, 'tipFlex')
  const small = gl.getUniformLocation(program, 'smallArt')
  const full = nightLayout()
  let previous, previousMeteor
  return (time, frame, x, y, layout = full)=>{
    if (previous!==layout) {
      gl.uniform4fv(glints, layout.glints)
      gl.uniform1f(entrance, layout.entry)
      gl.uniform1f(tipFlex, layout.tipFlex)
      gl.uniform1f(small, layout.small)
      previous = layout
    }
    if (layout.meteor && previousMeteor!==layout.meteor) {
      gl.uniform4fv(meteorPath, layout.meteor)
      previousMeteor = layout.meteor
    }
    gl.uniform3f(clock, time, frame.bite, frame.meteor)
    gl.uniform4f(air, frame.moon, frame.mist, frame.stars*layout.span, frame.birds)
    gl.uniform4f(shore, frame.water, frame.boat, frame.pine, frame.gust)
    gl.uniform2f(view, x*layout.travel, y*layout.travel*.5)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

export function createScene(surface, art, tilt) {
  const gl = surface.getContext('webgl2', {antialias:false, depth:false, powerPreference:'low-power'})
  if (!gl) return

  const story = createNightStory()
  const clip = surface.closest('.night-scene')
  const heading = clip.parentElement.querySelector('h1')
  let draw = prepare(gl, art), playing = false
  const phase = Math.random() * 120
  let time = 0, last, frame, x = 0, y = 0, fps = 24
  // The hero can change width while its painting stays exactly the same size.
  // Measure both boxes and the heading in the original illustration's units.
  function resize(entries) {
    const box = surface.getBoundingClientRect()
    if (!box.width || !box.height) return
    const bounds = clip.getBoundingClientRect()
    const rect = heading.getBoundingClientRect()
    const artX = value=>(value-box.left)*art.width/box.width
    const artY = value=>(value-box.top)*art.height/box.height
    const shade = Number(getComputedStyle(clip).getPropertyValue('--scene-shade'))
    story.resize({
      scale:box.width/art.width,
      left:Math.max(0,artX(bounds.left)), right:Math.min(art.width,artX(bounds.right)),
      top:Math.max(0,artY(bounds.top)), bottom:Math.min(art.height,artY(bounds.bottom)),
      shade:artX(bounds.left+bounds.width*shade),
      title:{left:artX(rect.left),right:artX(rect.right),top:artY(rect.top),bottom:artY(rect.bottom)}
    })
    const pixels = entries?.find(entry=>entry.target===surface)?.devicePixelContentBoxSize?.[0]
    const width = Math.min(art.width, pixels?.inlineSize ?? Math.round(box.width * devicePixelRatio))
    const height = Math.min(art.height, pixels?.blockSize ?? Math.round(box.height * devicePixelRatio))
    if (surface.width!==width) surface.width = width
    if (surface.height!==height) surface.height = height
    gl.viewport(0, 0, width, height)
    // Resizing clears the WebGL buffer. Repaint before the browser can
    // briefly show the stationary birds from the CSS fallback.
    if (playing && !gl.isContextLost()) draw(time + phase, story(time), x, y, story.layout)
  }
  resize()
  const size = new ResizeObserver(resize)
  size.observe(surface)
  size.observe(clip)
  size.observe(heading)
  function tick(now) {
    frame = requestAnimationFrame(tick)
    if (last != null && now - last < 1000 / fps - 1) return
    const dt = last == null ? 0 : Math.min(.15, (now - last) / 1000)
    last = now
    time += dt
    const follow = 1 - Math.exp(-dt * 7)
    x += (tilt.x - x) * follow
    y += (tilt.y - y) * follow
    const cue = story(time)
    const moving = Math.abs(tilt.x - x) + Math.abs(tilt.y - y) > .001
    // The flock traverses the whole sky, so give it a frame per display refresh.
    if (cue.birds) fps = 60
    else if (moving || cue.meteor || cue.bite) fps = 30
    else fps = cue.water || cue.gust || cue.boat || cue.pine || cue.mist ? 24 : 15
    draw(time + phase, cue, x, y, story.layout)
  }

  function pause() {
    playing = false
    cancelAnimationFrame(frame)
    last = null
  }
  function play() {
    pause()
    playing = true
    if (!gl.isContextLost()) frame = requestAnimationFrame(tick)
  }
  function lost(event) {
    event.preventDefault()
    cancelAnimationFrame(frame)
  }
  function restore() {
    draw = prepare(gl, art)
    if (playing) play()
  }
  surface.addEventListener('webglcontextlost', lost)
  surface.addEventListener('webglcontextrestored', restore)
  return {
    play, pause,
    dispose(){
      pause()
      size.disconnect()
      surface.removeEventListener('webglcontextlost', lost)
      surface.removeEventListener('webglcontextrestored', restore)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
