// LOOK - the camera. The scene is drawn in full brightness range into an antialiased target, then:
//   contact pass (half size): darkening where surfaces meet, plus short shadows toward the sun that the shadow map is too coarse for
//   glow pyramid: light that spills in the lens, and the average brightness the eye adapts to
//   sun rays, then one final pass: exposure, film response (AgX), grade, vignette, a trace of grain.
// `?nofx` draws straight to the screen instead.
import * as THREE from 'three';
import { FLARE_PARS, FLARE_SCENE, FLARE_LIGHT, flareUniforms } from './flare.js';
import { CITIES } from './cities.js';

// how thick each city's air is (1: an ordinary day in New York)
const HAZE = { miami: .75, beach: .7, london: 1.15, singapore: 1.35, bangalore: 1.45, la: 1.5, hongkong: 1.5, dubai: 1.7 };
/** once a picture: the haze of the city the camera is in rides along in the thousands of fogNear (below them: glow and wetness, see weather.js). far: the id of the full-size city if the camera is out there */
export function airOf(fog, x, z, far) { let k = 1; if (far) k = HAZE[far] || 1; else for (const id in HAZE) if (Math.hypot(x - CITIES[id].x, z - CITIES[id].z) < 2600) { k = HAZE[id]; break; } fog.near = fog.near % 1000 + Math.round(k * 20) * 1000; }

const LOOK = {
  ao: { radius: 1.9, strength: 1.75, taps: { phone: 7, desktop: 10 } },
  contact: { length: 0.55, steps: { phone: 6, desktop: 8 }, reach: 45 },
  levels: { phone: 4, desktop: 6 },
  bloom: 0.055,
  rays: { taps: { phone: 14, desktop: 28 }, gain: 0.03, reach: 0.85, radius: 0.8, tint: [1.0, 0.78, 0.5] },
  eye: { key: 0.235, low: 0.8, high: 2.1, speed: 1.6 },
};

/** Where the sun (at night the moon) stands, for every shader: one array behind the uniform ltSun, so the hour can move it without compiling anything again.
    Every shader with three's <common> declares it; a hand-written one without declares `uniform vec3 ltSun;` and hands SUN over as its value. */
export const SUN = new Float32Array([0, 1, 0]);

/** Haze: thin bluish air away from the sun, glowing gold toward it. One function for the fog on everything and for the sky's edge. */
export function airGLSL(tint = 'vec3(1.)', glow = '1.') {
  return `vec3 airColor(vec3 d){ float s=max(dot(d,ltSun),0.); float s3=s*s*s*min(${glow},1.);
    return (mix(vec3(.47,.55,.64), vec3(1.12,.80,.52), s3)+vec3(1.5,.86,.40)*pow(s,22.)*${glow})*${tint}; }`;
}
/** call before any material is compiled */
export function patchFog(chunks, sunDir) {
  sunDir.toArray(SUN); chunks.common += '\nuniform vec3 ltSun;\n';
  for (const s of [...Object.values(THREE.ShaderLib), { uniforms: THREE.UniformsLib.fog }]) s.uniforms.ltSun = { value: SUN };      // a Float32Array is handed on, not copied, when three.js clones uniforms
  chunks.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogP;\n#endif';
  chunks.fog_vertex = '#ifdef USE_FOG\nvFogP = mvPosition.xyz;\n#endif';
  chunks.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor; varying vec3 vFogP; uniform float fogNear; uniform float fogFar;\n${airGLSL('fogColor', '(mod(floor(fogNear),1000.)*.01)')}\n#endif`;
  // haze lies low: a ray is charged for the air it really passes through, so that from a height the city keeps its colour and shadow for kilometres and turns blue only far off.
  // fogFar is how far the city is drawn (shorter in rain and mist); the last stretch always melts into the air, so that the end never shows
  chunks.fog_fragment = `#ifdef USE_FOG
    { float d=length(vFogP); vec3 ray=(vec4(vFogP/d,0.)*viewMatrix).xyz; float y0=max(cameraPosition.y,0.), y1=max(y0+ray.y*d,0.), high=smoothstep(40.,260.,y0);
      float thin=840./(840.+.5*(y0+y1)); thin*=thin;
      float f=max(1.-exp(-d*thin*(fogNear<1000.?1.:floor(fogNear*.001)*.05)/(fogFar*mix(2.5,4.6,high))), smoothstep(fogFar*mix(.55,.5,high),fogFar*mix(1.,.92,high),d));
      gl_FragColor.rgb=mix(gl_FragColor.rgb, airColor(ray), f); }
    #endif`;
}

/** the city's walls, glass and leaves were written with the sun nailed to one place (world.js): as each is compiled, that place is swapped for the moving one */
export function followSun(root) {
  const seen = new Set();
  root.traverse((o) => { for (const m of [].concat(o.material || [])) {
    if (seen.has(m) || !Object.hasOwn(m, 'onBeforeCompile')) continue; seen.add(m);
    const was = m.onBeforeCompile, key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : () => was.toString();
    m.customProgramCacheKey = function () { return key.call(this) + '|sun'; };
    m.onBeforeCompile = function (s, r) { was.call(this, s, r); s.fragmentShader = s.fragmentShader.replace(/const vec3 SUN=normalize\(vec3\([^)]*\)\);/, '#define SUN ltSun').replace('vec4(-0.62,0.26,0.72,0.)', 'vec4(ltSun,0.)'); };
  } });
}

/** two photographed skies' light, mixed into one by the hour. Each was filtered once (cube maps with the same rough levels), so the mix is a plain copy,
    face by face and level by level, redrawn only when the hour has moved on */
export function skyLight(renderer, a, b) {
  const out = new THREE.WebGLCubeRenderTarget(a.width, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, depthBuffer: false });
  out.texture.mipmaps = a.texture.mipmaps.map((m) => ({ ...m })); out.texture.isPMREMTexture = true;
  const k = { value: 0 }, lod = { value: 0 }, camera = new THREE.CubeCamera(1, 10, out), box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), new THREE.ShaderMaterial({ uniforms: { a: { value: a.texture }, b: { value: b.texture }, k, lod }, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    vertexShader: THREE.ShaderChunk.cube_vert, fragmentShader: 'varying vec3 vWorldDirection; uniform samplerCube a,b; uniform float k,lod; void main(){ gl_FragColor=mix(textureLod(a,vWorldDirection,lod),textureLod(b,vWorldDirection,lod),k); }' })); let last = -1;
  return { texture: out.texture, set(v) {
    if (v === last || (Math.abs(v - last) < .03 && v > 0 && v < 1)) return; last = k.value = v;
    const was = renderer.getRenderTarget();
    for (let i = 0; i < out.texture.mipmaps.length; i++) { lod.value = camera.activeMipmapLevel = i; out.viewport.set(0, 0, out.width >> i, out.width >> i); camera.update(renderer, box); }
    out.viewport.set(0, 0, out.width, out.width); renderer.setRenderTarget(was);
  } };
}

export function createLook(renderer, scene, camera, { mobile = false, sun = null } = {}) {
  const off = new URLSearchParams(globalThis.location?.search || '').has('nofx'), kind = mobile ? 'phone' : 'desktop';
  const state = { rays: !off, bloom: !off, ao: !off, inside: false, sunAmount: 0, rush: 0, glow: 1, focus: new THREE.Vector3(), focusR: 0, blur: !off, dof: 0, heat: 0 };
  const sunDir = sun ? sun.position : new THREE.Vector3(-0.62, 0.26, 0.72).normalize();      // the caller's own vector: it moves with the hour

  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false;
  const stage = new THREE.Scene(); stage.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({
    uniforms, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra,
    vertexShader: 'varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
  });
  const U = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, { value: x }]));
  const v2 = () => new THREE.Vector2();

  const lens = { near: { value: 0.1 }, far: { value: 1000 }, tanH: { value: v2() } };
  const SPACE = `uniform sampler2D depthMap; uniform float near, far; uniform vec2 tanH, px;
    float linZ(float d){ return near*far/(far-d*(far-near)); }
    vec3 at(vec2 u){ u=(floor(u/px+.02)+.5)*px; float z=linZ(texture2D(depthMap,u).r); return vec3((u*2.-1.)*tanH*z,-z); }`;

  // r: how open the spot is, g: 1 = the sun reaches it, ba: distance, for blurring without crossing edges
  const contact = pass(`varying vec2 v; uniform vec3 toSun, sunW; uniform float sunOn, cloudK; uniform vec2 drift; uniform mat4 inv; ${SPACE}
    float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); } float n2(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y); }
    // the shadows of clouds, sliding over streets and roofs
    float cloudy(vec3 p){ if(cloudK<.01) return 1.; vec3 w=(inv*vec4(p,1.)).xyz; vec2 q=(w.xz-sunW.xz/max(sunW.y,.22)*w.y)*.0042+drift; float n=n2(q)*.55+n2(q*2.3+7.)*.29+n2(q*5.1+3.)*.16; return 1.-cloudK*smoothstep(.50,.66,n); }
    void main(){
      vec3 p=at(v); float z=-p.z;      // always the exact centre of a stored pixel, or flat ground turns into stripes
      if(z>300.){ gl_FragColor=vec4(1.,z<far*.98?cloudy(p):1.,1.,1.); return; }
      vec3 r=at(v+vec2(px.x,0.))-p, l=p-at(v-vec2(px.x,0.)), t=at(v+vec2(0.,px.y))-p, b=p-at(v-vec2(0.,px.y));
      vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b));
      vec2 cell=mod(gl_FragCoord.xy,4.); float j=fract((cell.x*4.+cell.y+.5)*.6180340), a=j*6.2831853, sum=0.;
      float R=${LOOK.ao.radius.toFixed(2)}*min(1.,.35+z*.08); vec2 reach=min(vec2(R)/(tanH*2.*z), vec2(.22));
      for(int i=0;i<TAPS;i++){
        float k=(float(i)+.3+.7*j)/float(TAPS); a+=2.3999632;
        vec3 d=at(v+vec2(cos(a),sin(a))*reach*k*k)-p; float len=length(d)+1e-4;
        sum+=max(0.,dot(n,d)/len-.10-.0012*z)*smoothstep(R*1.3,R*.25,len);
      }
      float ao=clamp(1.-sum/float(TAPS)*${LOOK.ao.strength.toFixed(2)},0.,1.); ao=mix(ao,1.,smoothstep(120.,280.,z));
      float lit=1.;
      if(sunOn>.5 && z<${LOOK.contact.reach.toFixed(1)} && dot(n,toSun)>.02){
        vec3 q=p+n*(.012+z*.0025), s=toSun*${LOOK.contact.length.toFixed(2)}/float(STEPS);
        for(int i=0;i<STEPS;i++){
          vec3 w=q+s*(float(i)+j); vec2 u=w.xy/(-w.z*tanH)*.5+.5;
          if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) break;
          float gap=-w.z+at(u).z;
          if(gap>.012+z*.002 && gap<.28){ lit=smoothstep(.55,1.,(float(i)+j)/float(STEPS)); break; }
        }
        lit=mix(lit,1.,smoothstep(${(LOOK.contact.reach * 0.6).toFixed(1)},${LOOK.contact.reach.toFixed(1)},z));
      }
      lit*=cloudy(p); float q=clamp(z/300.,0.,1.)*255.; gl_FragColor=vec4(ao,lit,floor(q)/255.,fract(q));
    }`, { ...U({ depthMap: null, px: v2(), toSun: new THREE.Vector3(), sunW: new THREE.Vector3(0, 1, 0), sunOn: 1, cloudK: 0, drift: v2(), inv: new THREE.Matrix4() }), ...lens }, { defines: { TAPS: LOOK.ao.taps[kind], STEPS: LOOK.contact.steps[kind] } });
  const FAR = 'float dist(vec4 s){ return (s.b*255.+s.a)*300./255.; }';
  const soften = pass(`varying vec2 v; uniform sampler2D map; uniform vec2 px; ${FAR}
    void main(){ vec4 c=texture2D(map,v); float z=dist(c), w=0.; vec2 s=vec2(0.);
      for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec4 t=texture2D(map,v+(vec2(float(x),float(y))-1.5)*px); float k=max(0.,1.-abs(dist(t)-z)/(.06+z*.035)); s+=t.rg*k; w+=k; }
      gl_FragColor=vec4(w>.01?s/w:c.rg,c.ba); }`, U({ map: null, px: v2() }));

  const first = pass(`varying vec2 v; uniform sampler2D map; uniform vec2 px;
    void main(){ vec3 s=vec3(0.); float w=0.;
      for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1., mod(float(i),2.)<.5?-1.:1.); vec3 c=min(max(texture2D(map,v+o*px).rgb,0.),40.);
        float k=1./(1.+max(c.r,max(c.g,c.b))); s+=c*k; w+=k; }      // a single glinting pixel must not flicker the whole glow
      gl_FragColor=vec4(s/w,1.); }`, U({ map: null, px: v2() }));
  const down = pass(`varying vec2 v; uniform sampler2D map; uniform vec2 px;
    void main(){ vec3 s=texture2D(map,v).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1., mod(float(i),2.)<.5?-1.:1.); s+=texture2D(map,v+o*px).rgb; } gl_FragColor=vec4(s/8.,1.); }`, U({ map: null, px: v2() }));
  const up = pass(`varying vec2 v; uniform sampler2D map; uniform vec2 px;
    void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1., mod(float(i),2.)<.5?-1.:1.); s+=texture2D(map,v+o*px*.5).rgb*2.; vec2 e=i<2?vec2(o.y,0.):vec2(0.,o.y); s+=texture2D(map,v+e*px).rgb; } gl_FragColor=vec4(s/12.*.62,1.); }`,
  U({ map: null, px: v2() }), { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });

  const eye = pass(`varying vec2 v; uniform sampler2D map, was; uniform float blend;
    void main(){ float s=0., w=0.;
      for(int y=0;y<6;y++) for(int x=0;x<6;x++){ vec2 u=(vec2(float(x),float(y))+.5)/6.; float k=1.2-length((u-vec2(.5,.42))*vec2(1.1,1.5)); k=max(k,.08);
        s+=log2(dot(texture2D(map,u).rgb,vec3(.2126,.7152,.0722))+.004)*k; w+=k; }
      float want=clamp(${LOOK.eye.key}/exp2(s/w), ${LOOK.eye.low.toFixed(2)}, ${LOOK.eye.high.toFixed(2)});
      gl_FragColor=vec4(mix(texture2D(was,vec2(.5)).r,want,blend),0.,0.,1.); }`, U({ map: null, was: null, blend: 1 }));

  // only open sky feeds the rays; buildings and palms cut shadows into them
  const radial = pass(`varying vec2 v; uniform sampler2D map, depthMap; uniform vec2 sunAt; uniform float aspect;
    void main(){ vec2 s_=(sunAt-v)*(${LOOK.rays.reach}/float(TAPS)); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.0058))));
      vec2 p=v+s_*j; vec3 s=vec3(0.); float w=1., total=0.;
      for(int i=0;i<TAPS;i++){ vec2 d=(p-sunAt)*vec2(aspect,1.); s+=min(texture2D(map,p).rgb,8.)*step(.9999,texture2D(depthMap,p).r)*w*exp(-dot(d,d)*14.); total+=w; w*=.95; p+=s_; }
      gl_FragColor=vec4(s/total*smoothstep(${LOOK.rays.radius},0.,length((v-sunAt)*vec2(aspect,1.))),1.); }`,
  U({ map: null, depthMap: null, sunAt: v2(), aspect: 1 }), { defines: { TAPS: LOOK.rays.taps[kind] } });

  // lamps and headlights at night: worked out on the finished picture. What they reach is brightened by its own colour, so a hundred lamps cost what a dozen do
  const LAMPS = mobile ? 8 : 16, HEADS = mobile ? 3 : 6, V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4()), lamps = V4(LAMPS), heads = V4(HEADS), headDirs = Array.from({ length: HEADS }, () => new THREE.Vector3(0, 0, -1));
  const lit = pass(`varying vec2 v; ${SPACE} uniform vec4 L[${LAMPS}]; uniform vec4 H[${HEADS}]; uniform vec3 HD[${HEADS}]; uniform vec3 upV; uniform float k;
    void main(){ if(texture2D(depthMap,v).r>.99999){ gl_FragColor=vec4(0.); return; } vec3 p=at(v), a=at(v+vec2(px.x,0.)), b=at(v-vec2(px.x,0.)), c=at(v+vec2(0.,px.y)), e=at(v-vec2(0.,px.y)); vec3 dx=abs(a.z-p.z)<abs(b.z-p.z)?a-p:p-b, dy=abs(c.z-p.z)<abs(e.z-p.z)?c-p:p-e; vec3 n=normalize(cross(dx,dy)); vec3 s=vec3(0.);
      for(int i=0;i<${LAMPS};i++){ if(L[i].w<.5) continue; vec3 d=L[i].xyz-p; float r=length(d); d/=r; float w=smoothstep(44.,10.,r); s+=vec3(1.,.66,.34)*(.12+.88*max(dot(n,d),0.))*smoothstep(-.05,.62,dot(upV,d))*w*80./(14.+r*r); }
      for(int i=0;i<${HEADS};i++){ if(H[i].w<.5) continue; vec3 d=H[i].xyz-p; float r=length(d); d/=r; float cone=smoothstep(.80,.985,dot(HD[i],-d)); s+=vec3(1.,.93,.80)*cone*(.2+.8*max(dot(n,d),0.))*smoothstep(75.,12.,r)*130./(14.+r*r*.55); }
      gl_FragColor=vec4(s*k,1.); }`, { ...U({ depthMap: null, px: v2(), k: 1, upV: new THREE.Vector3() }), L: { value: lamps }, H: { value: heads }, HD: { value: headDirs }, near: lens.near, far: lens.far, tanH: lens.tanH });
  // the shutter stays open for half a frame: the world smears, whatever you follow stays sharp. At great speed the edges of the view pull apart as well
  const smear = pass(`varying vec2 v; ${SPACE} uniform sampler2D map; uniform mat4 was; uniform vec3 focus; uniform float focusR, open_, rush, aspect;
    void main(){ vec3 p=at(v); float z=texture2D(depthMap,v).r; vec4 q=was*vec4(z>.99999?p*50.:p,1.); vec2 u=q.xy/q.w*.5+.5, d=(v-u)*open_; if(q.w<=0.) d=vec2(0.); float mine=smoothstep(focusR*1.15,focusR*.9,length(p-focus)); d*=1.-mine; vec2 o=v-.5; d+=o*dot(o,o)*rush*.085*(1.-mine); float l=length(d*vec2(aspect,1.)); if(l>.055) d*=.055/l;
      vec3 c=texture2D(map,v).rgb; if(l<px.y*.8&&rush<.02){ gl_FragColor=vec4(c,1.); return; } float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.0058)))), w=1.; c=min(c,30.); for(int i=0;i<TAPS;i++){ float t=(float(i)+j)/float(TAPS)-.5; vec2 s=v+d*t; vec3 k=min(texture2D(map,s).rgb,30.); float m=length(at(s)-focus)<focusR?step(.5,mine):1.; c+=k*m; w+=m; } c/=w;
      if(rush>.02){ vec2 e=o*dot(o,o)*rush*.035; c.r=mix(c.r,min(texture2D(map,v+e).r,30.),(1.-mine)*.6); c.b=mix(c.b,min(texture2D(map,v-e).b,30.),(1.-mine)*.6); } gl_FragColor=vec4(c,1.); }`,
  { ...U({ depthMap: null, map: null, px: v2(), was: new THREE.Matrix4(), focus: new THREE.Vector3(), focusR: 0, open_: .5, rush: 0, aspect: 1 }), near: lens.near, far: lens.far, tanH: lens.tanH }, { defines: { TAPS: mobile ? 5 : 9 } });
  const wasVP = new THREE.Matrix4(), invV = new THREE.Matrix4(); let hadVP = false, blurT = null, litT = null;
  const film = THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', 'const float toneMappingExposure=1.;');
  const lensUniforms = flareUniforms(); lensUniforms.uFlareThreshold.value = 7; lensUniforms.uFlareStreak.value = .07; lensUniforms.uFlareGhosts.value = .025; lensUniforms.uFlareFringe.value = .07; if (mobile) { lensUniforms.uFlareGhosts.value = 0; lensUniforms.uFlareFringe.value = 0; }      // phones keep the streak only
  const final = pass(`varying vec2 v; uniform sampler2D map, shade, glow, rays, expo, lampMap; uniform float lampK; uniform vec2 px, hpx; uniform float aoOn, glowK, raysK, time, aspect, gain, dof, heat, horizon, grade; uniform vec3 rayTint; ${FAR}
    uniform sampler2D depthMap; uniform float near, far; float linZ(float d){ return near*far/(far-d*(far-near)); }
    ${film}
    vec2 shadeAt(){      // half-size result, taken from the neighbours at the same distance so edges stay sharp
      vec2 g=v/hpx-.5, f=fract(g), o=(floor(g)+.5)*hpx; vec4 a=texture2D(shade,o), b=texture2D(shade,o+vec2(hpx.x,0.)), c=texture2D(shade,o+vec2(0.,hpx.y)), d=texture2D(shade,o+hpx);
      vec4 w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y), z=vec4(dist(a),dist(b),dist(c),dist(d)); float m=linZ(texture2D(depthMap,v).r);
      w*=1./(.02+abs(z-min(m,300.))/(.05+m*.02)); return (a.rg*w.x+b.rg*w.y+c.rg*w.z+d.rg*w.w)/(w.x+w.y+w.z+w.w); }
    ${FLARE_PARS}${FLARE_SCENE}${FLARE_LIGHT}
    void main(){
      float zHere=dof>.01||heat>.01?linZ(texture2D(depthMap,v).r):0.; vec2 w=v;
      if(heat>.01){ float b=(v.y-horizon)*26.; w+=vec2(sin(v.y*900.+time*9.4248)+sin(v.y*410.-time*6.2832+v.x*60.),sin(v.x*300.+v.y*520.-time*12.5664))*vec2(.0002,.00032)*heat*exp(-b*b)*smoothstep(110.,420.,zHere); }      // hot air over far ground
      vec3 c=min(max(flareScene(map,w),0.),60.);
      #ifdef SHARP
      vec3 n=min(texture2D(map,v+vec2(px.x,0.)).rgb,60.)+min(texture2D(map,v-vec2(px.x,0.)).rgb,60.)+min(texture2D(map,v+vec2(0.,px.y)).rgb,60.)+min(texture2D(map,v-vec2(0.,px.y)).rgb,60.);
      vec3 e=c/(1.+c)-n*.25/(1.+n*.25); c=max(c+clamp(e,-.06,.06)*(1.+c)*.55,0.);
      #endif
      if(dof>.01){ float zf=clamp(linZ(texture2D(depthMap,vec2(.5)).r),3.,120.), coc=dof*clamp(abs(1./zHere-1./zf)*9.,0.,1.)*smoothstep(1.2,2.2,abs(zHere-zf)); if(coc>.03){ vec3 b=c; float n=1.; for(int i=0;i<12;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.7)/12.); vec2 s=v+vec2(cos(a)/aspect,sin(a))*r*coc*.006; float z=linZ(texture2D(depthMap,s).r), k=z<zf+1.5&&z<zHere-1.?.06:1.; b+=min(texture2D(map,s).rgb,30.)*k; n+=k; } c=b/n; } }
      if(aoOn>.5){ vec2 s=shadeAt(); float l=dot(c,vec3(.2126,.7152,.0722)), a=mix(s.r,1.,.55*smoothstep(.5,2.2,l));
        vec3 alb=clamp(c*1.1,0.,.8), ka=2.0404*alb-.3324, kb=-4.7951*alb+.6417, kc=2.7552*alb+.6903; vec3 m=max(vec3(a),((a*ka+kb)*a+kc)*a);      // pale surfaces bounce light into their own corners
        c*=m*mix(vec3(.40,.47,.58),vec3(1.),mix(1.,s.g,smoothstep(.05,.35,l))); }
      if(lampK>.01&&texture2D(depthMap,v).r<.99999){ vec3 g=texture2D(lampMap,v).rgb*30.; float l=dot(c,vec3(.2126,.7152,.0722)); g=g/(1.+dot(g,vec3(.06))); c+=c*g*.62/(1.+l*15.); }
      c=mix(c,texture2D(glow,v).rgb,glowK);
      c+=texture2D(rays,v).rgb*rayTint*raysK;
      c+=flareLight(glow,v,gl_FragCoord.xy);      // anamorphic streak and faint ghosts, from the blurred light
      vec2 q=(v-.5)*vec2(aspect,1.); c*=1./pow(1.+dot(q,q)*.22,2.);
      c*=texture2D(expo,vec2(.5)).r*gain;
      c=AgXToneMapping(c);
      float l=dot(c,vec3(.2126,.7152,.0722));
      c=pow(max(c,0.),vec3(1.22))*1.1; c=mix(vec3(l),c,1.04);      // the punchy look: AgX on its own is deliberately flat
      c*=mix(vec3(.95,1.,1.07),vec3(1.02,1.,.97),smoothstep(.02,.5,l)); c=clamp(c,0.,1.);
      c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
      if(grade>.5){ float m=dot(c,vec3(.299,.587,.114));      // photo mode's filters
        if(grade<1.5){ c=mix(vec3(m),c,.86); c=c*vec3(1.07,1.,.86)+vec3(.045,.022,.03)*(1.-c); }
        else if(grade<2.5) c=vec3(smoothstep(-.04,.98,m*1.04));
        else { c=mix(vec3(m),c,.7); c=c*vec3(.88,1.01,1.1)+vec3(-.01,.02,.05)*(1.-m); c=mix(c,c*c*(3.-2.*c),.35); } c=clamp(c,0.,1.); }
      float g=fract(sin(dot(gl_FragCoord.xy+time*61.7,vec2(12.9898,78.233)))*43758.5453)-.5; c+=g*(.018*(1.-l)+.004);
      gl_FragColor=vec4(c,1.); }`,
  { ...lensUniforms, ...U({ map: null, shade: null, glow: null, rays: null, expo: null, lampMap: null, lampK: 0, depthMap: null, px: v2(), hpx: v2(), aoOn: 1, glowK: LOOK.bloom, raysK: 0, time: 0, aspect: 1, gain: 1, dof: 0, heat: 0, grade: 0, horizon: .5, rayTint: new THREE.Vector3(...LOOK.rays.tint) }), near: lens.near, far: lens.far }, { defines: { SHARP: 1 } });

  // big screens: the world is drawn at the size the computer can hold, then rebuilt at the screen's own sharpness. Each new point is
  // gathered along the edge it lies on, not across it, so slanted lines stay thin and clean; a last touch of sharpening brings back fine texture
  const crisp = pass(`varying vec2 v; uniform sampler2D map; uniform vec2 px; uniform float edge;
    #define G(c) dot(c,vec3(.299,.587,.114))
    void main(){
      #ifdef PLAIN
      gl_FragColor=texture2D(map,v); return;
      #endif
      mediump vec3 n=texture2D(map,v+vec2(0.,px.y)).rgb, s=texture2D(map,v-vec2(0.,px.y)).rgb, e=texture2D(map,v+vec2(px.x,0.)).rgb, w=texture2D(map,v-vec2(px.x,0.)).rgb, m=texture2D(map,v).rgb;
      mediump float ln=G(n), ls=G(s), le=G(e), lw=G(w), lm=G(m); mediump vec2 d=vec2(le-lw,ln-ls); mediump float g=length(d), hi=max(lm,max(max(ln,ls),max(le,lw))), lo=min(lm,min(min(ln,ls),min(le,lw)));
      mediump float k=smoothstep(.05,.22,g)*clamp(g/(abs(le-lm)+abs(lm-lw)+abs(ln-lm)+abs(lm-ls)+.001),0.,1.); vec2 t=vec2(-d.y,d.x)/max(g,1e-4)*px;
      mediump vec3 a=(texture2D(map,v+t*.85).rgb+texture2D(map,v-t*.85).rgb)*.5; mediump vec3 p=mix(m,a,k*.7);      // smooth along an edge
      p+=(p-(n+s+e+w)*.25)*edge; mediump float l=G(p); p=clamp(p+(clamp(l,lo*.96,hi*1.03+.002)-l),0.,1.);      // and crisp across it, without halos
      gl_FragColor=vec4(p,1.); }`, U({ map: null, px: v2(), edge: .9 }), { defines: location.search.includes('plainup') ? { PLAIN: 1 } : {} });
  let ldr = null;

  /* ---------- targets */
  const light = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: false, generateMipmaps: false };
  const plain = { depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  let main = null, S0 = null, S1 = null, rayT = null, pyr = [], E = null, seen = false;
  const size = v2(), fw = new THREE.Vector3(), at = new THREE.Vector3();
  function fit() {
    renderer.getDrawingBufferSize(size);
    const k = api.scale > 0 ? Math.min(1, api.scale / renderer.getPixelRatio()) : 1, w = Math.max(16, size.x * k | 0), h = Math.max(16, size.y * k | 0);
    if (main && main.width === w && main.height === h) return;
    if (!main) {
      main = new THREE.WebGLRenderTarget(w, h, { ...light, depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
      S0 = new THREE.WebGLRenderTarget(4, 4, plain); S1 = S0.clone(); rayT = new THREE.WebGLRenderTarget(4, 4, light);
      for (let i = 0; i < LOOK.levels[kind]; i++) pyr.push(new THREE.WebGLRenderTarget(4, 4, light));
      E = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { ...plain, type: THREE.HalfFloatType }));
    } else main.setSize(w, h);
    const half = (n) => [Math.max(2, w >> n), Math.max(2, h >> n)];
    blurT?.setSize(w, h); litT?.setSize(...half(1)); S0.setSize(...half(1)); S1.setSize(...half(1)); rayT.setSize(...half(2));
    pyr.forEach((t, i) => t.setSize(...half(i + 2)));
  }
  function draw(mat, to, set) { for (const k in set) { const u = mat.uniforms[k]; if (u.value?.isVector2 && Array.isArray(set[k])) u.value.set(...set[k]); else u.value = set[k]; } quad.material = mat; renderer.setRenderTarget(to); renderer.render(stage, flat); }

  /** how much the sun rays show: 1 with the sun on screen, fading out as it leaves the view */
  function sunAmount() {
    camera.getWorldDirection(fw);
    const facing = fw.dot(sunDir);
    if (facing <= 0.1) return 0;
    at.copy(sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    const o = Math.max(Math.abs(at.x), Math.abs(at.y));
    return THREE.MathUtils.smoothstep(facing, 0.1, 0.45) * (1 - THREE.MathUtils.smoothstep(o, 0.9, 1.7));
  }
  let clock = 0, flip = 0;
  /** dt = 0 (a still) adapts the eye at once */
  function render(dt = 0) {
    camera.updateMatrixWorld();
    if (off) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    fit(); clock = (clock + dt) % 10;
    const info = renderer.info, auto = info.autoReset, clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
    info.autoReset = false; info.reset();
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera); if (state.after) { state.after(camera); renderer.setRenderTarget(main); }
    const calls = info.render.calls, tris = info.render.triangles; info.reset();
    renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    const depthMap = main.depthTexture, w = main.width, h = main.height;
    lens.near.value = camera.near; lens.far.value = camera.far; const t = Math.tan(camera.fov * Math.PI / 360) / camera.zoom; lens.tanH.value.set(t * camera.aspect, t);
    if (state.ao) {
      contact.uniforms.toSun.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
      contact.uniforms.sunW.value.copy(sunDir); contact.uniforms.inv.value.copy(camera.matrixWorld); contact.uniforms.drift.value.set(api.cloudT * .0062, api.cloudT * .0025);
      draw(contact, S0, { cloudK: state.inside ? 0 : api.cloudK, depthMap, sunOn: state.inside ? 0 : api.sunOn, px: [1 / w, 1 / h] });
      draw(soften, S1, { map: S0.texture, px: [1 / S0.width, 1 / S0.height] });
    }
    let picture = main.texture; invV.copy(camera.matrixWorld);
    if (state.blur && dt > 0 && hadVP && (state.focusR > 0 || state.rush > .02)) {
      blurT ||= new THREE.WebGLRenderTarget(w, h, light); smear.uniforms.was.value.multiplyMatrices(wasVP, invV); smear.uniforms.focus.value.copy(state.focus).applyMatrix4(camera.matrixWorldInverse); draw(smear, blurT, { map: main.texture, depthMap, px: [1 / w, 1 / h], focusR: state.focusR, open_: Math.min(.6, .009 / dt), rush: state.rush, aspect: w / h }); picture = blurT.texture;
    } wasVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); hadVP = true;
    if (api.lampK > .01) { litT ||= new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), light); lit.uniforms.upV.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); draw(lit, litT, { depthMap, px: [1 / w, 1 / h], k: api.lampK }); }
    draw(first, pyr[0], { map: picture, px: [1 / w, 1 / h] });
    for (let i = 1; i < pyr.length; i++) draw(down, pyr[i], { map: pyr[i - 1].texture, px: [1 / pyr[i - 1].width, 1 / pyr[i - 1].height] });
    const blend = dt > 0 && seen ? 1 - Math.exp(-dt * LOOK.eye.speed) : 1; flip ^= 1; seen = true;
    draw(eye, E[flip], { map: pyr[pyr.length - 1].texture, was: E[flip ^ 1].texture, blend });
    const amount = state.sunAmount = state.warm ? .02 : state.rays && !state.inside ? sunAmount() * Math.min(1, state.glow) : 0;
    if (amount > .01) draw(radial, rayT, { map: pyr[0].texture, depthMap, aspect: w / h, sunAt: [at.x * .5 + .5, at.y * .5 + .5] });
    if (state.bloom) for (let i = pyr.length - 1; i > 0; i--) draw(up, pyr[i - 1], { map: pyr[i].texture, px: [1 / pyr[i].width, 1 / pyr[i].height] });
    camera.getWorldDirection(fw); const flatLen = Math.hypot(fw.x, fw.z) || 1e-3;
    const grow = size.x > w + 1; if (grow) { ldr ||= new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); if (ldr.width !== w || ldr.height !== h) ldr.setSize(w, h); }
    draw(final, grow ? ldr : null, { grade: state.grade || 0, dof: state.inside ? 0 : state.dof, heat: state.inside ? 0 : state.heat, horizon: .5 - fw.y / flatLen / (2 * t), lampMap: litT?.texture || null, lampK: litT ? api.lampK : 0, map: picture, shade: S1.texture, glow: pyr[0].texture, rays: rayT.texture, expo: E[flip].texture, depthMap, px: [1 / w, 1 / h], hpx: [1 / S1.width, 1 / S1.height],
      aoOn: state.ao ? 1 : 0, glowK: state.bloom ? LOOK.bloom : 0, raysK: LOOK.rays.gain * amount * 10, time: clock, aspect: w / h, gain: renderer.toneMappingExposure * api.gain });
    if (grow) draw(crisp, null, { map: ldr.texture, px: [1 / w, 1 / h] });
    renderer.autoClear = clear; renderer.shadowMap.autoUpdate = shadows; info.autoReset = auto;
    info.render.calls = calls; info.render.triangles = tris;      // the statistics stay about the city
  }
  const api = { cloudK: 0, cloudT: 0, /** pixels of the drawn world per page pixel; 0: the same as the screen */ scale: 0, render, resize: fit, state, shift(dx) { wasVP.multiply(new THREE.Matrix4().makeTranslation(-dx, 0, 0)); }, get target() { return main; }, lamps, heads, headDirs, lampK: 0, gain: 1, sunOn: 1 };
  return api;
}
