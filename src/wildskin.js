// WILDSKIN - draws every animal there is with three meshes: near, light and school. All bodies lie in one picture on the graphics chip (points, triangles, joints);
// each animal is a row of 26 numbers that says who it is, where, in which coat and what it does. Legs (with planted feet), spines, fins and necks are bent in the vertex shader.
import * as THREE from 'three';
import { KINDS, SMALL, build } from './wildmodels.js';

const W = 1024, ROWS = 12, half = THREE.DataUtils.toHalfFloat;
export const NO = Object.fromEntries(KINDS.map((k, i) => [k, i]));
/** how the feet follow one another, [walk, trot, gallop]: share of a stride on the ground, and when each foot lands. The same numbers stand in the shader */
export const GAIT = { duty: [.62, .42, .22], off: [[.25, 0, .42], [.75, .5, .54], [0, .5, 0], [.5, 0, .11]] };
const mix3 = (L, g) => (g < 1 ? L[0] + (L[1] - L[0]) * g : L[1] + (L[2] - L[1]) * (g - 1));
/** where a foot is along the body (metres, + is forward of its resting place) and how high: for tests, and to keep the shader honest */
export function footAt(leg, phase, step, gait) { const q = phase + mix3(GAIT.off[leg], gait), p = q - Math.floor(q), d = mix3(GAIT.duty, gait); if (p < d) return [step * (.5 - p / d), 0]; const u = (p - d) / (1 - d), s = u * u * (3 - 2 * u); return [step * (s - .5), Math.sin(Math.PI * u)]; }

const HEAD = `
  attribute vec4 iA, iB, iC, iD, iE, iF, iG; uniform highp sampler2D uW; uniform vec4 uMeta[${KINDS.length}]; uniform float uT; uniform float uShade; varying vec3 vRest; varying vec4 vCoat; varying vec4 vLook; varying vec3 vSecond; varying float vWet;
  vec4 W(int k){ return texelFetch(uW,ivec2(k&1023,k>>10),0); }
  vec2 cm(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x); } vec2 cj(vec2 a){ return vec2(a.x,-a.y); } vec2 un(float a){ return vec2(cos(a),sin(a)); }
  float m3(vec3 v, float g){ return g<1.?mix(v.x,v.y,g):mix(v.y,v.z,g-1.); }
  // everything about legs is worked out in the plane (z, y)
  void swing(inout vec3 p, inout vec3 n, vec2 at, vec2 r){ vec2 q=cm(vec2(p.z,p.y)-at,r)+at, m=cm(vec2(n.z,n.y),r); p.z=q.x; p.y=q.y; n.z=m.x; n.y=m.y; }
  void turnY(inout vec3 p, inout vec3 n, float z, float a){ float s=sin(a), c=cos(a), x=p.x, k=p.z-z; p.x=x*c+k*s; p.z=z+k*c-x*s; x=n.x; n.x=x*c+n.z*s; n.z=n.z*c-x*s; }
  struct Body { float phase, move, gait, sit, lie, tall, belly, sitA, spine, rise; vec2 piv; };
  void trunk(inout vec3 p, inout vec3 n, Body b){
    float w=b.phase*6.28318, h=b.tall, g1=min(b.gait,1.), g2=max(b.gait-1.,0.); 
    p.y+=b.move*h*(mix(.012,.034,g1)*(1.-g2)*sin(w*2.+.6)+.055*g2*sin(w+2.2));
    float rock=b.move*(.07*g2*sin(w+.6)+.010*sin(w*2.)*(1.-g2)); swing(p,n,vec2(0.,h),un(rock));
    float fl=b.move*b.spine*g2*.15*sin(w+3.6)/h; float dz=p.z-b.piv.x*.2; p.y-=fl*dz*dz; n.z+=2.*fl*dz*n.y;      // a galloping back bends and stretches
    p.x+=b.move*h*.018*(1.-g2)*sin(w+p.z/h*1.4); 
    swing(p,n,b.piv,un(b.sitA*b.sit)); p.y+=b.sit*b.rise; p.y-=b.lie*b.belly*.985; }
  void leg(inout vec3 p, inout vec3 n, float part, float s, Body b, vec4 a, vec4 c, vec4 d, float fold, float step, float lift, float biped){
    bool hind=part>2.5; vec2 J0=a.yx, J1=a.wz, J2=c.yx, J3=c.wz; vec3 off=part<1.5?vec3(.25,0.,.42):part<2.5?vec3(.75,.5,.54):part<3.5?vec3(0.,.5,0.):vec3(.5,0.,.11); if(biped>.5) off=part<3.5?vec3(0.):vec3(.5);
    float q=fract(b.phase+m3(off,b.gait)), du=biped>.5?.6:m3(vec3(.62,.42,.22),b.gait), u=clamp((q-du)/(1.-du),0.,1.), up=q<du?0.:sin(3.14159*u), st=q<du?.5-q/du:u*u*(3.-2.*u)-.5;
    vec3 h3=vec3(0.,J0.y,J0.x), nn=vec3(0.,1.,0.); trunk(h3,nn,b); vec2 H=h3.zy, F=J3+vec2(st*step,up*lift*b.tall*b.move*(hind?.8:1.)), C0=J3-J2; float cl=length(C0);
    float lean=((F.x-H.x)-(J3.x-J0.x))/b.tall, ca=lean*.85+(hind?.38:-1.15-.05*b.gait)*up*b.move, fa=-up*b.move*(1.1-.9*u)*(hind?1.1:1.3)-(q<du?smoothstep(.75,1.,q/du)*.35*b.move:0.);
    if(hind){ F=mix(F,vec2(H.x+cl*.62,J3.y),b.sit); ca=mix(ca,1.32-atan(C0.x,-C0.y),b.sit); }
    else F+=vec2(b.rise*.35,b.rise*1.5)*b.sit;      // a squirrel sits up with its hands before its chest
    vec2 K2=F-cm(C0,un(ca)); 
    if(b.lie>0.){ float r=.045*b.tall; vec2 L=hind?vec2(J0.x+.02*b.tall,r+.03*b.tall):vec2(J0.x+(fold>.5?.26:.40)*b.tall,r); float la=(hind?1.45:fold>.5?-1.50:1.40)-atan(C0.x,-C0.y); K2=mix(K2,L,b.lie); ca=mix(ca,la,b.lie); F=K2+cm(C0,un(ca)); fa=mix(fa,hind?0.:fold>.5?-2.2:0.,b.lie); }
    float l1=distance(J0,J1), l2=distance(J1,J2); vec2 D=K2-H; float dd=length(D), e=clamp(dd,abs(l1-l2)+.002,(l1+l2)*.998); K2=H+D*(e/max(dd,1e-4)); D=(K2-H)/e; float aa=(l1*l1-l2*l2+e*e)/(2.*e), hh=sqrt(max(l1*l1-aa*aa,0.)); vec2 r0=J2-J0, r1=J1-J0; float side=sign(r0.x*r1.y-r0.y*r1.x); vec2 K1=H+D*aa+vec2(-D.y,D.x)*hh*side, K3=K2+cm(C0,un(ca));
    vec2 R1=cm(cj(normalize(J1-J0)),normalize(K1-H)), R2=cm(cj(normalize(J2-J1)),normalize(K2-K1)), R3=un(ca), R4=un(fa);
    vec2 P=p.zy, N=n.zy; vec3 bp=p, bn=n; trunk(bp,bn,b); vec2 A, B, na, nb; float f;
    if(s<1.){ A=bp.zy; B=H+cm(P-J0,R1); na=bn.zy; nb=cm(N,R1); f=mix(s*sqrt(s),pow(s,14.),max(b.lie,hind?.35*b.sit:0.)); if(s<.495) f*=1.-max(b.lie,.7*b.sit); } else if(s<2.){ A=H+cm(P-J0,R1); B=K1+cm(P-J1,R2); na=cm(N,R1); nb=cm(N,R2); f=s-1.; }
    else if(s<3.){ A=K1+cm(P-J1,R2); B=K2+cm(P-J2,R3); na=cm(N,R2); nb=cm(N,R3); f=s-2.; } else { A=K2+cm(P-J2,R3); B=K3+cm(P-J3,R4); na=cm(N,R3); nb=cm(N,R4); f=s-3.; }
    P=mix(A,B,f); N=mix(na,nb,f); { float u=s-1., bend=.5-.5*dot(R1,R2), pull=min(.85*bend+.3*b.lie,.55)*exp(-u*u*(u<0.?14.:9.)); P=mix(P,K1,pull); } float out_=(hind?.14:.03)*b.sit+.10*b.lie; p=vec3(mix(bp.x,p.x+sign(p.x)*out_*b.tall*smoothstep(.3,2.,s),min(s,1.)),max(P.y,.0),P.x); n=vec3(n.x,N.y,N.x); }
  void animal(out vec3 P, out vec3 N){
    int sp=int(iC.x+.01); vec4 me=uMeta[sp]; vec2 life=vec2(iE.w,iG.w); P=iA.xyz; N=vec3(0.,1.,0.); vRest=vec3(0.); vCoat=vec4(0.); vLook=vec4(0.); vSecond=vec3(0.); vWet=0.; if(gl_VertexID>=int(me.z+.5)||(uShade>.5&&iE.w>1.5)) return;
    bool only=iE.w<-.5; if(uShade<.5&&only) return;
    int ti=gl_VertexID; vec4 t4=W(int(me.x+.5)+(ti>>2)); int vi=int(t4[ti&3]+.5), at=int(me.y+.5)+vi*3, pr=sp*${ROWS}; vec4 v0=W(at), v1=W(at+1), v2=W(at+2), q0=W(pr), q8=W(pr+8); vec3 p=v0.xyz, n=v1.xyz; float part=v0.w, w=v1.w, mode=q0.x, seed=iG.w*6.2832, flex=v2.w; 
    vRest=p; vCoat=vec4(iF.rgb*iF.rgb,v2.x); vSecond=iG.rgb*iG.rgb; vLook=vec4(v2.y,v2.z,iG.w,abs(iE.w)>1.5?0.:abs(iE.w)); vWet=q0.z; float variant=fract(iC.x)*2.;
    if(mode<.5){
      vec4 a=W(pr+1), c=W(pr+2), d=W(pr+3), e=W(pr+4), nk=W(pr+5), tl=W(pr+6), wg=W(pr+7), q9=W(pr+9); Body b; b.phase=iC.y; b.move=clamp(iC.z/(a.x*.25),0.,1.); b.gait=iC.w; b.sit=iE.x; b.lie=iE.y; b.tall=d.x; if(wg.w<.5) b.tall=a.x; b.belly=tl.w; b.sitA=tl.z; b.spine=q9.y; b.rise=q9.w; b.piv=wg.w>.5?d.yx:a.yx;
      if(part>7.5&&part<9.5){ float f=iE.z; if(f<.02){ P=iA.xyz; return; } float m=part<8.5?1.:-1., beat=iD.w; vec2 o=vec2(wg.x*m,wg.y); float an=beat*(.35+.75*flex)+.10*(1.-flex); vec2 q=cm(vec2((p.x-o.x)*m,p.y-o.y)*vec2(smoothstep(0.,1.,f),1.),un(an)); p.x=o.x+q.x*m; p.y=o.y+q.y; vec2 k=cm(vec2(n.x*m,n.y),un(an)); n.x=k.x*m; n.y=k.y; p.z-=flex*flex*(1.-f)*.3; trunk(p,n,b); }
      else if(part>10.5&&variant<.5){ P=iA.xyz; return; }
      else if(part>4.5&&part<6.5||part>10.5){ float s=min(w,2.), k1=min(s,1.), k2=max(s-1.,0.), down=iD.x+b.sit*b.sitA*.50*(wg.w>.5?0.:1.), nod=iD.z+b.sit*b.sitA*.45; p.x+=flex*.03*sin(uT*3.1+seed+p.y*9.); if(part<10.5&&flex>.25&&flex<.55) p.z-=flex*b.move*.02;
        turnY(p,n,nk.w,iD.y*.45*k2); swing(p,n,nk.wz,un(-nod*k2)); turnY(p,n,nk.y,iD.y*.65*k1); swing(p,n,nk.yx,un(-down*k1)); trunk(p,n,b); }
      else if(part>6.5&&part<7.5){ float wag=iD.w, k=w; turnY(p,n,tl.y,(wag*sin(uT*(5.+4.*wag)+seed)*.8+.16*sin(uT*1.3+seed))*k); swing(p,n,tl.yx,un(-(q9.z*(.4+.6*b.gait)*b.move+.25*max(b.gait-1.,0.)+b.sit*b.sitA*.95)*k)); trunk(p,n,b); }
      else if(part>.5&&part<4.5) leg(p,n,part,w,b,part<2.5?a:d,part<2.5?c:e,d,q8.x,iC.z,q9.x,wg.w);
      else { float br=sin(uT*(1.6+2.*b.move)+seed)*.008; p.xy*=vec2(1.+br,1.); trunk(p,n,b); }
      float cv=iE.w>1.5?0.:iC.w; 
    } else if(mode<2.5){
      vec4 q9=W(pr+9), q10=W(pr+10), wg=W(pr+7); float L=q9.x, z=p.z/L, k=.5-.5*z, am=(q9.z+(q9.w-q9.z)*k*k)*L*iC.z, ph=iC.y*6.28318+z*q9.y, s=sin(ph)*am, sl=(cos(ph)*am*q9.y+sin(ph)*-(q9.w-q9.z)*k*iC.z*L)/L;
      if(part>7.5&&part<9.5){ float m=part<8.5?1.:-1., an=(q10.y*sin(iC.y*6.28318*.5+seed)-iE.z*.5+iD.w*m*.4)*(.5+.5*flex); vec2 q=cm(vec2((p.x-wg.x*m)*m,p.y-wg.y),un(an)); p.x=wg.x*m+q.x*m; p.y=wg.y+q.y; }
      if(mode<1.5){ p.x+=s; n.z-=sl*n.x; } else { p.y+=s; n.z-=sl*n.y; }
      float bx=iD.w*.35/L, by=iD.x*.35/L; p.x+=bx*p.z*p.z; n.z-=2.*bx*p.z*n.x; p.y+=by*p.z*p.z; n.z-=2.*by*p.z*n.y;
    } else if(mode<3.5){ vec4 q10=W(pr+10), wg=W(pr+7); if(part>7.5&&part<9.5){ float m=part<8.5?1.:-1., big=abs(p.z+.1)<.55&&p.z>-.25?1.:.35, an=big*q10.y*sin(iC.y*6.28318-flex*.9)*(.45+.75*flex)*iC.z, tw=big*.55*cos(iC.y*6.28318-flex*.5)*flex*iC.z; p.y+=(p.z-wg.z)*sin(tw); vec2 q=cm(vec2((p.x-wg.x*m)*m,p.y-wg.y),un(an)); p.x=wg.x*m+q.x*m; p.y=wg.y+q.y; } else if(w>1.5){ turnY(p,n,.36,iD.y*.6); p.y+=.02*sin(uT+seed); } p.y+=.018*sin(iC.y*6.28318+2.4)*iC.z; 
    } else if(mode<4.5){ vec4 q9=W(pr+9), q10=W(pr+10); float t=abs(p.x)/q9.x, ph=iC.y*6.28318-t*1.5+p.z*1.3; if(part<1.){ float a=q10.y*pow(t,1.5)*iC.z; p.y+=a*sin(ph)+.06*t*t; n.x-=sign(p.x)*(a*1.5/max(t,.05)*sin(ph)-a*1.5*cos(ph))/q9.x*n.y; } else { p.y+=w*.10*sin(iC.y*6.28318-w*2.); p.x+=w*w*.22*sin(uT*1.1+seed-w*2.)-iD.w*w*w*.3; } p.y+=-.03*sin(iC.y*6.28318); 
    } else if(mode<5.5){ float be=sin(iC.y*6.28318), sq=be*.5+.5; if(w<=1.){ float k=w*w; p.xz*=1.-.26*sq*k; p.y-=.045*sq*k; } else { float f=w-1.; p.xz*=1.-.24*sq*(1.-f*.6); p.y*=1.+.10*be; p.x+=f*f*.10*sin(uT*.9+p.y*5.+seed); p.z+=f*f*.10*cos(uT*.7+p.y*4.+seed); }
    } else if(mode<6.5){ float k=W(pr+9).x; p.x+=k*w*w*(sin(uT*.8+iA.x*.35+p.y*.7)*.8+.25); p.z+=k*w*w*cos(uT*.63+iA.z*.3+p.y*.6)*.6+flex*k*.16*sin(uT*1.7+p.y*6.+p.x*3.); 
    } else { vec3 A=iA.xyz, B=iB.xyz, D=B-A; float t=p.z, sag=iE.x; vec3 X=normalize(vec3(D.z,0.,-D.x)+vec3(1e-5)), Y=vec3(0.,1.,0.); P=A+D*t-vec3(0.,4.*sag*t*(1.-t),0.)+X*p.x+Y*p.y; N=X*n.x+Y*n.y; return; }
    n=normalize(n); p*=iA.w; vec4 q=iB; P=p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p)+iA.xyz; N=n+2.*cross(q.xyz,cross(q.xyz,n)+q.w*n); if(uShade>.5) P-=N*.004*iA.w; }`;

const PAINT = `
  float aH(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float aN(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(aH(i),aH(i+vec3(1,0,0)),f.x),mix(aH(i+vec3(0,1,0)),aH(i+vec3(1,1,0)),f.x),f.y),mix(mix(aH(i+vec3(0,0,1)),aH(i+vec3(1,0,1)),f.x),mix(aH(i+vec3(0,1,1)),aH(i+1.),f.x),f.y),f.z); }`;
// the coat: first colour, second colour where the body says so, and a pattern for each pixel: patches, pale spots, tabby bars, bars of a reef fish, plates of a shell, a yellow line
const COAT = (lv) => `
  if(vLook.w<.999){ float dq=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); if(dq>vLook.w) discard; }
  vec3 r=vRest; vec2 pk=vPat; float sd=vLook.z, k2=vCoat.w; vec3 base=vCoat.rgb;
  if(pk.x>.5&&pk.y>0.){
    if(pk.x<1.5){ float q=aN(r*vec3(2.3,2.1,2.3)+sd*40.)*.75+aN(r*6.+sd*17.)*.25; k2=max(k2,smoothstep(.50,.53,q)); }
    else if(pk.x<2.5){ vec3 c=r*(pk.y>1.5?9.:13.); vec3 i=floor(c), f=fract(c)-.5; f-=vec3(aH(i)-.5,aH(i+7.)-.5,aH(i+3.)-.5)*.5; float s=smoothstep(.20,.12,length(pk.y>1.5?f.xz:f.yz))*step(.35,aH(i+5.))*smoothstep(.1,-.1,abs(r.z)-(pk.y>1.5?.5:.38)); k2=max(k2,s*(pk.y>1.5?.95:.55)*step(.5,1.-k2)); }
    else if(pk.x<3.5){ float q=sin(r.z*105.+aN(r*26.+sd*9.)*4.2+r.y*9.); base*=mix(1.,.42,smoothstep(.15,.65,q)*(1.-k2)*step(.3,sd)); }
    else if(pk.x<4.5){ float q=smoothstep(.45,.75,sin(r.z*34.+1.2)); base=mix(base,vec3(.012,.016,.02),q*smoothstep(-.34,-.24,r.z)*smoothstep(.36,.3,r.z)); base=mix(base,vec3(.75,.58,.07),smoothstep(.02,.15,r.y)*(1.-q)*.75); }
    else if(pk.x<5.5){ vec2 c=vec2(r.x*6.2,r.z*6.2); c.x+=.5*mod(floor(c.y),2.); vec2 i=floor(c); float a=9., b2=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y); float d=length(g+.5+.35*(vec2(aH(vec3(i+g,1.)),aH(vec3(i+g,4.)))-.5)-fract(c)); if(d<a){ b2=a; a=d; } else if(d<b2) b2=d; } float line=smoothstep(.02,.14,b2-a); base*=mix(1.9,.75+.6*(1.-a),line); base=mix(base,base*vec3(1.5,1.2,.7),(1.-k2)*smoothstep(.5,.1,a)*.5); k2*=.9; if(k2>.5){ float q=smoothstep(.10,.28,abs(aN(r*34.)-.5)); base=vSecond*mix(1.9,.55,q); k2=0.; } }
    else { base=mix(base,vec3(.80,.56,.05),smoothstep(.030,.012,abs(r.y-.02-.05*r.z))+smoothstep(-.30,-.38,r.z)); }
  }
  vec3 c=mix(base,vSecond,clamp(k2,0.,1.))*vLook.x; ${lv ? '' : `if(vFur>0.){ vec3 g=r*vFur; float s=aN(g*vec3(3.2,2.6,.9))*.55+aN(g*vec3(7.,6.,2.2)+9.)*.45; c*=.66+.68*s; c*=.90+.2*aN(r*vFur*.16+sd*30.); }`}
  float dk=abs(vLook.y); vec3 dc=vLook.y<-.45?vec3(.62,.30,.03):vLook.y<0.?vec3(.34,.22,.14):vec3(.020,.016,.014); c=mix(c,dc,vLook.y<0.?smoothstep(0.,.25,dk):smoothstep(0.,.5,dk)); diffuseColor.rgb=c;`;

/** the picture that holds every body. Made a body at a time; rest() is waited for between them */
export async function makeStore(rest) {
  const metas = [0, 1, 2].map(() => KINDS.map(() => new THREE.Vector4())), chunks = [], most = [0, 0, 0]; let n = KINDS.length * ROWS; const par = new Uint16Array(n * 4), push = (a) => { chunks.push([n, a]); n += a.length / 4; };
  for (let k = 0; k < KINDS.length; k++) for (const lv of SMALL.has(KINDS[k]) ? [0, 2] : [0, 1]) {
    const b = build(KINDS[k], lv); if (!lv) b.par.forEach((r, i) => r.forEach((v, c) => { par[(k * ROWS + i) * 4 + c] = half(v); })); const m = metas[lv][k], ix = new Uint16Array(Math.ceil(b.index.length / 4) * 4), v = new Uint16Array(b.verts.length * 12); for (let i = 0; i < b.index.length; i++) ix[i] = half(b.index[i]); for (let i = 0; i < b.verts.length; i++) for (let c = 0; c < 12; c++) v[i * 12 + c] = half(b.verts[i][c]);
    m.x = n; push(ix); m.y = n; push(v); m.z = b.index.length; most[lv] = Math.max(most[lv], b.index.length); await rest?.(); }
  const H = Math.ceil(n / W), data = new Uint16Array(W * H * 4); data.set(par); for (const [o, a] of chunks) data.set(a, o * 4); const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType); tex.needsUpdate = true; tex.name = 'animals'; return { tex, metas, most, bytes: data.byteLength };
}

const FIELDS = [['iA', 4], ['iB', 4], ['iC', 4], ['iD', 4], ['iE', 4]], SIZE = 20;
/** one of the three meshes. rows are written with put() */
export function makeHerd(store, lv, cap, shared) {
  const g = new THREE.InstancedBufferGeometry(), most = store.most[lv]; g.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(most * 4), 4)); g.setAttribute('normal', g.attributes.position); g.setDrawRange(0, most); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e9, -1e9, -1e9), new THREE.Vector3(1e9, 1e9, 1e9));
  const F = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * SIZE), SIZE, 1), C = new THREE.InstancedInterleavedBuffer(new Uint8Array(cap * 8), 8, 1); F.setUsage(THREE.DynamicDrawUsage); C.setUsage(THREE.DynamicDrawUsage); FIELDS.forEach(([n, s], i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(F, s, i * 4))); g.setAttribute('iF', new THREE.InterleavedBufferAttribute(C, 4, 0, true)); g.setAttribute('iG', new THREE.InterleavedBufferAttribute(C, 4, 4, true)); g.instanceCount = 0;
  const own = { uW: { value: store.tex }, uMeta: { value: store.metas[lv] } }, patch = (mat, shade) => { mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, own, { uT: shared.t, uShade: { value: shade } });
    s.vertexShader = s.vertexShader.replace('void main() {', HEAD + '\nvarying vec2 vPat; varying float vFur, vSheen;\nvoid main() { vec3 pP,pN; animal(pP,pN); { int pr=int(iC.x+.01)*12; vec4 a=texelFetch(uW,ivec2((pr+8)&1023,(pr+8)>>10),0), b=texelFetch(uW,ivec2(pr&1023,pr>>10),0); vPat=vec2(a.z,a.w*(iF.w>.5?1.:0.)); vSheen=a.y; vFur=b.y; }').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=pN;').replace('#include <begin_vertex>', 'vec3 transformed=pP;');
    if (shade) return; s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vRest; varying vec4 vCoat; varying vec4 vLook; varying vec3 vSecond; varying float vWet; varying vec2 vPat; varying float vFur, vSheen; uniform float uT;\n${PAINT}\nvoid main() {`).replace('#include <color_fragment>', COAT(lv)).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vWet,.2,smoothstep(.75,.95,abs(vLook.y)));').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(0.); { float rim=1.-abs(dot(normal,normalize(vViewPosition))); diffuseColor.rgb*=1.+vSheen*2.2*rim*rim*rim; }'); }; mat.customProgramCacheKey = () => 'wild' + lv + shade; return mat; };
  const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0 }), 0)); m.name = 'animals ' + ['near', 'light', 'school'][lv]; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.visible = false;
  if (lv === 1) { m.castShadow = true; m.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), 1); m.onBeforeShadow = () => { g.instanceCount = api.casters; }; m.onAfterShadow = () => { g.instanceCount = api.n; }; }
  const rF = { start: 0, count: 0 }, rC = { start: 0, count: 0 };      // used again every frame
  const api = { m, g, cap, most, n: 0, casters: 0, a: F.array, c: C.array, begin() { api.n = api.casters = 0; }, end() { g.instanceCount = api.n; m.visible = api.n > 0; if (!api.n) return; rF.count = api.n * SIZE; if (!F.updateRanges.length) F.updateRanges.push(rF); F.needsUpdate = true; rC.count = api.n * 8; if (!C.updateRanges.length) C.updateRanges.push(rC); C.needsUpdate = true; },
    /** copies one animal: R has the 20 numbers, K the 8 colour bytes; fade: 1 whole, below 1 thinning out, -1 only its shadow, 2 whole without a shadow */
    put(R, K, fade) { if (api.n >= cap) return false; const o = api.n * SIZE, k = api.n * 8, A = api.a, B = api.c; for (let i = 0; i < SIZE; i++) A[o + i] = R[i]; A[o + 19] = fade; for (let i = 0; i < 8; i++) B[k + i] = K[i]; api.n++; return true; }, dispose() { g.dispose(); m.material.dispose(); m.customDepthMaterial?.dispose(); m.removeFromParent(); } };
  return api;
}
