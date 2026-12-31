// WATERGLOW - the sea lights up round anyone with power: a pool of light on the surface that follows them, brighter the closer they are and the more power they use, and seen from below when they dive.
// One quad for each glow, no textures, and no extra lamp in the scene: the suit's own lamp is moved over the water as well, so waves near it catch real light.
import * as THREE from 'three';
const T = { high: 11, deep: 9, rise: 7, fall: 3.2, size: 5.5, grow: 4.5, day: 1.25, night: .46 };      // height above the water where it starts and depth where it is lost (m), how fast it comes and goes (1/s), radius (m), and how much stronger it must be by day to be seen
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let shared = null; const material = () => (shared ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: { t: { value: 0 }, k: { value: 0 }, d: { value: new THREE.Vector2() }, c: { value: new THREE.Color() } },
  vertexShader: 'varying vec2 p,w;void main(){p=position.xz;vec4 q=modelMatrix*vec4(position,1.);w=q.xz;gl_Position=projectionMatrix*viewMatrix*q;}',
  fragmentShader: `varying vec2 p,w;uniform float t,k;uniform vec2 d;uniform vec3 c;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),r=fract(p);r=r*r*(3.-2.*r);return mix(mix(h(i),h(i+vec2(1,0)),r.x),mix(h(i+vec2(0,1)),h(i+1.),r.x),r.y);}
  void main(){float r=length(p);if(r>1.)discard;float s=1.-r,body=s*s*(.5+.5*s),a=n(w*.8+t*.35),b=n(w*1.7-t*.5+a*1.6),web=pow(1.-abs(b*2.-1.),2.6),core=pow(s,7.);vec3 q=c*(body*(.30+.34*a)+web*body*.18)+(c*.85+vec3(.10)*max(c.r,max(c.g,c.b)))*core*.5;gl_FragColor=vec4(q*k,1.);}` }));

export function createWaterGlow({ scene, city }) {
  const g = new THREE.RingGeometry(0, 1, 18, 4).rotateX(-Math.PI / 2), at = g.attributes.position, m = new THREE.Mesh(g, material().clone()); at.setUsage(THREE.DynamicDrawUsage); m.visible = false; m.renderOrder = 4; m.frustumCulled = false; m.name = 'water-glow'; scene.add(m); const U = m.material.uniforms, out = { k: 0, x: 0, y: 0, z: 0 }; let k = 0, clock = 0;
  return {
    mesh: m, get k() { return k; },
    /** every frame. power 0..1.5; hue [r, g, b]; night 0..1. Returns how bright it is and where, for the lamp */
    update(dt, x, y, z, power, hue, night = 0) {
      clock += dt; let to = 0, sea = 0; if (power > .01 && city.isWater(x, z)) { sea = city.waveAt(x, z); const up = y - sea; to = power * (up > 0 ? smooth(T.high, .3, up) : smooth(T.deep, 0, -up)); m.position.set(x, sea + .06, z); }
      k += (to - k) * (1 - Math.exp(-dt * (to > k ? T.rise : T.fall))); if (k < .004) { k = 0; m.visible = false; out.k = 0; return out; }
      const top = Math.max(hue[0], hue[1], hue[2], .001); U.t.value = clock; U.k.value = k * (T.day + (T.night - T.day) * night); U.c.value.setRGB(hue[0] / top, hue[1] / top, hue[2] / top); const s = T.size + T.grow * k; m.scale.set(s, 1, s); for (let i = 0; i < at.count; i++) at.setY(i, city.waveAt(m.position.x + at.getX(i) * s, m.position.z + at.getZ(i) * s) - m.position.y + .07); at.needsUpdate = true; m.visible = true;      // it lies on the waves
      out.k = k; out.x = m.position.x; out.y = m.position.y; out.z = m.position.z; return out;
    },
    dispose() { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); },
  };
}
