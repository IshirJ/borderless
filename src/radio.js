// Car radio: four stations written here and played live by WebAudio oscillators and shaped noise. No samples; every riff is original.
// const radio = createRadio(() => ctx, () => outNode); radio.play(0) / next() / stop(); call radio.update(dt) every frame.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const X = (s) => [...s.replace(/[ |]/g, '')].map((c) => (c === '.' ? 0 : c === 'x' ? .7 : c === 'X' ? 1 : .35));   // X loud, x normal, o soft
// a line of notes: degrees above the root per 16th, '.' rests, '-' holds
const N = (s) => s.trim().split(/[\s|]+/).map((t) => (t === '.' ? null : t === '-' ? '-' : +t));

// Each station: bpm, swing, chord roots (one per bar), drum rows and lines per section. Sections run in `form`, so a tune builds, breaks and returns.
const STATIONS = [
  { name: 'Neon 4AM', bpm: 126, swing: 0, key: 45, roots: [0, 0, -4, -2, 0, 0, 3, -2], minor: [1, 1, 0, 0, 1, 1, 0, 0], form: 'AABBCB DDBBCC',
    kick: 'X...X...X...X...', snare: '....X.......X..o', hat: '..x...x...x...x.', shaker: 'ox.oox.oox.oox.o', bassLine: N('0 0 12 0 0 12 0 0 0 12 0 0 12 0 10 12'), lead: [N('12 - . 15 - . 14 - 12 - . 7 - . 10 -'), N('12 - . 15 - . 19 - 17 - 15 - 14 - 10 -')], arp: N('0 7 12 15 19 15 12 7 0 7 12 15 22 19 15 12'), voice: 'synth' },
  { name: 'Brass Pelican FM', bpm: 108, swing: .14, key: 40, roots: [0, 0, 5, 0, 0, 0, 5, 7], minor: [2, 2, 2, 2, 2, 2, 2, 2], form: 'AABBAC BBDDBC',
    kick: 'X..x..X...x.....', snare: '....X..o.o..X..o', hat: 'xoxoxoXoxoxoxoXo', shaker: '', bassLine: N('0 . . 0 . 10 12 . . 0 . 3 4 . 7 .'), lead: [N('. . 12 . 15 16 . 12 . . 10 . 7 . . .'), N('19 - . 17 . 15 16 . 12 - . . 10 12 . .')], stab: X('...X..x....X.x..'), scratch: X('x.oXo.xXo.xo.oXo'), voice: 'funk' },
  { name: 'Block 9 Radio', bpm: 92, swing: .2, key: 38, roots: [0, 0, -2, -4, 0, 0, 3, 1], minor: [1, 1, 0, 0, 1, 1, 0, 0], form: 'AABBCC BBDBCC',
    kick: 'X.....xX..X.....', snare: '....X.......X...', hat: 'x.x.x.xox.x.xooo', shaker: '', bassLine: N('0 - - - . . 0 0 - - 3 - . . -2 .'), lead: [N('12 . . 19 . . 18 . 15 . . . 12 . 10 .'), N('12 . 12 19 . . 22 . 19 . 18 . 15 . . .')], stab: X('X.........x.....'), voice: 'hop' },
  { name: 'Riptide Rock', bpm: 148, swing: 0, key: 40, roots: [0, 0, 3, 5, 0, 0, -2, 3], minor: [3, 3, 3, 3, 3, 3, 3, 3], form: 'AABBCC DBBCCB',
    kick: 'X.x...X.X.x...X.', snare: '....X.......X...', hat: 'X.x.X.x.X.x.X.x.', shaker: '', bassLine: N('0 . 0 0 0 . 0 0 0 . 0 0 0 . 0 0'), lead: [N('12 - - 15 - 17 - - 19 - 17 - 15 - 12 -'), N('24 - 22 - 19 - - 17 19 - - - 15 17 - -')], chug: X('XooXooXoXooXoxXx'), voice: 'rock' },
];
const PLAYS = {   // which parts are in each section
  A: { kick: 1, hat: 1, bass: 1 }, B: { kick: 1, snare: 1, hat: 1, bass: 1, comp: 1, lead: 1 }, C: { kick: 1, snare: 1, hat: 1, bass: 1, comp: 1, lead: 2, extra: 1 }, D: { hat: 1, comp: 1, snare: 1, extra: 1 },
};
const CHORDS = [[0, 4, 7, 11], [0, 3, 7, 10], [0, 4, 10, 14], [0, 7, 12]];   // major, minor, dominant ninth, power

export function createRadio(getCtx, getOut) {
  let ctx = null, bus = null, noise = null, wet = null, drive = null, duck = null, at = 0, step = 0, index = -1, cur = null;

  function build() {
    const c = getCtx?.(), out = getOut?.(); if (!c || !out) return false; if (ctx === c) return true;
    ctx = c; noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // a car's speakers: no sub, a warm bump, gently rolled off, squeezed together
    const hp = c.createBiquadFilter(), warm = c.createBiquadFilter(), lp = c.createBiquadFilter(), comp = c.createDynamicsCompressor();
    hp.type = 'highpass'; hp.frequency.value = 48; warm.type = 'peaking'; warm.frequency.value = 130; warm.gain.value = 3; lp.type = 'lowpass'; lp.frequency.value = 9500; comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .14;
    hp.connect(warm).connect(lp).connect(comp).connect(out); bus = hp;
    return true;
  }
  // every tune gets its own mixer, so changing station cuts the old one dead, notes already queued included
  function tune(i) {
    const S = STATIONS[i], main = ctx.createGain(); main.gain.setValueAtTime(0, ctx.currentTime); main.gain.linearRampToValueAtTime(.36, ctx.currentTime + .25); main.connect(bus);
    duck = ctx.createGain(); duck.connect(main);
    const beat = 60 / S.bpm, delay = ctx.createDelay(1), back = ctx.createGain(), tone = ctx.createBiquadFilter(); delay.delayTime.value = beat * .75; back.gain.value = .32; tone.type = 'lowpass'; tone.frequency.value = 2600; wet = ctx.createGain(); wet.gain.value = .22; wet.connect(delay); delay.connect(tone).connect(back).connect(delay); tone.connect(duck);
    drive = ctx.createWaveShaper(); const k = new Float32Array(1024); for (let q = 0; q < 1024; q++) { const x = q / 511.5 - 1; k[q] = Math.tanh(x * 7) * .8; } drive.curve = k; const cab = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(), g = ctx.createGain(); cab.type = 'lowpass'; cab.frequency.value = 3600; body.type = 'peaking'; body.frequency.value = 750; body.gain.value = 4; g.gain.value = .2; drive.connect(cab).connect(body).connect(g).connect(duck);
    return { S, main, back };
  }
  function hush() { if (!cur) return; const { main, back } = cur, t = ctx.currentTime; main.gain.cancelScheduledValues(t); main.gain.setTargetAtTime(0, t, .03); back.gain.value = 0; setTimeout(() => main.disconnect(), 300); cur = null; }

  /* instruments */
  const env = (t, a, peak, d, to = duck) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0008, t + a + d); g.connect(to); return g; };
  const osc = (type, f, t, len, to, cents = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = cents; o.connect(to); o.start(t); o.stop(t + len + .05); return o; };
  const filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const hiss = (t, len, to) => { const s = ctx.createBufferSource(); s.buffer = noise; s.connect(to); s.start(t, Math.random() * .7, len + .05); };
  function kick(t, v, S) {
    const deep = S.voice === 'hop', len = deep ? .42 : .22, o = osc('sine', 150, t, len, env(t, .002, v * .95, len, cur.main)); o.frequency.exponentialRampToValueAtTime(deep ? 43 : 50, t + .07);
    hiss(t, .012, filt('highpass', 2500, .7, env(t, .001, v * .22, .012, cur.main)));
    if (S.voice === 'synth') { duck.gain.cancelScheduledValues(t); duck.gain.setValueAtTime(.42, t); duck.gain.linearRampToValueAtTime(1, t + .2); }
  }
  function snare(t, v, S) {
    const rock = S.voice === 'rock', hop = S.voice === 'hop';
    osc('triangle', rock ? 205 : 185, t, .12, env(t, .001, v * .4, .11)).frequency.exponentialRampToValueAtTime(130, t + .09); hiss(t, rock ? .22 : .16, filt('highpass', 1500, .6, env(t, .001, v * .42, rock ? .22 : .16)));
    if (hop || S.voice === 'synth') for (const d of [0, .012, .024]) hiss(t + d, .07, filt('bandpass', 1500, 1.2, env(t + d, .001, v * .32, .08)));   // hands on top
  }
  const hat = (t, v, open, S) => hiss(t, open ? .22 : .04, filt('highpass', S.voice === 'rock' ? 6000 : 7800, .8, env(t, .001, v * (S.voice === 'rock' ? .19 : .15), open ? .2 : .035)));
  function crash(t) { hiss(t, 1.3, filt('highpass', 4200, .5, env(t, .002, .2, 1.2))); }
  function bass(t, m, len, S) {
    const v = S.voice, g = env(t, .004, v === 'hop' ? .62 : .42, len), f = filt('lowpass', 300, v === 'funk' ? 7 : 5, g); f.frequency.setValueAtTime(v === 'hop' ? 260 : v === 'funk' ? 2100 : 1300, t); f.frequency.exponentialRampToValueAtTime(v === 'funk' ? 260 : 190, t + (v === 'funk' ? .13 : .16));
    if (v === 'hop') { const o = osc('sine', hz(m) * 1.02, t, len, g); o.frequency.exponentialRampToValueAtTime(hz(m), t + .05); osc('triangle', hz(m), t, len, f); } else { osc('sawtooth', hz(m), t, len, f); osc('square', hz(m), t, len, f, 7); if (v === 'funk') hiss(t, .012, filt('bandpass', 2200, 1, env(t, .001, .16, .015))); }
  }
  function lead(t, m, len, S) {
    const v = S.voice;
    if (v === 'rock') { const g = env(t, .006, .5, len * 1.15, drive), o = osc('sawtooth', hz(m), t, len * 1.15, g); osc('square', hz(m), t, len * 1.15, g, 5); if (len > .2) { const l = ctx.createOscillator(), a = ctx.createGain(); l.frequency.value = 6; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(22, t + len * .7); l.connect(a).connect(o.detune); l.start(t); l.stop(t + len * 1.2); } return; }
    if (v === 'funk') { // horn section: three saws that scoop up into the note
      const g = env(t, .018, .17, len + .06), f = filt('lowpass', 900, 1.5, g); f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(3400, t + .05); for (const [i, c] of [[0, -6], [0, 7], [-12, 0]]) { const o = osc('sawtooth', hz(m + i), t, len + .08, f, c - 60); o.detune.linearRampToValueAtTime(c, t + .05); } return; }
    if (v === 'hop') { const g = env(t, .002, .2, .5); osc('sine', hz(m), t, .5, g); osc('sine', hz(m) * 3.01, t, .12, env(t, .001, .06, .12)); g.connect(wet); return; }
    const g = env(t, .008, .16, len + .12), f = filt('lowpass', 3800, 3, g); f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(1500, t + len + .1); osc('sawtooth', hz(m), t, len + .12, f, -9); osc('sawtooth', hz(m), t, len + .12, f, 9); g.connect(wet);
  }
  function chord(t, root, kind, len, v, S) {
    const notes = CHORDS[kind];
    if (S.voice === 'rock') { const g = env(t, .003, v * .42, len, drive), f = filt('lowpass', len < .15 ? 1300 : 4200, 1, g); for (const n of notes) osc('sawtooth', hz(root + 12 + n), t, len, f, n ? 4 : -4); return; }
    if (S.voice === 'funk') { const g = env(t, .002, v * .11, len), f = filt('bandpass', 1500 + v * 900, 1.6, g); for (const n of notes) osc('sawtooth', hz(root + 24 + n), t, len, f); return; }
    const g = env(t, S.voice === 'synth' ? .02 : .006, v * (S.voice === 'synth' ? .075 : .11), len), f = filt('lowpass', S.voice === 'synth' ? 2400 : 1500, 1, g); for (const n of notes) { osc(S.voice === 'synth' ? 'sawtooth' : 'triangle', hz(root + 24 + n), t, len, f, -8); osc('sawtooth', hz(root + 24 + n), t, len, f, 8); } g.connect(wet);
  }

  function sixteenth(t, n) {
    const { S } = cur, d = 60 / S.bpm / 4, i = n % 16, bar = Math.floor(n / 16), form = S.form.replace(/ /g, ''), part = Math.floor(bar / 4) % form.length, P = PLAYS[form[part]], root = S.key + S.roots[bar % 8], kind = S.minor[bar % 8], last = bar % 4 === 3;
    if (i % 2) t += d * S.swing;
    const hit = (row) => (row ? X(row)[i] : 0), held = (L, k) => { let q = 1; while (k + q < 16 && L[k + q] === '-') q++; return q * d; };
    if (P.kick && hit(S.kick)) kick(t, hit(S.kick), S);
    if (last && i >= 12 && S.voice !== 'hop') { if (i % 2 === 0 || S.voice === 'rock') snare(t, .5 + (i - 12) * .15, S); } else if (P.snare && hit(S.snare)) snare(t, hit(S.snare), S);
    if (P.hat && hit(S.hat)) hat(t, hit(S.hat), i === 14 && bar % 2 === 1 || (S.voice === 'synth' && i % 4 === 2), S);
    if (P.extra && hit(S.shaker)) hat(t, hit(S.shaker) * .5, false, S);
    if (i === 0 && bar % 4 === 0 && P.kick && bar) crash(t);
    if (P.bass) { const b = S.bassLine[i]; if (typeof b === 'number') bass(t, root + b - (S.voice === 'hop' ? 0 : 0), held(S.bassLine, i) * .92, S); }
    if (P.comp) {
      if (S.chug) { if (form[part] === 'B') { if (S.chug[i]) chord(t, root, 3, S.chug[i] > .5 ? d * 1.6 : d * .7, S.chug[i], S); } else if (i % 8 === 0) chord(t, root, 3, d * 7.6, .9, S); }
      if (S.stab?.[i]) chord(t, root, kind, S.voice === 'hop' ? d * 7 : d * 1.2, S.stab[i], S);
      if (S.scratch?.[i]) chord(t, root, kind, .045, S.scratch[i] * .7, S);
      if (S.voice === 'synth' && i % 4 === 2) chord(t, root, kind, d * 1.9, 1, S);
    }
    if (P.extra && S.arp) lead(t, root + 12 + (kind ? S.arp[i] : S.arp[i] === 15 ? 16 : S.arp[i]), d * .5, { voice: 'synth' });
    if (P.lead && !(P.extra && S.arp && bar % 2)) { const L = S.lead[P.lead === 2 && bar % 2 ? 1 : 0], m = L[i]; if (typeof m === 'number') lead(t, S.key + 12 + m + (S.voice === 'hop' ? 12 : S.voice === 'rock' ? 0 : 0), held(L, i), S); }
  }

  const api = {
    stations: [...STATIONS.map((s) => s.name), 'Off'],
    get index() { return index < 0 ? STATIONS.length : index; }, get name() { return api.stations[api.index]; }, get on() { return index >= 0; },
    // i = 0..3 plays a station; 4 (or anything else) is Off. Picking one before audio is unlocked is fine: update() starts it as soon as there is a context
    play(i) { hush(); index = i >= 0 && i < STATIONS.length ? i : -1; return api.name; },
    next() { return api.play((api.index + 1) % (STATIONS.length + 1)); },
    stop() { return api.play(-1); },
    // queues notes a little ahead of the clock, so a slow frame is never heard
    update() {
      if (index < 0 || !build() || ctx.state !== 'running') return;
      if (!cur) { cur = tune(index); step = 64 * (Math.random() < .5 ? 1 : 2); at = ctx.currentTime + .08; }   // tune in mid-song, like a real one
      if (at < ctx.currentTime - .3) at = ctx.currentTime + .05;                                               // back from a hidden tab
      const d = 60 / cur.S.bpm / 4; for (let n = 0; at < ctx.currentTime + .22 && n < 6; n++) { if (at > ctx.currentTime - .02) sixteenth(at, step); at += d; step++; }
    },
  };
  return api;
}
