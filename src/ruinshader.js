// RUINSHADER - what the wall shaders of all four cities need to show damage. Every wall material has a second version with this code in it. Only the
// few blocks that are damaged right now use the second version, so an undamaged city runs exactly the shader it always had.
import * as THREE from 'three';

export const MAX = { spots: 12, spotsPhone: 6, falls: 8, fallsPhone: 4 };
const vecs = (n) => Array.from({ length: n }, () => new THREE.Vector4());
/** one set for the whole game. Spots: where a wall is damaged. Falls: buildings that lean, sink, lose their top or are gone */
export const RU = {
  uRuN: { value: 0 }, uRuA: { value: vecs(MAX.spots) }, uRuB: { value: vecs(MAX.spots) }, uRuC: { value: vecs(MAX.spots) }, uRuD: { value: new THREE.Vector2() },      // A centre, size · B kind, age, seed, fire · C stretch (beam), its duration · D night, time
  uRfN: { value: 0 }, uRfA: { value: vecs(MAX.falls) }, uRfB: { value: vecs(MAX.falls) }, uRfC: { value: vecs(MAX.falls) }, uRfD: { value: vecs(MAX.falls) },                                              // A x0 z0 x1 z1 · B number, sunk, lean, cut · C pivot x z, way x z · D the side that came down: way x z, how far out it starts, how high it still stands (1e4: none)
};
export const KIND = { blast: 0, missile: 1, beam: 2, punch: 3, slam: 4, car: 5, lightning: 6, fire: 7, pane: 8, sonic: 9, water: 10, crack: 11 };
export const GONE = 1e4;

const VERT = (F) => `
uniform int uRfN; uniform vec4 uRfA[${F}], uRfB[${F}], uRfC[${F}], uRfD[${F}]; varying vec3 vRq; flat varying vec2 vRf; flat varying vec4 vRs;
// id < 0: this thing does not know its building (signs, railings), so only its place counts
void ruMove(inout vec3 p, vec3 n, float id){ vRq=p; vRf=vec2(-1e4,1e4); vRs=vec4(0.,0.,0.,1e4); if(uRfN==0) return;
  for(int i=0;i<${F};i++){ if(i>=uRfN) break; vec4 A=uRfA[i], B=uRfB[i]; vec3 q=p; if(id<0.){ q-=n*1.6; A+=vec4(2.1,2.1,-2.1,-2.1); } else if(abs(id-B.x)>.5) continue;
    if(q.x<A.x||q.z<A.y||q.x>A.z||q.z>A.w) continue;
    if(B.y>9e3){ p=vec3(0.,-9e3,0.); return; }
    vRs=uRfD[i]; vRf.y=B.w; if(B.y==0.&&B.z==0.) return; if(B.y>0.) vRf.x=1.7;
    vec4 C=uRfC[i]; float s=sin(B.z), c=cos(B.z), a=(p.x-C.x)*C.z+(p.z-C.y)*C.w, h=p.y, a2=a*c+h*s; p.xz+=(a2-a)*C.zw; p.y=h*c-a*s-B.y; return; } }`;

export const NOISE = `
float ruH(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float ruN(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ruH(i),ruH(i+vec2(1,0)),f.x),mix(ruH(i+vec2(0,1)),ruH(i+1.),f.x),f.y); }
vec3 ruV(vec2 p){ vec2 i=floor(p), f=fract(p); float a=9., b=9.; vec2 id=vec2(0.); for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(float(x),float(y)), k=i+g, o=g+vec2(ruH(k),ruH(k+17.3))-f; float d=dot(o,o); if(d<a){ b=a; a=d; id=k; } else if(d<b) b=d; } return vec3(sqrt(b)-sqrt(a),id); }      // width to the nearest crack, and which stone
float ruL(float x, float s){ float i=floor(x); return mix(ruH(vec2(i,s)),ruH(vec2(i+1.,s)),x-i); }
float ruTri(float x){ return abs(fract(x)-.5)*2.; }`;
const EDGE = `varying vec3 vRq; flat varying vec2 vRf; flat varying vec4 vRs;
void ruCut(vec3 at){ if(vRs.w<9e3){ float a=dot(vRq.xz,vRs.xy)-vRs.z, l=vRq.x*vRs.y-vRq.z*vRs.x; vec2 q=vec2(l*1.1,vRq.y); if(a>(ruN(q*.42)-.25)*1.9+(ruN(q*1.9+7.)-.5)*.6&&vRq.y>vRs.w+(ruN(vec2(vRq.x+vRq.z,vRq.x-vRq.z)*.6)-.3)*1.3) discard; } if(vRf.x>-9e3&&at.y<vRf.x+3.4*ruN(at.xz*.45)*ruN(at.xz*1.7+3.)) discard; if(vRf.y<9e3){ vec2 q=vec2(vRq.x+vRq.z,vRq.x-vRq.z); if(vRq.y>vRf.y+(ruN(q*.32)-.45)*5.+(ruN(q*1.9)-.5)*1.5) discard; } }`;

const ROOM = `// what is behind the wall: floors, side walls, a back wall, all in the building's own measure, so it stays put while you move
vec3 ruRoom(vec2 X, vec3 dl, float fire, bool top, float sd){
  float fh=top?5.:ruF.x, y0=X.y, base=top?0.:ruF.y, yf=floor((y0-base)/fh)*fh+base, yc=yf+fh; if(!top&&y0<ruF.y){ yf=min(ruF.z,y0); yc=ruF.y; }
  float cw=4.7, xa=floor(X.x/cw)*cw, dep=top?3.1:5.6, day=1.-uRuD.x*.94; vec3 r=vec3(abs(dl.x)<1e-4?1e-4:dl.x,abs(dl.y)<1e-4?1e-4:dl.y,dl.z);
  float slab=.34, zs=.10+.55*ruN(vec2(X.x*1.3,yf*.7)+sd); vec3 q=vec3(X,0.); float ty=(r.y>0.?yc-slab-y0:yf-y0)/r.y, tx=((r.x>0.?xa+cw:xa)-X.x)/r.x, tz=dep/r.z, t0=zs/r.z; float ys=y0+r.y*t0; vec3 c, lamp=vec3(.95,.36,.09)*fire*(.55+.25*sin(uRuD.y*11.+sd)+.15*sin(uRuD.y*23.));
  vec3 sky=vec3(.52,.55,.58)*day*.55;
  if(!top&&(ys>yc-slab||y0>yc-slab&&ys>yc-slab)){ float k=ruN(vec2((X.x+r.x*t0)*7.,ys*16.)), bar=smoothstep(.035,.02,abs(fract((X.x+r.x*t0)*2.6)-.5)/2.6+abs(ys-yc+slab*.5)*.6); return mix(vec3(.40,.38,.35)*(.55+.6*k),vec3(.10,.05,.03),bar)*sky*1.3+lamp*.05; }      // the broken edge of a floor
  float t=min(ty<0.?1e3:ty,min(tx<0.?1e3:tx,tz)); q+=r*t; float z=q.z, far=exp(-z*.42), g=ruN(q.xy*1.6+q.z)*.5+ruN(vec2(q.x+q.z,q.y)*6.)*.5; vec2 cell=vec2(xa,yf); float h1=ruH(cell*.37+sd), h2=ruH(cell*.53+7.);
  if(t==ty) { if(r.y<0.){ vec3 v=ruV(vec2(q.x,z)*2.2+sd); float pile=smoothstep(2.6,.2,z+ruN(vec2(q.x*1.2,z))*1.4); c=mix(mix(vec3(.17,.11,.08),vec3(.24,.24,.23),step(.5,h1)),vec3(.34,.31,.28)*(.35+.9*ruH(v.yz))*smoothstep(0.,.14,v.x),max(pile,.25)); } else c=vec3(.40,.39,.37)*(.6+.5*g)*(1.-.5*step(.88,fract(q.x*1.7))); }
  else { c=mix(vec3(.46,.42,.36),h1<.35?vec3(.33,.42,.42):h1<.7?vec3(.50,.36,.27):vec3(.44,.43,.40),.75)*(.5+.6*g); if(t==tz){ float dx=abs(q.x-xa-cw*(.25+.5*h2)); c=mix(c,vec3(.018),step(dx,.5)*step(q.y-yf,2.15)); c=mix(c,vec3(.16,.13,.10),step(.5,dx)*step(dx,.58)*step(q.y-yf,2.23)); } c*=mix(1.,.45,smoothstep(1.4,3.4,q.y-yf)*step(.01,fire)); }
  vec3 lit=sky*far*(.35+.65*smoothstep(0.,1.4,z)); if(fire>.01){ float up=q.y-yf, w=t==tz?q.x:q.x+q.z, fl=ruN(vec2(w*2.1,up*1.3-uRuD.y*2.6)+sd)*.65+ruN(vec2(w*5.,up*2.6-uRuD.y*5.)+sd)*.35, f=smoothstep(.40+up*.26,.72+up*.26,fl)*step(z,dep+.1)*(t==tz||t==tx?1.:0.); lit+=lamp*(.5+.5*exp(-up)); return c*lit*.7+mix(vec3(.9,.13,.01),vec3(3.2,1.35,.26),f)*f*f*fire; }
  return c*lit; }`;
const FRAG = (N) => `
uniform int uRuN; uniform vec4 uRuA[${N}], uRuB[${N}], uRuC[${N}]; uniform vec2 uRuD; float ruG=0., ruE=9., ruP=0., ruM=0.; vec3 ruF=vec3(3.6,4.,0.);
${NOISE}${EDGE}
vec3 ruHot(float h){ return h<=0.?vec3(0.):mix(mix(vec3(.35,.012,.0),vec3(3.2,.55,.03),smoothstep(.05,.45,h)),vec3(13.,8.,3.6),smoothstep(.45,1.,h))*smoothstep(0.,.12,h); }
float ruRag(vec2 x, float sd){ if(ruM>.5){ float r=floor(x.y/.078); x=vec2((floor(x.x/.225+.5*mod(r,2.))+.5)*.225,(r+.5)*.078); } vec2 a=x+sd; float u=ruN(a*.55)-.5, v=ruN(a*1.7+9.)-.5, k=ruTri(a.x*.83+ruN(a*.9)*1.4)*ruTri(a.y*.71+.3)-.25; return u*.55+v*.30+k*.42+(ruN(a*5.5)-.5)*.10; }
${ROOM}
void ruin(vec3 P, vec3 V, vec3 N, float px, inout vec3 c, inout vec3 nn, inout float ro, inout float me, inout vec3 em, inout float ao, float keep){
  if(uRuN==0) return; bool top=abs(N.y)>.6; vec3 T=top?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),N)), B=top?vec3(0.,0.,-1.):vec3(0.,1.,0.); vec2 X=vec2(dot(P,T),dot(P,B)); vec3 dl=vec3(dot(V,T),dot(V,B),max(-dot(V,N),.07)); float broke=0., lights=1., fine=1.-smoothstep(.04,.22,px);
  for(int i=0;i<${N};i++){ if(i>=uRuN) break; vec4 A=uRuA[i], K=uRuB[i], S=uRuC[i]; vec3 D=P-A.xyz; float R=A.w, sd=K.z*17.; int k=int(K.x+.5); float reach=R*(k==7?5.4:k==10?3.4:k==9?1.:k==2?9.:2.7)+length(S.xyz); if(dot(D,D)>reach*reach) continue;
    vec2 q=vec2(dot(D,T),dot(D,B)); float off=dot(D,N), oo=off*off, r=sqrt(dot(q,q)+oo), rr=r/R, age=K.y;
    if(k==9||k==8){ broke=max(broke,1.06*smoothstep(1.,.62,rr)); continue; }
    if(k==2){ // a cut: white at first, then orange, then dark red, with runs of molten wall below it
      vec2 ab=vec2(dot(S.xyz,T),dot(S.xyz,B)); float L=max(dot(ab,ab),1e-4), t=clamp(dot(q,ab)/L,0.,1.); vec2 e=q-ab*t; float d=sqrt(dot(e,e)+oo)/R, rag=(ruN(X*2.3+sd)-.5)*.75+(ruN(X*8.+sd)-.5)*.3, old=age+(1.-t)*S.w, heat=exp(-old*.20), h=d+rag-1.;
      float run=ruH(vec2(floor(X.x*7.),sd)), dl2=-(q.y-ab.y*clamp(abs(ab.x)>.05?q.x/ab.x:t,0.,1.)), lenR=(.5+2.4*run*run)*step(.62,run)*smoothstep(0.,2.5,old+.6), rx=abs(fract(X.x*7.)-.5)/7., drip=smoothstep(.055,.02,rx+dl2/max(lenR,.01)*.03)*step(0.,dl2)*step(dl2,lenR)*step(q.x*sign(ab.x+1e-3),abs(ab.x)+.05)*step(-.05,q.x*sign(ab.x+1e-3));
      float burn=smoothstep(7.5,.6,d+rag*2.)*.82; c*=1.-burn; ro=mix(ro,.95,burn); broke=max(broke,smoothstep(3.5,1.4,d)); float glow=smoothstep(4.2,.6,d)*heat; em=em*(1.-burn)+ruHot(heat*.62)*glow*glow*glow*.16;
      float hot=clamp(heat*1.15-dl2/max(lenR,.3)*.35,0.,1.); c=mix(c,vec3(.03,.026,.024),drip); em=mix(em,ruHot(hot*.9)*.75,drip); me=mix(me,0.,drip);
      if(h<0.){ vec3 lip=ruHot(clamp(heat*(1.05-.5*smoothstep(-.1,-.7,h)),0.,1.)); vec3 inner=ruRoom(X+dl.xy/dl.z*.3,dl,0.,top,sd); float w=smoothstep(-.10,-.30,h+.18*dl.y/dl.z*.3); c=mix(vec3(.045,.035,.03),vec3(.0),w); em=mix(lip*(.35+.65*ruN(X*9.+sd))*.8,inner*.5+ruHot(heat*.7)*.035,w); ruG=0.; ro=mix(.35,1.,w); me=0.; ao=.4; nn=normalize(N+(T*e.x+B*e.y)/R*-.9); return; }
      continue; }
    if(k==6){ // lightning: a burnt spot with branches that fork outwards
      float an=atan(q.x,q.y)*.15915, w=0.; for(int b=0;b<3;b++){ float f=float(b), m=b==0?4.:b==1?7.:13., a=an*m+sd+f*.37+(ruL(rr*4.5+f*3.,sd+f)-.5)*1.1*(b==0?.8:1.1)+(ruL(rr*13.,sd+5.+f)-.5)*.42, id=floor(a), a2=a+(ruL(rr*8.,id*3.1+sd)-.5)*.5; id=floor(a2); float len=(b==0?2.6:b==1?1.9:1.35)*(.55+.45*ruH(vec2(mod(id,m),sd+f))), dist=abs(fract(a2)-.5)*rr*6.28/m*R, wd=(b==0?.085:b==1?.05:.032)*(1.15-rr/len); w=max(w,smoothstep(wd,wd*.25,dist)*step(rr,len)*step(b==0?0.:.35+f*.15,rr)); w=max(w,smoothstep(wd*5.,0.,dist)*.35*step(rr,len)*smoothstep(0.,.4,len-rr)); }
      float spot=smoothstep(.75,.05,rr+(ruN(X*2.+sd)-.5)*.6), halo=smoothstep(2.5,.2,rr+(ruN(X*.8+sd)-.5)*.9)*.35, b=max(max(w*.95,spot*.9),halo); c=mix(c,vec3(.014,.012,.012),b); ro=mix(ro,.95,b); me*=1.-b; float zap=max(0.,1.-age*1.1)*step(.35,fract(sin(floor(age*24.)*91.7)*437.5)); em+=(w*vec3(5.,8.,16.)+spot*vec3(2.,3.,6.))*zap+vec3(1.4,.25,.03)*w*exp(-age*.55)*.8;
      broke=max(broke,smoothstep(2.1,.8,rr)); lights*=mix(1.,age<2.6?step(.55,fract(sin(floor(age*13.)*37.1+floor(X.y*.28))*917.3)):0.,smoothstep(2.7,2.2,rr)); continue; }
    if(k==7){ // soot climbs and widens, windows glow while it burns
      float gr=min(1.,.30+age/16.), qx=q.x/(1.+max(q.y,0.)/R*.30)+(ruN(vec2(X.x*.7,X.y*.35-age*.02)+sd)-.5)*R*.9, qy=q.y>0.?q.y/(3.6*gr):q.y*1.5; float s=smoothstep(1.15,.25,sqrt(qx*qx+qy*qy+oo)/R+(ruN(X*1.1+sd)-.5)*.5), lick=ruN(vec2(X.x*2.2,X.y*.9-age*.05)+sd); s*=.60+.7*lick; c*=1.-min(.96,s*1.45); ro=mix(ro,.96,s); me*=1.-s; nn=normalize(mix(nn,N,s*.4)); float core=smoothstep(1.35,.4,length(vec2(qx,qy))/R); broke=max(broke,core*1.05); em*=1.-min(1.,s*1.1);
      if(K.w>.01){ float f=ruN(vec2(X.x*1.7,X.y*1.1-uRuD.y*2.8)+sd)*.6+ruN(vec2(X.x*4.6,X.y*2.4-uRuD.y*5.5)+sd)*.4; em+=mix(vec3(.8,.11,.01),vec3(3.6,1.4,.26),smoothstep(.48,.8,f))*smoothstep(.34,.66,f)*core*ruG*K.w; em+=vec3(.75,.20,.04)*core*core*c*K.w*.5; } continue; }
    if(k==10){ // soaked: dark and shiny, running down in tongues, the dirt gone in the middle
      float qx=q.x+(ruN(vec2(X.x*.9,X.y*.2)+sd)-.5)*R*.5, dn=q.y<0.?q.y/2.8:q.y*1.2, tong=ruN(vec2(X.x*2.6,X.y*.13)+sd); float s=smoothstep(1.2,.75,sqrt(qx*qx+dn*dn+oo)/R+(tong-.5)*.7)*K.w, cen=smoothstep(.9,.2,rr); c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.12,1.10,1.04)+.07,cen*.75); c*=1.-.72*s*(1.-cen*.55); float film=ruN(vec2(X.x*7.,X.y*1.3+uRuD.y*1.9*K.w)+sd); ro=mix(ro,.12+.14*film,s); nn=normalize(nn+(T*(film-.5)+B*(ruN(X*4.)-.5)*.4)*.35*s); broke=max(broke,smoothstep(1.7,.7,rr)*step(q.y,R*.6)*.95); lights*=1.-.8*cen*s; continue; }
    // struck: a hole with a torn edge, bare masonry round it, cracks, a dent or a burn
    float hs=k==0?.60:k==1?.66:k==3?.20:k==4?.50:k==5?.52:-1., amp=k<2?.50:.42, H=rr-hs+ruRag(X,sd)*amp; bool burnt=k<2; if(k==5||k==4) H-=.10*smoothstep(.3*R,-.5*R,q.y);
    vec3 under=ruM>.5?vec3(.30,.13,.085)*(.6+.7*ruH(floor(vec2(X.x/.225+.5*mod(floor(X.y/.078),2.),X.y/.078)))):vec3(.33,.31,.28)*(.65+.6*ruN(X*6.));
    if(burnt){ float an=atan(q.x,q.y), ray=ruN(vec2(an*5.5,rr*.8+sd))*.6+ruN(vec2(an*15.,rr*1.5+sd))*.4, s=smoothstep(2.6,.55,rr+(ray-.5)*1.5+(q.y<0.?.35:0.)); c*=1.-.9*s; ro=mix(ro,.95,s); me*=1.-s; em*=1.-s; }
    float hit=smoothstep(1.9,.5,rr); if(k>2&&k<6){ nn=normalize(nn-(T*q.x+B*q.y)/R*1.15*smoothstep(1.25,.75,rr)*smoothstep(.0,.35,rr)); ao*=1.-.55*smoothstep(1.2,.2,rr); }
    float bare=smoothstep(.36,.30,H+(ruN(X*3.1+sd)-.5)*.34)*(1.-ruG); bool pane=ruG>.5; if(bare>0.){ vec3 u=under*(burnt?.42:.95); c=mix(c,u,bare); ro=mix(ro,.95,bare); me*=1.-bare; em*=1.-bare; ruG*=1.-bare; nn=normalize(mix(nn,N+(T*(ruN(X*5.)-.5)+B*(ruN(X*5.+7.)-.5))*.45,bare)); }
    if(fine>0.&&rr<2.2){ vec3 v=ruV(X*(k==11?.55:1.15/max(R*.42,.55))+(ruN(X*1.9)-.5)*.35+sd); float cw2=.050*(1.-smoothstep(.4,k==11?2.:2.1,rr)), ck=smoothstep(cw2,cw2*.35,v.x)*fine*(1.-ruG*.6); c*=1.-.88*ck; nn=normalize(nn+(T*(ruH(v.yz)-.5)+B*(ruH(v.yz+5.)-.5))*.30*hit); }
    broke=max(broke,smoothstep(k==11?1.6:2.5,.95,rr)*(k==11?.55:1.05));
    if(H<0.){ // through the wall
      vec2 st=dl.xy/dl.z; float th=ruM>.5?.36:.30, z=-1.; if(pane) th=.06; vec2 qq=q, XX=X; for(int j=1;j<=5;j++){ float zz=th*float(j)*.2; vec2 q2=q+st*zz; float h2=sqrt(dot(q2,q2)+oo)/R-hs+ruRag(X+st*zz,sd)*amp; if(h2>0.){ z=zz; qq=q2; XX=X+st*zz; break; } }
      // bent rods stick out of the edge
      if(fine>.2&&!pane&&ruM<.5){ for(int j=0;j<2;j++){ vec2 u=q+st*(j==0?.10:.17), XU=X+st*(j==0?.10:.17); float w=j==0?XU.x:XU.y, along=j==0?XU.y:XU.x, bend=(ruN(vec2(along*1.1,floor(w/.42)*3.7+sd))-.5)*.42, id=floor((w+bend)/.42), dr=abs(fract((w+bend)/.42)-.5)*.42, hr=sqrt(dot(u,u)+oo)/R-hs, len=.24*ruH(vec2(id,sd+float(j)))*step(.3,ruH(vec2(id+9.,sd)))+.02; if(dr<max(.012,px*.5)&&hr>-len&&z<0.){ c=vec3(.15,.075,.045)*(burnt?.55:1.); em=vec3(0.); ro=.7; me=0.; ruG=0.; ao=.6; nn=normalize(N+(j==0?T:B)*.5); return; } } }
      ruG=0.; me=0.; if(z>0.){ float lay=pane?0.:smoothstep(.02,.05,z); c=mix(c,under*(burnt?.55:1.05),lay)*(.55+.6*ruN(XX*9.+z*14.)); nn=normalize(N*.25-(T*qq.x+B*qq.y)/R); ro=.95; em=vec3(1.,.36,.10)*K.w*.12*c*(1.+.5*sin(uRuD.y*13.)); ao=mix(.75,.4,z/th); return; }
      c=vec3(0.); ro=1.; ao=0.; nn=N; em=ruRoom(X+st*th,dl,K.w,top,sd); return; } }
  if(ruG>0.&&broke>0.){ if(broke<.98) broke=max(0.,broke+(ruN(X*1.9)-.5)*.9+(ruN(X*6.)-.5)*.25); float g=step(ruP,broke)*ruG, tooth=max(ruTri(X.x*1.9+ruP*7.),ruTri(X.y*1.6+ruP*3.+X.x*.6)); float left=step(ruE,.03+.46*tooth*tooth*tooth*(1.-broke*.35)); left*=1.-smoothstep(.05,.2,px); float g2=g*(1.-left); c=mix(c,vec3(.006),g2); me*=1.-g2; ro=mix(ro,.95,g2); em*=mix(1.,keep,g2); c+=vec3(.20,.25,.27)*g*left*smoothstep(.05,.0,abs(ruE-.03-.46*tooth*tooth*tooth*(1.-broke*.35))); ruG*=1.-g2; }
  em*=mix(1.,lights,ruG>0.||keep<2.?1.:1.); }
`;

const swap = (s, stage, from, to) => { if (!s[stage].includes(from)) console.warn('ruin: three.js or a wall shader changed, missing ' + from.slice(0, 40)); s[stage] = s[stage].replace(from, () => to); };
/** call at the end of a wall material's own onBeforeCompile. id: how a vertex names its building (GLSL). full: windows, holes and all, else it only moves with its building */
export function ruinPatch(s, { mobile, id = '-1.', full = false }) {
  const N = mobile ? MAX.spotsPhone : MAX.spots, F = mobile ? MAX.fallsPhone : MAX.falls; Object.assign(s.uniforms, RU);
  swap(s, 'vertexShader', '#include <common>', '#include <common>\n' + VERT(F));
  swap(s, 'vertexShader', full ? '/*ru-v*/' : '#include <begin_vertex>', `${full ? '' : '#include <begin_vertex>\n'}ruMove(transformed,normal,${id});`);
  swap(s, 'fragmentShader', 'void main() {', (full ? FRAG(N) : NOISE + EDGE) + '\nvoid main() {');
  if (full) for (const k of Object.keys(full)) swap(s, 'fragmentShader', k, full[k]); else { swap(s, 'vertexShader', '#include <project_vertex>', '#include <project_vertex>\nvRw=transformed;'); s.vertexShader = 'varying vec3 vRw;\n' + s.vertexShader; s.fragmentShader = 'varying vec3 vRw;\n' + s.fragmentShader; swap(s, 'fragmentShader', '#include <map_fragment>', 'ruCut(vRw);\n#include <map_fragment>'); }
}
/** the shadow of the same thing */
export function ruinDepth({ mobile, id = '-1.', head = '', like = null }) {
  const m = new THREE.MeshDepthMaterial({ map: like?.map || null, alphaTest: like?.alphaTest || 0 });
  m.onBeforeCompile = (s) => { ruinPatch(s, { mobile, id }); s.vertexShader = head + '\n' + s.vertexShader; };
  m.customProgramCacheKey = () => 'ruin-depth' + id + head; return m;
}
/** the plain version of a simple material that can sink with its building */
export function ruinTwin(base, { mobile, id = '-1.' }) { const m = base.clone(); m.onBeforeCompile = (s) => ruinPatch(s, { mobile, id }); m.customProgramCacheKey = () => 'ruin-twin' + id; return m; }
/** the inside of a building whose side came down: floors, rooms and cross walls, open to the air. aQ: along the face and up (m) · aT: where it starts and ends, its top, how high a floor is */
export function ruinFace() {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uRuD = RU.uRuD;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; attribute vec3 aN; attribute vec2 aQ; varying vec2 vQ; varying vec3 vP; flat varying vec4 vT; flat varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=aQ; vT=aT; vN=aN; vP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', () => `#include <common>\nuniform vec2 uRuD; varying vec2 vQ; varying vec3 vP; flat varying vec4 vT; flat varying vec3 vN; vec3 ruF=vec3(3.6,3.6,0.); ${NOISE}${ROOM}`)
      .replace('#include <map_fragment>', `{ ruF=vec3(vT.w,vT.w,0.); vec3 V=normalize(vP-cameraPosition), T=vec3(vN.z,0.,-vN.x); float t=vQ.x, y=vQ.y, e=min(t-vT.x,vT.y-t), up=vT.z-y, n=ruN(vQ*3.), day=1.-uRuD.x*.94; if(up<(ruN(vec2(t*.55,vT.x))-.35)*2.6+(ruN(vec2(t*2.3,5.))-.5)*.7) discard; vec3 dl=vec3(dot(V,T),V.y,max(-dot(V,vN),.07));
        vec3 c=ruRoom(vQ,dl,0.,false,vT.x*.37); float w=.34+.5*ruN(vec2(y*.9,vT.x)); if(e<w||up<.45) c=vec3(.36,.335,.30)*(.5+.6*n)*(.7+.4*ruN(vQ*11.))*day*.62; float k=smoothstep(.10,.0,abs(e-w)); diffuseColor.rgb=c*(1.-.6*k)*1.25; }`); };
  m.customProgramCacheKey = () => 'ruin-face'; return m;
}
