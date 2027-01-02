#version 300 es
precision highp float;
uniform sampler2D art;
uniform vec3 clock; // seconds in view, age of bite, shooting star progress
uniform vec4 air;   // moon, mist, stars, flight progress
uniform vec4 shore; // water, boat progress, pine, travelling gust
uniform vec2 view;  // foreground displacement in pixels of the painting
uniform float snow; // progress of the gust over the summit
uniform float entrance;
uniform float tipFlex;
uniform float smallArt;
uniform vec4 glints[16]; // visible star centres, starts and lengths
uniform vec4 meteorPath; // start and end in the visible sky
in vec2 point;
out vec4 color;

const vec2 size = vec2(2170., 725.);
const vec2 moon = vec2(1190., 302.);
const float moonStrength = .55;
const float reflectionStrength = .70;
const vec2 floatTip = vec2(1452., 621.);

float spot(vec2 delta, vec2 radii) {
  return 1. - smoothstep(.35, 1., length(delta / radii));
}

float pulse(float age, float duration) {
  return smoothstep(0., .35 * duration, age) * (1. - smoothstep(.35 * duration, duration, age));
}

float needles(vec2 p) {
  // Keep the star to the left of the first spray fixed.
  float tip = spot(p-vec2(1596,155),vec2(165,82)) * smoothstep(1496.,1526.,p.x);
  float middle = spot(p-vec2(1817,259),vec2(112,60)) * smoothstep(1742.,1772.,p.x);
  return max(max(tip, middle),
             max(spot(p-vec2(1971,348),vec2(85,51)), spot(p-vec2(1889,425),vec2(98,49))));
}

const float mountainDepth = .18;
const float lakeDepth = .48;

vec2 perspective(vec2 p) {
  // Four planes share the same painting. Blend in the gaps between objects.
  // The moon stays still, the peak and the distant hills move together.
  float skyline = mix(395.,212.,smoothstep(1220.,1550.,p.x)) + 50.*smoothstep(1620.,1720.,p.x);
  float depth = mountainDepth*smoothstep(skyline,skyline+22.,p.y);

  // Bring the whole rod onto the lake plane with the boat and its reflection.
  float angler = smoothstep(1170.,1260.,p.x)*(1.-smoothstep(1460.,1520.,p.x));
  float waterline = 594.-53.*angler;
  depth = mix(depth,lakeDepth,smoothstep(waterline-37.,waterline,p.y));

  // The overhanging spray moves through the gap above the summit.
  float crown = smoothstep(1483.,1525.+view.x,p.x) * smoothstep(54.,113.+view.y,p.y)
                * (1.-smoothstep(198.+view.y,226.,p.y));
  // Leave the star between branches in the sky. Anchor the foot of the
  // pine vertically to the water so the far shoreline stays level.
  float branches = 1750. + 95.*(1.-smoothstep(235.,275.,p.y)) + 70.*smoothstep(295.,365.,p.y);
  float roots = smoothstep(460.,550.,p.y);
  float edge = mix(branches,1940.-2.45*(p.y-584.),roots);
  float bank = smoothstep(edge-110.+depth*view.x,edge+view.x,p.x);
  vec2 foreground = vec2(1.,mix(1.,lakeDepth,roots));
  vec2 shift = view*mix(vec2(depth),foreground,max(crown,bank));
  // Constrain the far edge only when the camera would reveal empty space.
  vec2 room = mix(size-p,p,step(vec2(0),shift));
  return p - shift * smoothstep(vec2(0),vec2(165.,110.),room);
}

// The original four silhouettes double as a sprite sheet. Interpolate sky
// across the ink, retaining the grain and gradient of the surrounding paper.
const vec2 joints[4] = vec2[4](vec2(1043,340),vec2(987,324),vec2(934,297),vec2(870,275));

vec3 clearSky(vec2 p, vec3 base, float lod) {
  for (int i = 0; i < 4; i++) {
    vec2 d = p - joints[i] + vec2(0.,6.);
    float dist = length(d * vec2(1.,1.16));
    if (dist < 28.) {
      vec2 center = p - vec2(0.,d.y);
      vec2 offset = vec2(0.,23.);
      vec3 above = textureLod(art, (center-offset)/size, 2.4).rgb;
      vec3 below = textureLod(art, (center+offset)/size, 2.4).rgb;
      vec2 grain = (p+vec2(0.,53.))/size;
      vec3 paper = textureLod(art,grain,lod).rgb - textureLod(art,grain,2.4).rgb;
      vec3 sky = mix(above,below,.5+.5*d.y/offset.y) + paper;
      return mix(sky, base, smoothstep(18.,28.,dist));
    }
  }
  return base;
}

float ink(vec2 joint, vec2 d, float lod) {
  if (abs(d.x)>21. || abs(d.y)>22.) return 0.;
  vec2 uv = (joint+d) / size;
  float paper = textureLod(art, uv-vec2(0.,.044), lod).g
              + textureLod(art, uv+vec2(0.,.044), lod).g;
  return 1. - smoothstep(.19,.86,2.*textureLod(art,uv,lod).g / max(.05,paper));
}

float flock(vec2 p, float lod) {
  float lead = mix(-42., 2440., air.w);
  if (p.x > lead+45. || p.x < lead-270. || p.y < 115. || p.y > 395.) return 0.;
  for (int i = 0; i < 4; i++) {
    float n = float(i);
    float t = air.w*12. - .32*n;
    float x = lead - 68.*n + 9.*sin(t*.72+n);
    if (abs(p.x-x)>28.) continue;
    // Each bird keeps its own cadence along the rising arc.
    float y = 347. - 128.*smoothstep(745.,1710.,x) - 24.*n + 13.*sin(.93*t+.65*n);
    float beat = t * (8.1 + .23*n) + 2.45*n + .26*sin(1.37*t+n);
    vec2 d = p - vec2(x,y + 1.35*cos(beat));
    if (abs(d.y)>26.) continue;
    // Slightly faster downstroke. The tips trail the shoulder on both strokes.
    float phase = beat - .036*length(d);
    float reach = .65 + .05*sin(1.56*t + n);
    float angle = .53 + reach*sin(phase + .14*sin(phase));
    float c = cos(angle), s = sin(angle);
    vec2 wing = mat2(c,-s,s,c) * vec2(abs(d.x),d.y);
    float alpha = d.y >= -.5 && d.y < 4. ? ink(joints[i],d,lod) : 0.;
    // Exclude the tail and beak from the rotating wing.
    if (wing.x >= 0. && wing.y < .5 - .18*wing.x) {
      wing.x *= sign(d.x);
      alpha = max(alpha, ink(joints[i],wing,lod));
    }
    return alpha * smoothstep(entrance,entrance+112.,x);
  }
  return 0.;
}

// In the upper right, only the open sky follows this smooth blue gradient.
// Check the surrounding ink at native resolution so both dark branches and
// moonlit tips stay in front, even when the header is scaled down.
float skyThroughPine(vec2 uv) {
  if (uv.x<1520. || (uv.x<1750. && uv.y>205.)) return 1.;
  float skyBlue = (28. + .17*uv.y + 4.*(1.-smoothstep(1520.,1740.,uv.x))) / 255.;
  float contrast = 0.;
  for (int j=-1; j<=1; j++) {
    for (int i=-1; i<=1; i++) {
      float blue = textureLod(art,(uv+vec2(i,j))/size,0.).b;
      contrast = max(contrast,abs(blue-skyBlue));
    }
  }
  float shadow = textureLod(art,uv/size,0.).g;
  return smoothstep(.059,.080,shadow) * (1.-smoothstep(.032,.050,contrast));
}

// Enlarge the core and halo together when the painting is scaled down.
float starlight(vec2 p) {
  float scale = 1.35 + .65*smallArt;
  for (int i=0; i<glints.length(); i++) {
    vec4 star = glints[i];
    if (star.w==0. || star.z>air.z) break;
    if (air.z>=star.z+star.w) continue;
    vec2 d = (p-star.xy)/scale;
    float r2 = dot(d,d);
    if (r2>196.) continue;
    float light = pulse(air.z-star.z,star.w);
    float halo = .31*exp(-.034*r2) + .09*exp(-.013*r2);
    return .78 * light * (.74*exp(-.19*r2) + halo*light);
  }
  return 0.;
}

vec3 moonlight(vec2 p, vec3 base, float spread) {
  float radius = length(p - moon);
  // Light spills beyond the rim, then reaches the haze above the mountain.
  float sky = 1. - smoothstep(356.,421., p.y + .24*(p.x-moon.x));
  float falloff = exp(-max(0.,radius-87.)/(32.+(66.+22.*smallArt)*spread));
  float rim = smoothstep(83.,91.,radius);
  vec3 light = mix(vec3(.21,.25,.35), vec3(.51,.43,.28)*falloff*sky, rim);
  return light * (1.-.61*base) * (1.+.22*smallArt*rim);
}

float shootingStar(vec2 p) {
  float u = clock.z;
  vec2 path = meteorPath.zw - meteorPath.xy;
  vec2 delta = p - (meteorPath.xy + path*u);
  vec2 direction = normalize(path);
  float behind = -dot(delta, direction);
  // Grow the trail from the starting point and taper it into the sky.
  float tail = min(158.,length(path)*u);
  float scale = 1. + .65*smallArt;
  float distanceToTail = length(delta + clamp(behind,0.,tail)*direction)/scale;
  if (distanceToTail>18.) return 0.;
  float taper = 1. - smoothstep(0.,max(.01,tail),behind);
  float streak = .64*(1.-smoothstep(.15,1.+1.2*taper,distanceToTail))
               + .17*exp(-.07*distanceToTail*distanceToTail);
  float r2 = dot(delta,delta)/(scale*scale);
  float head = .82*exp(-.10*r2) + .28*exp(-.018*r2);
  float fade = smoothstep(0.,.09,u) * (1.-smoothstep(.83,1.,u));
  return fade * (head + taper*streak);
}

#include "weather.glsl"

// Smooth, anisotropic noise keeps the veils stretched along the valley.
float veil(vec2 p) {
  float field = .57*noiseAt(p) + .3*noiseAt(2.31*p) + .13*noiseAt(5.1*p);
  return smoothstep(.29,.72,field);
}

vec3 fog(vec2 p, vec3 base) {
  float u = air.y;
  float across = smoothstep(810.,1710.,p.x);
  float strength = smoothstep(0.,.17,u-.30*across)*(1.-smoothstep(.53,.79,u-.21*across));
  float farX = p.x-274.*u, nearX = p.x-454.*u;
  float farY = 498. + 13.*sin(.009*p.x-8.6) + 10.*sin(.017*farX);
  float nearY = 562. - 38.*smoothstep(1220.,1780.,p.x) + 9.*sin(.016*nearX);
  // Let the hills cut into the higher bank and keep the fishing rod in front.
  float hills = smoothstep(.19,.42,base.b);
  float distanceFog = veil(vec2(farX*.010,p.y*.038+4.))
                    * spot(vec2(p.x-1230.,p.y-farY),vec2(670,48)) * hills;
  float lakeFog = veil(vec2(nearX*.008,p.y*.047))
                * spot(vec2(p.x-1210.,p.y-nearY),vec2(684,40));
  float density = (.44*distanceFog + .54*lakeFog) * strength * smoothstep(.08,.27,base.g);
  return mix(base,vec3(.69,.815,.94),density * (1.-smoothstep(572.,592.,p.y)));
}

float ring(vec2 p, float age) {
  vec2 delta = (p - floatTip) * vec2(1., 5.-.7*smallArt);
  float d = abs(length(delta) - (4. + (15.+5.*smallArt) * age));
  return (1. - smoothstep(.5, 4.+1.9*smallArt, d)) * pulse(age, 2.8);
}

// The line runs from the rod's last guide to the stationary float.
float lineDrop(vec2 p) {
  return clamp((p.y - 560.) / (floatTip.y - 560.), 0., 1.);
}

float lineMask(vec2 p) {
  float x = mix(1425., floatTip.x, lineDrop(p));
  return 1. - smoothstep(4., 13., abs(p.x - x));
}

// The rod bends about the grip in the angler's local coordinates.
vec2 bite(vec2 p) {
  float age = clock.y;
  vec2 grip = vec2(1374,596), rod = vec2(62,-44);
  float along = clamp(dot(p-grip, rod) / dot(rod,rod), 0., 1.);
  float pole = 1. - smoothstep(9., 20., length(p - grip - along*rod));
  float lift = -3.4 * pulse(age,.52) + 1.8 * pulse(age-.28,.47)
              - 1.4 * pulse(age-.51,.38) + 7. * pulse(age-.78,2.65);
  lift *= 1.+.42*smallArt;
  vec2 offset = -vec2(.63,1.) * lift * pole * mix(along, along*along, .45);
  float drop = lineDrop(p);
  float pull = -.28*lift + 1.7*drop*lift;
  return mix(offset, vec2(pull*(1.-drop),0.), lineMask(p) * smoothstep(563.,580.,p.y));
}

// Include the highlights inside the hull and the woven canopy, but leave the
// lake visible through the gaps between the cabin, fisherman and rod.
float boatMask(vec2 p, vec3 paint) {
  float x = abs(p.x-1325.);
  float gunwale = 611. - .0015*x*x;
  float keel = 620. - .67*max(0.,x-47.) - .85*max(0.,x-61.);
  float hull = smoothstep(gunwale-1.,gunwale+1.,p.y) * (1.-smoothstep(keel-1.,keel+1.,p.y));
  float canopy = 1.-smoothstep(1.,1.1,length((p-vec2(1318.,606.))/vec2(23.,13.)));
  float outline = 1.-smoothstep(.34,.50,paint.g);
  float body = max(hull,outline) * (1.-smoothstep(66.,67.,x)) * smoothstep(602.,604.,p.y)
             * (1.-smoothstep(keel+1.,keel+2.,p.y));
  float cabin = max(canopy,outline) * step(abs(p.x-1318.),24.5) * smoothstep(590.,592.,p.y);
  float hat = spot(p-vec2(1364,586),vec2(20,11));
  float angler = max(hat,outline * step(abs(p.x-1366.),15.) * smoothstep(578.,580.,p.y));
  vec2 rod = vec2(67,-48);
  vec2 d = p-vec2(1377,596);
  float pole = 1.-smoothstep(3.,7.,length(d-rod*clamp(dot(d,rod)/dot(rod,rod),0.,1.)));
  pole *= max(outline,1.-smoothstep(587.,591.,p.y));
  float line = lineMask(p) * smoothstep(550.,562.,p.y);
  return max(max(body,cabin),max(angler,max(pole,line)));
}

vec3 rockBoat(vec2 p, vec3 base, float lod) {
  float u = shore.y;
  // Three rolls in 8.6 seconds. Let the third settle back to level.
  float damping = smoothstep(0.,.09,u) * (1.-smoothstep(.65,1.,u));
  float pitch = (.055-.014*u) * damping * sin(6.*3.141593*u);
  vec2 pivot = vec2(1325.,618.);
  float c = cos(pitch), s = sin(pitch);
  vec2 q = pivot + mat2(c,-s,s,c)*(p-pivot);
  // Follow the rod at the top of the line, then release the vertical
  // motion before the waterline and the horizontal motion at the float.
  vec2 release = smoothstep(vec2(560.),vec2(floatTip.y,590.),p.yy);
  q = mix(q,p,smoothstep(1400.,1410.,p.x)*release);
  // Sample the rolled and bent rod once so neither pose shows through.
  if (clock.y > 0.) q -= bite(q);
  // A rising end exposes more of the dark hull, never its reflection.
  q.y = min(q.y,max(619.5,p.y));
  vec3 moved = textureLod(art,q/size,lod).rgb;
  float mask = max(boatMask(p,base),boatMask(q,moved));
  return mix(base,moved,mask);
}

// Small patches of wind catch different rows of water at different times.
// Their highlights drift more slowly than the gust travelling over the lake.
float gust(vec2 p, inout vec2 uv) {
  float u = shore.w;
  float depth = (p.y-594.)/131.;
  float row = 132.*log(1.+depth);
  float seed = .09*(clock.x-5.7*u);
  vec2 patchUV = vec2((p.x-335.*u)*.011+seed,row*.087);
  float patchiness = noiseAt(patchUV);
  float reach = noiseAt(vec2(row*.105,seed+u*2.7));
  float gathered = smoothstep(.19,.53,u);
  float edge = mix(144.*(reach-.5),39.*sin(p.y*.15),gathered);
  float front = mix(775.,1690.,u) - 115.*depth + edge;
  float width = mix(188.+85.*patchiness,217.,gathered);
  float band = spot(vec2(p.x-front,p.y-655.),vec2(width,82.));
  band *= mix(.18+.95*smoothstep(.26,.84,patchiness),1.,gathered);
  band *= smoothstep(0.,.26,u) * (1.-smoothstep(.77,1.,u));
  band *= smoothstep(598.,616.,p.y) * (1.-smoothstep(1530.,1630.,p.x));
  band *= 1.-smoothstep(1232.,1256.,p.x)*(1.-smoothstep(623.,636.,p.y));
  float phase = (noiseAt(patchUV*vec2(2.1,3.8))*3.5 + 2.*reach - 2.75) * (1.-gathered);
  float wave = sin(1.15*row+.043*p.x-22.*u+phase)
             + .67*sin(1.74*row-.061*p.x+15.*u-2.7*(patchiness-.5)*(1.-gathered));
  float ridges = smoothstep(.5,1.52,wave);
  uv += vec2(6.*wave,1.7*sin(.73*row+.023*p.x-17.*u+phase*.6)) * band;
  return (.26*ridges+.086*wave) * band;
}

void main() {
  bool tilted = view != vec2(0.);
  vec2 p = tilted ? perspective(point) : point;
  float pine = shore.z > 0. ? needles(p) : 0.;
  vec2 uv = p;
  float t = clock.x;
  if (shore.z > 0. && pine > 0.) {
    float sway = 2.24 * sin(2.16*t - .009*p.x) + .71 * sin(3.7*t + .024*p.y);
    float tip = tipFlex * (1.-smoothstep(1590.,1760.,p.x));
    vec2 bend = vec2(.43,1.) + tip*vec2(.34,1.96);
    // Amplify the oscillation around the steady wind deflection.
    vec2 wind = vec2(1.,.58);
    vec2 motion = bend * sway + wind * (1.1*sin(3.2*t));
    uv -= pine * shore.z * (4.4 * wind + 1.5 * motion);
  }

  // The disc and the stronger reflection share a single rise and fall.
  float glow = 1. - smoothstep(0.,.5,abs(air.x-.5));
  float path = 0.;
  if ((glow > 0. || shore.x > 0.) && p.y > 594.) {
    path = (1. - smoothstep(48., 212., abs(p.x-1184.))) * smoothstep(594.,604.,p.y);
    path *= 1. - smoothstep(1240.,1260.,p.x) * (1. - smoothstep(622.,633.,p.y));
  }
  float shimmer = 0.;
  if (shore.x > 0. && path > 0.) {
    float depth = (p.y - 594.) / 131.;
    float row = 120. * log(1. + depth);
    float wave = sin(.89*row + .049*p.x - 2.24*t) + .61*sin(1.47*row - .06*p.x - 1.61*t);
    float swell = (.66 + .52*depth) * path * shore.x;
    uv += vec2(4.5*wave, 1.05*sin(.48*row + .033*p.x - 1.7*t)) * swell;
    shimmer = .17 * wave * swell;
  }
  float gustLight = 0.;
  if (shore.w > 0. && p.y>598. && p.x>320. && p.x<1630.) gustLight = gust(p,uv);

  // Sample at the painting's scale, so a moving ripple never blurs the ink.
  float lod = max(0., log2(fwidth(point.x)) - .68);
  vec3 rgb = textureLod(art, uv / size, lod).rgb;
  if (p.x>840. && p.x<1070. && p.y>240. && p.y<365.) rgb = clearSky(p,rgb,lod);
  if ((shore.y > 0. || clock.y > 0.) && p.y > 535. && p.y < 620. && p.x > 1257. && p.x < 1466.) {
    rgb = rockBoat(p,rgb,lod);
  }
  if (air.z > 0. && p.y < 260.) rgb += starlight(p) * vec3(.79,.89,1.);
  if (clock.z > 0.) rgb += shootingStar(p) * vec3(.79,.89,1.);
  if (glow > 0.) rgb += moonStrength * glow * moonlight(p,rgb,glow);
  if (snow > 0. && point.x>1396. && point.x<1702. && point.y>188. && point.y<338.) {
    // The snow follows the mountain, behind the pine and the passing flock.
    vec4 spray = summitSnow(point-view*mountainDepth,14.*snow);
    float fade = smoothstep(0.,.10,snow)*(1.-smoothstep(.85,1.,snow));
    if (spray.a>0.) rgb = mix(rgb,spray.rgb,spray.a*fade*skyThroughPine(uv));
  }
  if (air.w > 0.) {
    // Flight stays on the sky plane. Use the swaying foreground's coordinates
    // for the occlusion, so branches move across the birds independently.
    float birds = flock(point,lod);
    if (birds>0.) rgb = mix(rgb, vec3(.01,.033,.072), birds*skyThroughPine(uv));
  }
  if (air.y > 0. && point.y > 415. && point.y < 595.) rgb = fog(point-view*mountainDepth,rgb);
  rgb += shimmer * vec3(1.,.94,.76) * smoothstep(.17,.61,rgb.g);
  rgb += gustLight * mix(vec3(.64,.82,1.),vec3(1.,.94,.76),smoothstep(.33,.64,rgb.g));
  if (clock.y > 0. && p.y > 606.) {
    rgb += vec3(.17,.21,.23) * (1.+.45*smallArt) * (ring(p,clock.y) + .67*ring(p,clock.y-.6));
  }
  // Light the painted highlights last, after wind, ripples and the float.
  if (glow > 0. && path > 0.) {
    float reflected = reflectionStrength * glow * path * (.12 + .56*smoothstep(.22,.76,rgb.g));
    rgb += reflected * vec3(1.,.90,.68) * max(vec3(0.),1.-rgb);
  }
  color = vec4(rgb,1.);
}
