// GROUND - what every street, pavement, park and yard of the ten cities is made of. One shader, one table. A city is a row in LOOK, nothing else.
// The ground map gives four distances at every spot, in metres, below zero inside: r street, g green, b sand, a land (over zero). metro.js and the full-size map both hand their own map in.
// Kerbs stand up without any geometry: the picture is drawn as if the pavement lay 14 cm above the street, so its stone face shows, hides the gutter behind it and catches the light.
// Everything fine is done only near you; far away one reading of the noise picture and one of the scan are left.
// The noise picture is made here. The scans are the CC0 ones in assets/tex/CREDITS.md.
import * as THREE from 'three';

/* slab: metres along and across, how far each row is shifted, width of the joint · lay: 0 flags, 1 random lengths, 2 herringbone blocks · tone, tone2: two stone colours, mix: share of the second
   kerb: colour and height · road: asphalt colour, crack: how cracked, patch: how often mended · pan: a pale concrete gutter, 0 to 1 · yard: ground off the street · dust: colour and how much
   wet: how much stands damp on a dry day · broken: slabs missing or tilted · gum · grass: colour, dry: how yellow · turn: which way most streets run, degrees (tools/build-ground.mjs prints it) */
const BASE = { slab: [1.52, 1.52, 0, .012], lay: 0, tone: [.36, .345, .315], tone2: [.31, .30, .28], mix: .25, kerb: [.42, .41, .385], high: .14, road: [.118, .116, .113], crack: .6, patch: .5, pan: 0, yard: [.27, .262, .245], dust: [.36, .30, .22], dusty: .12, wet: .3, broken: .03, gum: .5, grass: [.075, .118, .030], dry: .25, turn: 0 };
export const LOOK = {
  nyc: { crack: .85, patch: .8, gum: .9, wet: .36, broken: .06, kerb: [.40, .395, .385], turn: 31 },
  midtown: { crack: .8, patch: .8, gum: 1, wet: .36, broken: .05, kerb: [.38, .38, .38], turn: 28 },
  miami: { slab: [1.5, 1.5, 0, .010], tone: [.45, .43, .385], tone2: [.42, .385, .34], kerb: [.50, .485, .44], road: [.145, .142, .136], crack: .4, patch: .3, pan: .8, yard: [.34, .33, .30], dust: [.46, .42, .34], dusty: .1, wet: .36, gum: .25, grass: [.085, .145, .032], dry: .15, turn: 88 },
  beach: { slab: [1.5, 1.5, 0, .010], tone: [.50, .40, .36], tone2: [.47, .44, .39], mix: .5, kerb: [.52, .50, .455], road: [.15, .146, .138], crack: .35, patch: .3, pan: .8, yard: [.37, .355, .32], dust: [.52, .46, .36], dusty: .2, wet: .3, gum: .25, grass: [.085, .145, .032], dry: .15, turn: 88 },
  la: { slab: [1.22, 1.22, 0, .012], tone: [.41, .39, .35], tone2: [.37, .345, .31], kerb: [.46, .44, .40], road: [.150, .146, .138], crack: 1, patch: .7, pan: 1, yard: [.30, .285, .255], dust: [.40, .34, .25], dusty: .22, wet: .1, gum: .6, dry: .6, grass: [.10, .122, .036], turn: 38 },
  london: { slab: [.9, .62, .5, .009], lay: 1, tone: [.37, .335, .27], tone2: [.30, .285, .25], mix: .4, kerb: [.36, .355, .35], high: .12, road: [.112, .111, .110], crack: .4, patch: .9, yard: [.25, .24, .22], dusty: .05, wet: .46, gum: .8, broken: .04, grass: [.062, .118, .028], dry: .08, turn: 2 },
  dubai: { slab: [.2, .1, 0, .005], lay: 2, tone: [.50, .44, .355], tone2: [.42, .30, .235], mix: .32, kerb: [.55, .53, .48], high: .16, road: [.128, .124, .117], crack: .08, patch: .1, yard: [.44, .385, .30], dust: [.58, .46, .31], dusty: .35, wet: .03, gum: .05, broken: 0, grass: [.075, .135, .030], dry: .12, turn: 31 },
  singapore: { slab: [.6, .3, .5, .006], tone: [.40, .385, .36], tone2: [.36, .30, .265], mix: .3, kerb: [.46, .455, .44], road: [.122, .121, .119], crack: .1, patch: .25, yard: [.33, .325, .31], dusty: .02, wet: .44, gum: 0, broken: 0, grass: [.066, .135, .028], dry: .03, turn: 31 },
  hongkong: { slab: [.2, .1, .5, .006], tone: [.35, .335, .31], tone2: [.34, .235, .20], mix: .35, kerb: [.40, .40, .39], high: .15, road: [.115, .114, .113], crack: .3, patch: .9, yard: [.28, .275, .26], dusty: .04, wet: .44, gum: .4, broken: .03, grass: [.062, .125, .028], dry: .06, turn: 85 },
  bangalore: { slab: [.9, .6, .5, .022], tone: [.34, .32, .285], tone2: [.29, .265, .235], mix: .45, kerb: [.37, .355, .32], high: .19, road: [.138, .130, .120], crack: .95, patch: 1, yard: [.33, .245, .165], dust: [.42, .275, .165], dusty: .85, wet: .2, gum: .3, broken: .3, grass: [.082, .112, .034], dry: .55, turn: 18 },
};
const row = (id) => ({ ...BASE, ...(LOOK[id] || {}) });
/** the uniforms of one city's ground */
export function groundOf(id) {
  const L = row(id), a = L.turn * Math.PI / 180, v = (...n) => new THREE.Vector4(...n);
  return { uNz: { value: noise() }, uK: { value: [v(...L.slab), v(...L.tone, L.mix), v(...L.tone2, L.lay), v(...L.kerb, L.high), v(...L.road, L.crack), v(...L.yard, L.patch), v(...L.dust, L.dusty), v(Math.cos(a), Math.sin(a), L.wet, L.broken), v(...L.grass, L.dry), v(L.pan, L.gum, 0, 0)] } };
}

/* ------------------------------------------------------------- the noise picture: r broad, g middle, b fine, a cracks (0 on the crack). Drawn a few rows at a time, so nothing waits for it */
let tex = null;
function noise() {
  if (tex) return tex; const N = 512, D = new Uint8Array(N * N * 4).fill(128), rnd = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2147483647); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  tex = new THREE.DataTexture(D, N, N); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  const grid = (n, s) => { const g = new Float32Array(n * n); for (let i = 0; i < n * n; i++) g[i] = rnd(i % n, i / n | 0, s); return g; }, OCT = [[[4, .5], [8, .28], [16, .15], [32, .07]], [[16, .5], [32, .28], [64, .15], [128, .07]], [[64, .45], [128, .35], [256, .2]]].map((l, c) => l.map(([n, k]) => [n, k, grid(n, n + c * 999)]));
  const vn = (g, n, u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i0 = i & n - 1, i1 = i + 1 & n - 1, j0 = (j & n - 1) * n, j1 = (j + 1 & n - 1) * n; return (g[j0 + i0] * (1 - a) + g[j0 + i1] * a) * (1 - b) + (g[j1 + i0] * (1 - a) + g[j1 + i1] * a) * b; };
  const C = 12, px = grid(C, 5), py = grid(C, 6); let j = 0;
  const some = () => { const t = performance.now(); for (; j < N; j++) { if (performance.now() - t > 3) { setTimeout(some, 12); return; } const v = j / N; for (let i = 0; i < N; i++) { const u = i / N, o = (j * N + i) * 4; for (let c = 0; c < 3; c++) { let s = 0; for (const [n, k, g] of OCT[c]) s += vn(g, n, u, v) * k; D[o + c] = Math.max(0, Math.min(255, (s - .5) * 1.5 * 255 + 128)); }
    // a crack runs where two cells meet; the cells are bent by the noise, so it wanders
    const x = (u + (D[o + 1] - 128) * .00022) * C, y = (v + (D[o] - 128) * .00022) * C, ci = Math.floor(x), cj = Math.floor(y); let d1 = 9, d2 = 9; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const q = (cj + b + C) % C * C + (ci + a + C) % C, d = Math.hypot(ci + a + px[q] - x, cj + b + py[q] - y); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } D[o + 3] = Math.min(255, (d2 - d1) * 900); } } tex.needsUpdate = true; };
  if (typeof window !== 'undefined') setTimeout(some, 0); return tex;
}

/** what the shader needs before main() */
export const LAND_PARS = `uniform sampler2D uNz; uniform vec4 uK[10];
  // the map read smoothly (cubic, four taps), with the direction in which the street gets further away
  vec4 mapAt(vec2 uv, out vec2 grd){ vec2 sz=vec2(textureSize(uG,0)), t=uv*sz-.5, i=floor(t), f=t-i, f2=f*f, f3=f2*f, w0=(1.-3.*f+3.*f2-f3)/6., w1=(4.-6.*f2+3.*f3)/6., w3=f3/6., w2=1.-w0-w1-w3, a=w0+w1, b=w2+w3, p0=(i-.5+w1/a)/sz, p1=(i+1.5+w3/b)/sz;
    vec4 s00=texture2D(uG,p0), s10=texture2D(uG,vec2(p1.x,p0.y)), s01=texture2D(uG,vec2(p0.x,p1.y)), s11=texture2D(uG,p1); vec2 gap=(p1-p0)*sz; grd=vec2(mix(s10.r-s00.r,s11.r-s01.r,b.y)/gap.x,mix(s01.r-s00.r,s11.r-s10.r,b.x)/gap.y)*42.5; return mix(mix(s00,s10,b.x),mix(s01,s11,b.x),b.y); }
  float edgeOf(vec2 f, vec2 s){ vec2 e=min(f,1.-f)*s; return min(e.x,e.y); }`;

/** the ground itself, in place of three's normal_fragment_maps */
export const LAND = `
  { vec2 p=vWp.xz-uOff; vec2 fp=fwidth(p), fu=fwidth(vUvG)*vec2(textureSize(uG,0)); float px=max(length(fp),.001), far=distance(vWp,cameraPosition), nearK=1.-smoothstep(.03,.15,px), mapK=1.-smoothstep(45.,65.,far), ro=.92, face=0., ao=1.; vec2 gd=vec2(0.,1.); vec4 g=texture2D(uG,vUvG);
    if(g.a<.5019) discard; vec2 by=abs(g.rg*42.5-21.3333); float edgeK=mapK*(1.-smoothstep(2.2,3.2,min(by.x,by.y))); if(edgeK>0.){ vec2 gr; vec4 s=mapAt(vUvG,gr); g.rgb=mix(g.rgb,s.rgb,edgeK); gd=gr*(fu.x+fu.y)/max(fp.x+fp.y,1e-4); } g=(g*255.-128.)/6.;
    vec2 tu=uK[7].xy, q=mat2(.8,.6,-.6,.8)*p; vec4 n1=texture2D(uNz,p*.0173), n2=texture2D(uNz,q*.083); float big=n1.r, mid=n2.r, rd=g.r; vec3 c, nt=vec3(0.,0.,1.);
    // the kerb stands up: look along the line of sight at the height of the pavement
    float H=uK[3].w*edgeK; if(H>.005&&rd>-2.&&g.b>0.){ vec3 V=cameraPosition-vWp; vec2 lean=V.xz/max(V.y,.05)*H; lean*=min(1.,1.6/max(length(lean),.001)); float top=rd+dot(gd,lean); if(top>0.){ p+=lean; q=mat2(.8,.6,-.6,.8)*p; rd=top; } else if(rd>0.) { face=1.; } }
    vec2 pt=vec2(p.x*tu.x+p.y*tu.y,p.y*tu.x-p.x*tu.y);
    if(rd<0.&&face<.5){ // ---- asphalt
      float wheel=smoothstep(.85,.25,abs(fract((-rd-.2)/3.3)-.5)*2.), worn=mix(.84,1.20,n1.g)*mix(.80,1.22,big); c=uK[4].rgb*worn; c*=1.+.10*(1.-wheel); ro=.90-.10*wheel-.08*mid;
      vec3 a=scan(p/3.2,0.); c*=mix(vec3(1.),a,nearK*.8+.2);
      if(nearK>0.){ vec3 nn=texture(uN,vec3(p/3.2,0.)).xyz*2.-1.; float grit=texture2D(uNz,p*.61).b; c*=1.+(grit-.5)*.5*nearK;
        // mended places, laid square to the street and sealed with bitumen
        vec2 cell=vec2(7.3,4.1), id=floor(pt/cell), fc=pt-id*cell; float r1=h1(id+3.1), r2=h1(id+17.7); if(r1<uK[5].w*.34){ vec2 half_=vec2(.5+2.2*r2,.35+1.2*h1(id+5.3)), m=cell*.5+(vec2(r2,r1*3.)-.5)*.6; float e=max(abs(fc.x-m.x)-half_.x,abs(fc.y-m.y)-half_.y)+(n2.b-.5)*.05, k=(1.-smoothstep(-px,px,e)); c*=mix(1.,r2<.55?.70:1.18,k*nearK); float seal=(1.-smoothstep(.02,.035+px,abs(e)))*smoothstep(.35,.5,n2.g); c=mix(c,vec3(.018),seal*.8*nearK); ro=mix(ro,.5,seal); }
        // cracks, and the black lines they are mended with
        float ck=texture2D(uNz,p*.047+(n2.rb-.5)*.034).a*.25, k0=.70-.22*uK[4].w, mask=smoothstep(k0,k0+.10,big*.5+n1.g*.5), old=smoothstep(.50,.60,n1.b), thin=min(1.,.011/max(px*.5,.001)); float cr=(1.-smoothstep(.002,.008+px*.6,ck+(grit-.5)*.012))*mask*thin; c*=1.-.62*cr*(1.-old)*nearK; float tar=(1.-smoothstep(.022,.030+px*.6,ck))*mask*old*min(1.,thin*2.5); c=mix(c,vec3(.020,.020,.021),tar*.6*nearK); ro=mix(ro,.42,tar*nearK); nn.xy*=1.-tar;
        // engines drip between the wheels; tyres leave dust by the kerb
        float oil=smoothstep(.58,.80,n2.g)*(1.-wheel)*smoothstep(.35,.6,big+.1); c*=1.-.42*oil*nearK; ro=mix(ro,.52,oil*.7); nt=mix(vec3(0.,0.,1.),nn,nearK); }
      float gut=smoothstep(-.62,-.06,rd); float pan=uK[9].x*smoothstep(-.47-px,-.45,rd); c=mix(c,uK[3].rgb*.72*mix(.75,1.1,mid),pan); c=mix(c,c*.52,gut*(1.-.55*pan)*(.5+.6*n2.g)); float dst=uK[6].w*smoothstep(-2.6,-.1,rd-(n2.r-.5)*1.5)*smoothstep(.25,.7,n2.g*.6+n1.g*.5); c=mix(c,uK[6].rgb*(.75+.4*n2.b),dst*.75);
      // damp, and water standing in the low places by the kerb
      float lie=n1.g*.62+n2.r*.30+.17*smoothstep(-3.2,-.2,rd)+uK[7].z*.24, damp=smoothstep(.80,.90,lie)*step(.04,uK[7].z), pud=smoothstep(.895,.915,lie)*mapK; c*=1.-.45*damp; ro=mix(ro,.45,damp*.8); ro=mix(ro,.07,pud); c*=1.-.45*pud; ao=mix(1.,.55,pud); nt=mix(nt,vec3(0.,0.,1.),max(pud,damp*.5)); }
    else if(face>.5){ float s=abs(gd.x*tu.x+gd.y*tu.y)>.7?pt.y:pt.x, j=abs(fract(s/.9)-.5)*.9; c=uK[3].rgb*(.62+.3*n2.g)*mix(.8,1.1,h1(vec2(floor(s/.9),3.))); c*=1.-.6*(1.-smoothstep(.006,.012+px,.45-j))*nearK; c=mix(c,uK[6].rgb*.6,uK[6].w*.4); ro=.85; }
    else if(g.g<0.&&rd>.3){ // ---- lawn, with worn places and a stone edge
      float m=n2.g*.6+n2.b*.4; c=uK[8].rgb*(.72+.62*big); c=mix(c,vec3(.19,.17,.065),smoothstep(.75-.5*uK[8].w,1.15-.5*uK[8].w,big*.6+n1.g*.5+(m-.5)*.3)); c*=.86+.28*m; float bare=smoothstep(.69,.80,n1.g*.6+n2.g*.4-smoothstep(-1.6,-.1,g.g)*-.13);
      if(nearK>0.){ vec3 a=scan(p/2.2,4.); c*=mix(vec3(1.),a,nearK); c=mix(c,vec3(.17,.125,.085)*(.7+.6*n2.b),bare*.8); nt=mix(vec3(0.,0.,1.),texture(uN,vec3(p/2.2,4.)).xyz*2.-1.,nearK); } float rim=smoothstep(-.13-px,-.13,g.g); c=mix(c,uK[3].rgb*.8*(.8+.3*mid),rim); ro=.95; }
    else if(g.b<0.){ float soak=1.-smoothstep(1.,6.5,g.a+(big-.5)*4.+(mid-.5)*.8), line=smoothstep(.55,.0,abs(g.a-6.8+(big-.5)*4.))*step(.45,n2.g); c=vec3(.50,.42,.30)*scan(p/3.4,3.)*(.85+.25*big)*mix(1.,.46,soak)*(1.-.5*line*nearK); ro=mix(ro,.22,soak*soak); nt=mix(texture(uN,vec3(p/3.4,3.)).xyz*2.-1.,vec3(0.,0.,1.),soak*.85); }      // wet near the water, a line of weed where the last wave stopped
    else { // ---- pavement to 4.7 m from the kerb, then yards, squares and paths
      float walk=(1.-smoothstep(4.66,4.66+px,rd))*step(.0,rd), dirt=mix(.80,1.16,big)*mix(.88,1.10,n1.g); vec3 mean=mix(uK[1].rgb,uK[2].rgb,uK[1].w), slab=mean, lot=uK[5].rgb*mix(.84,1.14,n1.g); ro=.86;
      if(nearK>0.){ vec3 gr=scan(q/3.,1.); float lum=dot(gr,vec3(.333)), fine=texture2D(uNz,p*.47).b, crk=(1.-smoothstep(.002,.008+px*.6,texture2D(uNz,q*.053).a*.22+(fine-.5)*.012))*min(1.,.011/max(px*.5,.001));
        if(walk>0.){ vec2 sz=uK[0].xy, u=pt, id, f; float lay=uK[2].w; 
          if(lay>1.5){ float w=sz.y; vec2 k=floor(u/w), r=u-k*w; float a=mod(k.x-k.y,4.); if(a<1.){ id=k; f=r+vec2(0.,0.); sz=vec2(2.*w,w); } else if(a<2.){ id=k-vec2(1.,0.); f=r+vec2(w,0.); sz=vec2(2.*w,w); } else if(a<3.){ id=k-vec2(0.,1.)+.5; f=r+vec2(0.,w); sz=vec2(w,2.*w); } else { id=k+.5; f=r; sz=vec2(w,2.*w); } f/=sz; }
          else { float rw=floor(u.y/sz.y); float sh=lay>.5?h1(vec2(rw,9.))*7.:mod(rw,2.)*uK[0].z; if(lay>.5) sz.x*=.75+.7*h1(vec2(rw,2.)); u.x=u.x/sz.x+sh; id=vec2(floor(u.x),rw); f=vec2(u.x-id.x,u.y/sz.y-rw); }
          float one=1.-smoothstep(.25,.6,px/min(sz.x,sz.y)), t=h1(id+.5), t2=h1(id+7.3), e=edgeOf(f,sz), jw=uK[0].w, joint=(1.-smoothstep(jw*.5,jw*.5+px+.002,e))*one*min(1.,jw*1.6/max(px,.001)); slab=mix(mean,mix(uK[1].rgb,uK[2].rgb,step(t2,uK[1].w))*(.86+.28*t),one); slab*=mix(1.,lum,.55*nearK)*(1.+(fine-.5)*.35*nearK);
          vec2 tip=(vec2(t,t2)-.5)*(.03+uK[7].w*.16)*one; nt.xy+=tip; float lost=step(1.-uK[7].w*.33,h1(id+21.))*one*nearK; slab=mix(slab,uK[6].rgb*.55*(.6+.8*fine),lost*.9); float split=crk*step(.90-.6*uK[7].w,t2)*nearK; slab*=1.-.5*split; slab*=1.-.62*joint; 
          vec2 gq=q*1.15, gi=floor(gq); float gum=(1.-smoothstep(.028,.040,length(fract(gq)-.2-.6*vec2(h1(gi),h1(gi+7.)))/1.15))*step(1.-.75*uK[9].y,h1(gi+3.)); slab*=1.-.42*gum*nearK; }
        if(walk<1.){ vec2 ls=vec2(3.,3.), f=fract(pt/ls); float e=edgeOf(f,ls); lot*=mix(1.,lum,.7*nearK)*(1.+(fine-.5)*.4*nearK)*(.93+.14*h1(floor(pt/ls))); lot*=1.-.5*(1.-smoothstep(.006,.012+px,e))*nearK*(1.-uK[6].w); lot*=1.-.45*crk*uK[4].w*nearK*smoothstep(.50,.62,big); }
        nt.xy+=(texture(uN,vec3(q/3.,1.)).xy*2.-1.)*.55*nearK; }
      c=mix(lot,slab,walk)*dirt; c*=1.-.28*smoothstep(.55,.85,n2.g*.6+n1.g*.4); float dst=uK[6].w*smoothstep(.30,.78,n1.g*.55+n2.g*.5); c=mix(c,uK[6].rgb*(.75+.45*n2.b),dst*.7);
      float damp=smoothstep(.72,.82,n1.g*.55+n2.r*.35+uK[7].z*.16)*step(.04,uK[7].z); c*=1.-.34*damp; ro=mix(ro,.38,damp*.8); ro-=.08*n2.g;
      float ks=rd<.16+px?1.-smoothstep(.16,.16+px,rd):0.; if(ks>0.){ float s=abs(gd.x*tu.x+gd.y*tu.y)>.7?pt.y:pt.x, j=.45-abs(fract(s/.9)-.5)*.9; vec3 k=uK[3].rgb*(.82+.3*n2.g)*mix(.86,1.1,h1(vec2(floor(s/.9),3.))); k*=1.-.55*(1.-smoothstep(.004,.010+px,j))*nearK; c=mix(c,k,ks); } c*=1.-.4*(1.-smoothstep(.0,.012+px,abs(rd-.166)))*nearK; }
    vec3 nn=face>.5?normalize(vec3(-gd.x,.12,-gd.y)):normalize(vec3(nt.x*.7,1.,-nt.y*.7)); aoK=face>.5?.62:rd<0.?mix(.85,.62,smoothstep(-.35,0.,rd)*mapK)*ao:.85; diffuseColor.rgb=c; roughnessFactor=clamp(ro,.035,1.); metalnessFactor=0.; normal=normalize((viewMatrix*vec4(nn,0.)).xyz); }`;
