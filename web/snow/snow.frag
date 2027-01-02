#version 300 es
precision highp float;
uniform float seconds;
out vec4 color;

#include "weather.glsl"

void main() {
  vec2 p = vec2(1260.+gl_FragCoord.x,410.-gl_FragCoord.y);
  vec4 snow = summitSnow(p,seconds);
  color = vec4(snow.rgb*snow.a,snow.a);
}
