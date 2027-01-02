import weather from './weather.glsl?raw'

// A single triangle covers the painting. All landmarks in the fragment shader
// are measured in pixels of the original, regardless of the header crop.
const vertex = `#version 300 es
out vec2 point;
void main() {
  vec2 uv = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  point = uv * vec2(2170., 725.);
  gl_Position = vec4(uv * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`

export function sceneProgram(gl, fragment) {
  const source = fragment.replace('#include "weather.glsl"', weather)
  const program = gl.createProgram()
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getAttachedShaders(program).map(shader=>gl.getShaderInfoLog(shader)).join(' ')
    const message = log || gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(message)
  }
  gl.useProgram(program)
  return program
}
