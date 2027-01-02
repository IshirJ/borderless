// WATER - the sea. It is drawn after everything solid, from a copy of the picture so far, so it can bend and tint what lies below it,
// mirror what stands above it, and foam exactly where it touches sand, piles and hulls.
import * as THREE from 'three';
import { airGLSL } from './look.js';

/** One tiling texture. rg(b): the normal of small wind ripples, from many crossing waves. a: a web of foam. */
function rippleTexture(random, N = 512) {
  const H = new Float32Array(N * N), T = Math.PI * 2, sx = new Float32Array(N), cx = new Float32Array(N), gx = new Float32Array(N * N), gy = new Float32Array(N * N);
  for (let w = 0; w < 90; w++) {
    const f = 2 + 44 * Math.pow(random(), 1.7), a = (random() - 0.5) * 2.5 + (random() < 0.16 ? Math.PI / 2 : 0), kx = Math.round(Math.sin(a) * f), ky = Math.round(Math.cos(a) * f), l = Math.hypot(kx, ky); if (!l) continue;
    const p = random() * T, s = 1 / Math.pow(l, 0.28);      // steepness falls slowly with size: that is what makes water look crisp
    for (let x = 0; x < N; x++) { sx[x] = Math.sin(kx * x / N * T + p); cx[x] = Math.cos(kx * x / N * T + p); }
    for (let y = 0, i = 0; y < N; y++) { const sy = Math.sin(ky * y / N * T), cy = Math.cos(ky * y / N * T); for (let x = 0; x < N; x++, i++) { const c = (cx[x] * cy - sx[x] * sy) * s; gx[i] += c * kx / l; gy[i] += c * ky / l; } }
  }
  // foam: borders between scattered bubbles of several sizes
  const web = (cells, out, gain) => {
    const P = Array.from({ length: cells * cells }, () => [random(), random()]);
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const u = x / N * cells + 0.35 * Math.sin(y / N * T * 3), v = y / N * cells + 0.35 * Math.sin(x / N * T * 2), ix = Math.floor(u), iy = Math.floor(v); let a = 9, b = 9;
      for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const q = P[((iy + j + cells) % cells) * cells + ((ix + k + cells) % cells)], d = Math.hypot(ix + k + q[0] - u, iy + j + q[1] - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      out[i] += gain * Math.max(0, 1 - (b - a) * 2.6);
    }
  };
  web(9, H, 0.55); web(23, H, 0.45);
  let v = 0; for (let i = 0; i < gx.length; i++) v += gx[i] * gx[i] + gy[i] * gy[i]; const k = 0.34 / Math.sqrt(v / gx.length);
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < gx.length; i++) { const x = -gx[i] * k, y = -gy[i] * k, l = 1 / Math.hypot(x, y, 1); d[i * 4] = (x * l * .5 + .5) * 255; d[i * 4 + 1] = (y * l * .5 + .5) * 255; d[i * 4 + 2] = (l * .5 + .5) * 255; d[i * 4 + 3] = Math.min(1, H[i]) * 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export function createWater({ waves, mobile = false, random = Math.random, time }) {
  const f = (v) => v.toFixed(5), tex = rippleTexture(random, mobile ? 256 : 512);
  const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: time, tRip: { value: tex }, tSky: { value: null }, tSky2: { value: null }, uTurn2: { value: 0 }, uDay: { value: 0 }, uAir: { value: new THREE.Color(1, 1, 1) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 1 }, uCloud: { value: 0 }, uNight: { value: 0 }, uTurn: { value: 0 }, tScene: { value: null }, tDepth: { value: null }, uOn: { value: 0 }, uNF: { value: new THREE.Vector2(.1, 1000) }, uProj: { value: new THREE.Matrix4() } };
  const material = new THREE.ShaderMaterial({ uniforms, fog: true, transparent: true, defines: { STEPS: mobile ? 9 : 13, GROW: mobile ? '1.95' : '1.62' } });
  material.name = 'water'; material.normalMap = null;
  const SHORE = 'float shoreD(vec2 p){ return p.y-215.-3.2*sin(p.x*.021)-1.8*sin(p.x*.053+1.3); }';
  material.vertexShader = `varying vec3 vW; varying vec2 vG; varying float vAmp, vCrest; uniform float uTime; ${SHORE}
    #include <fog_pars_vertex>
    void main(){ vec4 wp=modelMatrix*vec4(position,1.); wp.z=max(wp.z,200.); vG=wp.xz; float sd=shoreD(wp.xz);
      float amp=(.12+.88*smoothstep(0.,38.,sd))*(1.-smoothstep(110.,300.,distance(wp.xz,cameraPosition.xz))); vec3 o=vec3(0.); float ph;
      ${waves.map((w) => `ph=${f(w.k)}*dot(vec2(${f(w.x)},${f(w.z)}),wp.xz)-${f(w.w)}*uTime; o.xz+=vec2(${f(w.x)},${f(w.z)})*(${f(w.Q * w.A)}*cos(ph)); o.y+=${f(w.A)}*sin(ph);`).join('\n')}
      wp.xyz+=o*amp; vAmp=amp; vCrest=o.y*amp;
      wp.y+=(.055*sin(uTime*.55+wp.x*.03)+.03*sin(uTime*.31+wp.x*.071))*smoothstep(26.,0.,sd);      // each wash runs a little way up the sand
      vW=wp.xyz; vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
    }`;
  /** call once, before the first frame: what the sea mirrors when nothing is in the way */
  function setSky(map, turn, day, turn2, sun = [30, 20.5, 11.5]) {
    uniforms.tSky.value = map; uniforms.uTurn.value = turn; uniforms.tSky2.value = day; uniforms.uTurn2.value = turn2;
    material.fragmentShader = `varying vec3 vW; varying vec2 vG; varying float vAmp, vCrest;
    uniform float uTime, uTurn, uTurn2, uDay, uOn; uniform vec2 uNF; uniform mat4 uProj; uniform sampler2D tRip, tSky, tSky2, tScene, tDepth;
    #include <common>
    ${SHORE}
    #ifdef USE_FOG
    #include <fog_pars_fragment>
    #else
    ${airGLSL()}
    #endif
    uniform vec3 uAir, uSunC; uniform float uGlow, uCloud, uNight;
    #define L ltSun
    vec3 skyAt(vec3 n){ float a=(atan(n.z,n.x))/6.2831853+.5, row=1.-clamp((.5-asin(clamp(n.y,-1.,1.))/3.14159265)*2048./1088.,0.,.94); vec3 c=mix(textureLod(tSky,vec2(a-uTurn/6.2831853,row),0.).rgb,textureLod(tSky2,vec2(a-uTurn2/6.2831853,row),0.).rgb,uDay); c=c/(1.05-c*.86); c=mix(c,vec3(dot(c,vec3(.3,.5,.2))*.55+.22),uCloud)*mix(uAir,vec3(1.),step(.999,uAir.r)*step(.999,uAir.g)); return mix(airColor(n),c,smoothstep(-.005,.11,n.y)); }
    float lin(vec2 u){ float d=textureLod(tDepth,u,0.).r; return d>.99999?9000.:uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
    vec2 rip(vec2 p){ return texture2D(tRip,p).xy*2.-1.; }
    void main(){
      vec3 toP=vW-cameraPosition; float dist=length(toP); vec3 V=-toP/dist; float sd=shoreD(vG), far=smoothstep(40.,700.,dist);
      // slopes: the big waves exactly, then ripples at three sizes; calm and windy patches drift across
      vec2 s=vec2(0.); float ph;
      ${waves.map((w) => `ph=${f(w.k)}*dot(vec2(${f(w.x)},${f(w.z)}),vG)-${f(w.w)}*uTime; s+=vec2(${f(w.x)},${f(w.z)})*(${f(w.A * w.k)}*cos(ph));`).join('\n')}
      s*=max(vAmp,.35);
      vec2 g=vW.xz, gust=rip(g*.0031+uTime*.0011); float wind=clamp(.72+gust.x*1.6,.30,1.25);
      vec2 r1=rip(g*.115+vec2(uTime*.031,uTime*.047)), r2=rip(vec2(g.y,-g.x)*.083+vec2(-uTime*.034,uTime*.021)), r3=rip(g*mat2(.8,.6,-.6,.8)*.027+vec2(uTime*.013,-uTime*.017));
      vec2 fine=(r1+r2)*.30*wind*(1.-.55*far)+r3*.26*wind+rip(g*mat2(.6,-.8,.8,.6)*.47+vec2(uTime*.06,uTime*.05))*.26*wind*smoothstep(45.,4.,dist); s+=vec2(-fine.x,-fine.y)*mix(.55,1.,smoothstep(0.,30.,sd));
      float w1=texture2D(tRip,g*.23+vec2(uTime*.012,-uTime*.009)).a, w2=texture2D(tRip,g.yx*.071-uTime*.006).a, lace=smoothstep(.20,.62,w1*.62+w2*.55), body=texture2D(tRip,g*.011).a;
      // breakers rolling in: a dark face, a white lip, foam left behind
      float brk=0.;
      for(int i=0;i<3;i++){ float fi=float(i), c=fract(uTime*.042+fi/3.), pos=mix(44.,1.5,c), b=sd-pos+gust.y*9.+2.6*sin(g.x*.045+fi*2.1), live=smoothstep(.06,.5,c)*smoothstep(1.,.86,c)*smoothstep(.30,.62,.5+.5*sin(g.x*.034+fi*2.4+floor(uTime*.042+fi/3.)*1.7)+gust.x*.6);
        s.y+=live*.42*exp(-pow((b+.9)/.8,2.)); brk=max(brk,live*(smoothstep(.9,.1,abs(b-.2))*(.55+.45*lace)+smoothstep(-.1,.4,b)*smoothstep(8.,.4,b)*lace*.75)); }
      vec3 N=normalize(vec3(-s.x,1.,-s.y)); float nv=max(dot(N,V),0.);
      // what lies under the surface
      vec3 deep=vec3(.006,.060,.082), below, sky; float path=60., drop=20., contact=0., edge=1.; vec2 uv=gl_FragCoord.xy/vec2(textureSize(tDepth,0)); float vz=-(viewMatrix*vec4(vW,1.)).z;
      if(uOn>.5){
        float z0=lin(uv); vec2 off=(viewMatrix*vec4(N.x,0.,N.z,0.)).xy*clamp((z0-vz)*.5,0.,1.)*.9/(1.+vz*.16); vec2 ru=clamp(uv+off,.001,.999); float z=lin(ru); if(z<vz){ ru=uv; z=z0; }
        path=max(z-vz,0.)*dist/vz; vec3 bed=vW-V*path; drop=max(vW.y-bed.y,0.); below=textureLod(tScene,ru,0.).rgb;
        float slip=.06+vz*.006; if(z>8000.||z<vz-slip){ path=80.; drop=30.; below=deep; }
        float p0=(z0-vz)*dist/vz; if(z0<vz-slip) p0=80.;      // the edge of something nearer shares this pixel
        edge=smoothstep(0.,.10,p0); contact=smoothstep(.95,.0,p0)*step(.0,p0);
        float ca=min(texture2D(tRip,bed.xz*.16+uTime*.021).a,texture2D(tRip,bed.zx*.19-uTime*.017).a); below*=.74+1.6*smoothstep(.12,.75,ca)*exp(-drop*.55)*smoothstep(.02,.35,drop)*(1.-far);
      } else { below=mix(vec3(.30,.25,.17),deep,smoothstep(0.,40.,sd)); path=max(sd,0.)*.5; drop=path*.2; edge=smoothstep(-1.,10.,sd); }
      vec3 T=exp(-vec3(.50,.115,.095)*path); float up=smoothstep(.04,.26,vCrest)*pow(max(dot(-V,L),0.),3.);
      float lum=clamp(dot(uAir,vec3(.35,.4,.25)),.03,1.1); vec3 milk=lum*mix(vec3(.030,.150,.140),deep,smoothstep(.4,6.,drop)); vec3 c=below*T+milk*(1.-T)+vec3(.02,.16,.12)*up*lum;
      // what it mirrors: sky, or whatever on screen the reflected line of sight runs into
      vec3 Nr=normalize(vec3(-s.x*mix(.7,.22,smoothstep(8.,160.,dist)),1.,-s.y*mix(.7,.22,smoothstep(8.,160.,dist)))), R=reflect(-V,Nr); R.y=sqrt(R.y*R.y+.0035+.006*far); R=normalize(R); sky=skyAt(R); { float q=mix(.26,.12,smoothstep(6.,90.,dist)); R=reflect(-V,normalize(vec3(-s.x*q,1.,-s.y*q))); R.y=sqrt(R.y*R.y+.0035); R=normalize(R); }      // what stands nearby is mirrored by the larger waves only: fine ripples would tear it into specks
       float open=1.;
      if(uOn>.5){
        vec3 P=(viewMatrix*vec4(vW,1.)).xyz, D=(viewMatrix*vec4(R,0.)).xyz; float t=.35, was=0.;
        for(int i=0;i<STEPS;i++){
          vec3 q=P+D*t; if(q.z>-.1) break; vec4 h=uProj*vec4(q,1.); vec2 u=h.xy/h.w*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) break;
          float gap=-q.z-lin(u);
          if(gap>0.&&gap<(t-was)*1.3+.5){
            float a=was,b=t; for(int k=0;k<5;k++){ float m=.5*(a+b); q=P+D*m; h=uProj*vec4(q,1.); u=h.xy/h.w*.5+.5; if(-q.z>lin(u)) b=m; else a=m; }
            q=P+D*b; h=uProj*vec4(q,1.); u=h.xy/h.w*.5+.5; vec2 e=min(u,1.-u); float k=smoothstep(0.,.08,min(e.x,e.y)); k*=smoothstep(1.,.35,(-q.z-lin(u))/(1.1+b*.10)); sky=mix(sky,textureLod(tScene,u,0.).rgb,k); open=1.-k; break; }
          was=t; t=t*GROW+.12; }
      }
      float fr=.02+.98*pow(1.-clamp(nv+.10*far,0.,1.),5.); fr=min(fr,.92-.22*far);
      // the sun: a bright broken path, wider and softer far away where ripples are smaller than a pixel
      vec3 Hv=normalize(L+V); float a=mix(.085,.20,smoothstep(10.,500.,dist)), a2=a*a, nh=max(dot(N,Hv),0.), dd=nh*nh*(a2-1.)+1., spec=a2/(3.14159*dd*dd)*(.02+.98*pow(1.-max(dot(V,Hv),0.),5.))/(4.*max(max(dot(N,L),.12)*max(nv,.12),.05))*max(dot(N,L),0.);
      vec3 col=c*(1.-fr)+sky*fr+vec3(${sun.map(f).join(',')})*uSunC*min(spec,3.)*.30*open*smoothstep(0.,.4,edge);
      // foam: where it touches something, at the wash line, on breakers, a few crests offshore
      float foam=max(contact*(.25+.75*lace), brk);
      foam=max(foam, max(smoothstep(.055,.012,drop)*(.55+.45*lace),smoothstep(.34,.05,drop)*lace*.85)*smoothstep(30.,8.,sd)*smoothstep(.0,.012,drop+.004)*step(-430.,g.x));
      foam=max(foam, smoothstep(.10,.24,vCrest)*smoothstep(.45,.8,body+gust.x*.5)*lace*.8*(1.-far)); foam=clamp(foam,0.,1.)*(1.-.6*far);
      col=mix(col,vec3(1.12,1.08,1.02)*(.72+.6*max(dot(N,L),0.))*lum,foam*.92);
      float alpha=1.; if(uOn>.5) col=mix(textureLod(tScene,uv,0.).rgb*mix(1.,.72,edge),col,max(edge,foam*.8)); else alpha=max(edge*.97,foam);
      gl_FragColor=vec4(col,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`; material.needsUpdate = true;
  }
  function setLight(air, glow, sun, k, cloud, night) { uniforms.uAir.value.copy(air); uniforms.uGlow.value = glow; uniforms.uSunC.value.copy(sun).multiplyScalar(k); uniforms.uSunC.value.r /= 1; uniforms.uSunC.value.g /= .67; uniforms.uSunC.value.b /= .41; uniforms.uCloud.value = cloud; uniforms.uNight.value = night; }
  // Just before the sea is drawn, the antialiased picture so far is copied to the plain textures behind it, and the sea reads those.
  // In the cities the sea mostly lies hidden behind houses. The copy is dear (a phone has to send the whole picture out and fetch it back), so the graphics chip is asked each time
  // whether a single point of this water was seen; after a few times none it goes without the copy, and gets it back as soon as a point shows.
  function attach(mesh) {
    let ask = null, asked = false, asking = false, none = 0;
    mesh.onAfterRender = (renderer) => { if (asking) { asking = false; asked = true; const gl = renderer.getContext(); gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); } };
    mesh.onBeforeRender = (renderer, scene, camera) => {
      const rt = renderer.getRenderTarget(), gl = renderer.getContext(), P = rt && rt.depthTexture && rt.samples && renderer.properties.get(rt), far = camera.position.y < 30 && camera.position.z < 60;
      if (P && rt.samples) { if (asked && gl.getQueryParameter(ask, gl.QUERY_RESULT_AVAILABLE)) { asked = false; none = gl.getQueryParameter(ask, gl.QUERY_RESULT) ? 0 : none + 1; } if (!asked && !asking && !far) { ask ||= gl.createQuery(); asking = true; } }
      const begin = () => { if (asking) gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, ask); };
      if (!P?.__webglMultisampledFramebuffer || far || none > 3) { uniforms.uOn.value = 0; uniforms.tScene.value = uniforms.tDepth.value = null; begin(); return; }
      const { state } = renderer, w = rt.width, h = rt.height;
      state.bindFramebuffer(gl.READ_FRAMEBUFFER, P.__webglMultisampledFramebuffer); state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.__webglFramebuffer);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); state.bindFramebuffer(gl.FRAMEBUFFER, P.__webglMultisampledFramebuffer);
      uniforms.uOn.value = 1; uniforms.tScene.value = rt.texture; uniforms.tDepth.value = rt.depthTexture; uniforms.uNF.value.set(camera.near, camera.far); uniforms.uProj.value.copy(camera.projectionMatrix); begin();
    };
  }
  return { material, texture: tex, setSky, setTurn(t, t2, day) { uniforms.uTurn.value = t; uniforms.uTurn2.value = t2; uniforms.uDay.value = day; }, setLight, attach };
}
