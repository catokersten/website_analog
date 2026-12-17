/* FLASHBACK-96 · sound
   Everything you hear is synthesized with the Web Audio API — no streaming
   service, no licensed tracks:
   - Background music: a 16-bar lo-fi '96 mix (pad, bass, boom-bap drums,
     music-box melody, tape wobble, vinyl crackle) rendered once in an
     OfflineAudioContext and looped sample-accurately.
   - Sound effects: shutter, film advance, rewind, developing bubbles, UI blips.
   Autoplay: we try to start immediately; if the browser blocks it, a small
   prompt appears and the first tap/keypress anywhere wakes the audio. */
(function () {
  const AC = window.AudioContext || window.webkitAudioContext;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const S = FB.store;

  let ctx = null, master, musicBus, sfxBus, noiseBuf;
  let musicBuffer = null, musicSrc = null, mediaEl = null;
  let duck = 1;
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn(status()));

  function status() {
    return {
      available: !!ctx,
      running: !!ctx && ctx.state === 'running',
      soundOn: S.settings.soundOn,
      musicReady: !!(musicSrc || mediaEl),
    };
  }

  /* ---------------------------------------------------------------- init */
  function init() {
    if (!AC) { emit(); return; }
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }

    master = ctx.createGain();
    master.gain.value = S.settings.soundOn ? 1 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 12; comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);

    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(master);
    noiseBuf = makeNoiseBuffer(ctx, 2);

    ctx.onstatechange = emit;
    ['pointerdown', 'keydown', 'touchend', 'click'].forEach((ev) =>
      window.addEventListener(ev, unlock, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) unlock(); });

    ctx.resume().catch(() => {}).finally(emit);
    prepareMusic();
    emit();
  }

  function unlock() {
    if (!ctx) return;
    if (ctx.state !== 'running') ctx.resume().then(emit).catch(() => {});
    if (mediaEl && mediaEl.paused) mediaEl.play().catch(() => {});
  }

  /* --------------------------------------------------------------- music */
  function prepareMusic() {
    if (FB.config.MUSIC_FILE) {
      mediaEl = new Audio();
      mediaEl.loop = true;
      mediaEl.preload = 'auto';
      mediaEl.src = FB.config.MUSIC_FILE;
      mediaEl.addEventListener('error', () => { mediaEl = null; renderAndStart(); }, { once: true });
      try { ctx.createMediaElementSource(mediaEl).connect(musicBus); } catch (e) { mediaEl = null; return renderAndStart(); }
      mediaEl.play().catch(() => {});
      fadeMusicIn();
      emit();
      return;
    }
    renderAndStart();
  }

  function renderAndStart() {
    // let the first paint happen before crunching audio
    setTimeout(() => {
      renderMusic(ctx.sampleRate).then((buf) => {
        musicBuffer = buf;
        musicSrc = ctx.createBufferSource();
        musicSrc.buffer = musicBuffer;
        musicSrc.loop = true;
        musicSrc.connect(musicBus);
        musicSrc.start();
        fadeMusicIn();
        emit();
      }).catch((e) => console.warn('[audio] music render failed', e));
    }, 250);
  }

  function fadeMusicIn() {
    const t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(targetMusicGain(), t + 3);
  }
  const targetMusicGain = () => S.settings.musicVolume * duck;

  function setVolume(v) {
    S.setSettings({ musicVolume: v });
    if (ctx) musicBus.gain.setTargetAtTime(targetMusicGain(), ctx.currentTime, 0.08);
  }
  function setDuck(d) {
    duck = d;
    if (ctx) musicBus.gain.setTargetAtTime(targetMusicGain(), ctx.currentTime, 0.6);
  }
  function setSoundOn(on) {
    S.setSettings({ soundOn: on });
    if (ctx) {
      master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.12);
      if (on) unlock();
    }
    emit();
  }

  /** Render the 16-bar loop offline, fold the reverb/delay tail back to the
      start so the loop point is seamless, then sprinkle vinyl crackle. */
  async function renderMusic(sr) {
    const bpm = 88, beat = 60 / bpm, bar = beat * 4, BARS = 16;
    const loopLen = bar * BARS, tail = 3;
    const off = new OAC(2, Math.ceil((loopLen + tail) * sr), sr);
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const noise = makeNoiseBuffer(off, 2);

    // master chain: soft clip → warm lowpass
    const out = off.createGain(); out.gain.value = 0.7;
    const shaper = off.createWaveShaper(); shaper.curve = softClipCurve(); shaper.oversample = '2x';
    const warm = off.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 8500;
    out.connect(shaper).connect(warm).connect(off.destination);

    // stereo-ish delay send
    const delayIn = off.createGain(); delayIn.gain.value = 1;
    const delay = off.createDelay(2); delay.delayTime.value = beat * 0.75;
    const fb = off.createGain(); fb.gain.value = 0.38;
    const dlp = off.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
    const dOut = off.createGain(); dOut.gain.value = 0.45;
    const pan = off.createStereoPanner ? off.createStereoPanner() : null;
    delayIn.connect(delay); delay.connect(dlp); dlp.connect(fb); fb.connect(delay);
    if (pan) { pan.pan.value = 0.45; dlp.connect(dOut).connect(pan).connect(out); } else dlp.connect(dOut).connect(out);

    // tape wow: slow detune LFO shared by melodic voices
    const lfo = off.createOscillator(); lfo.frequency.value = 0.33;
    const wow = off.createGain(); wow.gain.value = 9; lfo.connect(wow); lfo.start(0);

    const CH = { F: [53, 57, 60, 64], Em: [52, 55, 59, 62], Dm: [50, 53, 57, 60], C: [48, 52, 55, 59], G: [55, 60, 62, 65] };
    const ROOT = { F: 41, Em: 40, Dm: 38, C: 36, G: 43 };
    const prog = ['F', 'Em', 'Dm', 'C', 'F', 'Em', 'Dm', 'C', 'F', 'Em', 'Dm', 'C', 'F', 'Em', 'Dm', 'G'];
    const _ = null;
    const melA = [
      [76, _, 79, 81, _, 79, 76, _], [74, _, 76, 79, _, 76, 74, _],
      [72, _, 74, 77, _, 81, 79, _], [76, _, _, 72, _, _, _, _],
    ];
    const melA2 = [
      [81, _, 79, 76, _, 79, 81, 84], [83, _, 79, 76, _, 74, 76, _],
      [77, _, 76, 74, _, 72, 74, _], [72, _, _, 67, _, 71, 72, _],
    ];
    const melB = [
      [81, _, 79, 81, 84, _, 81, _], [79, _, 76, 79, 83, _, 79, _],
      [77, _, 76, 74, 72, _, 74, _], [74, _, 79, _, 77, _, 74, _],
    ];
    const melody = [null, null, null, null, ...melA, ...melA2, ...melB];

    const padBus = off.createGain(); padBus.gain.value = 0.05; padBus.connect(out);
    const bassBus = off.createGain(); bassBus.gain.value = 0.32; bassBus.connect(out);
    const drumBus = off.createGain(); drumBus.gain.value = 0.55; drumBus.connect(out);
    const arpBus = off.createGain(); arpBus.gain.value = 0.05; arpBus.connect(out); arpBus.connect(delayIn);
    const boxBus = off.createGain(); boxBus.gain.value = 0.11; boxBus.connect(out); boxBus.connect(delayIn);

    for (let b = 0; b < BARS; b++) {
      const t0 = b * bar, chord = CH[prog[b]], root = ROOT[prog[b]];
      const full = b >= 4;

      // pad — detuned saws through a soft lowpass
      const lp = off.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6;
      lp.frequency.setValueAtTime(700, t0); lp.frequency.linearRampToValueAtTime(1500, t0 + bar * 0.6); lp.frequency.linearRampToValueAtTime(900, t0 + bar);
      lp.connect(padBus);
      chord.forEach((n) => {
        const g = off.createGain(); g.connect(lp);
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(1, t0 + 0.4);
        g.gain.setValueAtTime(1, t0 + bar - 0.05);
        g.gain.linearRampToValueAtTime(0, t0 + bar + 0.7);
        [-10, 0, 9].forEach((det) => {
          const o = off.createOscillator(); o.type = 'sawtooth';
          o.frequency.value = mtof(n); o.detune.value = det; wow.connect(o.detune);
          o.connect(g); o.start(t0); o.stop(t0 + bar + 0.8);
        });
      });

      // bass
      [[0, root, 1.3], [1.5, root, 0.45], [2.5, root + 7, 0.9], [3.5, root + 12, 0.3]].forEach(([bt, n, d]) => {
        const t = t0 + bt * beat;
        const o = off.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(n);
        const s = off.createOscillator(); s.type = 'sine'; s.frequency.value = mtof(n - 12);
        const f = off.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 650;
        const g = off.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(full ? 1 : 0.6, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + d * beat + 0.15);
        o.connect(f); s.connect(f); f.connect(g).connect(bassBus);
        o.start(t); s.start(t); o.stop(t + d * beat + 0.2); s.stop(t + d * beat + 0.2);
      });

      // drums: 16 steps, swung 8ths
      const step = beat / 4;
      for (let st = 0; st < 16; st++) {
        let t = t0 + st * step;
        if (st % 4 === 2) t += step * 0.28; // swing
        const kicks = full ? [0, 7, 10] : [0, 10];
        if (kicks.includes(st)) kick(off, drumBus, t, full ? 1 : 0.6);
        if (full && (st === 4 || st === 12)) snare(off, drumBus, noise, t, 1);
        if (!full && st === 12) snare(off, drumBus, noise, t, 0.35);
        if (b === BARS - 1 && st >= 13) snare(off, drumBus, noise, t, 0.45 + (st - 13) * 0.15);
        if (st % 2 === 0) hat(off, drumBus, noise, t, st === 14 ? 0.22 : 0.05, (st % 4 === 0 ? 0.55 : 0.85) * (full ? 1 : 0.7));
      }

      // arpeggio pluck
      const arp = [0, 1, 2, 3, 2, 1, 2, 3];
      arp.forEach((ix, k) => {
        const t = t0 + k * (beat / 2) + (k % 2 ? beat * 0.06 : 0);
        const o = off.createOscillator(); o.type = 'triangle';
        o.frequency.value = mtof(chord[ix] + 12); wow.connect(o.detune);
        const g = off.createGain();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        o.connect(g).connect(arpBus); o.start(t); o.stop(t + 0.35);
      });

      // music-box melody
      const mel = melody[b];
      if (mel) mel.forEach((n, k) => {
        if (n == null) return;
        const t = t0 + k * (beat / 2) + (k % 2 ? beat * 0.06 : 0);
        [[1, 1], [4, 0.18], [3, 0.06]].forEach(([mult, amp]) => {
          const o = off.createOscillator(); o.type = 'sine';
          o.frequency.value = mtof(n) * mult; wow.connect(o.detune);
          const g = off.createGain();
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0008, t + (mult === 1 ? 1.4 : 0.35));
          o.connect(g).connect(boxBus); o.start(t); o.stop(t + 1.5);
        });
      });
    }

    const rendered = await new Promise((resolve, reject) => {
      const p = off.startRendering();
      if (p && p.then) p.then(resolve, reject);
      else off.oncomplete = (e) => resolve(e.renderedBuffer);
    });

    // fold tail into head → seamless loop
    const loopSamples = Math.round(loopLen * sr);
    const tailSamples = rendered.length - loopSamples;
    const buf = ctx.createBuffer(2, loopSamples, sr);
    for (let ch = 0; ch < 2; ch++) {
      const src = rendered.getChannelData(ch);
      const dst = buf.getChannelData(ch);
      dst.set(src.subarray(0, loopSamples));
      for (let i = 0; i < tailSamples; i++) dst[i] += src[loopSamples + i];
    }
    // vinyl crackle + tape hiss
    const rng = FB.util.mulberry32(1996);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0, click = 0;
      for (let i = 0; i < d.length; i++) {
        lp += ((rng() - 0.5) - lp) * 0.08;
        if (rng() < 0.00005) click = (rng() * 0.12 + 0.03) * (rng() < 0.5 ? -1 : 1);
        d[i] += lp * 0.02 + click;
        click *= 0.82;
      }
    }
    return buf;
  }

  function kick(c, bus, t, v) {
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = c.createGain(); g.gain.setValueAtTime(0.95 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    o.connect(g).connect(bus); o.start(t); o.stop(t + 0.4);
  }
  function snare(c, bus, noise, t, v) {
    const n = c.createBufferSource(); n.buffer = noise;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.7;
    const g = c.createGain(); g.gain.setValueAtTime(0.5 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    n.connect(bp).connect(g).connect(bus); n.start(t, Math.random()); n.stop(t + 0.22);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    const og = c.createGain(); og.gain.setValueAtTime(0.3 * v, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(og).connect(bus); o.start(t); o.stop(t + 0.12);
  }
  function hat(c, bus, noise, t, decay, v) {
    const n = c.createBufferSource(); n.buffer = noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7200;
    const g = c.createGain(); g.gain.setValueAtTime(0.16 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    n.connect(hp).connect(g).connect(bus); n.start(t, Math.random()); n.stop(t + decay + 0.02);
  }

  function makeNoiseBuffer(c, seconds) {
    const b = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function softClipCurve() {
    const n = 2048, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(1.6 * x) / Math.tanh(1.6); }
    return curve;
  }

  /* --------------------------------------------------------- sound effects */
  function noiseThrough(t, dur, filterType, freq, q, peak, decay, offset = Math.random()) {
    const n = ctx.createBufferSource(); n.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; if (q) f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
    n.connect(f).connect(g).connect(sfxBus); n.start(t, offset); n.stop(t + Math.max(dur, decay) + 0.02);
    return { f, g };
  }
  function tone(t, type, f0, f1, peak, dur, attack = 0.004) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(sfxBus); o.start(t); o.stop(t + dur + 0.03);
    return o;
  }

  const SFX = {
    click(t) {
      const f = 540 * (0.9 + Math.random() * 0.3);
      tone(t, 'sine', f, f * 1.7, 0.22, 0.12);
      noiseThrough(t, 0.02, 'highpass', 3000, 0, 0.05, 0.02);
    },
    shutter(t) {
      // first curtain: sharp mechanical tick + body thump
      noiseThrough(t, 0.04, 'highpass', 1800, 0, 0.85, 0.035);
      tone(t, 'sine', 190, 60, 0.5, 0.09, 0.002);
      // second curtain + mirror slap
      noiseThrough(t + 0.058, 0.06, 'bandpass', 2600, 1.1, 0.75, 0.055);
      tone(t + 0.058, 'square', 3100, 2900, 0.035, 0.05, 0.001);
      tone(t + 0.06, 'sine', 120, 70, 0.35, 0.07, 0.002);
    },
    advance(t) {
      for (let i = 0; i < 7; i++) noiseThrough(t + 0.07 + i * 0.03, 0.015, 'bandpass', 4200 + Math.random() * 900, 2, 0.12 + Math.random() * 0.12, 0.013);
      tone(t + 0.06, 'sawtooth', 90, 110, 0.025, 0.24, 0.02);
    },
    filmLoad(t) {
      noiseThrough(t, 0.05, 'lowpass', 1200, 0, 0.6, 0.06);
      tone(t, 'sine', 160, 70, 0.4, 0.1, 0.002);
      for (let i = 0; i < 12; i++) noiseThrough(t + 0.18 + i * 0.045, 0.015, 'bandpass', 3800, 2, 0.18, 0.014);
      noiseThrough(t + 0.78, 0.03, 'highpass', 2500, 0, 0.6, 0.03);
      tone(t + 0.78, 'sine', 230, 120, 0.25, 0.08, 0.002);
    },
    rewind(t) {
      const dur = 1.5;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(55, t); o.frequency.linearRampToValueAtTime(150, t + dur * 0.8); o.frequency.linearRampToValueAtTime(60, t + dur);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.1);
      g.gain.setValueAtTime(0.12, t + dur - 0.2); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(g).connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
      for (let i = 0; i < 46; i++) noiseThrough(t + i * 0.03, 0.012, 'bandpass', 4500, 2, 0.08 + Math.random() * 0.08, 0.01);
      noiseThrough(t + dur, 0.04, 'highpass', 2000, 0, 0.5, 0.04);
    },
    develop(t) {
      const n = noiseThrough(t, 1.6, 'lowpass', 400, 1, 0.28, 1.6);
      n.f.frequency.setValueAtTime(400, t); n.f.frequency.linearRampToValueAtTime(1800, t + 0.5); n.f.frequency.linearRampToValueAtTime(500, t + 1.5);
      for (let i = 0; i < 16; i++) SFX.bubble(t + 0.2 + Math.random() * 2.2);
    },
    bubble(t) {
      const f = 280 + Math.random() * 500;
      tone(t, 'sine', f, f * 1.9, 0.08 + Math.random() * 0.06, 0.07, 0.003);
    },
    lensOpen(t) {
      tone(t, 'sine', 180, 1400, 0.16, 0.9, 0.05);
      noiseThrough(t, 1.0, 'bandpass', 900, 0.8, 0.12, 1.0);
      [72, 76, 79, 84, 88].forEach((m, i) => tone(t + 0.35 + i * 0.07, 'triangle', 440 * Math.pow(2, (m - 69) / 12), 0, 0.09, 0.8));
    },
    ready(t) {
      [72, 76, 79, 84].forEach((m, i) => tone(t + i * 0.09, 'square', 440 * Math.pow(2, (m - 69) / 12), 0, 0.05, 0.25));
      tone(t + 0.4, 'triangle', 440 * Math.pow(2, (88 - 69) / 12), 0, 0.12, 0.9);
    },
    eat(t) { tone(t, 'square', 660, 1320, 0.06, 0.09); },
    die(t) {
      const o = tone(t, 'square', 440, 90, 0.08, 0.7);
      const l = ctx.createOscillator(); l.frequency.value = 14; const lg = ctx.createGain(); lg.gain.value = 30;
      l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + 0.7);
    },
    page(t) {
      const n = noiseThrough(t, 0.3, 'bandpass', 900, 0.9, 0.2, 0.3);
      n.f.frequency.setValueAtTime(700, t); n.f.frequency.exponentialRampToValueAtTime(3500, t + 0.25);
    },
    lock(t) {
      tone(t, 'square', 330, 0, 0.06, 0.15);
      tone(t + 0.14, 'square', 220, 0, 0.06, 0.3);
      noiseThrough(t + 0.14, 0.04, 'lowpass', 900, 0, 0.4, 0.06);
    },
    error(t) { tone(t, 'square', 200, 150, 0.06, 0.25); },
    step(t) { tone(t, 'square', 180, 0, 0.012, 0.03, 0.001); },
  };

  function sfx(name) {
    if (!ctx || !SFX[name] || !S.settings.soundOn) return;
    if (ctx.state !== 'running') return;
    try { SFX[name](ctx.currentTime + 0.01); } catch (e) { /* never let audio break the UI */ }
  }

  /* -------------------------------------------------------------- HUD UI */
  function bindUI() {
    const toggle = document.getElementById('sound-toggle');
    const vol = document.getElementById('music-volume');
    const prompt = document.getElementById('music-unlock');
    vol.value = Math.round(S.settings.musicVolume * 100);

    toggle.addEventListener('click', () => { setSoundOn(!S.settings.soundOn); });
    vol.addEventListener('input', () => setVolume(vol.value / 100));
    prompt.addEventListener('click', () => { unlock(); if (!S.settings.soundOn) setSoundOn(true); });

    listeners.add((st) => {
      toggle.setAttribute('aria-pressed', String(st.soundOn));
      toggle.classList.toggle('is-playing', st.running && st.soundOn);
      prompt.hidden = !st.available || st.running || !st.soundOn;
    });
    emit();
  }

  FB.audio = { init, bindUI, sfx, setDuck, setSoundOn, setVolume, unlock, status, onChange: (fn) => listeners.add(fn) };
})();
