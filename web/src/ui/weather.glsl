float hash(vec2 p) {
  vec3 h = fract(p.xyx * vec3(.1031,.1030,.0973));
  h += dot(h,h.yzx + 33.33);
  return fract((h.x+h.y)*h.z);
}

float noiseAt(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x), f.y);
}

// Carry the small eddies with the snow as it curls off the ridge.
float powder(vec2 p, float t) {
  vec2 swirl = vec2(noiseAt(p*.87+t*.23),noiseAt(p*1.14-t*.18))-.5;
  p += 1.67*swirl;
  float n = .54*noiseAt(p);
  mat2 turn = mat2(1.72,1.34,-1.34,1.72);
  for (int i=0; i<3; i++) {
    p = turn*p + vec2(3.4,t*.34);
    n += (.26/exp2(float(i))) * noiseAt(p);
  }
  return smoothstep(.25,.78,n);
}

// Narrow, wind-stretched flecks. Each grain keeps its own path within the flow.
float crystals(vec2 p) {
  vec2 cell = vec2(13.,6.);
  vec2 id = floor(p/cell);
  vec2 offset = vec2(hash(id),hash(id+41.))-.5;
  vec2 d = (fract(p/cell)-.5-.62*offset)*cell;
  d.x *= .56;
  return (1.-smoothstep(.18,1.24,length(d))) * smoothstep(.23,.89,hash(id-17.));
}

// Heights along the painted skyline, relative to the summit at (1586,244).
float ridge(float x) {
  return -2.6 + 3.6*exp(-.009*x*x)
       + .59*min(x+21.,0.) + .075*max(-100.-x,0.)
       - .615*max(x-56.,0.) + .112*max(x-166.,0.);
}

// Roll the sheet of powder back over itself as it clears the lip.
// The core turns faster than the rim, carrying the same grains into the curl.
vec2 vortex(vec2 p, float t) {
  if (t<=3. || t>=5.6) return p;
  float x = 54. + 42.*(t-3.8);
  vec2 center = vec2(x,ridge(x)+13.);
  vec2 d = p-center;
  // The flow stretches downhill and starts to break up on the way out.
  float fall = smoothstep(25.,90.,x);
  float shear = .31*fall;
  vec2 scale = vec2(.93-.25*smoothstep(4.4,5.6,t),1.25);
  d.y += shear*d.x;
  d *= scale;
  float rough = noiseAt(d*.12+vec2(-2.*t,.6*t))-.5;
  float angle = 6.3*smoothstep(3.,5.15,t)*exp(-dot(d,d)/(407.+121.*rough));
  float c = cos(angle), s = sin(angle);
  d = mat2(c,-s,s,c)*d/scale;
  d.y -= shear*d.x;
  return center + d;
}

vec4 summitSnow(vec2 p, float seconds) {
  // Distance downwind (left) and height above the summit.
  float x = 1586.-p.x;
  float z = 244.-p.y;
  float t = .5*seconds;
  float reach = smoothstep(-108.,-18.,x)*(1.-smoothstep(68.,182.,x));

  // Only the gusts repeat. The snow keeps drifting across the summit between them.
  const float period = 7.;
  float phase = mod(t,period);
  float age = (phase-x/89.)*(6.2831853/period);
  float wind = .32 + .35*exp(4.6*(cos(age-.74)-1.))
                   + .67*exp(2.*(cos(age-2.74)-1.));
  float clearance = z-ridge(x);
  float band = smoothstep(-10.,1.,clearance)*(1.-smoothstep(40.,52.,clearance));
  float strength = reach*wind*band;
  if (strength<.001) return vec4(0.);

  vec2 flow = vortex(vec2(x,z),phase);
  float lee = smoothstep(-30.,125.,flow.x);
  float height = flow.y-ridge(flow.x) - (4.+6.*lee);
  float drift = flow.x-89.*t;
  float eddy = noiseAt(vec2(drift*.016,.47*t))-.5;
  float spread = 5. + 10.5*lee + 4.*wind;
  float y = (height-(4.+14.*lee)*eddy)/spread;
  vec2 billow = vec2((drift-.25*height)/34.,height/9.);
  float body = powder(billow, t);
  float veil = noiseAt(billow*.61-t*.18)-.5;
  float stream = height + 6.*veil - (4.5+5.*lee)*sin(.028*(flow.x-110.*t));
  float silk = powder(vec2((flow.x-111.*t)/55.,stream/4.+8.),t);
  float grains = height - (2.5+3.*lee)*sin(.04*flow.x-3.85*t);
  float dust = crystals(vec2(flow.x-116.*t,grains));
  // Thin the continuous veil in fine streaks, keeping the ice grains distinct.
  float streaks = noiseAt(vec2((x-118.*t)/8.,clearance/2.5));
  float veilDensity = .78*body*exp(-1.18*y*y)
                    + .43*silk*exp(-2.*stream*stream/(spread*spread));
  float density = veilDensity*mix(.4,1.,smoothstep(.2,.8,streaks)) + .54*dust*exp(-.62*y*y);

  // Release the curl into a spray of loose flakes along the lower slope.
  float loose = clearance-9.-4.*sin(.048*x-4.5*t);
  float flakes = crystals(vec2(x-134.*t,loose)) + .66*crystals(vec2(x-162.*t,clearance+5.*t));
  float wisp = powder(vec2((x-103.*t)/34.,loose/7.),t);
  float spray = (.29*wisp+1.35*flakes)*exp(-.8*loose*loose/400.);
  float release = smoothstep(3.85,5.6,phase)*(1.-smoothstep(6.,period,phase));
  density = mix(density,spray,.13+.87*release);
  float alpha = min(.91,density*strength);
  float light = mix(.54*body+.2*dust,.54*wisp+.2*min(1.,flakes),release);
  vec3 ice = mix(vec3(.50,.71,.93),vec3(.94,.98,1.),.26+light);
  return vec4(ice,alpha);
}
