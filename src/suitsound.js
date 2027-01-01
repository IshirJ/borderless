// SUIT SOUND - putting the armour on and off, composed as one piece and made once, in the background, by the browser itself. Nothing is loaded and nothing is copied from a film.
// What makes it: a swell of power underneath, servo motors that climb from one part of the body to the next, tight soft locks that come faster and faster (no ringing metal),
// a fine shimmer of small plates, the helmet sliding shut with a breath of air, and a chord as the lights come on.
// Three characters: 'sleek' (servos lead), 'heavy' (deeper, slower motors, harder locks), 'nano' (the shimmer leads).
const CAST = { sleek: { motor: 1, low: 1, lock: .8, dust: .55, pitch: 1, chord: 1 }, heavy: { motor: 1.05, low: 1.35, lock: 1.25, dust: .3, pitch: .68, chord: .8 }, nano: { motor: .5, low: .85, lock: .45, dust: 1.5, pitch: 1.25, chord: 1.15 } };
const RATE = 44100;
/** one piece: long = seconds until the last plate sits; off = taking it off */
export async function compose(kind = 'sleek', { long = 3, off = false } = {}) {
  const Q = CAST[kind], tail = off ? .9 : 1.7, c = new OfflineAudioContext(2, Math.ceil((long + tail) * RATE), RATE); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a);
  const hiss = c.createBuffer(1, RATE * 2, RATE); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }
  // everything goes through a soft limiter; a small hall gives it air
  const sum = c.createGain(), press = c.createDynamicsCompressor(), hall = c.createConvolver(), wet = c.createGain(); press.threshold.value = -14; press.ratio.value = 3; press.attack.value = .01; press.release.value = .16; sum.connect(press).connect(c.destination);
  { const L = Math.floor(RATE * 1.1), b = c.createBuffer(2, L, RATE); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < L; i++) { const t = i / L, k = .25 + t * .6; y += (rnd() * 2 - 1 - y) * (1 - k * .8); d[i] = y * (1 - t) ** 3.2; } } hall.buffer = b; wet.gain.value = .2; hall.connect(wet).connect(sum); }
  const to = (pan, send = .4) => { const p = c.createStereoPanner(), s = c.createGain(); p.pan.value = pan; s.gain.value = send; p.connect(sum); p.connect(s).connect(hall); return p; };
  const curve = (param, pts) => { param.setValueAtTime(pts[0][1], pts[0][0]); for (const [t, v] of pts.slice(1)) param.linearRampToValueAtTime(v, t); };
  const filt = (type, f, q = .7) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }, osc = (type, t, end) => { const o = c.createOscillator(); o.type = type; o.start(t); o.stop(end); return o; }, air = (t, end) => { const s = c.createBufferSource(); s.buffer = hiss; s.loop = true; s.start(t, rnd()); s.stop(end); return s; };
  /** a servo: a buzzing tone that runs up, holds and settles, with the teeth of its gear in it */
  function servo(t, d, f, up, gain, pan) {
    const g = c.createGain(), b = filt('bandpass', f * 4, 1.1), b2 = filt('lowpass', 5200), am = c.createGain(), teeth = osc('triangle', t, t + d), depth = c.createGain(), out = to(pan); am.gain.value = .68; depth.gain.value = .32; teeth.frequency.setValueAtTime(f * .11, t); teeth.frequency.linearRampToValueAtTime(f * .2 * up, t + d * .6); teeth.connect(depth).connect(am.gain);
    for (const [type, mul, lev] of [['sawtooth', 1, .5], ['square', 2.01, .16], ['sine', 3.98, .3], ['triangle', .5, .5]]) { const o = osc(type, t, t + d + .02), l = c.createGain(); l.gain.value = lev; curve(o.frequency, [[t, f * mul * .55], [t + d * .28, f * mul], [t + d * .8, f * mul * up], [t + d, f * mul * up * .82]]); o.connect(l).connect(b); }
    curve(b.frequency, [[t, f * 2.4], [t + d * .7, f * 5.5 * up], [t + d, f * 3]]); curve(g.gain, [[t, 0], [t + d * .12, gain], [t + d * .78, gain * .85], [t + d, 0]]); b.connect(b2).connect(am).connect(g).connect(out);
    const w = air(t, t + d), wb = filt('bandpass', 3000, 2.2), wg = c.createGain(); curve(wb.frequency, [[t, 1800], [t + d * .8, 4200 * Math.min(1.3, up)]]); curve(wg.gain, [[t, 0], [t + d * .2, gain * .3], [t + d, 0]]); w.connect(wb).connect(wg).connect(out);
  }
  /** a plate sits: a dull knock with a crisp edge, no ring */
  function lock(t, gain, pan, big = 0) {
    const out = to(pan, .25 + big * .4), o = osc('sine', t, t + .16 + big * .2), g = c.createGain(); o.frequency.setValueAtTime(190 - big * 70, t); o.frequency.exponentialRampToValueAtTime(big ? 62 : 92, t + .05 + big * .05); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * (1 + big * .6), t + .002); g.gain.exponentialRampToValueAtTime(.0006, t + .1 + big * .22); o.connect(g).connect(out);
    { const o2 = osc('sine', t, t + .08), g2 = c.createGain(); o2.frequency.setValueAtTime(420, t); o2.frequency.exponentialRampToValueAtTime(300, t + .05); g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(gain * .35, t + .002); g2.gain.exponentialRampToValueAtTime(.0005, t + .06); o2.connect(g2).connect(out); }      // what a phone speaker can play of it
    for (const [dt2, f, q, lev, len] of [[0, 2600, 1.4, 1.5, .02], [.022 + big * .012, 1500, 1.6, 1.3, .035 + big * .03]]) { const s = air(t + dt2, t + dt2 + len + .03), b = filt('bandpass', f * R(.85, 1.15), q), e = c.createGain(); e.gain.setValueAtTime(0, t + dt2); e.gain.linearRampToValueAtTime(gain * lev, t + dt2 + .0015); e.gain.exponentialRampToValueAtTime(.0005, t + dt2 + len); s.connect(b).connect(e).connect(out); }
  }
  function breath(t, d, f0, f1, gain, pan = 0) { const s = air(t, t + d), b = filt('bandpass', f0, .9), g = c.createGain(); curve(b.frequency, [[t, f0], [t + d, f1]]); curve(g.gain, [[t, 0], [t + d * .12, gain], [t + d, 0]]); s.connect(b).connect(g).connect(to(pan, .5)); }
  // the power underneath: two slightly different saws behind a filter that opens, and a sub
  { const end = long + tail, f = off ? [[0, 82], [long, 41]] : [[0, 41], [long * .9, 61.7], [long + .25, 82.4], [end, 82.4]], g = c.createGain(), b = filt('lowpass', 140, 2.5), out = to(0, .3);
    for (const [m, type, lev] of [[1, 'sine', .35], [2, 'sawtooth', .46], [2.012, 'sawtooth', .46], [3.01, 'triangle', .45], [6.02, 'sawtooth', .12]]) { const o = osc(type, 0, end), l = c.createGain(); l.gain.value = lev; curve(o.frequency, f.map(([t, v]) => [t, v * m])); o.connect(l).connect(b); }
    curve(b.frequency, off ? [[0, 900], [long, 120]] : [[0, 120], [long * .9, 900], [long + .3, 1900], [end, 300]]); curve(g.gain, off ? [[0, .07 * Q.low], [long * .8, .05], [long + .3, 0]] : [[0, 0], [.25, .035 * Q.low], [long * .9, .085 * Q.low], [long + .2, .11 * Q.low], [end, 0]]); b.connect(g).connect(out); }
  // motors: feet, knees, hips, arms, hands, chest, neck; each starts a little sooner after the one before
  const n = long > 2 ? 9 : 4, step = [1, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888, 2, 2.245], when = (i, m, p = .82) => (i / m) ** p * long * .88;
  for (let i = 0; i < n; i++) { const j = off ? n - 1 - i : i, t = when(i, n) + .03, d = Math.min(.62, long * .17) * R(.85, 1.15); servo(t, d, 210 * Q.pitch * step[j], off ? .7 : R(1.18, 1.42), .62 * Q.motor, (i % 2 ? .55 : -.55) * (1 - i / n * .6)); }
  // locks: pairs at first, a quick run at the end
  const m = long > 2 ? 15 : 6; for (let i = 0; i < m; i++) { const t = when(i + .8, m, .72) + .06; lock(t, (.26 + .14 * (i / m)) * Q.lock, (i % 2 ? .5 : -.5) * R(.5, 1)); if (i % 4 === 1 && long > 2) lock(t + .07, .15 * Q.lock, i % 2 ? .3 : -.3); }
  // the fine plates: many tiny ticks, higher and closer together towards the end
  { const N = Math.round((long > 2 ? 190 : 70) * Math.min(1.6, .6 + Q.dust * .6)), out = [to(-.7, .7), to(0, .7), to(.7, .7)]; for (let i = 0; i < N; i++) { const u = rnd() ** .7, t = (off ? 1 - u : u) * long * .96, o = osc('sine', t, t + .05), g = c.createGain(), f = (1900 + 3800 * u) * R(.7, 1.4) * Math.sqrt(Q.pitch); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (off ? .7 : 1.35), t + .03); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.085 * Q.dust * R(.4, 1), t + .002); g.gain.exponentialRampToValueAtTime(.0004, t + .04); o.connect(g).connect(out[i % 3]); } }
  if (off) { breath(0, .5, 3800, 900, .2); lock(.02, .3, 0, .6); breath(long * .9, .6, 1400, 300, .1); }
  else {
    // the helmet: slides, seals, and everything wakes
    const h = long * .93; servo(h - .3, .3, 420 * Q.pitch, 1.5, .6 * Math.max(.7, Q.motor), 0); lock(h, .5, 0, 1); breath(h + .03, .42, 5200, 1600, .4);
    const t = h + .1, sub = osc('sine', t, t + .9), sg = c.createGain(); sub.frequency.setValueAtTime(96, t); sub.frequency.exponentialRampToValueAtTime(38, t + .7); sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(.24, t + .03); sg.gain.exponentialRampToValueAtTime(.001, t + .88); sub.connect(sg).connect(to(0, .2)); const oct = osc('triangle', t, t + .9), og = c.createGain(); oct.frequency.setValueAtTime(288, t); oct.frequency.exponentialRampToValueAtTime(114, t + .7); og.gain.value = .5; oct.connect(og).connect(sg);
    for (const [i, f] of [164.8, 246.9, 329.6, 493.9, 740].entries()) for (const det of [-5, 5]) { const s = t + i * .045, o = osc(i < 2 ? 'sawtooth' : 'triangle', s, long + tail), b = filt('lowpass', 600, 1.2), g = c.createGain(); o.detune.value = det; o.frequency.setValueAtTime(f * .5, s); o.frequency.exponentialRampToValueAtTime(f, s + .16); curve(b.frequency, [[s, 500], [s + .35, 3800], [long + tail, 700]]); const a = (.15 - i * .012) * Q.chord; curve(g.gain, [[s, 0], [s + .14, a], [s + .5, a * .6], [long + tail - .02, 0]]); o.connect(b).connect(g).connect(to(det / 9, .8)); }
  }
  const out = await c.startRendering(); { let top = 0; for (let ch = 0; ch < 2; ch++) for (const v of out.getChannelData(ch)) top = Math.max(top, Math.abs(v)); const k = .89 / (top || 1); for (let ch = 0; ch < 2; ch++) { const d = out.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= k; } }
  return out;
}
/** makes the three pieces while the title is up and plays them */
export function createSuitSound(audio, kind = 'sleek') {
  const made = {}; let now = null, asked = null; const level = .62;
  const make = () => (asked ||= Promise.all([compose(kind), compose(kind, { long: .85 }), compose(kind, { long: 1.5, off: true })]).then(([on, quick, off]) => Object.assign(made, { on, quick, off })).catch((e) => console.error('suit sound', e)));
  function stop(fade = .12) { if (!now) return; const { s, g } = now, t = audio.ctx.currentTime; now = null; g.gain.setTargetAtTime(0, t, fade / 3); s.stop(t + fade * 2); }
  return { make, stop, get ready() { return !!made.on; }, play(which) { const c = audio?.ctx, b = made[which]; if (!c || c.state !== 'running' || audio.muted || !b) return false; stop(.05); const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = level; s.connect(g).connect(audio.out); s.start(); now = { s, g }; const me = now; s.onended = () => { if (now === me) now = null; }; return true; } };
}
