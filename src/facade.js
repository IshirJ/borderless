// FACADE - how every wall of the real cities is drawn. Nothing here is a picture of a building: each pixel works out which bay, floor and window it is in,
// then looks through three layers: what stands proud (piers, sills, cornices, slabs), the wall itself, and the glass deep behind it. Sun shadows fall from one layer on the next.
// A wall carries vF = (metres along, metres up, length, height) and vS = (style, seed, floor height, texture + 16 x what the ground floor is).
import * as THREE from 'three';
import { LOCAL } from './words.js';

/** wall styles. Below zero: roofs and loose things */
export const STYLE = { glass: 0, masonry: 1, ribbon: 2, balcony: 3, garage: 4, grid: 5, deco: 6, tropical: 7, eyebrow: 8, georgian: 9, loft: 10, painted: 11, roof: -1, metal: -2, trim: -3, rail: -4, tiles: -5, neon: -6 };
/** what the ground floor of a piece of wall is. 20: a home above the ground, 30: mixed shops (only for the far shapes), 31: this wall does not touch the ground */
export const GROUND = { none: 0, home: 1, door: 2, lobby: 3, shutter: 4, grocery: 5, cafe: 6, eat: 7, wear: 8, tech: 9, pharmacy: 10, bakery: 11, hair: 12, bank: 13, bar: 14, shop: 15, gallery: 16, upper: 20, rooms: 24, mixed: 30, aloft: 31 };
/** the same numbers as in the places files */
export const KINDS = ['eat', 'cafe', 'bar', 'shop', 'wear', 'hair', 'gym', 'office', 'bank', 'hotel', 'gallery', 'grocery', 'bakery', 'pharmacy', 'tech'];
/** which room is behind the door */
export const ROOM = { grocery: 'shop', bakery: 'cafe', pharmacy: 'shop', tech: 'shop' };
export const frontOf = (kind) => GROUND[kind] ?? GROUND.lobby;      // gyms, offices and hotels show a lobby

// sign boards: three colours a kind, and the colour of their letters. Row 0 is ground kind 3
const BOARD = [
  ['#20272c', '#3a2f26', '#22303a', '#e9dfc8'], ['#4a4d50', '#3d4a44', '#54483c', '#c9c4b8'], ['#17603a', '#b3261e', '#e0a21a', '#fff6e0'], ['#3b2419', '#20453e', '#e8dcc4', '#f3e3c2'], ['#7a1c18', '#1f2a24', '#a5551c', '#ffe3ae'], ['#f1eee7', '#16171a', '#c9b7ac', '#1c1b1b'],
  ['#12386e', '#101418', '#c7202c', '#eaf4ff'], ['#0f7a43', '#f4f7f4', '#13629a', '#f2fff6'], ['#7c4a22', '#ead7b0', '#a33a2c', '#fff0cf'], ['#1d1f24', '#7d2f4a', '#eceae4', '#f4dfe4'], ['#0f2746', '#5a1420', '#1d4b3c', '#efe3b8'], ['#131318', '#1c2b22', '#3a1216', '#ffc36a'], ['#c2561a', '#1c5a74', '#d9b21c', '#fff8e6'], ['#eceae4', '#1b1c1e', '#d8d2c6', '#26262a']];
const dark = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) < 130; };
/** seeds are made of two numbers, so that the picture on the wall and the board made from the real name agree: script (0-7) and a small number k (0-31) */
export const seedOf = (script, k) => (script * 32 + k) / 256;
export const boardOf = (g, k) => { const B = BOARD[g - 3] || BOARD[12], b = B[k % 3]; return [b, dark(b) ? (dark(B[3]) ? '#f4efe4' : B[3]) : dark(B[3]) ? B[3] : '#23201d']; };
const lin = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };

/* ---------------------------------------------------------------- the words over shops you are not near: kind across, script down. One byte a dot */
const W = {
  lobby: ['OFFICES', 'LOBBY', 'SUITES', 'EXCHANGE', '大廈', 'مكاتب', 'ಕಚೇರಿ', '大厦 TOWER'], shutter: ['TO LET', 'CLOSED', 'STORAGE', 'TO LET', '出租', 'للإيجار', 'TO LET', 'TO LET'],
  grocery: ['DELI', 'GROCERY', 'FRESH MARKET', 'FRUIT & VEG', '超級市場', 'بقالة', 'ಕಿರಾಣಿ', '超市 MART'], cafe: ['CAFE', 'COFFEE', 'ESPRESSO BAR', 'TEA ROOM', '冰室', 'قهوة', 'ಕಾಫಿ', 'KOPI'], eat: ['KITCHEN', 'GRILL', 'NOODLES', 'DINER', '茶餐廳', 'مطعم', 'ದರ್ಶಿನಿ', '海南鸡饭'],
  wear: ['OUTFIT', 'THREAD', 'SHOES', 'ATELIER', '時裝', 'أزياء', 'SILKS', '时装'], tech: ['PHONES', 'ELECTRONICS', 'CAMERAS', 'REPAIRS', '電器', 'إلكترونيات', 'ಮೊಬೈಲ್', '手机'], pharmacy: ['PHARMACY', 'DRUGS', 'CHEMIST', 'PHARMACY', '藥房', 'صيدلية', 'MEDICALS', '药房'],
  bakery: ['BAKERY', 'BREAD', 'PASTRIES', 'BAGELS', '麵包', 'مخبز', 'ಬೇಕರಿ', '面包'], hair: ['BARBER', 'SALON', 'HAIR', 'NAILS', '髮廊', 'صالون', 'SALON', '理发'], bank: ['BANK', 'SAVINGS', 'EXCHANGE', 'BANK', '銀行', 'بنك', 'ಬ್ಯಾಂಕ್', '银行'],
  bar: ['BAR', 'TAVERN', 'COCKTAILS', 'PUB', '酒吧', 'LOUNGE', 'PUB', '酒吧'], shop: ['GIFTS', 'HARDWARE', 'HOME GOODS', 'NEWS', '雜貨', 'متجر', 'STORES', '五金'], gallery: ['GALLERY', 'ART', 'PRINTS', 'FRAMES', '畫廊', 'معرض', 'ARTS', '画廊'] };
export function wordSheet() {
  const c = document.createElement('canvas'), a = new Uint8Array(1024 * 448), t = new THREE.DataTexture(a, 1024, 448, THREE.RedFormat); let now = null;
  const draw = (city) => { const local = LOCAL[city] || null; if (t.version && local === now) return; now = local; c.width = 1024; c.height = 448; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 448); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    Object.entries(W).forEach(([kind, L], j) => L.forEach((en, i) => { const s = (i < 4 && local?.[kind]?.[i]) || en; g.font = (i > 3 && /[^\x20-\x7e]/.test(s) ? '700 25px ' : ['800 25px ', '700 23px ', '600 23px ', '900 24px '][i % 4]) + ['Arial, sans-serif', 'Georgia, serif', 'Futura, Avenir Next, sans-serif', 'Arial Narrow, Arial, sans-serif'][(i + j) % 4]; g.fillText(s, i * 128 + 64, j * 32 + 17, 120); }));
    const d = g.getImageData(0, 0, 1024, 448).data; for (let i = 0; i < a.length; i++) a[i] = d[i * 4]; c.width = c.height = 0; t.needsUpdate = true; };
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.unpackAlignment = 1; draw(null); t.userData.say = draw; return t;
}

/* ---------------------------------------------------------------- helpers, before main() */
export const WALL_PARS = `
uniform sampler2D uT; float sunK=1.; vec3 strK=vec3(0.); const vec3 BOARD[56]=vec3[56](${BOARD.flat().map(lin).join(',')});
// how much of the stretch a..b (repeated every T) lies under a pixel of width w: thin things never flicker, however far away
float pu(float x, float T, float a, float b, float w){ float i=1./T, l=b-a, d=abs(fract((x-.5*(a+b))*i+.5)-.5)*T; return mix(clamp((.5*l-d)/w+.5,0.,1.)*min(1.,l/w),l*i,clamp(w*i*2.-.6,0.,1.)); }
float sp(float x, float a, float b, float w){ return clamp((min(x+.5*w,b)-max(x-.5*w,a))/w,0.,1.); }
struct Bay { float cw, fh, base, top, H, L; vec4 W; float pk, pw, bk, bh, sill, hoodW, hoodH, cor, rail; vec2 w; } B;
float hole(vec2 p){ return pu(p.x,B.cw,B.W.x,B.W.y,B.w.x)*pu(p.y-B.base,B.fh,B.W.z,B.W.w,B.w.y)*step(B.base,p.y)*step(p.y,B.top); }
// everything that stands in front of the wall
float proud(vec2 p){
  float y=p.y-B.base, m=sp(p.y,B.H-B.cor,B.H+9.,B.w.y); if(B.pw>0.) m=max(m,pu(p.x+B.pw*.5,B.cw*B.pk,0.,B.pw,B.w.x)); if(y<-.1||p.y>B.top+.3) return m;
  if(B.bh>0.) m=max(m,pu(y+B.bh*.5,B.fh*B.bk,0.,B.bh,B.w.y));
  if(B.sill+B.hoodH>0.&&p.y<B.top){ float d=abs(fract(p.x/B.cw)-.5)*B.cw, hw=.5*(B.W.y-B.W.x), f=fract(y/B.fh)*B.fh; if(B.sill>0.) m=max(m,clamp((hw+B.sill-d)/B.w.x+.5,0.,1.)*sp(f,B.W.z-.10,B.W.z,B.w.y)); if(B.hoodH>0.) m=max(m,clamp((hw+B.hoodW-d)/B.w.x+.5,0.,1.)*sp(f,B.W.w,B.W.w+B.hoodH,B.w.y)); } return m; }
float S1(float d, float w){ return clamp(.5-d/w,0.,1.); }
float bx(vec2 p, vec2 c, vec2 h){ vec2 d=abs(p-c)-h; return max(d.x,d.y); }
float el(vec2 p, vec2 c, vec2 r){ return (length((p-c)/r)-1.)*min(r.x,r.y); }
vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,.67,.33))*6.-3.)-1.,0.,1.); }
void over(inout vec3 c, vec3 k, float a){ c=mix(c,k,a); }
// a person, feet at 0: head, body, legs
float body(vec2 u, float sit){ float w=u.y<.8?.10+.05*u.y:.20-.05*smoothstep(1.2,1.5,u.y); return min(max(max(abs(u.x)-w,u.y-1.44),-u.y),el(u,vec2(0.,1.60),vec2(.10,.13))); }
// what you see through a shop window. q: where the eye meets the glass, R: the way it looks (z inward), cw x H: the size of the shop, k: its kind, sd: its number. Returns light, not paint
vec3 shopIn(float k, vec2 q, vec3 R, float cw, float H, float sd, float px){
  float D=k==7.||k==14.?5.:k==12.?3.6:4.6, tx=((R.x>0.?cw:0.)-q.x)/(R.x+(R.x<0.?-1e-4:1e-4)), ty=((R.y>0.?H:0.)-q.y)/(R.y+(R.y<0.?-1e-4:1e-4)), tz=D/R.z, t=min(tx,min(ty,tz)); vec3 h=vec3(q,0.)+R*t; float w=max(px,.006)*1.4, al=t==tx?h.z:h.x, warm=k==6.||k==7.||k==11.||k==14.?1.:0.; vec2 b=vec2(al,h.y);
  vec3 wc=k==5.?vec3(.80,.82,.78):k==6.?vec3(.42,.27,.17):k==7.?mix(vec3(.36,.09,.06),vec3(.14,.20,.16),step(.5,fract(sd*5.))):k==8.?vec3(.84,.82,.78):k==9.?vec3(.13,.16,.21):k==10.?vec3(.90,.94,.92):k==11.?vec3(.78,.62,.40):k==12.?vec3(.62,.66,.66):k==13.?vec3(.66,.60,.50):k==14.?vec3(.09,.05,.04):k==16.?vec3(.92,.91,.88):k==15.?vec3(.66,.60,.48):mix(vec3(.50,.45,.38),mix(vec3(.20,.17,.14),vec3(.34,.37,.36),step(.66,fract(sd*9.))),step(.33,fract(sd*9.)));
  vec3 c=wc; bool back=t==tz;
  if(t==ty){ if(R.y>0.){ float st=k==14.||k==6.||k==7.?0.:1.; c=mix(vec3(.30),vec3(.75),st)*.6; c+=st*vec3(2.2)*S1(bx(vec2(fract(h.x/1.8)*1.8,fract(h.z/1.5)*1.5),vec2(.9,.75),vec2(.55,.10)),w); } else { c=k==6.||k==7.||k==14.?vec3(.22,.13,.08)*(.8+.3*step(.5,fract(h.x*3.))):k==12.||k==11.?vec3(mix(.16,.75,step(.5,fract(floor(h.x*2.5)*.5+floor(h.z*2.5)*.5)))):vec3(.46,.44,.41); } }
  else if(k==5.){ // a wall of cold doors, white light, big blocks of cartons and bottles
    if(back){ vec2 u=vec2(fract(h.x/.9)*.9,h.y); float door=S1(bx(u,vec2(.45,1.15),vec2(.40,.98)),w); float row=floor(h.y/.34), it=floor(h.x/.30), r=h1(vec2(it*.7+sd*9.,row)); vec3 g=mix(vec3(.80,.88,.92),mix(hue(r)*.55+.08,vec3(.7),step(.7,r)),step(.15,fract(h.y/.34))*step(.10,fract(h.x/.30))*step(fract(h.y/.34),.5+.4*fract(r*7.))); c=mix(vec3(.72,.76,.76),g*1.25,door); over(c,vec3(.85,.12,.08),S1(bx(h.xy,vec2(cw*.5,2.45),vec2(cw,.16)),w)); } }
  else if(k==6.){ if(back){ over(c,vec3(.035,.045,.04),S1(bx(h.xy,vec2(cw*.5,2.0),vec2(cw*.34,.46)),w)); float ln=floor(h.y*8.); over(c,vec3(.75,.72,.62),S1(bx(h.xy,vec2(cw*.5,2.0),vec2(cw*.30,.38)),w)*step(.55,fract(h.y*8.))*step(.35,h1(vec2(floor(h.x*9.),ln)))*.75); over(c,vec3(.55,.52,.48)*(.8+.4*step(.5,fract(floor(h.y*7.)*.5+h.x*4.))),step(h.y,1.45)*step(1.05,h.y)); over(c,vec3(.24,.14,.08),step(h.y,1.05)); } }
  else if(k==7.){ float z=fract(al/1.7)*1.7; over(c,vec3(.24,.14,.09),step(h.y,1.0)); over(c,vec3(.60,.46,.26),S1(bx(vec2(z,h.y),vec2(.85,1.72),vec2(.34,.26)),w)); over(c,mix(vec3(.10,.16,.15),vec3(.5,.2,.1),fract(floor(al/1.7)*.37+sd)),S1(bx(vec2(z,h.y),vec2(.85,1.72),vec2(.29,.21)),w)); c+=vec3(1.5,.8,.3)*exp(-dot(vec2(z>.85?z-1.7:z,h.y-1.9),vec2(z>.85?z-1.7:z,h.y-1.9))*7.); }
  else if(k==8.){ // one rail, widely hung, in a few quiet colours; bags on a shelf
    float g=floor(al/.085), grp=h1(vec2(floor(al/.9),sd*7.)), len=.55+.45*grp, on=step(.25,fract(al/1.9)); vec3 dye=mix(mix(vec3(.10,.12,.17),vec3(.62,.54,.44),step(.35,grp)),hue(grp*3.)*.35+.12,step(.72,grp)); float sh=S1(bx(vec2(fract(al/.085)*.085,h.y),vec2(.042,1.62-len*.5),vec2(.036,len*.5)),w)*on; over(c,dye*(.75+.5*h1(vec2(g,3.))),sh*(1.-smoothstep(.03,.09,px))+on*smoothstep(.03,.09,px)*S1(bx(b,vec2(al,1.62-len*.5),vec2(1.,len*.5)),w)); over(c,vec3(.15),S1(abs(h.y-1.68)-.014,w)*on); over(c,vec3(.55,.42,.28),S1(abs(h.y-2.15)-.02,w)); over(c,hue(fract(floor(al/.6)*.31+sd))*.3+.1,S1(el(vec2(fract(al/.6)*.6,h.y),vec2(.3,2.30),vec2(.15,.12)),w)); }
  else if(k==9.){ vec2 u=vec2(fract(al/1.75)*1.75,h.y); float s=S1(bx(u,vec2(.875,1.75),vec2(.74,.44)),w), id=floor(al/1.75)+sd*9.; over(c,vec3(.02),S1(bx(u,vec2(.875,1.75),vec2(.78,.48)),w)); vec2 v=(u-vec2(.875,1.75))*vec2(1.,1.5); c=mix(c,mix(hue(h1(vec2(id,2.)))*.9+.15,vec3(1.25,.95,.55),smoothstep(-.5,.6,v.y+.35*sin(v.x*3.+id)))*1.5,s); over(c,vec3(.55,.57,.60),step(h.y,.9)*.8); }
  else if(k==10.){ vec2 u=vec2(fract(al/.42)*.42,fract(h.y/.21)*.21); over(c,vec3(.70,.78,.75),(1.-S1(bx(u,vec2(.21,.105),vec2(.20,.095)),w))*step(h.y,2.1)); over(c,mix(vec3(.10,.50,.34),vec3(.85),step(.35,h1(floor(vec2(al/.14,h.y/.42))+sd))),step(1.2,h.y)*step(h.y,2.0)*step(.55,fract(h.y/.42))*.9); over(c,vec3(.07,.52,.30),S1(bx(b,vec2(al,2.35),vec2(1.,.13)),w)); }
  else if(k==11.){ float row=fract(h.y/.46)*.46; over(c,vec3(.34,.20,.10),S1(abs(row-.03)-.025,w)*step(.8,h.y)*step(h.y,2.6)); vec2 u=vec2(fract((al+row*.35)/.13)*.13,row); over(c,mix(vec3(.62,.33,.11),vec3(.80,.52,.22),h1(floor(vec2(al/.13,h.y/.46)))),S1(bx(u,vec2(.065,.21),vec2(.042,.16)),w)*step(1.3,h.y)*step(h.y,2.6)); over(c,vec3(.93,.90,.82),step(h.y,.82)); }
  else if(k==12.){ vec2 u=vec2(fract(al/1.5)*1.5,h.y); over(c,vec3(.16,.13,.12),S1(bx(u,vec2(.75,.86),vec2(.62,.05)),w)); over(c,vec3(.50,.60,.66)*(.7+.5*fract(u.x+u.y)),S1(bx(u,vec2(.75,1.62),vec2(.42,.58)),w)); c+=vec3(2.2,1.9,1.4)*S1(length(vec2(abs(u.x-.75)-.50,fract(u.y/.24)*.24-.12))-.045,w)*step(1.05,u.y)*step(u.y,2.2); }
  else if(k==13.){ float v=fbm(b*vec2(1.3,2.2)+sd*9.); c*=.8+.5*smoothstep(.42,.5,v)*smoothstep(.58,.5,v)+.1; if(back){ over(c,vec3(.10,.17,.28),S1(bx(h.xy,vec2(cw*.5,1.95),vec2(cw*.3,.42)),w)); over(c,vec3(.95,.80,.42),S1(abs(length(h.xy-vec2(cw*.5,1.95))-.22)-.05,w)); } }
  else if(k==14.){ float row=fract((h.y-1.15)/.42)*.42, on=step(1.15,h.y)*step(h.y,2.41); vec2 u=vec2(fract(al/.12)*.12,row); float bt=S1(min(bx(u,vec2(.06,.12),vec2(.036,.10)),bx(u,vec2(.06,.26),vec2(.013,.06))),w), r=h1(floor(vec2(al/.12,h.y*2.4))+sd); c=mix(c,mix(vec3(2.1,1.05,.28),mix(vec3(.10,.25,.08),vec3(.45,.16,.03),step(.45,r)),bt*.92),on); over(c,vec3(.10,.05,.03),step(h.y,1.15)); }
  else if(k==15.){ float row=floor(h.y/.62), fy=fract(h.y/.62)*.62, r=h1(vec2(floor(al/.5),row)+sd); vec2 u=vec2(fract(al/.5)*.5-.25,fy); float d=r<.35?bx(u,vec2(0.,.17),vec2(.17,.14)):r<.6?max(el(u,vec2(0.,.15),vec2(.15,.17)),-u.y):r<.8?bx(u,vec2(0.,.24),vec2(.05,.21)):el(u,vec2(0.,.17),vec2(.19,.05)); over(c,mix(hue(r*7.)*.5+.06,vec3(.72,.66,.55),step(.5,fract(r*13.))),S1(d,w)*step(h.y,2.48)); over(c,vec3(.36,.30,.22),S1(abs(fy-.012)-.02,w)*step(h.y,2.6)); }
  else if(k==16.){ vec2 u=vec2(mod(al,2.6),h.y); float id=floor(al/2.6)+sd*7.; over(c,vec3(.08),S1(bx(u,vec2(1.3,1.65),vec2(.80,.58)),w)); vec2 v=u-vec2(1.3,1.65); over(c,mix(hue(h1(vec2(id,1.)))*.6+.15,hue(h1(vec2(id,4.)))*.5+.3,smoothstep(-.1,.1,sin(v.x*5.+id*3.)*.3+v.y)),S1(bx(u,vec2(1.3,1.65),vec2(.76,.54)),w)); }
  else if(back){ c*=.75+.35*vn(h.xy*vec2(.7,2.3)+sd*30.); c*=1.-.3*S1(abs(fract(h.x/1.5)-.5)*1.5-.01,w); over(c,vec3(.24,.17,.11),S1(bx(h.xy,vec2(cw*.5,1.7),vec2(cw*.36,1.1)),w)); over(c,vec3(.80,.66,.38),S1(abs(length((h.xy-vec2(cw*.5,2.05))*vec2(.6,1.))-.20)-.035,w)); }      // a lobby: wood behind the desk
  // what stands between you and the back wall, from far to near
  float front=exp(-t*.16); c*=.55+.5*front;
  { float z=k==6.?3.1:k==11.?.85:k==13.||k<4.?3.2:k==9.?2.1:k==12.?2.3:k==5.?2.5:k==14.?3.3:k==10.?3.0:-1.; if(z>0.&&z/R.z<t){ vec2 p=q+R.xy/R.z*z; float w2=w*1.4;
      if(k==5.){ float s=S1(bx(p,vec2(cw*.5,.78),vec2(cw*.36,.78)),w2), r=h1(floor(vec2(p.x/.36,p.y/.38))+sd); over(c,mix(hue(r)*.5+.12,vec3(.80,.74,.60),step(.6,fract(r*9.)))*(.6+.5*step(.12,fract(p.y/.38))),s); }
      else if(k==9.){ over(c,vec3(.86,.87,.88),S1(bx(p,vec2(cw*.5,.86),vec2(cw*.38,.05)),w2)); over(c,vec3(.55),S1(bx(vec2(abs(p.x-cw*.5),p.y),vec2(cw*.32,.42),vec2(.03,.42)),w2)); float u=fract(p.x/.62)*.62; c=mix(c,vec3(.35,.75,1.35),S1(bx(vec2(u,p.y),vec2(.31,1.06),vec2(.17,.12)),w2)*step(abs(p.x-cw*.5),cw*.36)); }
      else if(k==12.){ vec2 u=vec2(fract(p.x/1.5)*1.5-.75,p.y); over(c,mix(vec3(.35,.03,.03),vec3(.03),step(.5,fract(sd*3.))),S1(min(bx(u,vec2(0.,.56),vec2(.27,.09)),bx(u,vec2(0.,.96),vec2(.22,.34))),w2)); over(c,vec3(.7),S1(bx(u,vec2(0.,.24),vec2(.05,.24)),w2)); }
      else if(k==11.){ float s=S1(bx(p,vec2(cw*.5,.66),vec2(cw*.42,.62)),w2); vec3 g=p.y<.44?vec3(.42,.26,.13):vec3(.98,.80,.50)*1.15; float row=fract((p.y-.44)/.40)*.40; vec2 u=vec2(fract(p.x/.27)*.27-.135,row); float r=h1(vec2(floor(p.x/.27),floor((p.y-.44)/.40))+sd); if(p.y>.44){ over(g,mix(vec3(.45,.20,.05),vec3(.78,.48,.18),r)*(1.1-u.y*1.2+.4*smoothstep(.02,.0,abs(u.x+u.y*.3-.04)-.008)),S1(el(u,vec2(0.,.12),vec2(.115,.08)),w2)); over(g,vec3(.9),S1(abs(row-.02)-.015,w2)); } over(c,g,s); }
      else { float ht=k<4.?1.02:1.08; over(c,k==10.?vec3(.90,.95,.93):k==13.?vec3(.34,.22,.13):k==14.?vec3(.20,.09,.04):vec3(.34,.21,.12),S1(bx(p,vec2(cw*.5,ht*.5),vec2(cw*.34,ht*.5)),w2)); over(c,k==14.?vec3(.45,.24,.10):vec3(.78),S1(bx(p,vec2(cw*.5,ht),vec2(cw*.36,.025)),w2)); if(k==6.) over(c,vec3(.62,.64,.66),S1(bx(p,vec2(cw*.36,1.32),vec2(.34,.20)),w2));
        float s=S1(body(p-vec2(cw*(.42+.25*fract(sd*11.)),0.),0.),w2)*step(ht,p.y); over(c,p.y>1.46?vec3(.42,.28,.20):k==10.?vec3(.92):hue(fract(sd*17.))*.28+.08,s); } } }
  { float z=k==6.||k==7.?1.25:k==14.?2.5:k==8.?.62:k==5.?.55:k==15.?.5:k==10.?.5:k==16.?1.6:k==13.?1.5:k<4.?1.1:-1.; if(z>0.&&z/R.z<t){ vec2 p=q+R.xy/R.z*z; float w2=w*1.2;
      if(k==5.){ // fruit and vegetables, three steps of crates
        float st=floor(clamp((p.y-.30)/.30,0.,3.)), y=p.y-.30-st*.30; if(p.y<1.20&&p.y>.0){ vec3 g=vec3(.44,.30,.16)*(p.y<.3?.6:1.); float cr=floor(p.x/.62), r=floor(h1(vec2(cr,st)+sd*3.)*6.); vec3 f=r<1.?vec3(.95,.38,.03):r<2.?vec3(.72,.05,.03):r<3.?vec3(.25,.52,.06):r<4.?vec3(.95,.72,.08):r<5.?vec3(.10,.34,.07):vec3(.38,.08,.30); vec2 u=vec2(fract(p.x/.105+.5*mod(floor(y/.075),2.))*.105-.0525,fract(y/.075)*.075-.0375); float in_=step(.07,y)*step(.05,fract(p.x/.62))*step(.3,p.y); over(g,f*(.62+6.*max(0.,u.y-u.x*.4)),in_*mix(S1(length(u)-.05,w2),.85,smoothstep(.02,.06,px))); over(c,g,1.); } over(c,vec3(.97,.95,.75),S1(bx(vec2(fract(p.x/.62)*.62,p.y),vec2(.31,1.30),vec2(.13,.08)),w2)); }
      else if(k==8.){ float W8=1.35, id=floor((p.x-.3)/W8); vec2 u=vec2(fract((p.x-.3)/W8)*W8-W8*.5,p.y-.38); float r=h1(vec2(id,sd*5.)+3.); over(c,vec3(.93,.92,.90),S1(bx(u,vec2(0.,-.14),vec2(.34,.16)),w2)); vec3 dr=mix(mix(vec3(.06,.07,.10),vec3(.66,.14,.10),step(.4,r)),hue(r*5.)*.45+.15,step(.65,r)); float skirt=step(.5,fract(r*7.)), wd=mix(.17,.13,smoothstep(.55,.95,u.y))+.06*smoothstep(1.0,1.3,u.y), hip=.14+.20*skirt*smoothstep(1.,.4,u.y);
          over(c,vec3(.78,.74,.68),S1(max(abs(abs(u.x)-.07)-.045,max(u.y-.9,-u.y)),w2)); over(c,skirt>.5?dr*.8:vec3(.10,.12,.18),S1(skirt>.5?max(abs(u.x)-hip,max(u.y-1.0,.38-u.y)):max(abs(abs(u.x)-.075)-.065,max(u.y-.95,.04-u.y)),w2)); over(c,dr,S1(max(abs(u.x)-wd,max(u.y-1.42,.86-u.y)),w2)); over(c,dr*.85,S1(max(abs(abs(u.x)-.235)-.042,max(u.y-1.38,.80-u.y)),w2)); over(c,vec3(.82,.78,.72),S1(min(el(u,vec2(0.,1.66),vec2(.085,.12)),bx(u,vec2(0.,1.48),vec2(.035,.08))),w2)); }
      else if(k==6.||k==7.){ float W6=1.9; vec2 u=vec2(fract(p.x/W6)*W6-W6*.5,p.y); float r=h1(vec2(floor(p.x/W6),sd*3.)); vec3 wood=vec3(.20,.10,.05); for(int s=-1;s<2;s+=2){ vec2 v=vec2(u.x*float(s)-.52,u.y); float who=step(.45,fract(r*(3.+float(s)))); over(c,wood,S1(min(bx(v,vec2(.20,.62),vec2(.025,.42)),min(bx(v,vec2(.0,.45),vec2(.22,.03)),bx(v,vec2(-.18,.22),vec2(.02,.22)))),w2)); if(who>.5){ vec2 b2=v-vec2(.05,0.); over(c,hue(fract(r*9.+float(s)*.3))*.32+.10,S1(min(bx(b2,vec2(.0,.84),vec2(.15,.34)),bx(b2,vec2(-.14,.56),vec2(.2,.08))),w2)); over(c,vec3(.50,.33,.23)*(.5+r),S1(el(b2,vec2(-.02,1.34),vec2(.095,.125)),w2)); } }
          if(k==7.) over(c,vec3(.90,.88,.84)*(.8+.2*sin(u.x*40.)),S1(max(abs(u.x)-.42-.06*(.76-u.y),max(u.y-.76,.30-u.y)),w2)); over(c,k==7.?vec3(.95):vec3(.46,.27,.14),S1(bx(u,vec2(0.,.75),vec2(.44,.025)),w2)); over(c,wood,k==7.?0.:S1(bx(u,vec2(0.,.37),vec2(.03,.37)),w2)); over(c,vec3(.95,.94,.90),S1(k==7.?min(bx(u,vec2(.16,.88),vec2(.03,.05)),el(u,vec2(-.14,.80),vec2(.12,.02))):bx(u,vec2(-.10,.82),vec2(.045,.045)),w2));
          float yl=2.35; over(c,vec3(.03),S1(bx(u,vec2(0.,2.9),vec2(.01,.45)),w2)); c=mix(c,vec3(3.2,2.1,.95),S1(el(u,vec2(0.,yl),vec2(.17,.14)),w2)); c+=vec3(.9,.50,.18)*exp(-dot(u-vec2(0.,yl),u-vec2(0.,yl))*3.); }
      else if(k==14.){ vec2 u=vec2(fract(p.x/.85)*.85-.425,p.y); over(c,vec3(.32,.08,.05),S1(bx(u,vec2(0.,.80),vec2(.19,.05)),w2)); over(c,vec3(.12),S1(bx(u,vec2(0.,.38),vec2(.03,.38)),w2)); vec2 v=(p-vec2(cw*.5,2.45))/vec2(.62,.30); float ng=abs(length(v)-1.)*.3; vec3 nc=fract(sd*7.)<.4?vec3(4.,.5,.9):fract(sd*7.)<.7?vec3(.3,3.2,3.6):vec3(4.,1.6,.3); c=mix(c,nc,S1(ng-.022,w2)); c+=nc*.12*exp(-ng*9.); }
      else if(k==10.){ float y0=.15+.9*smoothstep(1.2,.0,abs(p.x-cw*.5)*1.1), on=step(p.y,1.15)*step(p.y,y0); vec2 id=floor(vec2(p.x/.26+.5*mod(floor(p.y/.2),2.),p.y/.2)); float r=h1(id+sd); over(c,mix(vec3(.92,.95,.94),mix(vec3(.08,.50,.32),vec3(.14,.38,.66),step(.5,fract(r*5.))),step(.45,r))*(.75+.3*step(.15,fract(p.y/.2))),on); }
      else if(k==15.){ float r=h1(vec2(floor(p.x/.55),sd*3.)); vec2 u=vec2(fract(p.x/.55)*.55-.275,p.y-.1); float d=r<.3?max(abs(u.x)-.13-.05*u.y*2.,max(u.y-.34,-u.y)):r<.6?bx(u,vec2(0.,.24),vec2(.20,.24)):r<.8?min(bx(u,vec2(.0,.62),vec2(.016,.62)),max(abs(u.x)-.11,max(u.y-.24,-u.y))):el(u,vec2(0.,.30),vec2(.17,.28)); over(c,mix(hue(r*9.)*.6+.06,vec3(.62,.44,.24),step(.3,r)*step(r,.6)),S1(d,w2)); }
      else if(k==13.){ vec2 u=vec2(fract(p.x/1.3)*1.3-.65,p.y); over(c,vec3(.80,.62,.30),S1(bx(u,vec2(0.,.48),vec2(.025,.48)),w2)); over(c,vec3(.42,.04,.05),S1(abs(p.y-.86+.10*(1.-u.x*u.x*2.4))-.02,w2)); }
      else if(k<4.){ vec2 u=vec2(mod(p.x+.9,4.2)-2.1,p.y); over(c,vec3(.10,.09,.085),S1(bx(u,vec2(0.,.28),vec2(.20,.28)),w2)); float lf=max(el(u,vec2(0.,1.15),vec2(.42,.62)),-.03*sin(u.x*40.)*sin(u.y*31.)); over(c,vec3(.05,.13,.04)*(.6+.7*fract(atan(u.x,u.y-.5)*2.7)),S1(lf,w2)*step(.5,u.y)); } else { vec2 u=p-vec2(cw*.3,0.); over(c,vec3(.95),S1(bx(u,vec2(0.,.5),vec2(.20,.5)),w2)); over(c,vec3(.14,.12,.10),S1(max(el(u,vec2(.02,1.34),vec2(.15,.34)),-el(u,vec2(.06,1.36),vec2(.05,.14))),w2)); } } }
  if(k==10.){ vec2 p=q+R.xy/R.z*.18-vec2(cw-.62,2.38); float d=min(bx(p,vec2(0.),vec2(.27,.09)),bx(p,vec2(0.),vec2(.09,.27))); c=mix(c,vec3(.15,3.4,1.0),S1(abs(d+.03)-.03,w)); c=mix(c,vec3(.03,.55,.20),S1(d+.06,w)); c+=vec3(.02,.35,.12)*exp(-max(d,0.)*9.); }
  if(k==12.){ vec2 p=q-vec2(cw-.34,1.55); float s=S1(bx(p,vec2(0.),vec2(.075,.42)),w), f=fract((p.y+p.x*.9)*3.2); c=mix(c,(f<.25?vec3(.85,.04,.05):f<.5?vec3(.95):f<.75?vec3(.05,.13,.60):vec3(.95))*1.3*(1.1-abs(p.x)*6.),s); over(c,vec3(.75),S1(min(bx(p,vec2(0.,.46),vec2(.09,.05)),bx(p,vec2(0.,-.46),vec2(.09,.05))),w)); }
  return c*(k<4.?.50:k==14.?.55:k==7.?.62:k==6.?.72:.80)*mix(vec3(1.),vec3(1.12,.95,.72),warm*.8); }
`;

/* ---------------------------------------------------------------- the wall itself: replaces #include <normal_fragment_maps>. The ru- marks are where ruinshader.js steps in */
export const WALL = `
  /*ru-0*/{ vec3 N0=normalize(vWn), V=normalize(cameraPosition-vWp), up=vec3(0.,1.,0.), nn=N0, em=vec3(0.), tone=diffuseColor.rgb, c=tone; float st=vS.x, sd=vS.y, ro=.9, me=0., px=max(length(fwidth(vF.xy)),.0005); vec3 dc_=vWp-cameraPosition; float near_=clamp((14400.-dot(dc_,dc_))*.0002,0.,1.);
  if(st<-.5){
    float g=fbm(vWp.xz*.23+sd*9.);
    if(st<-5.5){ // a glowing sign: a frame of tube, one word a row, each row another trade
      float n=max(1.,floor(vF.w/max(.5,vF.z*.62)+.5)), rh=vF.w/n, row=floor(vF.y/rh), r=h1(vec2(row*3.+sd*91.,sd*40.)), k=row<.5?vS.z:5.+floor(r*9.99), scr=vS.w>3.5&&r>.72?floor(r*50.)-floor(r*12.5)*4.:vS.w; vec2 q=vec2(vF.x,fract(vF.y/rh)*rh); vec3 nc=r<.3?vec3(1.,.10,.08):r<.48?vec3(1.,.55,.08):r<.62?vec3(.15,1.,.45):r<.8?vec3(.15,.75,1.):vec3(1.,.15,.65), bg=r<.5?vec3(.03,.03,.035):r<.75?vec3(.32,.02,.02):vec3(.45,.33,.03);
      vec2 tc=vec2(.5-(q.x/vF.z-.5)*1.06,q.y/rh); float fit=min(1.,vF.z/rh*.25*1.6); tc.y=(tc.y-.5)/max(fit,.34)+.5; float a=abs(tc.y-.5)<.48?textureGrad(uT,vec2((clamp(scr,0.,7.)+clamp(tc.x,.01,.99))/8.,(clamp(k,3.,16.)-2.-tc.y)/14.),dFdx(vF.xy)/vec2(vF.z*8.,rh*14.*fit),dFdy(vF.xy)/vec2(vF.z*8.,rh*14.*fit)).r:0.; a=smoothstep(.25,.7,a); float e=min(min(vF.x,vF.z-vF.x),min(q.y,rh-q.y)), tube=S1(abs(e-.06)-.018,px);
      c=mix(bg,vec3(.75),a*.8)+nc*tube*.3; em=nc*(a*1.5+tube*1.8+exp(-abs(e-.06)*14.)*.12)*(.22+uNight*2.2)*mix(.5,1.,step(.12,fract(r*31.))); ro=.35; }
    else if(st<-4.5){ float row=vF.y/.24, ln=fract(row), col=fract(vF.x/.30+.5*mod(floor(row),2.)); vec2 id=vec2(floor(vF.x/.30+.5*mod(floor(row),2.)),floor(row)); float fine=1.-smoothstep(.05,.2,px); c=tone*(.74+.36*g)*(1.+.35*(h1(id+sd*7.)-.5)*fine)*(1.-.5*fine*smoothstep(.16,.0,ln))*(1.-.35*fine*smoothstep(.06,.0,min(col,1.-col))); nn=normalize(N0-up*.25*(.5-ln)*fine); ro=.8; }      // slates and tiles, course by course
    else if(st<-3.5){ me=.55; ro=.16; float cap=sp(vF.y,vF.w-.07,vF.w+1.,px), bar=pu(vF.x,1.5,0.,.05,px); c=mix(mix(vec3(.16,.21,.23),tone*.5,.35),vec3(.42,.43,.43),max(cap,bar)); ro=mix(ro,.4,max(cap,bar)); }
    else if(st<-2.5){ float t2=fract(vF.x/1.15+.37*floor(vF.y/.4)); c=tone*mix(scan(vF.xy/2.,5.),vec3(1.),smoothstep(.05,.4,px))*(.80+.34*vn(vF.xy*vec2(.5,1.6)+sd*20.))*(1.-.35*(1.-smoothstep(.004,.012+px,min(t2,1.-t2)*1.15))*(1.-smoothstep(.06,.2,px))); c*=1.-.30*smoothstep(.55,.9,vn(vec2(vF.x*4.,vF.y*.4+sd*9.))); ro=.85; }
    else if(st<-1.5){ float rib=.5+.5*sin(vF.y*42.); c=tone*(.72+.28*mix(rib,.5,smoothstep(.02,.1,px)))*(.8+.35*vn(vF.xy*3.)); nn=normalize(N0+up*.3*cos(vF.y*42.)*(1.-smoothstep(.02,.1,px))*step(abs(N0.y),.5)); ro=.5; me=.35; }
    else { float s=smoothstep(.03,.0,abs(fract(vWp.x*.24+sd)-.5)-.015)*(1.-smoothstep(.05,.3,px)); c=tone*(.72+.45*g)*mix(1.,.7,s)*scan(vWp.xz*.31,1.); ro=mix(.95,.5,smoothstep(.62,.75,g)); }
    aoK=.95; }
  else {
    float gc=floor(vS.w/16.+.01), layer=vS.w-gc*16., u=vF.x, v=vF.y, L=vF.z, H=vF.w, h2=fract(sd*7.31), h3=fract(sd*13.7), h4=fract(sd*23.1); bool home=gc==1.||gc==20.||gc==2.||gc==21.||gc==22., aloft=gc==31.||gc==21.;
    float gh=aloft||(gc<.5&&H<=9.)||(gc==20.&&H<=9.)?0.:min(4.6,H), fh=vS.z; bool ground=v<gh&&!aloft; vec3 T=cross(N0,up), Vt=vec3(dot(V,T),V.y,max(dot(V,N0),.05)); vec2 dir=Vt.xy/Vt.z, fw=max(fwidth(vF.xy),vec2(.0006))*1.15;
    vec3 Lw=vec3(.3,.8,.5);
    #if NUM_SUN_LIGHTS > 0
    Lw=normalize((vec4(sunLights[0].direction,0.)*viewMatrix).xyz);
    #endif
    vec3 Ls=vec3(dot(Lw,T),Lw.y,dot(Lw,N0)); vec2 ld=Ls.z>.02?clamp(Ls.xy/Ls.z,vec2(-4.),vec2(4.)):vec2(0.); float big=vn(vec2(u*.16,v*.10)+sd*40.)*.62+vn(vec2(u*.5,v*.33)+sd*17.)*.38;
    vec3 trim=tone*1.18, frameC=vec3(.05), avgGlass=vec3(.06,.075,.085); float bw=3., rz=.1, dp=.2; vec2 mun=vec2(1.,2.); B.pk=1.; B.pw=0.; B.bk=1.; B.bh=0.; B.sill=0.; B.hoodW=0.; B.hoodH=0.; B.cor=0.; B.rail=0.; float sc=layer>5.5&&layer<6.5?1.:layer==5.?1.25:2.;      // cut stone: courses a hand and a half high, as masons lay them
    vec4 W=vec4(.26,.74,.26,.80); bool curtain=st<.5;
    if(curtain){ bw=1.5; W=vec4(.03,.97,.06+.20*step(.5,h3),.995); rz=.10; dp=.03; B.pw=h2<.7?.07:0.; B.bh=h2>.35?.14:0.; if(h4>.72){ B.pk=4.; B.pw=.55; rz=.35; } trim=h3<.35?vec3(.50,.51,.51):h3<.6?vec3(.07,.07,.075):h3<.8?vec3(.62,.61,.58):vec3(.16,.11,.07); mun=vec2(1.); }
    else if(st<1.5){ bw=2.5+sd*.9; rz=.07; dp=.20; B.sill=.10; B.hoodH=.20; B.hoodW=.14; trim=layer>5.5&&layer<7.5?mix(vec3(.44,.38,.29),vec3(.33,.20,.14),step(.62,h3)):tone*1.15; if(h2>.45){ B.pk=h4>.5?2.:3.; B.pw=.62; rz=.13; } if(h3>.3){ B.bk=h3>.6?4.:3.; B.bh=.24; } if(layer<5.5&&h4>.45){ W=vec4(.20,.80,.22,.84); } frameC=h4<.4?vec3(.05,.06,.055):h4<.75?vec3(.50,.49,.46):vec3(.10,.06,.04); B.cor=H>12.?.55:0.; }
    else if(st<2.5){ bw=h2<.5?1.45:1.8; W=vec4(.03,.97,.02,.98); W.z=.36; W.w=.90; rz=.24; dp=.16; B.bh=fh*.62; B.pk=5.; B.pw=h3>.4?.6:0.; mun=vec2(1.); trim=tone*1.05; frameC=vec3(.10,.10,.105); }
    else if(st<3.5){ bw=3.9+h2; W=vec4(.10,.90,.02,.76); rz=1.25; dp=.06; B.bh=.24; B.pw=.24; B.pk=h3>.5?1.:2.; B.rail=1.02; mun=vec2(3.,1.); trim=tone*1.1; frameC=h4>.5?vec3(.55):vec3(.08); }
    else if(st<4.5){ bw=5.6; W=vec4(.05,.95,.34,.92); rz=.1; dp=.9; B.bh=.3; B.pw=.5; }
    else if(st<5.5){ bw=2.1+h2*1.1; W=vec4(.20,.80,.20,.88); rz=.55; dp=.05; B.bh=.52; B.pw=.46; mun=vec2(1.); trim=tone*1.12; frameC=vec3(.07); }
    else if(st<6.5){ bw=2.1+h2*.5; W=vec4(.20,.80,.27,.90); rz=.30; dp=.10; B.pw=bw*.36; trim=tone*1.15; frameC=vec3(.10,.09,.08); B.cor=1.2; if(h3>.5){ B.bk=12.; B.bh=.7; } }
    else if(st<7.5){ bw=2.7+h2*.9; W=vec4(.14,.86,.30,.80); rz=.42; dp=.06; B.hoodH=.09; B.hoodW=.16; B.bh=h3>.5?.16:0.; B.pw=h4>.55?.3:0.; mun=vec2(h2>.5?3.:4.,1.); trim=mix(tone,vec3(.60,.58,.53),.55); frameC=h3<.5?vec3(.52,.53,.52):vec3(.10,.17,.16); }
    else if(st<8.5){ bw=2.9+h2*.8; W=vec4(.14,.86,.28,.76); rz=.45; dp=.08; B.hoodH=.14; B.hoodW=9.; mun=vec2(2.,4.); trim=vec3(.68,.66,.61); frameC=h3<.5?vec3(.60):mix(hue(h4)*.25+.1,vec3(.3),.3); B.cor=.5; }
    else if(st<9.5){ bw=2.35+h2*.4; W=vec4(.27,.73,.20,.82); rz=.03; dp=.15; B.sill=.07; B.hoodH=layer>6.5?.26:.16; B.hoodW=.02; mun=vec2(3.,4.); trim=layer>5.5?mix(vec3(.55,.52,.45),tone*.75,step(.6,h3)):tone*1.12; frameC=vec3(.66,.65,.61); B.bk=20.; B.cor=.35; }
    else if(st<10.5){ bw=2.15+h2*.5; W=vec4(.09,.91,.13,.89); rz=.22; dp=.16; B.pw=.24; B.bh=.38; B.cor=.8; mun=vec2(2.,2.); trim=tone*1.08; frameC=h3<.6?vec3(.06,.055,.05):vec3(.09,.13,.11); }      // cast iron: tall wide windows between thin columns
    else { bw=2.9+h2*.7; W=vec4(.19,.81,.31,.80); rz=.03; dp=.14; B.hoodH=.11; B.hoodW=.30; B.bh=.16; mun=vec2(3.,1.); trim=vec3(.68,.66,.60); frameC=h4<.5?vec3(.13,.07,.035):h4<.8?vec3(.52,.52,.50):vec3(.04,.12,.13); }      // a painted house: a concrete sunshade over every window, the floor slab showing
    float fine=1.-smoothstep(.03,.12,px), rel=1.-smoothstep(.30,.9,px);
    // ---------------------------------------------------- material of the wall, kept apart from its shape
    vec3 tx=scan(vF.xy/sc,layer); if(layer==5.) tx=mix(vec3(1.),tx,.55); vec2 bk=vF.xy/vec2(.225,.075); bk.x+=.5*mod(floor(bk.y),2.); float brick=(layer==6.||layer==7.)&&!curtain?1.:0.; vec3 mat=tone*mix(tx,vec3(1.),smoothstep(.06,.5,px)); vec3 nt=texture(uN,vec3(vF.xy/sc,layer)).xyz*2.-1.;
    if(brick>.5) mat*=1.+.30*(h1(floor(bk)+sd*50.)-.5)*fine;
    else if(layer==5.){ vec2 a=vF.xy/vec2(.86,.36); a.x+=.5*mod(floor(a.y),2.); vec2 e=min(fract(a),1.-fract(a))*vec2(.86,.36); float j=(1.-smoothstep(.003,.008+px,min(e.x,e.y)))*(1.-smoothstep(.06,.2,px)); mat*=(1.+.13*(h1(floor(a)+sd*31.)-.5))*(1.-.26*j); }
    else if(!curtain&&st<8.){ vec2 a=vec2(u/(bw),(v-gh)/fh); float j=pu(v-gh,fh,0.,.022,fw.y)+pu(u,bw*2.,0.,.022,fw.x); mat*=1.-.30*min(j,1.)*step(st,7.5); }
    float stain=vn(vec2(u*3.1,v*.22+sd*30.)), gr=mix(.72,1.,smoothstep(-.3,3.2,v+big*1.8-.6)); vec3 dirt=vec3(.86+.28*big)*gr; dirt*=1.-.26*smoothstep(.55,.9,stain)*smoothstep(H-14.,H,v)*step(.5,st);
    #ifdef NEAR
    float lay=vN.x, dep=vD; vec3 G=vN.y<.5?vec3(0.,0.,1.):vN.y<1.5?vec3(1.,0.,0.):vN.y<2.5?vec3(-1.,0.,0.):vN.y<3.5?vec3(0.,1.,0.):vec3(0.,-1.,0.), GN=T*G.x+up*G.y+N0*G.z;
    { vec2 w=G.z>.5?vF.xy:G.x!=0.?vec2(dep,v):vec2(u,dep); float k1=1.-smoothstep(.0015,.007,px), k2=1.-smoothstep(.004,.02,px); float a=.5, b=.5, e=.5; bool seen=!(lay>4.5&&lay<5.5||lay>10.5&&lay<11.5);      // glass has no grain, and grain is not worth its price where a pixel cannot show it
      if(seen&&px<.012){ b=vn(w*63.+9.); e=vn(w*17.+sd*30.); mat*=1.+k2*(b-.5)*.22+(e-.5)*.14*k2; nt.xy+=k2*(vec2(vn(w*63.+vec2(9.3,9.)),vn(w*63.+vec2(9.,9.3)))-b)*.35; }
      if(seen&&px<.004){ a=vn(w*210.); mat*=1.+k1*(a-.5)*.34; nt.xy+=k1*(vec2(vn(w*210.+vec2(.35,0.)),vn(w*210.+vec2(0.,.35)))-a)*.45; }
      float pit=smoothstep(.74,.80,b)*smoothstep(.5,.7,e)*k2; mat*=1.-.35*pit;
      if(brick>.5){ vec2 f=min(fract(bk),1.-fract(bk))*vec2(.225,.075); float m=1.-smoothstep(.003,.0075+px*.7,min(f.x,f.y)); m*=k2; vec2 sg=(step(.5,fract(bk))*2.-1.)*vec2(1.-smoothstep(.004,.012,f.x),1.-smoothstep(.004,.012,f.y)); nt.xy+=sg*.9*k2; mat=mix(mat,mix(vec3(.34,.32,.29),tone,.25)*(.8+.4*a),m*.85); mat*=1.-.35*k2*step(.93,h1(floor(bk)+sd*13.))*step(G.z,2.); }
      else if(layer==5.){ vec2 a5=vF.xy/vec2(1.15,.52); a5.x+=.5*mod(floor(a5.y),2.); vec2 f=min(fract(a5),1.-fract(a5))*vec2(1.15,.52), sg=(step(.5,fract(a5))*2.-1.)*vec2(1.-smoothstep(.008,.030,f.x),1.-smoothstep(.008,.030,f.y)); nt.xy+=sg*1.5*k2; mat*=1.+.10*k2*(vn(vF.xy*vec2(3.,19.)+floor(a5)*7.)-.5)*2.; } }
    #endif
    float Rg=0., Rp=0., Re=9.; bool blank=L<1.9, front=gc>1.5&&gc<19.||gc==30.;
    if(ground&&front){
      // ================================================== what stands on the pavement: shops, lobbies, front doors, shutters
      float kind=gc, W0=L, u0=u, s2=sd; if(gc==30.){ float n=max(1.,floor(L/5.6+.5)); W0=L/n; u0=u-floor(u/W0)*W0; float r=h1(vec2(floor(u/W0),sd*77.)); kind=r<.2?4.:5.+floor(fract(r*7.)*11.); s2=(floor(r*32.)+.5)/256.; }
      float q0=floor(s2*256.+.5), scr=floor(q0/32.), kn=q0-scr*32.; int gi=int(kind-2.5); vec3 k1=BOARD[gi*4+int(mod(kn,3.))], k2=BOARD[gi*4+3]; { float la=dot(k1,vec3(.33)), lb=dot(k2,vec3(.33)); if(abs(la-lb)<.12) k2=la>.25?vec3(.02):vec3(.85); }
      if(blank||kind<4.5&&kind>3.5&&W0<1.2) { c=mat*dirt*.9; }
      else {
        float pil=min(.24,W0*.06), fTop=gh-.34, fBot=gh-1.18, oT=kind==2.?2.95:kind==3.?gh-.5:kind==4.?min(2.95,gh-1.):fBot-.10, oB=kind==2.||kind==4.||kind==3.?.03:kn>24.?.06:.38, x0=pil, x1=W0-pil, dz=kind==4.?.14:kind==2.?.34:.26; if(kind==2.){ float half_=min(.95,W0*.5-.15); x0=W0*.5-half_; x1=W0*.5+half_; }
        vec2 p0=vec2(u0,v), p1=p0-dir*dz*rel; bool shopK=kind>4.5; float dw=(shopK||kind==3.)&&W0>3.?1.:0.; // the glazed door of a shop is its first metre
        #define OPEN(p) max(sp(p.x,x0,x1,fw.x)*sp(p.y,oB,oT,fw.y),dw*sp(p.x,x0+.12,x0+1.18,fw.x)*sp(p.y,.03,oT,fw.y))
        #ifdef NEAR
        p1=p0; float o0=lay>10.5&&lay<13.5?1.:0., o1=lay>10.5&&lay<12.5?1.:0., sh=Ls.z>.02?OPEN((p1+G.xy*.01+ld*dep)):0.;
        #else
        float o0=OPEN(p0), o1=OPEN(p1), sh=Ls.z>.02?OPEN((p1+ld*dz)):0.;
        #endif
        // the front itself: stone or painted timber, panels below the glass
        vec3 wood=kind==2.||kind==3.||kind==4.?mat*dirt:mix(mat*dirt,k1*.55+.02,step(.35,fract(kn*.37))); c=wood; ro=kind>4.5?.5:.85; nn=normalize(N0+(T*nt.x+up*nt.y)*.6*fine*step(kind,4.5));
        if(shopK){ vec2 pn=vec2(fract((u0-x0)/1.05)*1.05,v); float e=abs(bx(pn,vec2(.525,oB*.52),vec2(.40,oB*.26))); c*=1.-.35*(1.-smoothstep(.01,.022+px,e))*step(.2,oB); }
        if(kind==2.){ float fr=sp(u0,x0-.28,x1+.28,fw.x)*sp(v,0.,oT+.30,fw.y); c=mix(c,trim*.85*(.85+.2*big)*mix(vec3(1.),scan(vF.xy/2.,5.),fine),fr); c*=1.-.3*fr*(1.-smoothstep(.0,.03+px,abs(v-oT-.06))); }
        vec3 inside=vec3(0.); float gl=0.;
        vec3 opening; float oro=.1, ome=0.; vec3 oem=vec3(0.), on=N0;
        if(kind==4.){ float rb=sin(p1.y*58.); opening=mix(vec3(.22,.23,.23),mix(vec3(.12,.20,.17),vec3(.26,.17,.11),step(.5,h4)),step(.35,h2))*(.80+.22*rb*(1.-smoothstep(.02,.07,px)))*(.75+.4*vn(p1*vec2(.6,2.)+sd*40.)); on=normalize(N0+up*cos(p1.y*58.)*.35*(1.-smoothstep(.02,.07,px))); oro=.55; ome=.3; opening*=mix(1.,.5,S1(bx(p1,vec2((x0+x1)*.5,.12),vec2(.3,.03)),px)); }
        else if(kind==2.){ // a front door: panels, a light above, a brass knob
          vec2 p=p1-vec2(W0*.5,0.); float dbl=step(2.9,W0), dx=dbl>.5?abs(p.x)-.44:p.x+.0; vec3 dc=h2<.2?vec3(.03,.035,.04):h2<.38?vec3(.02,.09,.06):h2<.54?vec3(.25,.03,.025):h2<.7?vec3(.03,.06,.15):h2<.86?vec3(.20,.10,.045):vec3(.42,.42,.40); opening=dc*(.85+.3*vn(p*vec2(9.,1.)));
          float pnl=min(min(abs(bx(vec2(abs(dx)-.18,p.y),vec2(0.,.52),vec2(.12,.30))),abs(bx(vec2(abs(dx)-.18,p.y),vec2(0.,1.28),vec2(.12,.34)))),9.); opening*=1.-.45*(1.-smoothstep(.006,.02+px,pnl)); float glz=S1(min(bx(p,vec2(0.,2.55),vec2(.80,.24)),h3>.45?bx(vec2(dx,p.y),vec2(0.,1.62),vec2(.26,.30)):9.),px); gl=glz; float lit=step(.45,uNight)*step(.3,h4); oem=glz*vec3(1.,.66,.34)*(.12+.9*lit); opening=mix(opening,vec3(.04,.05,.05),glz); opening=mix(opening,vec3(.55,.40,.16),S1(length(vec2(dx-(dbl>.5?-.30:.34),p.y-1.02))-.035,px)); oro=mix(.42,.08,glz); ome=.3*glz; opening=mix(opening,trim*.5,S1(abs(p.y-2.26)-.05,px)); if(dbl>.5) opening*=1.-.7*(1.-smoothstep(.0,.012+px,abs(p.x))); }
        else {
          vec3 R=vec3(-Vt.x,-Vt.y,Vt.z); vec2 q=clamp(p1,vec2(.01),vec2(W0-.01,gh-.01)); 
          #ifdef PANE
          if(distance(cameraPosition,vWp)>13.)      // nearer than that the real room is seen through it
          #elif defined(NEAR)
          if(lay>10.5&&lay<11.5)
          #endif
          inside=shopIn(kind,q,R,W0,min(oT+.35,gh),h2+kn*.37,px);
           float far2=smoothstep(.22,.9,px); inside=mix(inside,vec3(.42,.36,.28),far2*.6);
          float day=(1.-uNight*.97), lampK=kind==4.?0.:step(.12,fract(kn*.71)+.0)*mix(.44,.55,uNight); inside*=vec3(.16,.18,.20)*day+lampK*(kind<3.5?.62:1.)*vec3(1.,.93,.82);
          // the frame: a door with its handle, bars between the panes, a transom
          float bar=0., n=max(1.,floor((x1-x0-dw*1.18)/2.1+.5)), gw=(x1-x0-dw*1.25)/n, gx=p1.x-x0-dw*1.25; bar=max(bar,step(0.,gx)*pu(gx+.03,gw,0.,.06,fw.x)); bar=max(bar,sp(p1.y,2.48,2.56,fw.y)*step(kind,3.5)); bar=max(bar,1.-sp(p1.x,x0+.05,x1-.05,fw.x)); bar=max(bar,1.-sp(p1.y,-1.,oT-.06,fw.y)); if(oB>.1) bar=max(bar,step(x0+1.24,p1.x)*(1.-sp(p1.y,oB+.06,99.,fw.y)));
          if(dw>.5){ float dx=p1.x-x0-.65; bar=max(bar,S1(abs(bx(vec2(dx,p1.y),vec2(0.,1.13),vec2(.47,1.07)))-.045,px)); bar=max(bar,sp(p1.y,2.22,2.30,fw.y)*step(dx,.55)); bar=max(bar,step(dx,.6)*(1.-sp(p1.y,.16,99.,fw.y))); float hd=S1(bx(vec2(dx,p1.y),vec2(.36,1.05),vec2(.015,.20)),px); inside=mix(inside,vec3(.5),hd); }
          #ifdef NEAR
          bar=lay>11.5?1.:0.;
          #endif
          vec3 fc=kind==3.?vec3(.20,.20,.20):mix(vec3(.06),k1*.6,step(.5,h3)); float F=.035+.9*pow(1.-clamp(dot(V,N0),0.,1.),5.); gl=1.-bar; opening=mix(vec3(.05),fc,bar); ome=mix(.38,.2,bar); oro=mix(.05,.4,bar); oem=inside*gl*(1.-F); on=normalize(N0+(T*(vn(p1*.9+kn)-.5)+up*(vn(p1*.9+7.)-.5))*.02*gl); }
        float rev=clamp(o0-o1,0.,1.); c=mix(c,mix(c*.62,opening,o1),o0); ro=mix(ro,mix(.8,oro,o1),o0); me=mix(0.,ome,o1*o0); em=oem*o1*o0; nn=normalize(mix(nn,mix(N0,on,o1),o0)); gl*=o0*o1; sunK=mix(1.,mix(.55,sh,o1),o0);
        #ifdef NEAR
        if(lay>12.5) sunK=sh; if(lay>10.5&&lay<11.5) nn=normalize(on); else nn=normalize(GN+(nn-N0)*.8); if(lay>11.5) c*=mix(.72,1.,smoothstep(.0,-.02,dep-dz));
        #endif
        // the board over the shop with a word on it, lamps along its top
        if(shopK){ float b1=sp(u0,.05,W0-.05,fw.x)*sp(v,fBot,fTop,fw.y); vec3 bc=k1*(.9+.15*big); vec2 m=vec2(u0-W0*.5,v-(fBot+fTop)*.5); float s=min(1.,(W0-.4)/2.3); vec2 tc=vec2(.5-m.x/(2.24*s),.5+m.y/(.56*s)); float a=abs(tc.x-.5)<.495&&abs(tc.y-.5)<.48?textureGrad(uT,vec2((scr+tc.x)/8.,(kind-2.-tc.y)/14.),dFdx(vF.xy)/(s*vec2(17.92,7.84)),dFdy(vF.xy)/(s*vec2(17.92,7.84))).r:0.; a=smoothstep(.25,.7,a);
          bc=mix(bc,k2,a); bc*=1.-.4*(1.-smoothstep(.0,.03+px,abs(min(min(u0-.05,W0-.05-u0),min(v-fBot,fTop-v))-.05))); c=mix(c,bc,b1); em=mix(em,(k2*a*1.1+k1*.10)*(.10+uNight*1.3*step(.2,h4)),b1); ro=mix(ro,.45,b1); me*=1.-b1; gl*=1.-b1; nn=normalize(mix(nn,N0,b1)); sunK=mix(sunK,1.,b1);
          float led=sp(v,fTop,gh,fw.y); c=mix(c,trim*.8*(.8+.3*big),led); c*=1.-.45*smoothstep(.22,.0,fBot-v)*step(v,fBot); }
        Rg=gl; Rp=h2; Re=min(min(p1.x-x0,x1-p1.x),min(p1.y-oB,oT-p1.y)); }
    }
    else {
      // ================================================== bays and floors
      float n=max(1.,floor(L/bw+.5)), cw=L/n, base=gh, rows=floor((H-gh-.55)/fh+.02); if(ground){ base=0.; rows=1.; fh=gh; W.z=.27; W.w=.74; if(st>2.5&&st<8.5&&st!=6.) { rz=.1; dp=.16; B.bh=0.; B.rail=0.; B.hoodH=.15; B.hoodW=.1; W.x=.25; W.y=.75; } if(curtain){ W.z=.05; W.w=.9; } if(gc<.5) blank=true; if(st==2.){ B.bh=0.; } }
      B.cw=cw; B.fh=fh; B.base=base; B.top=base+rows*fh; B.H=H; B.L=L; B.W=vec4(W.xy*cw,W.zw*fh); B.w=fw; if(blank||rows<1.){ B.top=-9.; B.sill=0.; B.hoodH=0.; if(st>2.5) { B.bh=0.; B.pw=0.; } } if(ground) B.pw=min(B.pw,.5); if(ground&&st>8.5&&st<9.5) { mat=mix(vec3(.62,.60,.54),mat,step(.7,h4)); brick=0.; }
      rz*=rel; dp*=rel;
      #ifdef NEAR
      vec2 p0=vF.xy, p1=p0, p2=p0; float a0=lay<2.5?1.:0., a1=a0, o1=lay>3.5?1.:0., o2=lay>4.5?1.:0., fProud=a0, fSide=0., fWall=lay>2.5&&lay<3.5?1.:0., fRev=lay>3.5&&lay<4.5?1.:0., fGl=lay>4.5?1.:0., s1=1., s2=1.; rel=1.;
      if(Ls.z>.02&&lay>2.5){ vec2 q9=p0+G.xy*.012+ld*dep; s1=1.-proud(q9); s2=s1*hole(q9-ld*rz); }
      #else
      vec2 p0=vF.xy, p1=p0-dir*rz, p2=p1-dir*dp; float a0=proud(p0), a1=proud(p1), o1=hole(p1), o2=hole(p2);
      // what the ray meets: the proud layer, its side, the wall, the side of the window, the glass
      float fProud=a0, fSide=(1.-a0)*a1, fWall=(1.-a0)*(1.-a1)*(1.-o1), fRev=(1.-a0)*(1.-a1)*o1*(1.-o2), fGl=(1.-a0)*(1.-a1)*o1*o2;
      float s1=1., s2=1.; if(Ls.z>.02&&rel>.01&&N0.y<.5){ if(a0<.99){ s1=1.-proud(p1+ld*rz); if(fGl>.01) s2=(1.-proud(p2+ld*(rz+dp)))*hole(p2+ld*dp); } } s1=mix(.62,s1,rel); s2=mix(.5,s2,rel);
      #endif
      // colours of each
      vec3 tT=trim*mix(vec3(1.),scan(vF.xy/2.,brick>.5&&B.pw>.5&&st<1.5?layer:5.),fine*.8)*dirt; if(st>.5&&st<1.5&&B.pw>.5){ float pr=pu(p0.x+B.pw*.5,cw*B.pk,0.,B.pw,fw.x)*step(p0.y,H-B.cor); tT=mix(tT,mat*dirt*1.06,pr); } if(st>4.5&&st<6.5||st>1.5&&st<3.5) tT=mat*dirt*1.06; if(curtain) tT=trim*(.85+.2*big);
      float y1=fract((p1.y-base)/fh)*fh, x1c=fract(p1.x/cw)*cw; vec3 wl=mat*dirt; if(curtain){ wl=mix(tone*.35+.03,trim*.55,step(.5,h4)); } if(st==6.) wl=mix(wl*.45,vec3(.06,.065,.06),step(.5,h4))*(.8+.4*pu(p1.x,cw/7.,0.,cw/16.,fw.x));
      if(st==8.) { float stripe=pu(y1,.34,0.,.09,fw.y)*step(y1,B.W.z*.9)*step(.4,h2)*step(0.,p1.y-base); wl=mix(wl,mix(trim,hue(h4)*.35+.25,.5),stripe*.8); }
      if(st>.5&&!blank){ // rain runs from the ends of every sill
        float sx=min(abs(x1c-B.W.x),abs(x1c-B.W.y)), run=smoothstep(.16,.0,sx)*smoothstep(B.W.z,0.,y1)*step(y1,B.W.z)*vn(vec2(p1.x*9.,p1.y*.6)); wl*=1.-.55*run*fine*step(p1.y,B.top); }
      float crev=1.-.38*exp(-abs(fract((p1.y-base)/fh)*fh-B.W.w-B.hoodH)*9.)*step(.01,B.hoodH)*rel*step(p1.y,B.top);      // dark under what hangs over
      wl*=mix(1.,.86,clamp(rz*2.,0.,1.))*crev;
      vec3 cs=mix(mat*dirt,trim*dirt,.5)*.72;
      // ---------- glass, and the room behind it
      vec2 cell=floor(vec2(p2.x/cw,(p2.y-base)/fh)), q=vec2(p2.x-cell.x*cw,p2.y-base-cell.y*fh), w0=B.W.xz, w1=B.W.yw; cell+=sd*vec2(91.,37.); float r0=h1(cell), r1=h1(cell*1.7+5.), r2=h1(cell*2.3+11.); vec3 cg=vec3(.03), emg=vec3(0.), ng=N0; float rog=.06, meg=.5, gl=0.;
      if(fGl>.002){
        vec3 R=vec3(-Vt.x,-Vt.y,Vt.z), S=vec3(cw,fh,4.6), P=vec3(clamp(q,vec2(.01),S.xy-.01),0.), t3=(step(0.,R)*S-P)/(R+sign(R)*1e-4+1e-5); float t=min(t3.x,min(t3.y,t3.z)); vec3 h=P+R*t; float lit=step(mix(.84,home?.45:.55,uNight),r0), dep=exp(-h.z*.32);
        vec3 wc=mix(vec3(.46,.42,.36),mix(vec3(.30,.36,.40),vec3(.52,.38,.27),r1),.6), room; if(t==t3.y) room=R.y>0.?vec3(.55)+(home?0.:lit*1.9*step(.70,fract(h.z*.42))*step(.3,fract(h.x/cw*2.))):vec3(.20,.15,.11); else { room=wc*(t==t3.z?1.:.72); if(t==t3.z){ vec2 pc=h.xy-vec2(cw*(.3+.4*r2),1.65); room=mix(room,mix(hue(r1*5.)*.4,vec3(.2),.4),S1(bx(pc,vec2(0.),vec2(.34,.26)),px*2.)); } room=mix(room,vec3(.13,.09,.07),step(h.y,home?.85:.75)*step(.35,fract(r2*3.))*(1.-fine*.0)); }
        vec3 warm=mix(vec3(1.,.66,.34),vec3(.86,.92,1.),home?step(.92,r1):step(.35,r1)); vec3 inside=room*(vec3(.20,.22,.25)*dep*(1.-uNight*.97)+lit*warm*.72);
        // curtains, nets and blinds hang just behind the pane
        vec2 wq=(q-w0)/(w1-w0), zq=(q+R.xy/R.z*.12*rel-w0)/(w1-w0); float cv=0.; vec3 cc=vec3(.5);
        if(home){ float pull=r1<.25?.0:r1<.7?.20+.16*r2:r1<.82?.5:0., hx=abs(zq.x-.5)*2., pleat=.5+.5*sin(zq.x*(w1.x-w0.x)*48.+sin(zq.y*5.+r2*9.)*1.2); cv=smoothstep(1.-pull*2.-.02,1.-pull*2.+.02,hx)*step(.01,pull); cc=mix(mix(vec3(.60,.56,.48),mix(vec3(.34),hue(r2*4.)*.26+.16,.55),step(.74,r0)),vec3(.68),step(.85,r2))*(.62+.5*mix(pleat,.5,smoothstep(.02,.08,px))); if(r1>.82){ cv=.72; cc=vec3(.66,.65,.60)*(.75+.35*pleat); } else if(r2<.22){ float bl=step(1.-r0*.9,zq.y); cv=max(cv,bl); cc=mix(cc,vec3(.58,.56,.50)*(.9+.1*sin(q.y*60.)*fine),bl); } }
        else { float bl=step(1.-r1*r1*.95,zq.y)*step(.25,r2); cv=bl; cc=mix(vec3(.46,.45,.42),vec3(.28,.30,.31),r2)*(.70+.30*sin(q.y*110.)*(1.-smoothstep(.008,.03,px))); }
        inside=mix(inside,cc*(vec3(.34,.36,.38)*(1.-uNight*.96)+lit*warm*.42)*mix(1.,.55,smoothstep(.0,.9,1.-zq.y)*.3),cv);
        if(home&&r2>.86&&zq.y<.34){ vec2 pl=vec2((zq.x-.5)*(w1.x-w0.x),zq.y*(w1.y-w0.y)); inside=mix(inside,vec3(.018,.05,.012)*(.5+.9*(1.-uNight)),S1(min(el(pl,vec2(.12*(r0-.5),.28),vec2(.16,.17)),9.),px)); inside=mix(inside,vec3(.30,.12,.06),S1(bx(pl,vec2(.12*(r0-.5),.07),vec2(.07,.07)),px)); }
        // frame and glazing bars
        vec2 ws=w1-w0, wp=q-w0; float fr=max(1.-sp(wp.x,.055,ws.x-.055,fw.x),1.-sp(wp.y,.055,ws.y-.055,fw.y)), tb=curtain?0.:.018+.012*step(mun.x,1.5); if(mun.x>1.5) fr=max(fr,pu(wp.x+tb,ws.x/mun.x,0.,tb*2.,fw.x)); if(mun.y>1.5) fr=max(fr,pu(wp.y+tb*1.3,ws.y/mun.y,0.,tb*2.6,fw.y)); if(st==2.) fr=max(fr,sp(wp.y,ws.y*.74,ws.y*.74+.05,fw.y)); if(curtain) fr*=.9*step(B.pw,.01);
        #ifdef NEAR
        fr=lay>5.5?1.:0.;
        #endif
        gl=1.-fr;
        // panes are never quite flat, and what they mirror is the street opposite as well as the sky
        ng=normalize(N0+T*((r0-.5)*.018+(vn(vF.xy*.55+r1*9.)-.5)*.03)+up*((r2-.5)*.018+(vn(vF.xy*.55+30.)-.5)*.03)); vec3 Rf=reflect(-V,ng); float az=atan(Rf.x,Rf.z)*5.5+floor(vWp.x*.008+vWp.z*.006)*1.7, ih=h1(vec2(floor(az),3.)), e=Rf.y/max(length(Rf.xz),.05), lim=(.18+.95*ih)*clamp(1.25-vWp.y/95.,.03,1.15), bl2=smoothstep(.03,-.03,e-lim)*step(-.02,e);
        float F=clamp(.05+.95*pow(1.-max(dot(V,N0),0.),4.5),0.,1.); vec3 tint=curtain?mix(vec3(.36,.47,.50),mix(vec3(.27,.36,.45),mix(vec3(.50,.43,.34),vec3(.34,.44,.38),step(.5,h2)),step(.66,h4)),step(.33,h4)):vec3(.17,.20,.215)+.45*F;
        vec3 bcol=mix(vec3(.19,.165,.14),vec3(.13,.145,.16),ih)*(.90+.11*pu(fract(az)*9.,1.,.2,.8,.15+px*2.)*pu(e*34.,1.,.25,.85,.15+px*2.))*(1.-uNight*.93); if(near_>0.){ bcol*=mix(vec3(.62,.70,.84),vec3(1.75,1.55,1.28),clamp(-dot(N0,Lw)*2.+.1,0.,1.)); if(e<.02&&vWp.y<40.){ float s_=clamp((-.02-e)*12.5,0.,1.), car=step(.55,h1(vec2(floor(az*1.7),5.)))*step(-.14,e)*(1.-s_*.3); bcol=mix(mix(bcol,vec3(.24,.22,.18),.6),vec3(.055,.056,.060),s_); bcol=mix(bcol,vec3(.12,.08,.09),car*.7)*(1.-uNight*.9); bl2=max(bl2,clamp((.03-e)*17.,0.,1.)*(1.-vWp.y*.025)); } } float mir=curtain?.80:.62;
        cg=mix(frameC,mix(tint,tint*.18,bl2),gl); meg=mix(.1,mir,gl); rog=mix(.45,curtain?.07:.05,gl); emg=(inside*(curtain?mix(.30,.62,uNight):.80)*(1.-F)+bcol*bl2*(curtain?.55:.20+.5*F)*(.5+.6*max(Lw.y,0.)))*gl; ng=normalize(mix(N0,ng,gl));
        if(st>3.5&&st<4.5){ cg=vec3(.03); emg=vec3(.03,.03,.028)*(1.-uNight)+lit*.25*vec3(1.,.8,.5)*uNight; meg=0.; rog=.9; } }
      // far off the single windows melt together
      float mel=smoothstep(.5,1.7,px); cg=mix(cg,curtain?vec3(.33,.42,.46):vec3(.15,.175,.19),mel); emg=mix(emg,vec3(.05,.045,.035)*(.3+uNight*3.)*(curtain?.8:1.),mel); 
      c=tT*fProud+cs*fSide+wl*fWall+mix(wl,trim*dirt,.35)*.74*fRev+cg*fGl; ro=mix(.86,rog,fGl); if(curtain) ro=mix(.30,rog,fGl); me=meg*fGl+(curtain?.45*(1.-fGl):0.); em=emg*fGl; gl*=fGl;
      vec3 rough=normalize(N0+(T*nt.x+up*nt.y)*.95*(1.-smoothstep(.02,.25,px))*(curtain?0.:1.)); vec3 sideN=normalize(N0*.35+T*sign(dir.x)*.9*-1.+up*.0); nn=normalize(rough*(fProud+fWall)+mix(N0,T*sign(Vt.x),.75)*(fSide+fRev)+ng*fGl);
      sunK=fProud+(fWall+fSide*.6)*s1+fRev*.45+fGl*mix(s2,1.,.25);
      #ifdef NEAR
      if(fProud+fWall+fRev>.5) nn=normalize(GN+(rough-N0)); else nn=lay>5.5?GN:ng; sunK=fProud+fWall*s1+(fRev+fGl)*mix(s2,1.,fGl*(1.-step(5.5,lay))*.25); if(lay>5.5){ c*=.86+.28*vn(vF.xy*vec2(7.,23.)+sd*9.); ro=.5; } if(fRev>.5) c*=mix(.66,1.18,clamp((rz+dp-dep)/max(dp,.01),0.,1.));
      #else
      // the rail of a balcony: glass or bars, standing at the front edge
      if(B.rail>0.&&!ground&&!blank&&p0.y<B.top&&p0.y>base){ float y=fract((p0.y-base)/fh)*fh, in_=sp(y,.12,B.rail,fw.y)*(1.-a0), cap=sp(y,B.rail-.06,B.rail,fw.y)*(1.-a0), bars=h3<.5?.0:pu(p0.x,.13,0.,.025,fw.x), kk=max(cap,in_*max(bars,0.)); if(h3<.5){ float g2=in_*.55; c=mix(c,vec3(.22,.28,.30),g2); me=mix(me,.55,g2); ro=mix(ro,.08,g2); em*=1.-g2*.6; } else if(h3>.82){ c=mix(c,tT,in_); em*=1.-in_; me*=1.-in_; sunK=mix(sunK,1.,in_); ro=mix(ro,.85,in_); } c=mix(c,h4>.5?vec3(.50):vec3(.07),kk); em*=1.-kk; }
      if(st==7.&&!ground&&!blank&&fract(r1*5.)>.55){ float y=fract((p1.y-base)/fh)*fh, g2=sp(y,B.W.z,B.W.w,fw.y)*pu(p1.x,cw,B.W.x,B.W.y,fw.x)*max(pu(p1.x,.14,0.,.022,fw.x),pu(y,.34,0.,.022,fw.y))*(1.-a0)*(1.-a1); c=mix(c,frameC*.8,g2); em*=1.-g2; me*=1.-g2; }
      #endif
      // the foot of the wall, and the zone under the eaves
      if(gh>0.&&!ground){ c*=1.-.25*smoothstep(.35,.0,v-gh); } if(ground&&!blank&&H>gh+.5){ float bd=sp(v,gh-.3,gh,fw.y); c=mix(c,trim*.85*gr,bd); em*=1.-bd; me*=1.-bd; c*=1.-.3*smoothstep(.3,0.,gh-.3-v)*step(v,gh-.3); } if(v<.9&&!aloft&&(gh>0.||H<=9.)){ float pl=sp(v,-1.,ground?.75:.45,fw.y); c=mix(c,mix(trim,mat,.5)*.62*gr,pl*.85); em*=1.-pl; me*=1.-pl; ro=mix(ro,.9,pl); }
      if(H>7.&&B.cor>0.) c*=1.-.45*smoothstep(1.3,0.,H-B.cor-v)*step(v,H-B.cor)*step(.5,st)*(1.-fProud*.5);
      Rg=gl; Rp=r2*.6+r1*.4; Re=min(min(q.x-w0.x,w1.x-q.x),min(q.y-w0.y,w1.y-q.y)); }
    /*ru-1*/sunK=mix(clamp(sunK,0.,1.),1.,uNight*.8);
    // in the shade a wall lives on what the street gives it: cool light from the strip of sky above, warm light from the pavement and from the sunny front opposite. Each comes from its own side, so that relief shows without sun.
    // In full only near by; far off the height and the side of the sky are enough (a laptop has no frames to spare for more)
    { float y=max(vWp.y,0.), up_=.5+.5*nn.y; aoK=mix(.40,1.,min((y+2.)*.028,1.))*mix(.62,1.28,up_);
      if(near_>0.){ float over=max(-dot(N0,Lw),0.), lowS=clamp(Lw.y*2.,0.,1.); aoK*=1.+.5*dot(nn-N0,Lw)*near_;
        strK=(vec3(1.,.93,.82)*(1.-up_)*.17*lowS/(1.+y*.07)+vec3(1.,.90,.76)*over*max(dot(nn,N0),0.)*.15*min(y*.0625+.55*lowS,1.)*(1.-.5*clamp(y*.0125-.375,0.,1.)))*near_;
        if(y<1.5&&!aloft){ float foot=1.-y*.667; aoK*=1.-.42*foot*foot*near_; strK*=1.-.55*foot*foot*foot; } } } }
  #ifdef PANE
  { float fz=smoothstep(13.,19.,distance(cameraPosition,vWp)), F=.05+.95*pow(1.-clamp(dot(V,N0),0.,1.),5.); em*=fz; diffuseColor.a=mix(.07+.6*F,1.,fz); c*=diffuseColor.a; }
  #endif
  /*ru-3*/diffuseColor.rgb=min(c,vec3(.82)); roughnessFactor=ro; metalnessFactor=me; normal=normalize((viewMatrix*vec4(nn,0.)).xyz); totalEmissiveRadiance+=em; }`;
