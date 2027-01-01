// FIREWORKS - after a win, and now and then at night. One cloud of points; the graphics chip works out where each spark is from when its shell went off.
import * as THREE from 'three';

const N = 14, EACH = 130, HUES = [[1, .42, .2], [1, .8, .35], [.35, .9, .95], [.95, .3, .55], [.6, .95, .45], [.9, .9, 1]];
export function createFireworks({ group, mobile, sound }) {
  const n = mobile ? 90 : EACH, dir = new Float32Array(N * n * 3), a = new Float32Array(N * n * 2); for (let b = 0; b < N; b++) for (let i = 0; i < n; i++) { const k = b * n + i, y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), t = i * 2.39996, v = .8 + Math.random() * .25; dir[k * 3] = Math.cos(t) * r * v; dir[k * 3 + 1] = y * v; dir[k * 3 + 2] = Math.sin(t) * r * v; a[k * 2] = b; a[k * 2 + 1] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aK', new THREE.BufferAttribute(a, 2)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const U = { uB: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, -99)) }, uC: { value: Array.from({ length: N }, () => new THREE.Vector4(1, 1, 1, 30)) }, uT: { value: 0 }, uPx: { value: 400 } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: `attribute vec2 aK; uniform vec4 uB[${N}], uC[${N}]; uniform float uT, uPx; varying vec3 vC; varying float vA;
    void main(){ int b=int(aK.x+.5); vec4 B=uB[b], K=uC[b]; float t=uT-B.w, r=aK.y; vec3 p; float size=1.; vA=0.; if(t<-1.6||t>3.6){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
      if(t<0.){ float k=1.+t/1.6; p=vec3(B.x,mix(2.,B.y,1.-(1.-k)*(1.-k))-r*r*9.*(1.-k),B.z)+position*.3; vA=(1.-r)*.5; vC=vec3(1.,.75,.4); size=.5; }
      else { float q=1.-exp(-2.2*t); p=B.xyz+position*K.w*q*(.9+.1*r); p.y-=2.6*t*t*(.6+.4*r); float f=1.-smoothstep(1.4,3.4,t+r*.9); vA=f*(t>1.3?.55+.45*sin(uT*34.+r*80.):1.); vC=mix(vec3(1.),K.rgb,smoothstep(0.,.35,t)); }
      vec4 e=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*e; gl_PointSize=clamp(size*uPx*2./max(1.,-e.z),2.,18.); }`,
    fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 q=gl_PointCoord-.5; float d=1.-smoothstep(.08,.5,length(q)); gl_FragColor=vec4(vC*2.6*vA*d,1.); }' });
  const o = new THREE.Points(g, m); o.name = 'race fireworks'; o.frustumCulled = false; o.visible = false; o.matrixAutoUpdate = false; o.renderOrder = 6; group.add(o); let time = 0, left = 0, wait = 0, next = 0, end = -9, at = { x: 0, z: 0 }; const bangs = [];
  return { mesh: o, get on() { return left > 0; }, /** seconds of show over a place */ show(x, z, s) { at = { x, z }; left = Math.max(left, s); },
    update(dt, x, y, z, height) {
      time += dt; U.uT.value = time; U.uPx.value = height; if (left > 0) { left -= dt; if ((wait -= dt) <= 0) { wait = .22 + Math.random() * .6; const B = U.uB.value[next], K = U.uC.value[next], h = HUES[Math.random() * HUES.length | 0]; next = (next + 1) % N; B.set(at.x + (Math.random() - .5) * 190, 75 + Math.random() * 70, at.z + (Math.random() - .5) * 190, time + 1.6); K.set(...h, 24 + Math.random() * 20); end = B.w + 3.6; bangs.push([B.w, Math.hypot(B.x - x, B.y - y, B.z - z)]); } }
      while (bangs.length && bangs[0][0] + bangs[0][1] / 340 < time) sound(bangs.shift()[1]); const v = time < end; if (o.visible !== v) o.visible = v; },
    dispose() { o.removeFromParent(); g.dispose(); m.dispose(); } };
}
