// BORDERLESS — all sound is synthesised with WebAudio. No files, no libraries.
// each engine's voice: pitch, second and third note against the first, brightness, loudness, breath
const VOICE = { rick: [1.35, .5, 1.07, .95, .85, .5], decker: [.33, .5, 1.035, .48, 1.35, .9], coupe: [1.25, .5, 1.011, 1.35, 1, 1.2], sedan: [.95, .5, 1.006, .6, .7, .6], van: [.55, .5, 1.03, .5, 1.1, .7], suv: [.72, .5, 1.02, .75, .95, .8], muscle: [.62, .75, 1.26, 1.1, 1.35, .9], taxi: [.8, .5, 1.05, .5, .85, .5], police: [.85, .75, 1.01, 1, 1.1, 1.1], pickup: [.6, .5, 1.24, .7, 1.15, .7], moto: [1.7, .5, 1.02, 1.5, .85, 1.1],
  lumen: [3.1, 1.5, 1.004, .8, .45, .9], undertow: [1.75, .75, 1.34, 1.9, 1.15, 1.5], petrel: [1.35, .5, 1.02, 1.05, .9, .8], squall: [1.6, .5, 1.25, 1.5, 1.2, 1], kart: [2.7, .5, 1.08, 1.4, .8, .6],
  roadster: [1.05, .75, 1.012, 1.2, 1, .9], wedge: [1.5, .5, 1.008, 1.7, 1.05, 1.3], hyper: [1.3, .75, 1.5, 1.8, 1.15, 1.8], gt: [.9, .5, 1.5, 1.15, 1.1, 1], rally: [1.1, .5, 1.04, 1.4, 1.1, 1.7], desert: [.5, .75, 1.3, .95, 1.35, 1], classic: [.5, .5, 1.12, .55, 1, .6], rod: [.55, .75, 1.35, 1.3, 1.5, 1], medic: [.6, .5, 1.02, .6, 1.05, .8], formula: [2.3, .5, 1.5, 2, 1.1, 1.4], bubble: [1.35, .5, 1.12, .8, .55, .5], truck: [.38, .5, 1.05, .5, 1.35, 1.2], bus: [.42, .5, 1.02, .4, 1.2, 1.1], tank: [.3, .5, 1.4, .8, 1.7, 1.9], scooter: [1.9, .5, 1.06, .9, .5, .7],
  boat: [.7, .5, 1.02, .8, 1.2, 1.3], plane: [.62, .5, 1.5, .9, 1.4, 1.4], jet: [2.6, 1.5, 1.013, 1.6, .5, 3.6], heli: [.3, .5, 1.5, .7, 1.7, 1.8],
  jetski: [2.1, .5, 1.03, 1.3, .8, 1.5], raceboat: [.85, .75, 1.32, 1.5, 1.6, 1.6], patrol: [.42, .5, 1.03, .7, 1.5, 1.3], yacht: [.34, .5, 1.02, .45, 1.1, 1], ship: [.17, .5, 1.01, .4, 1.8, .9],
  prop: [.62, .5, 1.5, .9, 1.4, 1.4], bizjet: [3.4, 1.5, 1.006, 1.2, .35, 2.6], fighter: [2.2, 1.5, 1.02, 1.9, .65, 4.4], quad: [2.6, 1.5, 1.013, 2.2, .75, 1.1], drone: [7.5, 1.02, 1.49, 3.4, .28, .35], balloon: [.3, .5, 1, 2.6, 2.4, 5] };
// what sets a voice apart beyond its pitch. w: wave shapes of the three notes · chop: how deep the sound is cut and how often, in cuts per turn of the engine (hz: per second at full power)
// tone: how much of it is notes at all (0: only air, the balloon's burner)
const LOPE = { chop: [.42, .5] }, KNOCK = { chop: [.34, 1], w: ['square', 'square', 'sawtooth'] }, MARK = {
  rick: { chop: [.62, .5], w: ['square', 'triangle', 'sawtooth'] }, decker: { chop: [.28, 1.5], w: ['triangle', 'square', 'square'] },      // a one-cylinder putter; a big slow diesel
  muscle: LOPE, rod: { chop: [.6, .5] }, classic: { chop: [.3, .5], w: ['triangle', 'square', 'sawtooth'] }, desert: { chop: [.35, .5] }, pickup: { chop: [.2, .5] }, raceboat: { chop: [.5, .5] }, speedboat: { chop: [.15, .5] },
  van: { chop: [.18, 1], w: ['square', 'square', 'sawtooth'] }, truck: KNOCK, bus: { chop: [.22, 1], w: ['triangle', 'square', 'sawtooth'] }, medic: { chop: [.2, 1], w: ['square', 'square', 'sawtooth'] }, tank: { chop: [.4, 1.5], w: ['square', 'sawtooth', 'sawtooth'] }, patrol: KNOCK, yacht: { chop: [.2, 1], w: ['triangle', 'square', 'triangle'] }, ship: { chop: [.6, .5], w: ['square', 'square', 'sawtooth'] },
  lumen: { tone: .7, w: ['sine', 'triangle', 'sine'] }, undertow: { w: ['sawtooth', 'sawtooth', 'triangle'] }, petrel: { chop: [.1, .5] }, squall: { chop: [.25, .5], w: ['sawtooth', 'square', 'sawtooth'] }, kart: { chop: [.5, .5], w: ['square', 'sawtooth', 'triangle'] },
  taxi: { chop: [.12, 1], w: ['triangle', 'square', 'sawtooth'] }, bubble: { chop: [.5, 1], w: ['square', 'triangle', 'square'] }, scooter: { chop: [.45, 1], w: ['square', 'triangle', 'square'] }, moto: { chop: [.3, .5] }, jetski: { chop: [.3, 1], w: ['square', 'sawtooth', 'square'] }, formula: { w: ['sawtooth', 'sawtooth', 'sawtooth'] }, hyper: { w: ['sawtooth', 'sawtooth', 'sawtooth'] }, wedge: { w: ['sawtooth', 'triangle', 'sawtooth'] }, gt: { w: ['sawtooth', 'triangle', 'triangle'] },
  heli: { chop: [.85, 0, 13] }, prop: { chop: [.45, 0, 34] }, quad: { chop: [.3, 0, 41], w: ['triangle', 'sawtooth', 'triangle'] }, drone: { chop: [.25, 0, 63], w: ['triangle', 'triangle', 'square'] }, balloon: { tone: 0, chop: [.22, 0, 7] }, bizjet: { tone: .4, w: ['sine', 'sine', 'sine'] }, fighter: { tone: .6 }, jet: { tone: .5 },
};
const WAVES = ['sawtooth', 'square', 'sawtooth'], NOTHING = {};
const TOPS = [0, 9, 16, 25, 36, 52]; // m/s at redline, per gear
const CHORDS = [ // original progression, MIDI notes
  [41, 57, 64, 67, 72], // Fmaj9
  [38, 57, 60, 65, 67], // Dm11
  [46, 57, 62, 64, 69], // Bbmaj7#11
  [43, 55, 62, 65, 72], // G7sus
  [45, 55, 60, 64, 71], // Am9
  [46, 53, 60, 62, 69], // Bbmaj9
];
const CHORD_LEN = 9, BEAT = 0.625;
// filter type, frequency, Q, gain, decay (s), thump Hz, thump gain
const SURFACES = {
  sand: ['lowpass', 1100, 0.5, 0.22, 0.16, 70, 0.04],
  stone: ['bandpass', 2300, 1.2, 0.24, 0.07, 140, 0.09],
  asphalt: ['bandpass', 1400, 0.8, 0.22, 0.08, 100, 0.09],
  grass: ['highpass', 2600, 0.6, 0.11, 0.14, 80, 0.04],
  wood: ['bandpass', 650, 2.5, 0.3, 0.1, 170, 0.14],
  wet: ['lowpass', 620, 1.1, 0.3, 0.13, 58, 0.09], soil: ['lowpass', 800, 0.6, 0.24, 0.12, 62, 0.08], metal: ['bandpass', 1900, 7, 0.26, 0.16, 320, 0.13], gravel: ['bandpass', 3300, 0.9, 0.3, 0.12, 110, 0.05],
  shallow: ['bandpass', 950, 0.7, 0.42, 0.24, 90, 0.05], puddle: ['bandpass', 1500, 0.8, 0.34, 0.15, 105, 0.07], water: ['lowpass', 900, 0.7, 0.4, 0.3, 70, 0.05],
};

const clamp = (v, a = 0, b = 1) => (v > a ? (v < b ? v : b) : a); // NaN -> a
const rand = (a, b) => a + Math.random() * (b - a);
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Nothing in the world sounds the same twice. Every one-shot draws a take (pitch, loudness, brightness, length) from a shuffled bag, never the
// one it used last, and adds a little chance on top. group: who shares a limit on voices; max: how many at once, the oldest makes room;
// at: which argument is the distance, far: beyond that many metres it is not played at all; spread: how different the takes are
const KINDS = {
  footstep: { group: 'step', max: 5, spread: 1 }, grunt: { group: 'voice', max: 4, at: 0, far: 60, spread: 1.2 }, jump: { group: 'step', max: 5, spread: .8 }, land: { group: 'step', max: 5, spread: .8 }, door: { group: 'thing', max: 6, spread: .5 },
  impact: { group: 'hit', max: 6, spread: 1.1 }, glass: { group: 'hit', max: 6, spread: 1 }, explosion: { group: 'boom', max: 4, at: 0, far: 700, spread: 1.1 }, ruin: { group: 'ruin', max: 9, at: 1, far: 500, spread: 1 },
  shot: { group: 'shot', max: 10, at: 1, far: 190, spread: 1 }, reload: { group: 'thing', max: 6, spread: .5 }, punch: { group: 'hit', max: 6, spread: 1.2 }, cash: { group: 'thing', max: 6, spread: .15 }, click: { group: 'ui', max: 3, spread: .2 },
};
// pitch, loudness, brightness, length, each against 1
const TAKES = [[1, 1, 1, 1], [.945, 1.05, .88, 1.1], [1.06, .92, 1.1, .92], [.975, .86, 1.16, .96], [1.03, 1.08, .93, 1.06], [.915, .97, 1.04, 1.14]];
// guns. crack: brightness and loudness; body: note, where it falls to, loudness; len; tail: how much of the street answers; bolt: seconds until the mechanism clicks
const GUN = {
  pistol: { crack: [5200, .44], body: [165, 48, .32], len: .13, tail: .5, bolt: .07 }, smg: { crack: [5900, .30], body: [200, 62, .18], len: .08, tail: .28, bolt: .04 }, rifle: { crack: [4700, .52], body: [135, 40, .40], len: .17, tail: .7, bolt: .06 },
  shotgun: { crack: [1900, .62], body: [105, 30, .52], len: .3, tail: .85, bolt: .42 }, sniper: { crack: [4200, .66], body: [110, 28, .56], len: .28, tail: 1.1, bolt: .5 }, minigun: { crack: [5000, .3], body: [170, 60, .22], len: .07, tail: .3, bolt: 0 },
};

export function createAudio() {
  let ctx = null, n = null, n_ = null, muted = false, seenT = -1, seenAt = 0;
  const heard = { type: '', hz: 0, beat: 0, deep: 0, tone: 1, air: 0, wave: '', bright: 1, loud: 1 };
  let musicOn = false, gear = 1, shift = 0, rpm = 850, time = 0, drive = 0;
  let chord = 0, nextChord = 0, nextPluck = 0, nextBeat = 0, beat = 0, nextGull = 4;

  // smooth parameter change; skips redundant automation events
  function set(p, v, tc = 0.08) {
    if (p._v !== undefined && Math.abs(v - p._v) <= Math.abs(v) * 0.004 + 1e-5) return;
    p._v = v;
    p.setTargetAtTime(v, ctx.currentTime, tc);
  }
  function gainNode(v, dest) { const g = ctx.createGain(); g.gain.value = v; g.connect(dest); return g; }
  function filter(type, f, q, dest) {
    const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dest); return b;
  }
  function noiseSrc(dest, rate = 1) {
    const s = ctx.createBufferSource(); s.buffer = n.buffer; s.loop = true; s.playbackRate.value = rate;
    s.connect(dest); s.start(ctx.currentTime, Math.random() * 1.9); return s;
  }
  function osc(type, f, dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(dest); o.start(); return o;
  }
  // persistent noise layer: noise -> filter -> gain(0)
  function layer(type, f, q, rate = 1, dest = n.sfx) {
    const g = gainNode(0, dest), fl = filter(type, f, q, g); noiseSrc(fl, rate); return { g: g.gain, f: fl.frequency };
  }

  function build() {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.008; comp.release.value = 0.25;
    // up to a full level for a phone's small speaker, with a hard stop above it
    const wall = ctx.createDynamicsCompressor(); wall.threshold.value = -3; wall.knee.value = 0; wall.ratio.value = 20; wall.attack.value = .001; wall.release.value = .08; comp.connect(gainNode(1.45, wall)); wall.connect(ctx.destination); n_ = wall;
    const out = gainNode(0, comp);
    n = { out, sfx: gainNode(0.8, out), music: gainNode(0.55, out) };
    const len = ctx.sampleRate * 2;
    n.buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = n.buffer.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // engine
    const eg = gainNode(0, n.sfx), lp = filter('lowpass', 600, 1.2, eg);
    // notes -> tone -> filter -> chop (a gain another slow note pushes up and down) -> loudness
    lp.disconnect(); const cut = gainNode(1, eg), tone = gainNode(1, lp), deep = gainNode(0, cut.gain), beat = osc('sine', 10, deep); lp.connect(cut);
    n.engine = { g: eg.gain, f: lp.frequency, tone: tone.gain, cut: cut.gain, deep: deep.gain, beat: beat.frequency, type: '',
      o: [osc('sawtooth', 30, gainNode(0.5, tone)), osc('square', 15, gainNode(0.3, tone)), osc('sawtooth', 30.3, gainNode(0.35, tone))] };
    n.intake = layer('bandpass', 400, 1.5, 1, lp);
    n.tyre = layer('lowpass', 300, 0.7, 0.7);
    n.squeal = layer('bandpass', 1900, 14);
    n.wind = layer('bandpass', 500, 0.6, 0.9);
    n.surf = layer('lowpass', 500, 0.4, 0.8);
    n.foam = layer('highpass', 2500, 0.4, 1.1);
    n.city = layer('bandpass', 170, 0.8, 0.5);
    // the street answering: an echo built once out of fading noise, with two walls in it
    try { const L = ctx.sampleRate * 1.3 | 0, ir = ctx.createBuffer(2, L, ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let low = 0; for (let i = 0; i < L; i++) { const u = i / ctx.sampleRate, wall = Math.exp(-(((u - .11 - c * .017) / .012) ** 2)) * 1.6 + Math.exp(-(((u - .27 + c * .03) / .02) ** 2)) * .8; low += ((Math.random() * 2 - 1) - low) * Math.max(.06, .5 - u * .5); q[i] = low * (Math.exp(-u * 5.2) * .55 + wall * .8) * Math.min(1, u / .012); } } const r = ctx.createConvolver(); r.buffer = ir; r.connect(gainNode(.9, n.sfx)); n.room = r; } catch { n.room = null; }
    n.padBus = filter('lowpass', 1100, 0.5, n.music);
    // siren: a slow wail bending one oscillator; horn: two notes a third apart. Both idle at zero gain.
    n.sirenPan = ctx.createStereoPanner?.(); n.sirenPan?.connect(n.sfx);
    const sg = gainNode(0, n.sirenPan || n.sfx), so = osc('triangle', 820, filter('lowpass', 2200, 0.7, sg)), depth = ctx.createGain();
    depth.gain.value = 260; depth.connect(so.frequency); osc('sine', 0.45, depth);
    n.siren = sg.gain;
    const hg = gainNode(0, n.sfx), hf = filter('lowpass', 1800, 0.7, hg);
    osc('square', 370, gainNode(0.5, hf)); osc('square', 466, gainNode(0.4, hf));
    n.horn = hg.gain;
  }

  /* ---------- takes and voices */
  const bags = {}, live = []; let now = null;
  function take(name, spread) {
    const B = bags[name] ||= { left: [], last: -1 }; if (!B.left.length) { B.left = TAKES.map((_, i) => i); for (let i = B.left.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [B.left[i], B.left[j]] = [B.left[j], B.left[i]]; } if (B.left[B.left.length - 1] === B.last) B.left.unshift(B.left.pop()); }
    const i = B.last = B.left.pop(), T = TAKES[i], k = (v, r) => 1 + (v - 1) * spread + (Math.random() - .5) * r * spread; return { i, pitch: k(T[0], .03), loud: k(T[1], .08), bright: k(T[2], .08), long: k(T[3], .06) };
  }
  function hush(e, t) { for (const g of e.g) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .012); } }
  /** play one sound as an event of its own: with a take, within its group's limit */
  function event(name, args, play) {
    if (!ready()) return; const K = KINDS[name], d = K.at === undefined ? 0 : +args[K.at] || 0; if (d > K.far) return; const t = ctx.currentTime; for (let i = live.length - 1; i >= 0; i--) if (live[i].end < t) live.splice(i, 1);
    // what is near you, and above all your own, is worth more than what is far away
    const peers = live.filter((e) => e.group === K.group); if (peers.length >= K.max) { let w = peers[0]; for (const e of peers) if (e.d > w.d + 15 || Math.abs(e.d - w.d) <= 15 && e.t0 < w.t0) w = e; if (w.d + 30 < d) return; hush(w, t); live.splice(live.indexOf(w), 1); }
    const e = { name, group: K.group, d, t0: t, end: t + .1, g: [], ...take(name + (name === 'shot' || name === 'footstep' || name === 'ruin' ? args[0] : ''), K.spread) }, was = now; live.push(e); now = e; try { play(...args); } finally { now = was; }
  }

  const ready = () => ctx && ctx.state === 'running' && !muted;

  // one-shot envelope: silent -> peak -> exponential tail
  function env(dest, t, peak, attack, decay) {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0, t + attack, decay / 4);
    g.connect(dest); return g;
  }
  function burst(type, f, q, peak, decay, delay = 0, attack = 0.004, wet = 0) {
    if (now) { f *= now.bright * now.pitch; peak *= now.loud; decay *= now.long; }
    const t = ctx.currentTime + delay, g = env(n.sfx, t, peak * rand(0.8, 1.15), attack, decay); if (now) { now.g.push(g); now.end = Math.max(now.end, t + attack + decay); }
    if (wet && n.room) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(n.room); }
    const fl = filter(type, Math.min(f * rand(0.85, 1.17), 15000), q * rand(0.85, 1.2), g);
    const s = ctx.createBufferSource(); s.buffer = n.buffer; s.loop = true; s.playbackRate.value = rand(0.85, 1.18);
    s.connect(fl); s.start(t, Math.random() * 1.9); s.stop(t + attack + decay * 1.8);
    s.onended = () => g.disconnect();
  }
  function tone(type, f0, f1, peak, decay, delay = 0, attack = 0.004, dest = n.sfx) {
    if (now) { f0 *= now.pitch; f1 *= now.pitch; peak *= now.loud; decay *= now.long; }
    const t = ctx.currentTime + delay, g = env(dest, t, peak, attack, decay); if (now) { now.g.push(g); now.end = Math.max(now.end, t + attack + decay); }
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + decay);
    o.connect(g); o.start(t); o.stop(t + attack + decay * 1.8);
    o.onended = () => g.disconnect();
  }

  function gull(near) {
    let dest = n.sfx;
    if (ctx.createStereoPanner) { dest = ctx.createStereoPanner(); dest.pan.value = rand(-0.8, 0.8); dest.connect(n.sfx); }
    const bp = filter('bandpass', rand(1700, 2400), 2, dest);
    const calls = 1 + (Math.random() * 4 | 0), base = rand(850, 1250), peak = (0.015 + 0.05 * near) * rand(0.6, 1);
    for (let i = 0; i < calls; i++) {
      const at = i * rand(0.28, 0.36), len = rand(0.16, 0.3), f = base * rand(0.92, 1.08);
      tone('sawtooth', f, f * 1.45, peak * 0.6, len * 0.4, at, 0.04, bp);
      tone('sawtooth', f * 1.45, f * 0.85, peak, len, at + len * 0.4, 0.02, bp);
    }
    setTimeout(() => { bp.disconnect(); if (dest !== n.sfx) dest.disconnect(); }, 3000);
  }

  function padVoice(midi, t, level) {
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 3);
    g.gain.setTargetAtTime(0, t + CHORD_LEN - 0.5, 1.1);
    g.connect(n.padBus);
    for (let i = 0; i < 2; i++) {
      const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle';
      o.frequency.value = hz(midi); o.detune.value = i ? 7 : -6;
      o.connect(g); o.start(t); o.stop(t + CHORD_LEN + 6);
      if (i) o.onended = () => g.disconnect();
    }
  }

  function music() {
    const now = ctx.currentTime;
    if (nextChord < now - 0.5) nextChord = now + 0.1;
    if (now + 0.2 >= nextChord) {
      const c = CHORDS[chord % CHORDS.length];
      for (let i = 0; i < c.length; i++) padVoice(c[i], nextChord, i ? 0.022 : 0.035);
      chord++; nextChord += CHORD_LEN;
      if (nextPluck < now) nextPluck = now + rand(2, 4);
    }
    const c = CHORDS[(chord + CHORDS.length - 1) % CHORDS.length];
    if (now >= nextPluck) {
      const f = hz(c[1 + (Math.random() * (c.length - 1) | 0)] + 12), v = rand(0.03, 0.06);
      tone('triangle', f, f, v, rand(1, 1.8), 0, 0.008, n.music);
      tone('sine', f * 2, f * 2, v * 0.25, 0.4, 0, 0.005, n.music);
      nextPluck = now + BEAT * (1 + (Math.random() * (drive > 0.5 ? 3 : 6) | 0));
    }
    if (nextBeat < now - 0.2) nextBeat = now + 0.05;
    if (now + 0.15 >= nextBeat) {
      if (drive > 0.04) {
        const d = nextBeat - now, f = hz(c[0]);
        tone('sine', f, f, 0.09 * drive * (beat % 2 ? 0.55 : 1), 0.35, d, 0.02, n.music);
        const h = hz(c[1 + beat % (c.length - 1)]);
        tone('triangle', h, h, 0.02 * drive, 0.2, d + BEAT / 2, 0.01, n.music);
      }
      beat++; nextBeat += BEAT;
    }
  }

  const api = {
    start() {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phones */ }      // like a video or a music app: heard with the ring switch on silent too
      if (!ctx) {
        try { ctx = new AC(); build(); } catch { ctx = null; n = null; return; }
        set(n.out.gain, muted ? 0 : 0.7, 0.3);
      }
      this.resume();
    },
    setMuted(v) { muted = !!v; if (ctx) set(n.out.gain, muted ? 0 : 0.7, 0.05); },
    get muted() { return muted; }, /** what the engine is playing now, for tests */ get heard() { return heard; },
    /** call from a touch: starts sound again if the phone stopped it, or if its clock stands still although it says it runs */
    wake() {
      if (!ctx || ctx.state === 'closed') { ctx = null; n = null; live.length = 0; this.start(); return; }
      if (ctx.state !== 'running') { this.resume(); return; } const t = performance.now(); if (ctx.currentTime !== seenT) { seenT = ctx.currentTime; seenAt = t; } else if (t - seenAt > 1500) { seenAt = t; ctx.suspend().then(() => ctx.resume()).catch(() => {}); }
    },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    resume() { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); },

    update(dt, s) {
      if (!ctx || ctx.state !== 'running' || !s) return;
      dt = clamp(dt, 0, 0.1); time += dt;
      const car = s.mode === 'car', raw = +s.speed || 0, v = Math.min(Math.abs(raw), 80);
      const thr = clamp(+s.throttle || 0, -1, 1), slide = clamp(+s.slide || 0);
      // braking is no load; reversing is
      const load = raw > 1 ? clamp(thr) : Math.abs(thr);

      if (!car) gear = 1;
      else if (shift <= 0) {
        if (gear < 5 && v > TOPS[gear] * 0.92) { gear++; shift = 0.2; }
        else if (gear > 1 && v < TOPS[gear - 1] * 0.75) { gear--; shift = 0.14; }
      }
      shift -= dt;
      const V = VOICE[s.type] || VOICE[s.kind] || VOICE.coupe, X = MARK[s.type] || (VOICE[s.type] ? NOTHING : MARK[s.kind]) || NOTHING; let target = 850 + clamp(v / TOPS[gear]) * 5400;
      if (v < 6) target = Math.max(target, 850 + load * 2200);
      if (shift > 0) target *= 0.72;
      if (s.rpm) target = s.rpm;
      rpm += (target - rpm) * Math.min(1, dt * 12);

      const e = n.engine, f = rpm / 30 * V[0], muffle = s.firstPerson ? 0.45 : 1;
      if (e.type !== s.type) { e.type = s.type; for (let i = 0; i < 3; i++) e.o[i].type = (X.w || WAVES)[i]; }
      const deep = X.chop ? X.chop[0] * (X.chop[2] ? 1 : clamp(1.25 - rpm / 5200, .2, 1)) : 0, beat = X.chop ? (X.chop[2] ? X.chop[2] * (.35 + .65 * rpm / 5400) : f * X.chop[1]) : 10;      // an engine's lope smooths out as it spins up; blades only get faster
      set(e.deep, deep * .5, 0.08); set(e.cut, 1 - deep * .5, 0.08); set(e.beat, beat, 0.06); set(e.tone, X.tone ?? 1, 0.05);
      heard.type = s.type; heard.hz = f; heard.beat = beat; heard.deep = deep; heard.tone = X.tone ?? 1; heard.air = car ? (0.08 + load * 0.35) * V[5] : 0; heard.wave = (X.w || WAVES)[0]; heard.bright = V[3]; heard.loud = V[4];
      set(e.o[0].frequency, f, 0.04); set(e.o[1].frequency, f * V[1], 0.04); set(e.o[2].frequency, f * V[2], 0.04);
      set(e.f, (260 + rpm * 0.18 + load * 1700) * muffle * V[3], 0.08);
      set(e.g, car ? (0.07 + load * 0.07 + rpm / 130000) * (shift > 0 ? 0.6 : 1) * (s.firstPerson ? 0.8 : 1) * V[4] : 0, 0.07);
      set(n.intake.f, 250 + rpm * 0.2); set(n.intake.g, car ? (0.08 + load * 0.35) * V[5] : 0);

      set(n.tyre.g, car ? clamp(v / 40) * 0.2 * muffle : 0, 0.12); set(n.tyre.f, 200 + v * 22);
      set(n.squeal.g, car && slide > 0.2 && v > 3 ? (slide - 0.2) * 0.55 * muffle : 0, 0.06);
      set(n.squeal.f, 1700 + slide * 500 + Math.sin(time * 23) * 90, 0.03);
      set(n.wind.g, clamp((v - 15) / 35) * 0.25 * muffle, 0.2); set(n.wind.f, 350 + v * 14, 0.2);

      const near = 1 / (1 + Math.max(0, Number.isFinite(s.shoreDistance) ? s.shoreDistance : 1000) / 30);
      const inside = car && s.firstPerson ? 0.4 : 1;
      const swell = clamp(0.5 + 0.32 * Math.sin(time * 0.7) + 0.18 * Math.sin(time * 0.29 + 1.3));
      set(n.surf.g, (0.02 + near * 0.3) * (0.25 + swell * 0.75) * inside, 0.25);
      set(n.surf.f, 320 + swell * 700, 0.25);
      set(n.foam.g, near * near * 0.07 * swell * swell * swell * inside, 0.2);
      set(n.city.g, (0.07 - near * 0.035) * inside, 0.5);

      nextGull -= dt;
      if (nextGull <= 0) { nextGull = rand(7, 22) / (0.6 + near); if (!muted) gull(near * inside); }

      drive += ((car && v > 15 ? 1 : 0) - drive) * Math.min(1, dt * 0.7);
      if (!muted && musicOn) music();
    },

    footstep(surface, running) {
      if (!ready()) return;
      const p = SURFACES[surface] || SURFACES.stone, k = running ? 1.3 : 1;
      burst(p[0], p[1], p[2], p[3] * k, p[4]);
      const f = p[5] * rand(0.85, 1.18);
      tone('sine', f, f * 0.6, p[6] * k * rand(0.7, 1.2), 0.08);
      if (surface === 'shallow' || surface === 'puddle') { burst('highpass', 2600, 0.7, p[3] * 0.4 * k, 0.12, rand(0.05, 0.09), 0.02); tone('sine', rand(420, 760), rand(900, 1300), 0.03 * k, 0.05, rand(0.06, 0.12)); }      // the drops falling back
      if (surface === 'metal') tone('triangle', rand(520, 700), rand(500, 640), 0.05 * k, 0.22);
      if (surface === 'gravel') for (let i = 0; i < 3; i++) burst('bandpass', rand(2600, 4600), 2, p[3] * 0.4, 0.03, rand(0.02, 0.1));
      if (surface === 'sand' || surface === 'grass') burst(p[0], p[1] * 1.4, p[2], p[3] * 0.5, p[4] * 0.7, rand(0.03, 0.06), 0.015);
    },
    grunt(d = 0) {      // a short hurt voice, no words
      if (!ready()) return; const k = 0.22 / (1 + d / 14), f = rand(130, 230); tone('sawtooth', f * 1.25, f * 0.7, k, rand(0.16, 0.3), 0, 0.01); burst('bandpass', f * 5, 2.5, k * 0.9, 0.16);
    },
    jump() {
      if (!ready()) return;
      burst('bandpass', 800, 0.7, 0.12, 0.18, 0, 0.04);
      tone('sine', rand(130, 165), rand(220, 260), 0.04, 0.12, 0, 0.02);
    },
    land(strength = 0.5) {
      if (!ready()) return;
      const k = clamp(strength), f = rand(85, 120);
      tone('sine', f, f * 0.45, 0.08 + k * 0.22, 0.12 + k * 0.12);
      burst('lowpass', 900 + k * 800, 0.6, 0.12 + k * 0.25, 0.1 + k * 0.15);
    },
    door(open) {
      if (!ready()) return;
      if (open) {
        burst('bandpass', 2800, 4, 0.18, 0.04);
        burst('bandpass', 700, 1.5, 0.12, 0.2, 0.06, 0.03);
      } else {
        const f = rand(95, 120);
        tone('sine', f, f * 0.5, 0.28, 0.16);
        burst('lowpass', 1200, 0.7, 0.3, 0.09);
        burst('bandpass', 3200, 5, 0.1, 0.03, 0.025);
      }
    },
    impact(strength = 0.5) {
      if (!ready()) return;
      const k = clamp(strength), f = rand(65, 100);
      tone('sine', f, f * 0.4, 0.1 + k * 0.3, 0.15 + k * 0.25);
      burst('lowpass', 700 + k * 2200, 0.7, 0.12 + k * 0.35, 0.12 + k * 0.3);
      for (let i = 0, c = k * 4 | 0; i < c; i++) burst('bandpass', rand(1200, 4500), 6, 0.12 * k, 0.06, rand(0.02, 0.25));
    },
    /** a pane going: a hard crack, then bits falling on the road */
    glass(k = 1) {
      if (!ready()) return;
      burst('highpass', 3800, 0.8, 0.26 * k, 0.12, 0, 0.001); burst('bandpass', 6200, 3, 0.16 * k, 0.22, 0.02);
      for (let i = 0; i < 6; i++) { const f = rand(2600, 5600); tone('sine', f, f * 0.96, 0.035 * k, 0.07, rand(0.04, 0.42), 0.001); }
    },
    explosion(distance = 0) {
      if (!ready()) return;
      const near = 1 / (1 + Math.max(0, distance) / 22), late = Math.min(.5, distance / 340);
      burst('lowpass', 500 + near * 3500, 0.6, 0.6 * near, 0.35, late, 0.001);
      burst('lowpass', 220, 0.8, 0.6 * near, 1.5, late, 0.01, .5);
      tone('sine', 90, 24, 0.55 * near, 0.9, late, 0.002);
      for (let i = 0; i < 7; i++) burst('bandpass', rand(900, 3800), 4, 0.07 * near, 0.09, late + rand(0.25, 1.3));      // bits coming down
    },
    /** a building coming apart, heard from d metres away: 'crack', 'groan', 'roar' (long: seconds), 'patter', 'glass', 'thud'. k: how loud, of: what it is made of */
    ruin(kind, d = 0, k = 1, of = 'concrete', long = 4) {
      if (!ready()) return;
      const near = k / (1 + Math.max(0, d) / 45), late = Math.min(1.6, d / 340), dull = 1 / (1 + d / 120); if (near < 0.02) return;
      if (kind === 'crack') { for (let i = 0; i < 3; i++) burst('bandpass', rand(900, 2600) * (0.4 + dull), of === 'wood' ? 5 : 1.4, 0.42 * near, 0.09, late + i * rand(0.03, 0.12), 0.001); burst('lowpass', 420, 0.8, 0.5 * near, 0.35, late, 0.001); if (of === 'wood') for (let i = 0; i < 6; i++) burst('bandpass', rand(700, 1900), 9, 0.3 * near, 0.04, late + rand(0, 0.5), 0.001); }
      else if (kind === 'groan') { const f = of === 'steel' || of === 'glass' ? rand(150, 210) : rand(48, 70), lp = filter('bandpass', f * 3, 3, n.sfx); setTimeout(() => lp.disconnect(), 6000 + late * 1000); tone('sawtooth', f, f * rand(0.62, 0.8), 0.30 * near, 1.8, late, 0.5, lp); tone('sawtooth', f * 1.51, f * 1.08, 0.2 * near, 1.5, late + 0.25, 0.4, lp); burst('bandpass', f * 6, 8, 0.2 * near, 1.2, late + 0.1, 0.5); }
      else if (kind === 'spark') for (let i = 0; i < 4; i++) burst('highpass', rand(3000, 6000), 2, 0.12 * near, 0.03, late + rand(0, 0.12), 0.001);
      else if (kind === 'roar') { burst('lowpass', 160 + 260 * dull, 0.7, 0.85 * near, long * 1.5, late, long * 0.25); burst('bandpass', 420 + 900 * dull, 0.5, 0.42 * near * dull, long * 1.2, late + 0.1, long * 0.3); tone('sine', 52, 26, 0.4 * near, long, late, 0.3); }
      else if (kind === 'patter') for (let i = 0; i < 18; i++) burst('bandpass', of === 'glass' ? rand(3000, 7000) : rand(700, 3200), 4, 0.10 * near * (1 - i / 24), 0.06, late + i * rand(0.12, 0.26), 0.001);
      else if (kind === 'glass') { burst('highpass', 3600, 0.7, 0.42 * near * dull, 0.5, late, 0.002); for (let i = 0; i < 9; i++) { const f = rand(2400, 6200); tone('sine', f, f * 0.96, 0.04 * near * dull, 0.09, late + rand(0.05, 1.1), 0.001); } }
      else { burst('lowpass', of === 'steel' ? 900 : 300, of === 'steel' ? 4 : 0.8, 0.5 * near, 0.28, late, 0.001); tone('sine', 85, 32, 0.4 * near, 0.3, late, 0.002); if (of === 'steel') tone('triangle', rand(300, 520), rand(260, 420), 0.10 * near, 0.7, late, 0.002); }
    },
    click() {
      if (!ready()) return;
      const f = rand(1150, 1250);
      tone('sine', f, f * 0.8, 0.08, 0.05);
    },
    shot(kind, distance = 0) {
      if (!ready()) return;
      const G = GUN[kind] || GUN.pistol, d = Math.max(0, distance || 0), near = 1 / (1 + d / 14), late = d / 340, [cf, cv] = G.crack, [b0, b1, bv] = G.body;
      // near: crack, body, mechanism, street. Far: the crack goes first, the thud and the echo stay, and it comes late
      if (near > .12) burst('highpass', cf * .5, 0.6, cv * .55 * near * near, 0.03, late, 0.0006);
      burst('lowpass', 800 + near * cf, 0.7, cv * near, G.len, late, 0.001, G.tail * (.35 + .4 * (1 - near)));
      tone('sine', b0, b1, bv * near, G.len * .95, late, 0.001); tone('triangle', b0 * 2.1, b1 * 1.6, bv * .25 * near, G.len * .4, late, 0.0008);
      if (d < 4) { if (G.bolt) { burst('bandpass', rand(2100, 2900), 6, 0.07, 0.03, G.bolt); burst('bandpass', rand(1200, 1600), 5, 0.08, 0.04, G.bolt + (kind === 'shotgun' || kind === 'sniper' ? .14 : .03)); }
        if (kind !== 'shotgun') { const f = rand(3800, 5400); tone('sine', f, f * .97, 0.012, 0.06, rand(.32, .5), 0.001); tone('sine', f * 1.1, f * 1.07, 0.007, 0.04, rand(.55, .7), 0.001); } }      // the case landing
    },
    reload() {
      if (!ready()) return;
      burst('bandpass', 2600, 6, 0.16, 0.04);
      burst('bandpass', 1500, 5, 0.14, 0.05, 0.32);
      burst('bandpass', 3400, 7, 0.2, 0.04, 0.8);
    },
    punch() {
      if (!ready()) return;
      burst('bandpass', rand(700, 1100), 0.8, 0.09, 0.08, 0, 0.02); const t = 0.06;      // the sleeve, then the blow: skin, flesh, weight
      burst('bandpass', rand(1700, 2600), 1.2, 0.2, 0.035, t, 0.001); burst('lowpass', rand(800, 1300), 0.7, 0.26, 0.08, t, 0.001); tone('sine', rand(115, 150), 48, 0.26, 0.12, t, 0.002);
    },
    /** how near the nearest siren is (0 to 1) and which side it is on; silent unless a real police car is close */
    siren(level, pan = 0) { if (ctx) { set(n.siren, clamp(+level || 0) ** 2 * 0.1, 0.12); if (n.sirenPan) set(n.sirenPan.pan, clamp(pan, -1, 1), 0.1); } },
    get ctx() { return ctx; }, get out() { return n?.out; }, get last() { return n_; },
    get music() { return musicOn; }, set music(v) { musicOn = !!v; if (ctx) set(n.music.gain, musicOn ? 0.55 : 0, 0.3); },
    horn(on) { if (ctx) set(n.horn, on && !muted ? 0.12 : 0, 0.015); },
    cash() {
      if (!ready()) return;
      tone('triangle', 1318, 1318, 0.12, 0.09);
      tone('triangle', 1976, 1976, 0.12, 0.22, 0.07);
      burst('highpass', 5000, 0.7, 0.05, 0.1, 0.02);
    },
    alarm(k = 1) {
      if (!ready()) return;
      for (let i = 0; i < 6; i++) tone('square', i % 2 ? 740 : 980, i % 2 ? 740 : 980, 0.07 * k, 0.3, i * 0.26, 0.01);
    },
    fail() {
      if (!ready()) return;
      [57, 53, 50].forEach((m, i) => tone('triangle', hz(m), hz(m) * 0.97, 0.16, i === 2 ? 0.8 : 0.3, i * 0.22, 0.01));
    },
    win() {
      if (!ready()) return;
      [60, 64, 67, 72].forEach((m, i) => tone('triangle', hz(m), hz(m), 0.13, i === 3 ? 0.7 : 0.22, i * 0.11, 0.01));
    },
  };
  for (const name in KINDS) { const play = api[name].bind(api); api[name] = (...a) => event(name, a, play); }
  api.voices = () => live.filter((e) => e.end >= ctx.currentTime).map((e) => ({ name: e.name, group: e.group, d: e.d, take: e.i }));
  /** a take for a sound made elsewhere (suit, heroes): { pitch, loud, bright, long } */
  api.take = (name, spread = 1) => take(name, spread);
  return api;
}
