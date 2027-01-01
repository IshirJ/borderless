// METRO - real districts of New York, Miami and Los Angeles. Streets, footprints and heights (c) OpenStreetMap contributors (ODbL),
// packed by tools/build-metro.mjs. The real cities are thousands of kilometres apart; here they face each other across one gulf, joined by bridges.
import { clearLens } from './trees.js';
import * as THREE from 'three';

import { letGo } from './lean.js';
import { ruinPatch, ruinDepth, ruinTwin } from './ruinshader.js';
import { store, flatten, squeeze, open as unpack, build as buildGeo } from './pack.js';
import { CITIES, driveSide } from './cities.js';
import { createLandmarks } from './landmarks.js';
export const SITES = CITIES;
// bridges: from, to, width, height at each end, rise in the middle
const DECKS = [[450, 577, 450, 1032, 16, 1.4, 0, 10], [-1218, 2252, -693, 2612, 18, 0, 0, 9], [1293, 1713, 1695, 1713, 18, 0, 0, 9], [1104, 1674.6, 1164, 1686, 14, 0, 0, .6]].map(([x0, z0, x1, z1, w, y0, y1, rise]) => ({ x0, z0, x1, z1, w, y0, y1, rise, L: Math.hypot(x1 - x0, z1 - z0) }));
const CELL = 24, CHUNK = 260, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const rest = () => new Promise((ok) => setTimeout(ok, 0));

const NOISE = `float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
  float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3)*.08; }
  uniform highp sampler2DArray uD, uN; uniform float uNight;
  vec3 scan(vec2 p, float l){ return texture(uD,vec3(p,l)).rgb/max(textureLod(uD,vec3(.5,.5,l),9.).rgb,.02); }`;

const WALL = `
  /*ru-0*/{ vec3 N0=normalize(vWn), V=normalize(cameraPosition-vWp); float st=vS.x, sd=vS.y, px=max(length(fwidth(vF.xy)),.0005); vec3 tone=diffuseColor.rgb, up=vec3(0.,1.,0.), nn=N0, em=vec3(0.); float ro=.9, me=0.; vec3 c=tone;
  if(st<-.5){ // roofs: gravel, seams, puddle marks; machines are plain metal
    if(st<-1.5){ float rib=.5+.5*sin((vF.x+vF.y)*28.); c=tone*(.8+.2*mix(rib,.5,smoothstep(.02,.2,px)))*(.8+.35*vn(vF.xy*3.)); ro=.55; me=.35; }
    else { float g=fbm(vWp.xz*.23+sd*9.), s=smoothstep(.03,.0,abs(fract(vWp.x*.24+sd)-.5)-.015)*(1.-smoothstep(.05,.3,px)); c=tone*(.72+.45*g)*mix(1.,.7,s)*scan(vWp.xz*.31,1.); ro=mix(.95,.5,smoothstep(.62,.75,g)); }
    aoK=.95; }
  else {
    vec3 T=cross(N0,up), Vt=vec3(dot(V,T),V.y,max(dot(V,N0),.04)); float u=vF.x, v=vF.y, L=vF.z, H=vF.w, fh=vS.z, gh=H>9.?4.6:0.; bool shop=v<gh&&sd>.22;
    // each kind: bay width, window from-to across (share), from-to up (share), depth of the opening
    float bw,a0,a1,b0,b1,dp,layer,sc; if(st<.5){ bw=1.6;a0=.03;a1=.97;b0=.20+.12*step(.5,fract(sd*7.));b1=.985;dp=.05;layer=0.;sc=2.; } else if(st<1.5){ bw=2.6+sd*1.2;a0=.26;a1=.74;b0=.26;b1=.84;dp=.26;layer=vS.w;sc=layer>5.5&&layer<6.5?1.:2.; } else if(st<2.5){ bw=6.4;a0=.05;a1=.95;b0=.36;b1=.88;dp=.42;layer=1.;sc=2.; } else if(st<3.5){ bw=4.2;a0=.12;a1=.88;b0=.06;b1=.80;dp=.9;layer=1.;sc=2.; } else { bw=5.6;a0=.05;a1=.95;b0=.38;b1=.92;dp=.6;layer=1.;sc=2.4; }
    if(shop){ bw=4.8;a0=.04;a1=.96;b0=.10;b1=.70;dp=.35;fh=gh; }
    /*ru-1*/float n=max(1.,floor(L/bw+.5)), cw=L/n, base=shop?0.:gh, rows=shop?1.:max(1.,floor((H-gh-.9)/fh)); vec2 cell=vec2(floor(u/cw),floor((v-base)/fh)), f=vec2(u-cell.x*cw,v-base-cell.y*fh), w0=vec2(a0*cw,b0*fh), w1=vec2(a1*cw,b1*fh);
    bool blank=(!shop&&(v<gh||cell.y>=rows))||L<1.8; float r0=h1(cell+sd*91.), r1=h1(cell*1.7+sd*37.+5.), r2=h1(cell*2.3+sd*17.+11.);
    if(!shop&&!blank&&st>.5&&r2>.94) blank=true;                       // the odd bricked-up opening
    // the wall itself
    vec3 tx=layer<.5?vec3(1.):scan(vF.xy/sc,layer); c=tone*mix(tx,vec3(1.),smoothstep(.05,.5,px)); float big=fbm(vec2(u*.16,v*.10)+sd*40.); c*=.80+.36*big;
    vec3 nt=texture(uN,vec3(vF.xy/sc,layer)).xyz*2.-1.; nn=normalize(N0+(T*nt.x+up*nt.y)*.9*(1.-smoothstep(.02,.25,px)));
    float drip=vn(vec2(u*5.,v*.35+sd*30.)); c*=1.-.30*smoothstep(.55,.85,drip)*smoothstep(H,H-9.,v)*step(.5,st); c*=mix(vec3(.60,.57,.53),vec3(1.),smoothstep(-.2,2.4,v+big*1.6-.6));
    if(st>.5&&!shop){ float e=min(f.y,fh-f.y); c*=1.+.10*smoothstep(.10,.06,e)-.22*smoothstep(.02,.0,abs(fh-f.y-.14)-.02)*(1.-smoothstep(.05,.3,px)); }
    float topD=H-v; if(H>8.&&st>.5){ float cor=smoothstep(.75,.70,topD); c=mix(c,tone*1.08*(.85+.2*big),cor); c*=1.-.55*smoothstep(1.5,.75,topD)*(1.-cor); }
    if(gh>0.&&!shop) c*=1.-.35*smoothstep(.12,.0,abs(v-gh)-.06);
    vec3 far=vec3(0.); float cover=(a1-a0)*(b1-b0);
    if(!blank){
      vec2 e0=smoothstep(w0-px,w0+px,f), e1=1.-smoothstep(w1-px,w1+px,f); float win=e0.x*e0.y*e1.x*e1.y;
      if(win>.002){
        vec2 q=f-Vt.xy/Vt.z*dp; vec3 gcol; bool side=q.x<w0.x||q.x>w1.x||q.y<w0.y||q.y>w1.y;
        if(side&&px<.35){ bool ver=max(w0.x-q.x,q.x-w1.x)/max(abs(Vt.x),.01)>max(w0.y-q.y,q.y-w1.y)/max(abs(Vt.y),.01); vec3 sn=ver?T*(q.x<w0.x?1.:-1.):up*(q.y<w0.y?1.:-1.); c=mix(c,tone*(ver?.72:q.y<w0.y?.95:.42),win); nn=normalize(mix(nn,sn,win)); ro=.85; }
        else {
          // a room behind every pane: four walls, floor, ceiling, some lit, some with blinds
          vec3 R=vec3(-Vt.x,-Vt.y,Vt.z), S=vec3(cw,fh,shop?9.:5.), P=vec3(clamp(q,vec2(.01),S.xy-.01),0.); vec3 t3=(step(0.,R)*S-P)/(R+sign(R)*1e-4+1e-5); float t=min(t3.x,min(t3.y,t3.z)); vec3 h=P+R*t; float lit=shop?step(.18,r0):step(mix(.80,.52,uNight),r0), dep=exp(-h.z*.30);
          vec3 wc=mix(vec3(.42,.38,.33),mix(vec3(.30,.36,.40),vec3(.50,.36,.26),r1),.6), room; if(t==t3.y) room=R.y>0.?vec3(.55,.54,.52)+lit*2.2*step(.72,fract(h.z*.42))*step(.3,fract(h.x/cw*2.)):vec3(.20,.16,.13); else room=wc*(t==t3.z?1.:.75);
          if(shop){ float along=t==t3.z?h.x:h.z, kind=floor(h1(vec2(cell.x,sd*53.)+2.)*5.), sh=sd*17.+cell.x; vec3 near=vec3(0.); float nm=0.;
            if(t!=t3.y){
              if(kind<1.){ float bay=floor(along/1.25), sort=h1(vec2(bay,sh)), rw=floor(h.y*2.3), iy=fract(h.y*2.3), n=6.+sort*7., gi=floor(along*n), gx=abs(fract(along*n)-.5), set=h1(vec2(floor(along*1.6),rw)+sh), tall=.42+.4*set, neck=step(.5,set)*smoothstep(tall*.62,tall*.8,iy)*.26; vec3 good=mix(vec3(h1(vec2(set,1.)),h1(vec2(set,2.)),h1(vec2(set,3.))),vec3(.6,.5,.38),.35)*(.45+.35*h1(vec2(gi,rw)+sh)); if(h.y<2.4){ room=iy<tall&&gx<.44-neck?good*(1.15-gx*1.1):vec3(.11,.10,.09); room=mix(room,vec3(.46,.40,.32),step(iy,.06)); room*=1.-.6*smoothstep(.94,.97,fract(along/1.25)); } }
              else if(kind<2.){ float row=floor(h.y/1.12), fy=fract(h.y/1.12)*1.12, grp=h1(vec2(floor(along*.9),row)+sh), gi=floor(along*9.), gx=fract(along*9.)-.5, len=.45+.45*grp; vec3 dye=mix(vec3(h1(vec2(grp,4.)),h1(vec2(grp,5.)),h1(vec2(grp,6.))),vec3(dot(vec3(grp),vec3(.33))),.55)*(.5+.35*h1(vec2(gi,row)+sh)); float cl=step(abs(gx),.40+.08*(1.04-fy))*step(1.04-len,fy)*step(fy,1.03)*step(h.y,2.24)*step(.12,fract(along*.45)); room=mix(wc*.85,dye*(1.2-abs(gx)*1.3),cl); room=mix(room,vec3(.5),step(abs(fy-1.05),.014)*step(h.y,2.3)); }
              else if(kind<3.){ room=h.y<1.05?vec3(.20,.12,.07)*(.5+.2*step(.06,fract(along*3.))):mix(vec3(.20,.10,.07),vec3(.08,.13,.12),step(.5,h1(vec2(sh,9.))))*(.7+.5*exp(-abs(h.y-1.9)*1.3)); vec2 b=vec2(mod(along,1.5)-.75,h.y-1.85); if(t==t3.z&&max(abs(b.x)-.55,abs(b.y)-.38)<0.){ room=vec3(.05,.055,.05); room+=.55*step(.45,h1(vec2(floor(b.x*26.),floor(b.y*13.))+sh))*step(.35,fract(b.y*13.))*step(abs(b.x),.46); } }
              else if(kind<4.){ vec2 u=vec2(mod(along,1.2)-.6,mod(h.y-.35,.82)-.41), id=vec2(floor(along/1.2),floor((h.y-.35)/.82))+sh; room=vec3(.10,.11,.12); if(h.y>.35&&h.y<2.8&&max(abs(u.x)-.5,abs(u.y)-.30)<0.) room=mix(vec3(h1(id),h1(id+3.),h1(id+7.)),vec3(.2,.5,.9),.4+.4*sin(u.x*5.+u.y*7.+h1(id)*9.))*(1.1+u.y*1.4); }
              else { float fy=mod(h.y,.62), row=floor(h.y/.62), gi=floor(along/.46), r3=h1(vec2(gi,row)+sh); vec2 u=vec2(mod(along,.46)-.23,fy-.17); float bag=step(length(max(abs(u)-vec2(.07+.05*r3,.06),0.)),.05), strap=step(abs(length(u-vec2(0.,.10))-.08),.012)*step(.10,u.y)*step(.5,r3); room=mix(vec3(.62,.57,.50)*(.65+.5*fy),mix(vec3(.30,.16,.08),vec3(h1(vec2(r3,2.)),h1(vec2(r3,5.)),h1(vec2(r3,8.)))*.7,step(.55,r3))*(.75+u.y*2.),max(bag,strap)*step(h.y,2.48)); room=mix(room,vec3(.30,.24,.18),step(fy,.035)); } }
            // what stands nearer the glass: dressed figures, or tables under lamps
            if(R.z>.05&&(kind==1.||kind==2.)){ float nz=kind<2.?.7:1.5; vec3 n=P+R*(nz/R.z); if(n.x>.15&&n.x<cw-.15&&n.y>0.){ float w=1.45, id=floor(n.x/w); vec2 u=vec2(mod(n.x,w)-w*.5,n.y-.35); float r3=h1(vec2(id,sh)+5.);
              if(kind<2.){ float body=step(abs(u.x),mix(.13,.21,smoothstep(.75,1.25,u.y))*step(.05,u.y))*step(u.y,1.36), legs=step(.02,abs(u.x))*step(abs(u.x),.13)*step(u.y,.8)*step(0.,u.y), head=step(length((u-vec2(0.,1.56))*vec2(1.25,1.)),.12), coat=step(.45,r3)*step(.45,u.y); nm=max(max(body*step(.72,u.y),max(legs,coat*body)),max(head,step(abs(u.x),.035)*step(1.3,u.y)*step(u.y,1.5))); near=head>.5||u.y>1.36?vec3(.72,.68,.62):u.y>.78||coat>.5?mix(vec3(r3,h1(vec2(r3,1.)),h1(vec2(r3,2.))),vec3(.4),.45)*.75:vec3(.10,.11,.15); near*=1.15-abs(u.x)*2.6; if(u.y<0.&&u.y>-.06&&abs(u.x)<.28){ nm=1.; near=vec3(.5); } }
              else { float y=n.y, top=step(abs(u.x),.38)*step(abs(y-.75),.025), leg=step(abs(u.x),.03)*step(y,.75), ch=step(abs(abs(u.x)-.56),.16)*step(abs(y-.46),.03)+step(abs(abs(u.x)-.71),.02)*step(y,.9)+step(abs(abs(u.x)-.43),.015)*step(y,.46), cup=step(abs(u.x-.12),.045)*step(.77,y)*step(y,.87), cord=step(abs(u.x),.012)*step(2.25,y), lampS=step(abs(u.x),.05+(2.28-y)*.55)*step(2.02,y)*step(y,2.28); nm=clamp(top+leg+ch+cup+cord+lampS,0.,1.); near=cup>.5?vec3(.8):lampS>.5?vec3(2.6,1.9,1.0):vec3(.16,.10,.06)+top*.16; } } }
            room=mix(room,near,nm); } else if(t==t3.z&&r2>.4&&abs(h.x-cw*.5)<.7&&abs(h.y-1.6)<.45) room*=.35+r2;
          vec3 inside=room*(vec3(.16,.19,.23)*dep*(1.-uNight*.97)+lit*mix(vec3(1.0,.72,.42),vec3(.85,.92,1.),step(.6,r1))*.75*(shop?mix(1.,.30,uNight):1.));
          float bl=shop?0.:r1*r1*.9; if(q.y>w1.y-(w1.y-w0.y)*bl) inside=mix(vec3(.34,.32,.29),vec3(.20,.21,.22),r2)*(.55+.12*sin(q.y*70.)*(1.-smoothstep(.01,.08,px)))*(.7*(1.-uNight*.95)+lit*.6);
          float fr=pow(1.-clamp(dot(V,N0),0.,1.),4.), bar=max(1.-smoothstep(.03,.03+px,abs(q.x-(w0.x+w1.x)*.5)),st>.5&&!shop?1.-smoothstep(.03,.03+px,abs(q.y-(w0.y+w1.y)*.5)):0.); bar=max(bar,1.-smoothstep(.05,.05+px,min(min(q.x-w0.x,w1.x-q.x),min(q.y-w0.y,w1.y-q.y)))); bar*=st<.5?.75:1.;
          vec3 tint=st<.5?mix(vec3(.30,.42,.46),mix(vec3(.24,.30,.36),vec3(.44,.40,.34),step(.66,fract(sd*3.3))),step(.33,fract(sd*3.3))):vec3(.10); float gl=win*(1.-bar);
          if(st>3.5&&!shop){ c=mix(c,vec3(.035),win); ro=.9; }
          else { c=mix(mix(c,st<.5?vec3(.12,.125,.13):vec3(.16,.15,.14),win),st<.5?tint:vec3(.025),gl); me=(st<.5?.72:.0)*gl; /*ru-2*/ro=mix(ro,st<.5?.10:.07,win); em=inside*gl*(1.-fr)*(st<.5?.42:.85); nn=normalize(mix(nn,N0+(T*(r0-.5)+up*(r2-.5))*.022+(T*(vn(vF.xy*.7)-.5))*.012,win)); }
        }
      }
      float k=smoothstep(.45,1.6,px); if(k>0.){ vec3 avg=mix(tone*(.80+.36*big),st<.5?vec3(.27,.34,.37):vec3(.06),cover); c=mix(c,avg,k); ro=mix(ro,mix(.8,.16,st<.5?.9:cover),k); me=mix(me,st<.5?.6:.0,k); em*=1.-k; nn=normalize(mix(nn,N0,k)); }
    } else if(st<.5){ c=vec3(.16,.18,.19); me=.5; ro=.35; }
    // balconies: a slab, a rail and its shadow
    if(st>2.5&&st<3.5&&!shop&&!blank&&v>gh+fh*.9&&hash1bal>.0){ float slab=1.-smoothstep(.20,.20+px,f.y), rail=step(.20,f.y)*(1.-smoothstep(1.15,1.15+px,f.y)), bars=mix(step(.72,fract(f.x*7.)),.28,smoothstep(.04,.14,px)), cap=step(1.05,f.y)*step(f.y,1.15); float kk=max(slab,rail*max(bars,cap)); c=mix(c,slab>.5?tone*1.12:mix(tone*1.1,vec3(.22,.24,.25),step(.5,fract(sd*5.))),kk); em*=1.-kk; me*=1.-kk; ro=mix(ro,.7,kk); nn=normalize(mix(nn,N0,kk)); }
    // shop signs and awnings
    if(shop){ float s=smoothstep(3.42,3.46,v)*(1.-smoothstep(4.22,4.26,v)); vec3 k1=.5+.5*cos(6.283*(r1+vec3(0.,.33,.67))); k1=mix(vec3(dot(k1,vec3(.33))),k1,.55)*.45+.03; float letter=step(.35,h1(floor(vec2(u*5.5,0.))+sd*3.+cell.x))*step(3.66,v)*step(v,4.02)*step(.12,fract(u*5.5))*step(cw*.18,f.x)*step(f.x,cw*.82); if(!(L<1.8)){ c=mix(c,mix(k1,vec3(.85,.80,.70),letter*(1.-smoothstep(.05,.2,px))),s); em+=letter*s*vec3(1.,.82,.55)*.55*step(.4,r2); ro=mix(ro,.5,s); me*=1.-s; } }
    aoK=mix(.42,1.,smoothstep(0.,22.,vWp.y)); }
  /*ru-3*/diffuseColor.rgb=min(c,vec3(.82)); roughnessFactor=ro; metalnessFactor=me; normal=normalize((viewMatrix*vec4(nn,0.)).xyz); totalEmissiveRadiance+=em; }`.replaceAll('hash1bal', 'r2');

const GROUND = `
  { vec2 p=vWp.xz; vec4 g=(texture2D(uG,vUvG)*255.-128.)/6.; if(g.a<0.) discard; float rd=g.r+(vn(p*1.3)-.5)*.06, px=max(length(fwidth(p)),.001), nearK=1.-smoothstep(.04,.35,px), big=fbm(p*.045), mid=fbm(p*.31), ro=.92; vec3 c, nt=vec3(0.,0.,1.); vec2 q=mat2(.8,.6,-.6,.8)*p;
    if(rd<0.){ vec3 a=mix(scan(p/3.2,0.),scan(q/5.1,1.),smoothstep(.45,.62,mid)); c=vec3(.082,.080,.079)*mix(vec3(1.),a,nearK*.85+.15)*(.74+.5*big);
      float wheel=smoothstep(.8,.2,abs(fract((-rd)/3.3)-.5)*2.); c*=1.-.10*wheel; float pat=step(.74,vn(floor(p*.17)+.5+floor(q*.09)*3.)); c*=1.-.22*pat*(1.-smoothstep(.3,1.5,px));
      float cr=abs(vn(p*.55+vn(p*1.7)*1.3)-.5), cr2=abs(vn(q*.21+9.+vn(q*.9))-.5); c*=1.-.55*smoothstep(.012,.0,cr)*nearK*step(.42,big); c*=1.-.60*smoothstep(.010,.004,cr2)*nearK;       // cracks and tar lines
      float oil=smoothstep(.70,.86,vn(p*.9+31.)); c*=1.-.35*oil; ro=mix(.90,.55,oil*.6); float gut=smoothstep(-.55,-.05,rd); c*=1.-.38*gut; float wet=smoothstep(.60,.72,fbm(p*.12+50.))*smoothstep(-2.6,-.3,rd); c*=1.-.5*wet; ro=mix(ro,.06,wet); nt=mix(texture(uN,vec3(p/3.2,0.)).xyz*2.-1.,vec3(0.,0.,1.),wet); }
    else if(g.g<0.&&rd>.25){ float m=vn(p*.5)*.6+vn(p*3.)*.4; c=mix(vec3(.060,.095,.026),vec3(.13,.125,.050),smoothstep(.45,.85,big+m*.25))*mix(vec3(1.),scan(p/2.2,4.),nearK); c=mix(c,vec3(.17,.125,.085)*scan(p/3.,3.),smoothstep(-.5,-.05,g.g+(m-.5)*.5)); nt=texture(uN,vec3(p/2.2,4.)).xyz*2.-1.; }
    else if(g.b<0.){ float soak=1.-smoothstep(1.,6.5,g.a+(vn(p*.16)-.5)*4.+(vn(p*.9)-.5)*.8), line=smoothstep(.55,.0,abs(g.a-6.8+(vn(p*.16)-.5)*4.))*step(.45,vn(p*2.3)); c=vec3(.50,.42,.30)*scan(p/3.4,3.)*(.85+.25*big)*mix(1.,.46,soak)*(1.-.5*line*nearK); ro=mix(ro,.22,soak*soak); nt=mix(texture(uN,vec3(p/3.4,3.)).xyz*2.-1.,vec3(0.,0.,1.),soak*.85); }      // wet near the water, a line of weed where the last wave stopped
    else { float walk=1.-smoothstep(4.6,4.7,rd); vec2 s=fract(p/1.52); float j=min(min(s.x,1.-s.x),min(s.y,1.-s.y))*1.52, joint=(1.-smoothstep(.008,.02+px,j))*nearK, tn=h1(floor(p/1.52)); vec3 slab=vec3(.33,.315,.29)*(.86+.2*tn)*mix(vec3(1.),scan(p/3.,2.),nearK*.7), lot=mix(vec3(.24,.23,.215),vec3(.12,.118,.115),step(.55,vn(p*.028+3.)))*mix(vec3(1.),scan(q/3.,1.),nearK*.8);
      c=mix(lot,slab*(1.-.45*joint),walk)*(.76+.42*big); float gum=smoothstep(.10,.05,length(fract(p*1.1)-vec2(h1(floor(p*1.1)),h1(floor(p*1.1)+7.))*.8-.1))*step(.55,h1(floor(p*1.1)+3.)); c*=1.-.45*gum*nearK*walk; c*=1.-.25*smoothstep(.5,.8,mid); nt=texture(uN,vec3(p/3.,2.)).xyz*2.-1.;
      float kerb=1.-smoothstep(.17,.17+px,rd); c=mix(c,vec3(.40,.385,.36)*(.8+.3*mid),kerb); c*=1.-.35*(1.-smoothstep(.0,.05+px,abs(rd-.19))); }
    vec3 nn=normalize(vec3(nt.x*.7*nearK,1.,-nt.y*.7*nearK)); aoK=.8; diffuseColor.rgb=c; roughnessFactor=ro; metalnessFactor=0.; normal=normalize((viewMatrix*vec4(nn,0.)).xyz); }`;

export function createMetro({ scene, mobile, maps, leaf = null, palm = null }) {
  const group = new THREE.Group(); group.name = 'metro'; group.matrixAutoUpdate = false; scene.add(group);
  const cities = {}, shared = { uNight: { value: 0 }, uD: { value: maps.wall[0] }, uN: { value: maps.wall[1] } }, sharedG = { uNight: shared.uNight, uD: { value: maps.ground[0] }, uN: { value: maps.ground[1] } };
  function surface(kind, code, uniforms, ruin = false) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: kind === 'wall', roughness: 1, metalness: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp, vWn; ${kind === 'wall' ? 'attribute vec4 aF, aS; varying vec4 vF; flat varying vec4 vS;' : 'varying vec2 vUvG;'}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n/*ru-v*/vWp=(modelMatrix*vec4(transformed,1.)).xyz; vWn=mat3(modelMatrix)*normal; ${kind === 'wall' ? 'vF=aF; vS=aS;' : 'vUvG=uv;'}`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vWp, vWn; ${kind === 'wall' ? 'varying vec4 vF; flat varying vec4 vS;' : 'varying vec2 vUvG; uniform sampler2D uG;'}\n${NOISE}\nfloat aoK=1.;\nvoid main() {`)
        .replace('#include <normal_fragment_maps>', code).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse*=aoK; reflectedLight.indirectSpecular*=aoK;');
      if (ruin) ruinPatch(s, { mobile, id: 'floor(color.a*255.+.5)', full: { '/*ru-0*/': 'ruCut(vWp);\n', '/*ru-1*/': 'ruF=vec3(vS.z,vRq.y-v+gh,vRq.y-v); ruM=layer>5.5&&layer<7.5?1.:0.; ', '/*ru-2*/': 'ruG=gl; ruP=r2*.6+r1*.4; ruE=min(min(q.x-w0.x,w1.x-q.x),min(q.y-w0.y,w1.y-q.y)); ', '/*ru-3*/': 'ruin(vRq,-V,N0,px,c,nn,ro,me,em,aoK,.28); ' } });
    };
    m.customProgramCacheKey = () => 'metro-' + kind + ruin; return m;
  }
  const wallMat = surface('wall', WALL, shared), paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), quayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 });
  const nearMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .15 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#8a8478', emissive: '#ffb062', emissiveIntensity: .15, roughness: .4 }), bulbGeo = new THREE.BoxGeometry(.24, .05, .62).translate(0, 8.34, 2.4);
  // the same walls and street fronts, able to show damage (ruin.js puts them on the blocks that need it)
  const ID = 'floor(color.a*255.+.5)', HEAD = 'attribute vec4 color;', twins = [[wallMat, surface('wall', WALL, shared, true), ruinDepth({ mobile, id: ID, head: HEAD })], [nearMat, ruinTwin(nearMat, { mobile, id: ID }), null]]; twins[1][2] = twins[0][2];
  const marks = createLandmarks(); const poleMat = new THREE.MeshStandardMaterial({ color: '#3b4145', roughness: .5, metalness: .6 });

  /* --------------------------------------------------------------- geometry store */
  const free = (g) => (mobile ? letGo(g) : g);
  const finish = (b, mat, cast) => { const m = new THREE.Mesh(free(b), mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; return m; };
  const meshOf = (g, mat, cast) => finish(buildGeo(flatten(g)), mat, cast);
  const R = mobile ? { wall: 230, paint: 300, near: 90 } : { wall: 560, paint: 600, near: 210 };
  /** an outline without its small steps */
  function plain(P, tol) { if (P.length < 5) return P; let Q = P.slice(); for (let again = true; again && Q.length > 4;) { again = false; let bi = -1, bd = tol; for (let i = 0; i < Q.length; i++) { const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length], L = Math.hypot(c.x - a.x, c.y - a.y) || 1e-6, d = Math.abs((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / L; if (d < bd) { bd = d; bi = i; } } if (bi >= 0) { Q.splice(bi, 1); again = true; } } return Q; }
  let num = 0;      // the number of the building being put up: every corner carries it, so one building can be moved or hidden inside a whole block
  function wall(g, ax, az, bx, bz, y0, y1, base, H, col, st) {
    const L = Math.hypot(bx - ax, bz - az); if (L < .05) return; const nx = (bz - az) / L, nz = -(bx - ax) / L, k = g.p.length / 3;
    g.k.push(num, num, num, num); g.p.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az); for (let q = 0; q < 4; q++) { g.n.push(nx, 0, nz); g.c.push(...col); g.s.push(...st); } g.f.push(0, y0 - base, L, H, L, y0 - base, L, H, L, y1 - base, L, H, 0, y1 - base, L, H); g.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  function roof(g, P, y, col, st, peak = 0, c = null) {
    const k = g.p.length / 3; if (peak && c) { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y), nx = (b.y - a.y) / L, nz = -(b.x - a.x) / L, q = g.p.length / 3; g.p.push(a.x, y, a.y, b.x, y, b.y, c[0], y + peak, c[1]); g.k.push(num, num, num); for (let j = 0; j < 3; j++) { g.n.push(nx * .6, .8, nz * .6); g.c.push(...col); g.s.push(...st); g.f.push(j * L / 2, 0, L, 1); } g.i.push(q, q + 2, q + 1); } return; }
    const T = THREE.ShapeUtils.triangulateShape(P, []); for (const p of P) { g.k.push(num); g.p.push(p.x, y, p.y); g.n.push(0, 1, 0); g.c.push(...col); g.s.push(...st); g.f.push(p.x, p.y, 1, 1); }
    for (const [a, b, d] of T) { const A = P[a], B = P[b], D = P[d], up = (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) < 0; g.i.push(k + a, k + (up ? b : d), k + (up ? d : b)); }
  }
  function block(g, x, z, w, d, h, y, rot, col, st) { const s = Math.sin(rot), c = Math.cos(rot), P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => new THREE.Vector2(x + (a * c - b * s) / 2, z + (a * s + b * c) / 2)); for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; wall(g, a.x, a.y, b.x, b.y, y, y + h, y, h, col, st); } roof(g, P, y + h, col, st); }
  function flat(g, ax, az, bx, bz, w, y, col, y2 = y) { const L = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / L * w / 2, nz = -(bx - ax) / L * w / 2, k = g.p.length / 3; g.p.push(ax + nx, y, az + nz, bx + nx, y2, bz + nz, bx - nx, y2, bz - nz, ax - nx, y, az - nz); for (let i = 0; i < 4; i++) { g.n.push(0, 1, 0); g.c.push(...col); } g.i.push(k, k + 2, k + 1, k, k + 3, k + 2); }

  const colour = new THREE.Color(), rgb = (h) => { colour.set(h); return [colour.r, colour.g, colour.b]; };
  const TONES = { nyc: ['#8d4f3c', '#a5735a', '#b79a7c', '#c9b799', '#8a7a6a', '#6f4436', '#b0a79a', '#d2c6b0'], miami: ['#efe6d8', '#f1d9c6', '#d9e4e0', '#f3e7c4', '#e7c7bb', '#cfdbe2', '#f5f1ea', '#dcd3c4'], la: ['#cbb79a', '#d9c9ac', '#b79f86', '#e2d7c3', '#a98a72', '#c4bcb0', '#e8dcc6', '#9c6b54'] }; TONES.midtown = TONES.nyc;
  function styleOf(id, b, i) {
    const [, H, , tint, mat, year, use] = b, h = H / 10, r = hash(i, 3), A = CITIES[id], tone = (A.tones || TONES[id])[Math.floor(hash(i, 9) * 8)]; let st, layer = 1, fh = 3.6;
    if (use === 3) st = 4; else if (mat === 1) st = 0; else if (mat === 2) { st = 1; layer = 6; } else if (mat === 3) { st = 1; layer = 5; }
    else if (A.tones) { if (h > 45) st = r < A.tall ? 0 : r < A.tall + A.deck || use === 1 ? 3 : 2; else if (h > 24) st = r < A.deck ? 3 : r < .6 ? 1 : r < .85 ? 2 : 0; else st = 1; if (st === 1) { const q = hash(i, 13); layer = q < A.brick ? 6 : q < A.brick + A.stone ? 5 : q < .85 ? 1 : 7; } }
    else if (h > 70) { if (year && year < 1948) { st = 1; layer = 5; } else st = id === 'miami' && use === 1 ? 3 : r < .62 ? 0 : 2; }
    else if (id === 'miami') st = r < .5 ? 3 : r < .75 ? 1 : 2; else if (h < 32) { st = 1; layer = id === 'nyc' || id === 'midtown' ? (r < .7 ? 6 : 7) : r < .35 ? 6 : r < .7 ? 1 : 7; } else st = r < .6 ? 1 : r < .8 ? 2 : 0;
    if (!A.tones && st === 1 && layer === 1 && r > .55) layer = 5; if (st === 0) fh = 4; if (st === 3) fh = 3.2;
    let c = rgb(tint || (layer === 6 && st === 1 ? ['#8d4a38', '#7c4334', '#9a5a43', '#a8705a'][Math.floor(r * 40) % 4] : tone)); const l = Math.max(...c); if (l > .7) c = c.map((v) => v * .7 / l); if (l < .06) c = c.map((v) => v + .06);
    return [c, [st, r, fh, layer]];
  }

  /* small things: a turned box anywhere, and what stands on pavements and hangs on walls */
  function bit(g, x, y, z, w, h, d, r, c, tilt = 0) {      // tilt: how far the front edge drops
    const s = Math.sin(r), k = Math.cos(r), P = []; for (const [a, b, e] of [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]]) P.push([x + (k * a * w + s * e * d) / 2, y + b * h - (e > 0 ? tilt : 0), z + (-s * a * w + k * e * d) / 2]);
    const F = (a, b, c2, d2, n, m = 1) => { const q = g.p.length / 3; for (const i of [a, b, c2, d2]) { g.k.push(num); g.p.push(...P[i]); g.n.push(n[0] * k + n[2] * s, n[1], -n[0] * s + n[2] * k); g.c.push(c[0] * m, c[1] * m, c[2] * m); } g.i.push(q, q + 1, q + 2, q, q + 2, q + 3); };
    F(4, 7, 6, 5, [0, 1, 0]); F(0, 1, 2, 3, [0, -1, 0], .5); F(3, 2, 6, 7, [0, 0, 1]); F(1, 0, 4, 5, [0, 0, -1]); F(2, 1, 5, 6, [1, 0, 0]); F(0, 3, 7, 4, [-1, 0, 0]);
  }
  const AWN = ['#7b1f1c', '#1d4a3a', '#22385c', '#6d5a2c', '#2c2c2e', '#7a3f1b'].map((h) => new THREE.Color(h)).map((c) => [c.r, c.g, c.b]), IRON = [.045, .048, .05];
  async function furnish(C, D, chunk, order, done) {
    C.doorSites = []; const nyc = C.id === 'nyc' || C.id === 'midtown';
    for (const i of order) { const b = C.blds[i]; num = b.g.id; if (b.lo > 1 || b.h < 7 || C.hidden.has(i)) { await done(i); continue; } const P = b.P, st = D.buildings[i][4];
      for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length], L = Math.hypot(q.x - p.x, q.y - p.y); if (L < 6) continue; const tx = (q.x - p.x) / L, tz = (q.y - p.y) / L, nx = tz, nz = -tx, mx = (p.x + q.x) / 2, mz = (p.y + q.y) / 2, ox = mx + nx * 3, oz = mz + nz * 3, rd = road(C, ox, oz); if (rd < .2 || rd > 9 || sea(C, ox, oz) < 1) continue; const h = Math.atan2(nx, nz), g = chunk(mx, mz).near, r = hash(i, k + 60);
        if (b.h > 9 && L > 8) C.doorSites.push({ x: mx, z: mz, nx, nz, tx, tz, h, L, b, rd });
        // awnings over some of the shops
        if (b.h > 9 && r > .45) { const n = Math.max(1, Math.round(L / 4.8)), w = L / n, col = AWN[Math.floor(r * 97) % 6]; for (let j = 0; j < n; j++) if (hash(i * 3 + j, k) > .4) { const o = (j + .5) * w - L / 2; bit(g, mx + tx * o + nx * .75, 3.35, mz + tz * o + nz * .75, w * .86, .05, 1.5, h, col, .7); bit(g, mx + tx * o + nx * 1.5, 2.45, mz + tz * o + nz * 1.5, w * .86, .24, .03, h, col); } }
        // iron fire escapes down the fronts of low brick houses
        if (nyc && b.h > 11 && b.h < 34 && r < .3 && L < 40) { const fh = 3.6, o = (hash(i, k + 5) - .5) * (L - 5), cx = mx + tx * o + nx * .62, cz = mz + tz * o + nz * .62; for (let y = 4.6 + fh, f = 0; y < b.h - 2; y += fh, f++) { bit(g, cx, y, cz, 3.6, .06, 1.1, h, IRON); for (const hh of [.5, 1]) bit(g, cx + nx * .53, y + hh, cz + nz * .53, 3.6, .035, .035, h, IRON); for (const e of [-1.78, 1.78]) { bit(g, cx + tx * e, y + .5, cz + tz * e, .035, .035, 1.1, h, IRON); bit(g, cx + tx * e, y + 1, cz + tz * e, .035, .035, 1.1, h, IRON); bit(g, cx + tx * e + nx * .53, y, cz + tz * e + nz * .53, .045, 1.04, .045, h, IRON); } for (let s = 0; s < 6; s++) { const u = (s + .5) / 6, e = (f % 2 ? 1 : -1) * (1.5 - u * 2.6); bit(g, cx + tx * e + nx * .12, y - fh + u * fh, cz + tz * e + nz * .12, .34, .035, .5, h, IRON); } } }
        if (st !== 1 && b.h > 14 && r > .3) for (let y = 8, f = 0; y < Math.min(b.h - 3, 40); y += 3.6, f++) for (let e = 0; e < L / 9; e++) if (hash(i + e * 7, f + k) > .72) { const o = (hash(i + e, f) - .5) * (L - 2); bit(g, mx + tx * o + nx * .22, y, mz + tz * o + nz * .22, .62, .42, .5, h, [.42, .42, .40]); }      // window air conditioners
      } num = 0; await done(i); }
  }
  /** every wall that stands on a street: where doors can be */
  async function wallsOf(C) {
    const out = []; for (let i = 0; i < C.blds.length; i++) { if (i % 150 === 149) await rest(); const b = C.blds[i]; if (b.lo > 1 || b.h < 4 || C.hidden.has(i)) continue; const P = b.P;
      for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length], L = Math.hypot(q.x - p.x, q.y - p.y); if (L < 3.4) continue; const tx = (q.x - p.x) / L, tz = (q.y - p.y) / L, nx = tz, nz = -tx, x = (p.x + q.x) / 2, z = (p.y + q.y) / 2, rd = road(C, x + nx * 3, z + nz * 3); if (rd < .2 || rd > 12 || sea(C, x + nx * 3, z + nz * 3) < 1) continue; out.push({ x, z, nx, nz, tx, tz, h: Math.atan2(nx, nz), L, b, rd }); } }
    return out;
  }
  const chunk0 = (C) => C.chunkOf;
  function street(C, chunk) {
    // kerb furniture: hydrants, bins, benches, post boxes, meters, bus shelters, news boxes
    const RED = [.36, .035, .02], GREEN = [.03, .10, .06], BLUE = [.03, .07, .22], STEEL = [.30, .31, .32], WOOD = [.20, .12, .065], YEL = [.55, .38, .03]; let run = 7;
    for (const R of C.roads) { if (R.w < 6.5 || /motor|trunk|link|pedestrian/.test(R.kind)) continue; for (let k = 1; k < R.P.length; k++) { const [ax, az] = R.P[k - 1], [bx, bz] = R.P[k], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L; for (; run < L; run += 8.5) { const s = hash(run, R.id) > .5 ? 1 : -1, o = R.w / 2 + .75, x = ax + dx * run + dz * o * s, z = az + dz * run - dx * o * s, rd = road(C, x, z), r = hash(x, z); if (rd < .35 || rd > 1.6 || sea(C, x, z) < 1 || solidAt(C, x, z, .8)) continue; const g = chunk(x, z).near, h = Math.atan2(-dz * s, dx * s), y = .0;
      if (r < .14) { const c = C.id === 'la' ? YEL : RED; bit(g, x, y, z, .30, .12, .30, h, c); bit(g, x, y + .12, z, .22, .46, .22, h, c); bit(g, x, y + .58, z, .15, .12, .15, h, c); bit(g, x, y + .36, z, .42, .13, .13, h, c); }
      else if (r < .34) { bit(g, x, y, z, .56, .95, .56, h, r < .24 ? GREEN : IRON); bit(g, x, y + .95, z, .62, .07, .62, h, IRON); }
      else if (r < .46) { for (const e of [-.7, .7]) bit(g, x + dx * e, y, z + dz * e, .07, .45, .45, h, IRON); for (const e of [-.16, 0, .16]) bit(g, x + dz * s * e, y + .45, z - dx * s * e, 1.8, .045, .12, h, WOOD); for (const e of [.62, .80]) bit(g, x + dz * s * -.24, y + e, z - dx * s * -.24, 1.8, .11, .04, h, WOOD); }
      else if (r < .54) { bit(g, x, y + .12, z, .56, .98, .52, h, BLUE); bit(g, x, y + 1.1, z, .50, .14, .46, h, BLUE); for (const e of [-.2, .2]) bit(g, x + dx * e, y, z + dz * e, .06, .12, .4, h, IRON); }
      else if (r < .78) { bit(g, x, y, z, .06, 1.15, .06, h, STEEL); bit(g, x, y + 1.15, z, .17, .30, .12, h, STEEL); }
      else if (r < .86) for (let e = 0; e < 3; e++) { bit(g, x + dx * (e - 1) * .52, y + .1, z + dz * (e - 1) * .52, .44, .95, .40, h, [RED, BLUE, YEL][(e + Math.floor(r * 100)) % 3]); }
      else if (r > .965 && R.w > 9) { const px = x + dz * s * .7, pz = z - dx * s * .7; for (const e of [-1.7, 1.7]) for (const f of [-.6, .6]) bit(g, px + dx * e + dz * s * f, y, pz + dz * e - dx * s * f, .07, 2.45, .07, h, STEEL); bit(g, px, y + 2.45, pz, 3.8, .1, 1.5, h, STEEL); bit(g, px + dz * s * .6, y + .3, pz - dx * s * .6, 3.3, 2, .03, h, [.10, .13, .14]); bit(g, px + dz * s * .35, y + .45, pz - dx * s * .35, 2.4, .05, .35, h, WOOD); }
    } run -= L; } }
    // places you can go into: a shop, a second one, an armourer and a flat of your own, each with a real door on a real street
    const names = ['store', 'weapons', 'store', 'safehouse'].map((k, i) => [k, CITIES[C.id].shops[i]]), used = []; C.doors = [];
    const c0 = streetNearIn(C, C.at.x, C.at.z) || C.at; names.forEach(([kind, name], n) => { let best = null, bd = 1e9; for (const s of C.doorSites) { if (s.rd > 7 || s.L > 60) continue; let d = Math.abs(Math.hypot(s.x - c0.x, s.z - c0.z) - 45 - n * 85); for (const u of used) if (Math.hypot(u.x - s.x, u.z - s.z) < 60) d += 500; if (solidAt(C, s.x + s.nx * 1.5, s.z + s.nz * 1.5, .6)) d += 900; if (d < bd) { bd = d; best = s; } } if (!best) return; used.push(best); entrance(C, best, name, kind, n); });
  }
  function entrance(C, s, name, kind, n) {
    const g = chunk0(C)(s.x, s.z).near, { x, z, nx, nz, tx, tz, h } = s, at = (a, o) => [x + tx * a + nx * o, z + tz * a + nz * o], T = [.05, .055, .06], leaf = kind === 'safehouse' ? [.16, .07, .035] : kind === 'weapons' ? [.07, .09, .07] : [.03, .12, .09], B = (a, y, o, w, hh, d, c) => { const [px, pz] = at(a, o); bit(g, px, y, pz, w, hh, d, h, c); };
    B(0, 0, .16, 2.7, 3.3, .30, [.30, .285, .26]); B(0, .06, .33, 1.24, 2.35, .10, leaf); for (const e of [-1, 1]) B(e * .84, 0, .36, .24, 2.75, .18, T); B(0, 2.6, .36, 1.9, .18, .2, T); B(0, 0, .75, 2.2, .08, 1.0, [.32, .31, .29]); B(.45, 1.0, .41, .05, .34, .06, [.6, .5, .3]); B(0, .35, .39, .8, .62, .03, leaf.map((v) => v * .6)); B(0, 1.25, .39, .8, .85, .03, [.04, .05, .055]);
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const q = c.getContext('2d'); q.fillStyle = ['#13241f', '#1b1b1d', '#2a1512', '#14202e'][n % 4]; q.fillRect(0, 0, 512, 96); q.strokeStyle = '#d9c79a'; q.lineWidth = 4; q.strokeRect(7, 7, 498, 82); q.fillStyle = '#f0e4c4'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '700 46px Georgia, serif'; q.fillText(name, 256, 51, 470); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.BoxGeometry(3.4, .64, .12), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffe6bd', emissiveIntensity: .5, roughness: .5 })), [mx, mz] = at(0, .48); m.position.set(mx, 3.05, mz); m.rotation.y = h; m.castShadow = true; m.userData.reach = 260; m.updateMatrix(); m.matrixAutoUpdate = false; m.geometry.computeBoundingSphere(); m.userData.at = [mx, mz]; C.group.add(m);
    const [dx, dz] = at(0, 1.2), [lx, lz] = at(0, 1.1); (C.lampPts ||= []).push(lx, 3.3, lz); C.doors.push({ id: `${C.id}-${kind}-${n}`, kind, name, x: dx, z: dz, h });
  }
  const streetNearIn = (C, x, z) => { let b = null, bd = 1e9; for (const R of C.roads) { if (R.w < 9 || /motor|trunk|link|pedestrian|service/.test(R.kind)) continue; for (const [a, c] of R.P) { const d = Math.hypot(a - x, c - z); if (d < bd) { bd = d; b = { x: a, z: c }; } } } return b; };
  /* --------------------------------------------------------------- one city */
  async function build(id) {
    const at = SITES[id], res = await fetch(`./assets/metro/${id}.bin`); if (!res.ok) throw new Error('metro ' + id + ' ' + res.status);
    const raw = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), len = new DataView(raw.buffer).getUint32(0, true), D = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + len))), field = raw.slice(4 + len), [W, Hh, M] = D.map, [X, Z] = D.half;
    const C = { id, name: D.name, at, X, Z, W, H: Hh, M, field, group: new THREE.Group(), grid: new Map(), blds: [], roads: [], ready: false, chunks: [], x0: at.x - X, x1: at.x + X, z0: at.z - Z, z1: at.z + Z }; C.group.matrixAutoUpdate = false; group.add(C.group);
    const wx = (v) => v / 10 + at.x, wz = (v) => v / 10 + at.z, stores = new Map(), chunk = (x, z) => { const k = Math.floor((x - at.x) / CHUNK) + ',' + Math.floor((z - at.z) / CHUNK); let s = stores.get(k); if (!s) stores.set(k, s = { wall: store(), shell: store(), paint: store(), near: store(), trees: [], lamps: [] }); return s; };
    for (let i = 0; i < W * Hh * 4; i += 4) field[i + 3] = Math.max(field[i + 3], Math.min(255, 256 - field[i] + 9));      // every street carries its own ground, so a road over water is a causeway and never a gap
    C.chunkOf = chunk; C.parts = [];
    // each part of a block is squeezed as soon as it is finished and then waits; update() opens the ones near you. The plain shells are always there
    const KIND = { wall: [wallMat, true, R.wall], paint: [paintMat, false, R.paint], near: [nearMat, true, R.near] };
    const flush = async (s, k) => { let shell = null; if (k === 'wall' && s.shell.i.length) { shell = meshOf(s.shell, wallMat, false); shell.name = 'metro shell'; C.group.add(shell); } if (s[k].i.length) { const [mat, cast, reach] = KIND[k]; C.parts.push({ k, mat, cast, reach, shell, q: await squeeze(flatten(s[k])), mesh: null, busy: false }); } };
    // buildings are worked through block by block, so only one block is ever held in full
    const mid = (b) => { let x = 0, z = 0, n = b[0].length / 2; for (let k = 0; k < n; k++) { x += b[0][k * 2] / n; z += b[0][k * 2 + 1] / n; } return chunk(wx(x), wz(z)); }, home = D.buildings.map(mid), blocks = new Map(); home.forEach((s, i) => { let l = blocks.get(s); if (!l) blocks.set(s, l = []); l.push(i); }); const order = [...blocks.values()].flat(), last = new Set([...blocks.values()].map((l) => l[l.length - 1]));
    // ground picture and one flat sheet that shows it; water is cut out of it
    const tex = new THREE.DataTexture(field, W, Hh); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;  C.ground = tex;
    const gm = surface('ground', GROUND, { ...sharedG, uG: { value: tex } }), gg = new THREE.PlaneGeometry(2 * X, 2 * Z, 8, 8).rotateX(-Math.PI / 2), uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); gg.translate(at.x, 0, at.z); const land = new THREE.Mesh(gg, gm); land.receiveShadow = true; land.matrixAutoUpdate = false; land.name = 'metro ground'; C.group.add(land);
    // buildings
    C.hidden = new Set();      // the famous ones are modelled by hand: the plain blocks where they stand are left out of the picture, but still stop you
    const famous = marks.has(id) ? marks.build(id) : null, hidden = C.hidden; if (famous) { const m = new THREE.Mesh(famous.geo, marks.mat); m.name = 'metro landmarks'; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; C.group.add(m); }
    C.groups = houses(D.buildings, wx, wz, C); if (famous) C.blds.forEach((b, i) => { for (const [x, z, R, top] of famous.clear) if (Math.hypot(b.cx - x, b.cz - z) < R) { hidden.add(i); if (top && b.h > top) { if (b.lo >= top) b.lo = b.h = top; else b.h = top; } } });
    for (const i of order) {
      const b = D.buildings[i], P = []; for (let k = 0; k < b[0].length; k += 2) P.push(new THREE.Vector2(wx(b[0][k]), wz(b[0][k + 1]))); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, cx = 0, cz = 0; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.y); z1 = Math.max(z1, p.y); cx += p.x / P.length; cz += p.y / P.length; }
      const h = b[1] / 10, lo = b[2] / 10, B = C.blds[i], [col, st] = styleOf(id, b, i), cell = chunk(cx, cz), g = cell.wall, H = h - lo, span = Math.min(x1 - x0, z1 - z0); num = B.g.id; B.col = colour.setRGB(...col).getHex(); B.st = st; B.use = b[6] || 0; B.i = i;
      for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let c = Math.floor(z0 / CELL); c <= Math.floor(z1 / CELL); c++) { const k = a * 65536 + c; let l = C.grid.get(k); if (!l) C.grid.set(k, l = []); l.push(B); }
      if (hidden.has(i)) { if (last.has(i)) await flush(home[i], 'wall'); continue; }
      const lip = b[7] === 0 && span > 7 ? .9 : 0; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; wall(g, p.x, p.y, q.x, q.y, lo, h + lip, lo, H + lip, col, st); if (lip) wall(g, q.x, q.y, p.x, p.y, h, h + lip, h, lip, col, [-2, st[1], 0, 0]); }
      const rc = [.20, .195, .185].map((v) => v * (.6 + hash(i, 5) * .9)), rs = [-1, st[1], 0, 0]; if (b[7]) { roof(g, P, h, b[7] === 2 ? [.18, .30, .27] : [.24, .15, .11], rs, clamp(span * (b[7] === 2 ? .5 : .28), 1.5, 24), [cx, cz]); } else roof(g, P, h, rc, rs);
      if (h > 5) { const O = plain(P, span > 30 ? 2.2 : 1.4); for (let k = 0; k < O.length; k++) { const p = O[k], q = O[(k + 1) % O.length]; wall(cell.shell, p.x, p.y, q.x, q.y, lo, h, lo, H, col, st); } if (b[7]) roof(cell.shell, O, h, b[7] === 2 ? [.18, .30, .27] : [.24, .15, .11], rs, clamp(span * (b[7] === 2 ? .5 : .28), 1.5, 24), [cx, cz]); else roof(cell.shell, O, h, rc, rs); }
      // machines, stair houses, tanks on flat roofs
      if (!b[7] && span > 11) { const n = Math.min(6, 1 + Math.floor((x1 - x0) * (z1 - z0) / 260)), rot = Math.atan2(P[1].y - P[0].y, P[1].x - P[0].x); for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * (.18 + .64 * hash(i, k + 20)), z = z0 + (z1 - z0) * (.18 + .64 * hash(i, k + 40)); if (!within(P, x, z) || edge(P, x, z) < 2.4) continue; const big = k === 0; block(g, x, z, big ? 5 : 1.6 + hash(i, k) * 2, big ? 4 : 1.4 + hash(i, k + 3) * 1.4, big ? 3 : 1.1 + hash(i, k + 7), h, rot, big ? col.map((v) => v * .85) : [.36, .37, .37], [-2, hash(i, k), 0, 0]); }
        if ((id === 'nyc' || id === 'midtown') && h < 75 && hash(i, 77) > .45) { const x = cx + (hash(i, 78) - .5) * span * .3, z = cz + (hash(i, 79) - .5) * span * .3; if (within(P, x, z) && edge(P, x, z) > 2.6) { const R = 1.7, w = [.24, .15, .09], S = [-2, .3, 0, 0], ring = Array.from({ length: 12 }, (_, k) => new THREE.Vector2(x + Math.cos(k * Math.PI / 6) * R, z + Math.sin(k * Math.PI / 6) * R)); for (let k = 0; k < 12; k++) { const p = ring[k], q = ring[(k + 1) % 12]; wall(g, p.x, p.y, q.x, q.y, h + 3, h + 6.4, h + 3, 3.4, w, S); } roof(g, ring, h + 6.4, w.map((v) => v * .7), S, 1.3, [x, z]); for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) block(g, x + a, z + c, .18, .18, 3, h, 0, [.12, .12, .12], S); } } }
      if (last.has(i)) await flush(home[i], 'wall');
    } num = 0;
    await furnish(C, D, chunk, order, (i) => last.has(i) && flush(home[i], 'near')); await rest();
    // streets: lane paint, stop lines, zebra crossings, lamps; kept clear of the junctions
    const segs = new Map(), put = (s) => { for (let a = Math.floor((Math.min(s.ax, s.bx) - 14) / 30); a <= Math.floor((Math.max(s.ax, s.bx) + 14) / 30); a++) for (let c = Math.floor((Math.min(s.az, s.bz) - 14) / 30); c <= Math.floor((Math.max(s.az, s.bz) + 14) / 30); c++) { const k = a * 65536 + c; let l = segs.get(k); if (!l) segs.set(k, l = []); l.push(s); } };
    D.roads.forEach((r, ri) => { const P = []; for (let k = 0; k < r[0].length; k += 2) P.push([wx(r[0][k]), wz(r[0][k + 1])]); const R = { id: ri, P, w: r[1] / 10, kind: r[2], one: !!r[3], name: r[4], len: 0 }; for (let k = 1; k < P.length; k++) { const [ax, az] = P[k - 1], [bx, bz] = P[k], L = Math.hypot(bx - ax, bz - az); if (L < .1) continue; R.len += L; put({ ax, az, bx, bz, L, dx: (bx - ax) / L, dz: (bz - az) / L, r: R }); } C.roads.push(R); }); C.segs = segs;
    const crossed = (x, z, dx, dz, me) => { const l = segs.get(Math.floor(x / 30) * 65536 + Math.floor(z / 30)); if (!l) return 0; for (const s of l) { if (s.r === me || s.r.w < 6.5 || s.r.kind === 'pedestrian' || Math.abs(s.dx * dx + s.dz * dz) > .8) continue; const t = clamp((x - s.ax) * s.dx + (z - s.az) * s.dz, 0, s.L), d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t); if (d < s.r.w / 2 + 5.2) return d < s.r.w / 2 + 1.2 ? 2 : 1; } return 0; };
    const WHITE = [.62, .61, .57], YELLOW = [.60, .42, .08]; let lampSide = 1, done = 0;
    for (const R of C.roads) {
      if (R.w < 6.5 || R.kind === 'pedestrian') continue; const left = driveSide(id) < 0, lanes = Math.max(1, Math.round((R.w - 1.6) / 3.3)); let run = 0, was = 1, lampAt = 12;
      for (let k = 1; k < R.P.length; k++) { const [ax, az] = R.P[k - 1], [bx, bz] = R.P[k], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx, big = R.w > 8.5;
        for (let s = 0; s < L; s += 3) { const e = Math.min(L, s + 3), x = ax + dx * (s + e) / 2, z = az + dz * (s + e) / 2, hit = crossed(x, z, dx, dz, R), g = chunk(x, z), dash = Math.floor((run + s) / 3) % 3 === 0;
          const strip = (o, w, c, a = s, b = e) => flat(g.paint, ax + dx * a + nx * o, az + dz * a + nz * o, ax + dx * b + nx * o, az + dz * b + nz * o, w, .025, c.map((v) => v * (.72 + .3 * hash(x, o))));
          if (!hit) { for (let l = 1; l < lanes; l++) { const o = -R.w / 2 + .8 + l * (R.w - 1.6) / lanes, mid = !R.one && Math.abs(l - lanes / 2) < .3; if (mid) { if (left) strip(o, .15, WHITE); else { strip(o - .13, .11, YELLOW); strip(o + .13, .11, YELLOW); } } else if (dash) strip(o, .13, WHITE); } if (/motor|trunk/.test(R.kind)) { strip(-R.w / 2 + .5, .14, WHITE); strip(R.w / 2 - .5, .14, WHITE); } if (!R.one && lanes % 2 && lanes > 1 && dash) strip(0, .12, left ? WHITE : YELLOW); }
          if (hit === 1 && big && !/motor|trunk|link/.test(R.kind)) { for (let o = -R.w / 2 + .7; o < R.w / 2 - .4; o += 1.1) strip(o, .55, WHITE, s + .1, Math.min(e, s + 2.9)); if (!was) flat(g.paint, ax + dx * (s - .8) - nx * R.w / 2, az + dz * (s - .8) - nz * R.w / 2, ax + dx * (s - .8) + nx * R.w / 2, az + dz * (s - .8) + nz * R.w / 2, .4, .026, WHITE); }
          was = hit; if (!hit && run + s > lampAt) { lampAt += 34; lampSide = -lampSide; const o = (R.w / 2 + .7) * lampSide, lx = x + nx * o, lz = z + nz * o; if (sea(C, lx, lz) > .6 && road(C, lx, lz) > .3) { g.lamps.push(lx, lz, Math.atan2(-nx * lampSide, -nz * lampSide)); (C.lampPts ||= []).push(lx - nx * lampSide * 2.4, 8.3, lz - nz * lampSide * 2.4); } } }
        run += L; }
      if (++done % 120 === 0) await rest();
    }
    for (const [x, z] of D.trees) { const px = x + at.x, pz = z + at.z; if (road(C, px, pz) > .4 && sea(C, px, pz) > .5) chunk(px, pz).trees.push(px, pz); }
    // LA and Miami have few mapped street trees: palms stand along their wider streets
    if (CITIES[id].line) for (const R of C.roads) if (R.w > 9 && !/motor|trunk|link/.test(R.kind)) { let run = 5; for (let k = 1; k < R.P.length; k++) { const [ax, az] = R.P[k - 1], [bx, bz] = R.P[k], L = Math.hypot(bx - ax, bz - az); for (; run < L; run += 17) for (const s of [-1, 1]) { const x = ax + (bx - ax) * run / L + (bz - az) / L * (R.w / 2 + 1.5) * s, z = az + (bz - az) * run / L - (bx - ax) / L * (R.w / 2 + 1.5) * s; if (road(C, x, z) > 1 && sea(C, x, z) > 1 && hash(x, z) > .3 && !solidAt(C, x, z, 1)) chunk(x, z).trees.push(x, z); } run -= L; } }
    await rest(); street(C, chunk); await rest(); quay(C); await rest();
    const kit = treeKit(CITIES[id].leaf ? leaf : palm, !CITIES[id].leaf), lampGeo = lamp(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const [, s] of stores) { for (const k in KIND) await flush(s, k);
      const many = (geo, mat, list, step, scale, cast, reach) => { const n = list.length / step, m = new THREE.InstancedMesh(geo, mat, n); for (let i = 0; i < n; i++) { const x = list[i * step], z = list[i * step + 1], k = scale(x, z); m4.compose(v.set(x, 0, z), q4.setFromAxisAngle(Y, step === 3 ? list[i * step + 2] : hash(x, z) * 6.28), sc.set(k, k, k)); m.setMatrixAt(i, m4); } m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.computeBoundingSphere(); m.userData.reach = reach; C.group.add(m); };
      if (s.trees.length && kit) for (const [geo, mat] of kit) many(geo, clearLens(mat), s.trees, 2, (x, z) => (CITIES[id].leaf ? .75 : .8) + hash(x * 3, z) * .55, true, mobile ? 260 : 520); if (s.lamps.length) { many(lampGeo, poleMat, s.lamps, 3, () => 1, true, mobile ? 200 : 420); many(bulbGeo, bulbMat, s.lamps, 3, () => 1, false, mobile ? 300 : 900); } await rest(); }
    C.chunkOf = null; C.walls = await wallsOf(C); await chart(C); C.lamps = C.lampPts || []; C.group.updateMatrixWorld(true); C.ready = true; C.born = performance.now(); cities[id] = C; net = null; C.doorSites = null; world?.doors?.push(...C.doors); api.onCity(C); return C;
  }
  /** footprints first, all at once: parts that stand on each other are one house, and every house gets a number none of its neighbours has */
  function houses(L, wx, wz, C) {
    const at = new Map(), S = 32, cells = (b, pad, f) => { for (let a = Math.floor((b.x0 - pad) / S); a <= Math.floor((b.x1 + pad) / S); a++) for (let c = Math.floor((b.z0 - pad) / S); c <= Math.floor((b.z1 + pad) / S); c++) f(a * 65536 + c); };
    C.blds = L.map((d) => { const P = []; for (let k = 0; k < d[0].length; k += 2) P.push(new THREE.Vector2(wx(d[0][k]), wz(d[0][k + 1]))); const b = { P, h: d[1] / 10, lo: d[2] / 10, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, cx: 0, cz: 0, area: 0, g: null }; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; b.x0 = Math.min(b.x0, p.x); b.x1 = Math.max(b.x1, p.x); b.z0 = Math.min(b.z0, p.y); b.z1 = Math.max(b.z1, p.y); b.cx += p.x / P.length; b.cz += p.y / P.length; b.area += (p.x * q.y - q.x * p.y) / 2; }); b.area = Math.abs(b.area); return b; });
    const up = C.blds.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; C.blds.forEach((b, i) => cells(b, 0, (k) => { let l = at.get(k); if (!l) at.set(k, l = []); l.push(i); }));
    C.blds.forEach((b, i) => { for (const j of at.get(Math.floor(b.cx / S) * 65536 + Math.floor(b.cz / S)) || []) { const o = C.blds[j]; if (j !== i && b.cx > o.x0 && b.cx < o.x1 && b.cz > o.z0 && b.cz < o.z1 && within(o.P, b.cx, b.cz)) up[root(i)] = root(j); } });
    const G = new Map(); C.blds.forEach((b, i) => { const r = root(i); let g = G.get(r); if (!g) G.set(r, g = { id: 0, parts: [], x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, h: 0, area: 0 }); g.parts.push(b); b.g = g; for (const k of ['x0', 'z0']) g[k] = Math.min(g[k], b[k]); for (const k of ['x1', 'z1', 'h']) g[k] = Math.max(g[k], b[k]); g.area = Math.max(g.area, b.area); });
    const near = new Map(); for (const g of G.values()) { const used = new Set(); cells(g, 5, (k) => { for (const o of near.get(k) || []) if (o.x0 < g.x1 + 9 && o.x1 > g.x0 - 9 && o.z0 < g.z1 + 9 && o.z1 > g.z0 - 9) used.add(o.id); }); let n = 1; while (used.has(n) && n < 254) n++; g.id = n; cells(g, 5, (k) => { let l = near.get(k); if (!l) near.set(k, l = []); l.push(g); }); } return [...G.values()];
  }
  // Port Calder's own buildings in these walls: style, seed, floor height, texture
  const SKIN = { glass: [0, .37, 3.8, 1], metal: [0, .37, 3.8, 1], band: [2, .37, 3.6, 1], hotel: [3, .37, 3.2, 1], brick: [1, .37, 3.5, 6] }, dressOf = (b) => (b.st ? { col: colour.setHex(b.col).toArray(), st: b.st } : { col: b.tint || rgb('#c4b8a4'), st: SKIN[b.skin] || [1, .37, 3.5, 1] });
  /** the part of a house above a height as one loose shape, for a top that falls off. Built round its own middle, in the same material */
  function shape(parts, from, ox, oz) {
    const g = store(); num = 0;
    for (const b of parts) { if (b.h < from + 1) continue; const lo = Math.max(from, b.lo), { col, st } = dressOf(b), base = b.lo - from - (b.lo > 3 ? 4.6 : 0), P = b.P.map((p) => new THREE.Vector2(p.x - ox, p.y - oz)), H = b.h - from - base;
      for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; wall(g, p.x, p.y, q.x, q.y, lo - from, b.h - from, base, H, col, st); } roof(g, P, b.h - from, [.2, .195, .185], [-1, .4, 0, 0]); const i0 = g.i.length, n0 = g.n.length; roof(g, P, lo - from + .3, [.24, .22, .2], [-1, .7, 0, 0]); for (let i = i0; i < g.i.length; i += 3) { const t = g.i.a[i]; g.i.a[i] = g.i.a[i + 1]; g.i.a[i + 1] = t; } for (let i = n0 + 1; i < g.n.length; i += 3) g.n.a[i] = -127; }
    return buildGeo(flatten(g));
  }
  const within = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > z) !== (P[j].y > z) && x < (P[j].x - P[i].x) * (z - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
  const edge = (P, x, z) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j].x, az = P[j].y, bx = P[i].x - ax, bz = P[i].y - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1); d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t)); } return d; };
  function read(C, x, z, k) { const u = clamp((x - C.x0) / C.M - .5, 0, C.W - 1.001), v = clamp((z - C.z0) / C.M - .5, 0, C.H - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = (j * C.W + i) * 4 + k, F = C.field; return (((F[q] * (1 - a) + F[q + 4] * a) * (1 - b) + (F[q + C.W * 4] * (1 - a) + F[q + C.W * 4 + 4] * a) * b) - 128) / 6; }
  const road = (C, x, z) => read(C, x, z, 0), sea = (C, x, z) => read(C, x, z, 3);
  const nearB = (C, x, z) => C.grid.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL));
  const solidAt = (C, x, z, r) => { const l = nearB(C, x, z); return !!l && l.some((b) => !b.down && b.lo < 3 && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && (within(b.P, x, z) || edge(b.P, x, z) < r)); };
  // the sea wall: where land meets water, and around the cut edges of the map
  function quay(C) {
    const g = store(), top = [.36, .345, .32], low = [.10, .105, .09], s = 2, at = (i, j) => (i < 0 || j < 0 || i * s >= C.W || j * s >= C.H ? -1 : (C.field[(j * s * C.W + i * s) * 4 + 3] - 128) / 6), nx = Math.ceil(C.W / s), nz = Math.ceil(C.H / s);
    const side = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az); if (L < .01) return; const k = g.p.length / 3, n = [(bz - az) / L, 0, -(bx - ax) / L]; for (const [y, c] of [[0, top], [-.7, [.22, .21, .19]], [-7, low]]) { g.p.push(ax, y, az, bx, y, bz); g.n.push(...n, ...n); g.c.push(...c, ...c); } for (const o of [0, 2]) g.i.push(k + o, k + o + 1, k + o + 3, k + o, k + o + 3, k + o + 2); };
    // a beach has no wall: wet sand runs on under the water. Every corner looks out to sea by itself, so neighbours share their edges
    const foot = (x, z) => { const e = 3; let dx = sea(C, x - e, z) - sea(C, x + e, z), dz = sea(C, x, z - e) - sea(C, x, z + e); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let n = 0; for (const d of [2.5, 5]) n += read(C, x - dx * d, z - dz * d, 2) < 0 && read(C, x - dx * d, z - dz * d, 1) >= 0; return [dx, dz, x > C.x0 + 4 && x < C.x1 - 4 && z > C.z0 + 4 && z < C.z1 - 4 ? n / 2 : 0]; };
    const SLOPE = [[-5, -.05, [.225, .19, .137]], [-1, -.06, [.225, .19, .137]], [2.2, -.26, [.215, .18, .13]], [6, -.85, [.19, .165, .12]], [15, -3.2, [.12, .12, .10]], [24, -7, low]];
    const beach = (ax, az, bx, bz) => { if (Math.hypot(bx - ax, bz - az) < .01) return false; const A = foot(ax, az), B = foot(bx, bz); if (!A[2] && !B[2]) return false; const k = g.p.length / 3, up = (bx - ax) * (A[1] + B[1]) - (bz - az) * (A[0] + B[0]) < 0; for (const [d, y, c] of SLOPE) { g.p.push(ax + A[0] * d * A[2], y, az + A[1] * d * A[2], bx + B[0] * d * B[2], y, bz + B[1] * d * B[2]); g.n.push(A[0] * .12, .99, A[1] * .12, B[0] * .12, .99, B[1] * .12); g.c.push(...c, ...c); } for (let o = 0; o < SLOPE.length * 2 - 2; o += 2) for (const t of [[0, 1, 3], [0, 3, 2]]) g.i.push(...(up ? t : [t[0], t[2], t[1]]).map((v) => k + o + v)); return true; };
    const X = (i) => clamp(C.x0 + (i * s + .5) * C.M, C.x0, C.x1), Zz = (j) => clamp(C.z0 + (j * s + .5) * C.M, C.z0, C.z1), mix = (a, b, p, q) => { const t = clamp(a / (a - b), 0, 1); return p + (q - p) * t; };
    for (let j = -1; j < nz; j++) for (let i = -1; i < nx; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), k = (a > 0) | (b > 0) << 1 | (c > 0) << 2 | (d > 0) << 3; if (!k || k === 15) continue; const x0 = X(i), x1 = X(i + 1), z0 = Zz(j), z1 = Zz(j + 1), n = [mix(a, b, x0, x1), z0], e = [x1, mix(b, c, z0, z1)], so = [mix(d, c, x0, x1), z1], w = [x0, mix(a, d, z0, z1)], S = { 1: [n, w], 2: [e, n], 3: [e, w], 4: [so, e], 5: [n, w, so, e], 6: [so, n], 7: [so, w], 8: [w, so], 9: [n, so], 10: [e, n, w, so], 11: [e, so], 12: [w, e], 13: [n, e], 14: [w, n] }[k]; for (let q = 0; q < S.length; q += 2) if (!beach(...S[q], ...S[q + 1])) { side(...S[q], ...S[q + 1]); side(...S[q + 1], ...S[q]); } }
    const m = meshOf(g, quayMat, false); m.name = 'metro quay'; C.group.add(m);
  }
  /* the same city seen from above, for the phone and the round map */
  async function chart(C) {
    const cv = document.createElement('canvas'); cv.width = C.W; cv.height = C.H; const g = cv.getContext('2d'), im = g.createImageData(C.W, C.H), F = C.field, D = im.data;
    for (let i = 0; i < C.W * C.H; i++) { const o = i * 4, c = F[o + 3] < 128 ? [38, 78, 92] : F[o] < 129 ? [104, 106, 110] : F[o + 1] < 128 ? [62, 84, 56] : F[o + 2] < 128 ? [176, 154, 112] : [58, 57, 54]; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255; }
    g.putImageData(im, 0, 0); await rest(); g.setTransform(1 / C.M, 0, 0, 1 / C.M, -C.x0 / C.M, -C.z0 / C.M);
    for (const b of C.blds) { const v = Math.round(30 + Math.min(1, b.h / 180) * 46); g.fillStyle = `rgb(${v},${v},${v + 3})`; g.beginPath(); b.P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.fill(); } C.plan = cv;
  }
  /* one street graph for all the cities and the bridges between them */
  let net = null, netFor = 0;
  function graph() {
    const n = list().length; if (net && netFor === n) return net; netFor = n; const N = [], at = new Map(), node = (x, z) => { const k = Math.round(x * 2) + ',' + Math.round(z * 2); let i = at.get(k); if (i === undefined) { at.set(k, i = N.length); N.push({ x, z, to: [] }); } return i; }, tie = (a, b, w) => { const d = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z) * w; N[a].to.push([b, d]); N[b].to.push([a, d]); };
    for (const C of list()) for (const R of C.roads) { const w = R.kind === 'pedestrian' ? 4 : R.w < 6 ? 2 : /motor|trunk/.test(R.kind) ? .8 : 1; const inn = ([x, z]) => x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1; for (let i = 1; i < R.P.length; i++) if (inn(R.P[i - 1]) && inn(R.P[i])) tie(node(...R.P[i - 1]), node(...R.P[i]), w); }
    // only the connected streets of each city count: a cut-off alley at the edge of the map is no way anywhere
    const part = new Int32Array(N.length).fill(-1), size = []; for (let i = 0; i < N.length; i++) { if (part[i] >= 0) continue; const s = [i]; part[i] = size.length; let c = 0; while (s.length) { const j = s.pop(); c++; for (const [q] of N[j].to) if (part[q] < 0) { part[q] = size.length; s.push(q); } } size.push(c); }
    const best = {}; for (let i = 0; i < N.length; i++) { const C = siteAt(N[i].x, N[i].z); if (C && !(size[part[i]] <= size[best[C.id]])) best[C.id] = part[i]; } const good = new Set(Object.values(best)); for (let i = 0; i < N.length; i++) N[i].on = good.has(part[i]);
    // pieces the map file cut apart (a causeway, a freeway) are joined where they come closest
    const loose = new Map(); for (let i = 0; i < N.length; i++) if (!N[i].on && size[part[i]] > 11) { if (!loose.has(part[i])) loose.set(part[i], []); loose.get(part[i]).push(i); }
    for (const L of loose.values()) { let bd = 90 * 90, a = -1, b = -1; const x0 = Math.min(...L.map((i) => N[i].x)) - 90, x1 = Math.max(...L.map((i) => N[i].x)) + 90; for (let j = 0; j < N.length; j++) { const q = N[j]; if (!good.has(part[j]) || q.x < x0 || q.x > x1) continue; for (const i of L) { const d = (N[i].x - q.x) ** 2 + (N[i].z - q.z) ** 2; if (d < bd) { bd = d; a = i; b = j; } } } if (a >= 0) { tie(a, b, 1.2); for (const i of L) N[i].on = true; } }
    const street = N.length; for (const d of DECKS) { const a = node(d.x0, d.z0), b = node(d.x1, d.z1); tie(a, b, 1); for (const q of [a, b]) { const own = siteAt(N[q].x, N[q].z); let best = -1, bd = 1500; if (own) for (let i = 0; i < street; i++) { if (siteAt(N[i].x, N[i].z) !== own) continue; const e = Math.hypot(N[i].x - N[q].x, N[i].z - N[q].z); if (e < bd && N[i].on) { bd = e; best = i; } } N[q].on = true; if (best >= 0) tie(q, best, 1); } }
    return net = N;
  }
  function route(x0, z0, x1, z1) {
    const N = graph(), near = (x, z) => { let b = -1, bd = 1e9; for (let i = 0; i < N.length; i++) { const d = (N[i].x - x) ** 2 + (N[i].z - z) ** 2; if (d < bd && N[i].on) { bd = d; b = i; } } return b; }, a = near(x0, z0), b = near(x1, z1); if (a < 0) return [];
    const G = new Float64Array(N.length).fill(1e12), from = new Int32Array(N.length).fill(-1), heap = [[0, a]], T = N[b]; G[a] = 0;
    const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; }, pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return r; };
    while (heap.length) { const [, i] = pop(); if (i === b) break; for (const [j, d] of N[i].to) { const g = G[i] + d; if (g < G[j] - 1e-6) { G[j] = g; from[j] = i; push([g + Math.hypot(N[j].x - T.x, N[j].z - T.z) * .8, j]); } } }
    if (from[b] < 0 && a !== b) return []; const out = []; for (let i = b; i >= 0; i = from[i]) out.push({ x: N[i].x, z: N[i].z }); return out.reverse();
  }
  function lamp() { const parts = [new THREE.CylinderGeometry(.06, .10, 8.2, 8).translate(0, 4.1, 0), new THREE.CylinderGeometry(.17, .2, .9, 8).translate(0, .45, 0), new THREE.CylinderGeometry(.04, .05, 2.4, 6).rotateX(Math.PI / 2 - .12).translate(0, 8.3, 1.1), new THREE.BoxGeometry(.3, .12, .75).translate(0, 8.42, 2.4)]; return join(parts); }
  function join(L) { const g = new THREE.BufferGeometry(), P = [], N = [], I = []; for (const q of L) { const k = P.length / 3; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (const i of q.index.array) I.push(i + k); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; }
  function treeKit(src) { return src; }

  /* --------------------------------------------------------------- bridges */
  const lerp3 = (a, b, t, k) => a + (b - a) * (t * k + t * t * (1 - k));
  function bridges() {
    const g = store(), p = store();
    for (const d of DECKS) { const n = 40, dx = (d.x1 - d.x0) / d.L, dz = (d.z1 - d.z0) / d.L, nx = dz, nz = -dx, y = (t) => d.y0 + (d.y1 - d.y0) * t + d.rise * (1 - Math.cos(t * Math.PI * 2)) / 2, at = (t, o) => [d.x0 + (d.x1 - d.x0) * t + nx * o, d.z0 + (d.z1 - d.z0) * t + nz * o];
      const quad = (S, A, ya, B, yb, C2, yc, D2, yd, col) => { const k = S.p.length / 3, u = new THREE.Vector3(B[0] - A[0], yb - ya, B[1] - A[1]), v = new THREE.Vector3(D2[0] - A[0], yd - ya, D2[1] - A[1]), N = v.cross(u).normalize(); S.p.push(A[0], ya, A[1], B[0], yb, B[1], C2[0], yc, C2[1], D2[0], yd, D2[1]); for (let i = 0; i < 4; i++) { S.n.push(N.x, N.y, N.z); S.c.push(...col); } S.i.push(k, k + 2, k + 1, k, k + 3, k + 2); }, h = d.w / 2;
      for (let i = 0; i < n; i++) { const t = i / n, s = (i + 1) / n, a = y(t) + .02, b = y(s) + .02, dark = [.085, .083, .08], con = [.34, .33, .31]; quad(g, at(t, h), a, at(s, h), b, at(s, -h), b, at(t, -h), a, dark); quad(g, at(t, -h), a - 1.5, at(s, -h), b - 1.5, at(s, h), b - 1.5, at(t, h), a - 1.5, con.map((v) => v * .6));
        for (const e of [-1, 1]) { const o = h * e, q = (h - .35) * e, F = (A, ya, B, yb, C2, yc, D2, yd) => (e > 0 ? quad(g, A, ya, B, yb, C2, yc, D2, yd, con) : quad(g, D2, yd, C2, yc, B, yb, A, ya, con)); F(at(t, o), a - 1.5, at(s, o), b - 1.5, at(s, o), b + 1, at(t, o), a + 1); F(at(t, o), a + 1, at(s, o), b + 1, at(s, q), b + 1, at(t, q), a + 1); F(at(t, q), a + 1, at(s, q), b + 1, at(s, q), b, at(t, q), a); }
        for (const o of [-.14, .14]) quad(p, at(t, o + .06), a + .02, at(s, o + .06), b + .02, at(s, o - .06), b + .02, at(t, o - .06), a + .02, [.60, .42, .08]); for (const o of [-h + 1, h - 1]) quad(p, at(t, o + .07), a + .02, at(s, o + .07), b + .02, at(s, o - .07), b + .02, at(t, o - .07), a + .02, [.62, .61, .57]); if (i % 2) for (const o of [-h / 2, h / 2]) quad(p, at(t, o + .07), a + .02, at((t + s) / 2, o + .07), (a + b) / 2 + .02, at((t + s) / 2, o - .07), (a + b) / 2 + .02, at(t, o - .07), a + .02, [.62, .61, .57]);
        if (i % 5 === 2) for (const o of [-h * .55, h * .55]) { const c = at(t, o), r = 1.1; for (let k = 0; k < 8; k++) { const A = [c[0] + Math.cos(k * .7854) * r, c[1] + Math.sin(k * .7854) * r], B = [c[0] + Math.cos(k * .7854 + .7854) * r, c[1] + Math.sin(k * .7854 + .7854) * r]; quad(g, A, -8, B, -8, B, a - 1.4, A, a - 1.4, con.map((v) => v * .8)); } } } }
    // towers and cables: granite with pointed arches toward New York, slim white pylons toward the airfield and Los Angeles
    DECKS.slice(0, 3).forEach((d, di) => { const dx = (d.x1 - d.x0) / d.L, dz = (d.z1 - d.z0) / d.L, r = Math.atan2(dx, dz), Y = (t) => d.y0 + (d.y1 - d.y0) * t + d.rise * (1 - Math.cos(t * Math.PI * 2)) / 2, P = (t, o) => [d.x0 + (d.x1 - d.x0) * t + dz * o, d.z0 + (d.z1 - d.z0) * t - dx * o], stone = [.36, .29, .22], white = [.62, .62, .60], H = di === 1 ? 52 : 44, T = [.27, .73], hw = d.w / 2 + 1.3;
      const rod = (A, B, w, c) => { const l = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1e-3, up = [0, w, 0], sd = [(B[2] - A[2]) / l * w, 0, -(B[0] - A[0]) / l * w]; for (const [e, n] of [[up, [sd[0] / w, 0, sd[2] / w]], [sd, [0, 1, 0]]]) for (const f of [1, -1]) { const k = g.p.length / 3; for (const [Q, m] of [[A, -f], [B, -f], [B, f], [A, f]]) { g.p.push(Q[0] + e[0] * m, Q[1] + e[1] * m, Q[2] + e[2] * m); g.n.push(n[0] * f, n[1] * f, n[2] * f); g.c.push(...c); } g.i.push(k, k + 1, k + 2, k, k + 2, k + 3); } };
      for (const t of T) { if (di === 1) { for (const o of [-hw - 1, 0, hw + 1]) { if (o === 0) { const [x, z] = P(t, 0); bit(g, x, Y(t) + 7, z, 2.6, H - 9 - Y(t) + 3, 5.4, r, stone); continue; } const [x, z] = P(t, o); bit(g, x, -8, z, 3.6, H + 8, 6.4, r, stone); bit(g, x, H - 14, z, 4.2, 1, 7, r, stone.map((v) => v * 1.15)); } for (const o of [-1, 1]) for (let i = 0; i < 9; i++) { const u = i / 9, w = (hw - .3) * .5 * (1 - Math.sqrt(1 - u * u)) + .3; for (const e of [-1, 1]) { const [x, z] = P(t, o * (hw + .4) / 2 + e * ((hw - .4) / 2 - w / 2)); bit(g, x, Y(t) + 15 + i * 1.7, z, w, 1.72, 5.2, r, stone.map((v) => v * .95)); } } const [x, z] = P(t, 0); bit(g, x, H - 6, z, hw * 2 + 5.6, 6, 6.2, r, stone); bit(g, x, H, z, hw * 2 + 7, 1.4, 7.4, r, stone.map((v) => v * 1.15)); }
        else for (const o of [-hw, hw]) { const [x, z] = P(t, o); bit(g, x, -8, z, 1.7, H + 8, 2.6, r, white); if (o > 0) { const [a, b] = P(t, 0); bit(g, a, H * .72, b, hw * 2, 1.6, 1.8, r, white); } } }
      const N2 = 44; for (const o of [-hw + .4, hw - .4]) { const cy = (t) => { if (t < T[0]) return lerp3(Y(0) + 1.2, H - 1, t / T[0], .55); if (t > T[1]) return lerp3(Y(1) + 1.2, H - 1, (1 - t) / (1 - T[1]), .55); const u = (t - .5) / (T[1] - .5); return Y(.5) + 4 + (H - 1 - Y(.5) - 4) * u * u; }; for (let i = 0; i < N2; i++) { const a = i / N2, b = (i + 1) / N2, A = P(a, o), B = P(b, o); rod([A[0], cy(a), A[1]], [B[0], cy(b), B[1]], .17, di === 1 ? [.12, .12, .12] : white); if (i) rod([A[0], Y(a) + 1, A[1]], [A[0] + .01, cy(a), A[1] + .01], .045, di === 1 ? [.14, .14, .14] : white); } } });
    for (const [s, m, c] of [[g, quayMat, true], [p, paintMat, false]]) { const o = meshOf(s, m, c); o.name = 'metro bridge'; group.add(o); o.updateMatrixWorld(); }
  }
  bridges();

  /* --------------------------------------------------------------- what the rest of the game asks */
  const list = () => Object.values(cities), siteAt = (x, z) => { if (z < 700) return null; for (const id in cities) { const C = cities[id]; if (x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1) return C; } return null; };
  function deckAt(x, z, pad = 0) { for (const d of DECKS) { const dx = (d.x1 - d.x0) / d.L, dz = (d.z1 - d.z0) / d.L, t = ((x - d.x0) * dx + (z - d.z0) * dz) / d.L, o = (x - d.x0) * dz - (z - d.z0) * dx; if (t >= 0 && t <= 1 && Math.abs(o) <= d.w / 2 + pad) return { d, t, o, nx: dz, nz: -dx, y: d.y0 + (d.y1 - d.y0) * t + d.rise * (1 - Math.cos(t * Math.PI * 2)) / 2 }; } return null; }
  const hit = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
  /** wrap the first city's answers so every module sees one continuous world */
  let world = null;
  function join2(city) {
    world = city;
    const was = { heightAt: city.heightAt, resolveCircle: city.resolveCircle, surfaceAt: city.surfaceAt, isWater: city.isWater, districtAt: city.districtAt, lowAt: city.lowAt, roofAt: city.roofAt, waveAt: city.waveAt };
    const height = (x, z) => { const y = level(x, z); return api.heap ? Math.max(y, api.heap(x, z)) : y; }, level = (x, z) => { if (z < 570) return was.heightAt(x, z); const k = deckAt(x, z); if (k) return k.y; const C = siteAt(x, z); return C ? (sea(C, x, z) > 0 ? 0 : -9) : was.heightAt(x, z); };
    Object.assign(city, {
      heightAt: height, isWater: (x, z) => (z < 570 ? was.isWater(x, z) : height(x, z) < -.6),
      surfaceAt(x, z) { if (z < 570) return was.surfaceAt(x, z); if (deckAt(x, z)) return 'asphalt'; const C = siteAt(x, z); if (!C) return was.surfaceAt(x, z); if (sea(C, x, z) <= 0) return 'water'; return road(C, x, z) < 0 ? 'asphalt' : read(C, x, z, 1) < 0 ? 'grass' : read(C, x, z, 2) < 0 ? 'sand' : 'stone'; },
      districtAt(x, z) { const C = siteAt(x, z); return C ? C.name : deckAt(x, z) ? 'Gulf Bridge' : was.districtAt(x, z); }, lowAt: (x, z) => (siteAt(x, z) ? 0 : was.lowAt(x, z)),
      roofAt(x, z) { const C = siteAt(x, z); if (!C) { const y = was.roofAt(x, z); return api.lid ? Math.min(y, api.lid(x, z)) : y; } const l = nearB(C, x, z); let y = 0; if (l) for (const b of l) if ((b.top ?? b.h) > y && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && within(b.P, x, z)) y = b.top ?? b.h; return y > 0 && api.lid ? Math.min(y, api.lid(x, z)) : y; },
      resolveCircle(x, z, r) {
        if (z < 570) return was.resolveCircle(x, z, r); const k = deckAt(x, z, 1.2);
        if (k && k.t > .012 && k.t < .988) { const lim = k.d.w / 2 - .4 - r; hit.hit = Math.abs(k.o) > lim; const s = Math.sign(k.o); hit.nx = -s * k.nx; hit.nz = -s * k.nz; const m = hit.hit ? Math.abs(k.o) - lim : 0; hit.x = x + hit.nx * m; hit.z = z + hit.nz * m; if (!hit.hit) hit.nx = hit.nz = 0; return hit; }
        const C = siteAt(x, z); if (!C) return was.resolveCircle(x, z, r); hit.x = x; hit.z = z; hit.hit = false; hit.nx = hit.nz = 0;
        for (let pass = 0; pass < 2; pass++) { let any = false; const seen = new Set(); for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const l = nearB(C, hit.x + ox, hit.z + oz); if (l) for (const b of l) seen.add(b); }
          for (const b of seen) { if (b.down || b.lo > 2.6 || hit.x < b.x0 - r || hit.x > b.x1 + r || hit.z < b.z0 - r || hit.z > b.z1 + r) continue; const P = b.P; let bd = 1e9, qx = 0, qz = 0, ex = 0, ez = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j].x, az = P[j].y, dx = P[i].x - ax, dz = P[i].y - az, L2 = dx * dx + dz * dz; if (L2 < 1e-6) continue; const t = clamp(((hit.x - ax) * dx + (hit.z - az) * dz) / L2, 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(hit.x - px, hit.z - pz); if (d < bd) { bd = d; qx = px; qz = pz; const L = Math.sqrt(L2); ex = dz / L; ez = -dx / L; } }
            const inn = within(P, hit.x, hit.z); if (!inn && bd >= r) continue; let nx = ex, nz = ez; if (!inn && bd > 1e-4) { nx = (hit.x - qx) / bd; nz = (hit.z - qz) / bd; } hit.x = qx + nx * (r + .001); hit.z = qz + nz * (r + .001); hit.nx = nx; hit.nz = nz; hit.hit = any = true; }
          if (!any) break; }
        return hit; },
    });
  }
  /** a spot in the middle of a real street, facing along it */
  function streetNear(x, z, far = 400, wide = 8) { let best = null, bd = far; for (const C of list()) for (const R of C.roads) { if (R.w < wide || /motor|trunk|link|pedestrian|service/.test(R.kind)) continue; for (let k = 1; k < R.P.length; k++) { const [ax, az] = R.P[k - 1], [bx, bz] = R.P[k], L = Math.hypot(bx - ax, bz - az); if (L < 12) continue; const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (L * L), .2, .8), px = ax + (bx - ax) * t, pz = az + (bz - az) * t, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { x: px, z: pz, h: Math.atan2(bx - ax, bz - az), road: R.name, w: R.w, city: C.id }; } } } return best; }
  const HALF = { nyc: [1010, 1221], miami: [1005, 1276], la: [1015, 1110], london: [1975, 999], dubai: [1310, 1221], singapore: [1280, 1221], hongkong: [1494, 1332], bangalore: [1411, 1110], midtown: [1181, 1332], beach: [928, 1554] };
  const gapTo = (id, x, z) => Math.hypot(Math.max(0, Math.abs(x - SITES[id].x) - HALF[id][0]), Math.max(0, Math.abs(z - SITES[id].z) - HALF[id][1]));
  /** everything a city holds goes back: shapes, pictures, doors. It is built again when you return */
  function drop(id) {
    const C = cities[id]; if (!C || C.parts.some((p) => p.busy)) return false; const own = new Set([marks.mat, wallMat, paintMat, nearMat, quayMat, poleMat, bulbMat]); for (const set of twins) for (const m of set) if (m) own.add(m);
    group.remove(C.group); C.group.traverse((o) => { if (o.isInstancedMesh) { o.dispose(); return; } if (o.geometry) o.geometry.dispose(); const m = o.material; if (m && !own.has(m) && (o.name === 'metro ground' || m.map?.isCanvasTexture)) { m.map?.dispose(); m.dispose(); } });
    C.ground?.dispose(); if (world?.doors) for (const d of C.doors || []) { const i = world.doors.indexOf(d); if (i >= 0) world.doors.splice(i, 1); }
    C.gone = true; C.parts.length = 0; delete cities[id]; delete asked[id]; net = null; api.onDrop(id, C); return true;
  }
  let queue = Promise.resolve(); const asked = {};
  const load = (id) => (asked[id] ||= (queue = queue.then(() => build(id)).catch((e) => { console.error('metro', id, e.stack || e); return null; })));
  let tick = 0;
  /* blocks open as you come near and close behind you, one or two at a time */
  let opening = 0; const away = (p, x, z) => Math.hypot(p.q.c[0] - x, p.q.c[2] - z) - p.q.r;
  function show(C, p) { if (p.mesh || p.busy) return p.busy; opening++; return p.busy = unpack(p.q).then((g) => { const m = p.mesh = finish(g, p.mat, p.cast); m.name = 'metro ' + p.k; m.updateMatrixWorld(true); C.group.add(m); if (p.shell) p.shell.visible = false; api.onShow(m); }).catch((e) => console.error('metro part', e)).finally(() => { opening--; p.busy = false; }); }
  function hide(C, p) { C.group.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh = null; if (p.shell) p.shell.visible = true; }
  /** everything near a spot, now: for arriving somewhere at once */
  const settle = (x, z) => Promise.all(list().flatMap((C) => C.parts.filter((p) => !p.mesh && away(p, x, z) < p.reach).map((p) => show(C, p))));
  function stream(cam) {
    const high = Math.max(0, cam.y - 120); let best = null, bd = 1e9, bc = null;
    for (const id in cities) { const C = cities[id]; for (const p of C.parts) { const d = away(p, cam.x, cam.z) + (p.k === 'near' ? high * 2 : high * .5); if (p.mesh) { if (d > p.reach + 90) hide(C, p); else p.mesh.visible = d < p.reach + (p.k === 'wall' ? 90 : 0); } else if (!p.busy && d < p.reach + 40 && d - (p.k === 'wall' ? 60 : 0) < bd) { bd = d - (p.k === 'wall' ? 60 : 0); best = p; bc = C; } } }
    if (best && opening < 2) show(bc, best);
  }
  function update(cam) {
    if (tick % 4 === 1) stream(cam); if (tick++ % 12) return; const y = cam.y;
    for (const id in cities) { const C = cities[id], dx = Math.max(C.x0 - cam.x, 0, cam.x - C.x1), dz = Math.max(C.z0 - cam.z, 0, cam.z - C.z1), d = Math.hypot(dx, dz); C.group.visible = d < scene.fog.far + 120; if (!C.group.visible) continue; for (const o of C.group.children) { const R = o.userData.reach; if (R) { if (o.userData.at) { o.visible = Math.hypot(o.userData.at[0] - cam.x, o.userData.at[1] - cam.z) < R; continue; } const s = o.boundingSphere || o.geometry.boundingSphere; o.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius < R && y < R * 1.2; } } }
  }
  const api = { heap: null, lid: null, onShow() {}, twins, wallMat, shape, dressOf, cellOf: (x, z) => { const C = siteAt(x, z); return C && nearB(C, x, z); }, get night() { return shared.uNight.value; }, within, onCity() {}, onDrop() {}, setNight(n) { shared.uNight.value = n; bulbMat.emissiveIntensity = .15 + n * 9; }, group, cities, route, graph, load, settle, /** the city you are heading for is built, one far behind you is let go. keep: how far away that is */ near(x, z, keep = 1500) {
    let last = null; for (const id in cities) if (!last || cities[id].born > cities[last].born) last = id;
    for (const id in cities) if (gapTo(id, x, z) > keep && (id !== last || performance.now() - cities[id].born > 25000)) drop(id);      // just built: you may be on your way there
    if (z > 420) for (const id in SITES) if (!asked[id] && gapTo(id, x, z) < 900) { load(id); return id; } return null; }, /** a city that belongs within sight of here but is not built or asked for yet */ wants(x, z, within = 900) { if (z > 420) for (const id in SITES) if (!asked[id] && gapTo(id, x, z) < within) return id; return null; }, drop, loadAll: () => Promise.all(['nyc', 'miami', 'la'].map(load)), join: join2, update, streetNear, siteAt, deckAt, decks: DECKS, set kit(k) { leaf = k.leaf; palm = k.palm; } };
  return api;
}
