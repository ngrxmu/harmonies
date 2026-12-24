/* Procedural WebAudio tabletop sound effects for Harmonies (自然和弦).
 * Zero external audio assets; warm organic wood/marimba/water/harp tones
 * routed through a gentle DynamicsCompressor master bus.
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'harmonies_play_muted_v1';
  var ctx = null;
  var masterOut = null;
  var muted = false;

  try {
    muted = root.localStorage && root.localStorage.getItem(STORAGE_KEY) === '1';
  } catch (_e) {
    muted = false;
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      var AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-16, ctx.currentTime);
        comp.knee.setValueAtTime(18, ctx.currentTime);
        comp.ratio.setValueAtTime(4, ctx.currentTime);
        comp.attack.setValueAtTime(0.004, ctx.currentTime);
        comp.release.setValueAtTime(0.16, ctx.currentTime);

        var gain = ctx.createGain();
        gain.gain.setValueAtTime(0.92, ctx.currentTime);
        gain.connect(comp);
        comp.connect(ctx.destination);
        masterOut = gain;
      } catch (_e) {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      try {
        ctx.resume();
      } catch (_e) {
        // Ignore resume failure prior to gesture
      }
    }
    return ctx;
  }

  function getOutput(ac) {
    return masterOut || ac.destination;
  }

  function isMuted() {
    return muted;
  }

  function setMuted(val) {
    muted = !!val;
    try {
      if (root.localStorage) {
        root.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
      }
    } catch (_e) {}
    return muted;
  }

  function toggleMuted() {
    var next = setMuted(!muted);
    if (!next) playClick();
    return next;
  }

  function playTone(freq, duration, type, volume, delay, endFreq, filterFreq) {
    var ac = ensureContext();
    if (!ac) return;
    var now = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.12, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (filterFreq) {
      var lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(filterFreq, now);
      lp.Q.setValueAtTime(0.9, now);
      osc.connect(lp);
      lp.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(getOutput(ac));
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  function playNoiseBurst(duration, freq, q, volume, delay) {
    var ac = ensureContext();
    if (!ac) return;
    var now = ac.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(ac.sampleRate * duration));
    var buffer = ac.createBuffer(1, len, ac.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
    }
    var src = ac.createBufferSource();
    src.buffer = buffer;

    var filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq || 1200, now);
    filter.Q.setValueAtTime(q || 1.8, now);

    var gain = ac.createGain();
    gain.gain.setValueAtTime(volume || 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(getOutput(ac));
    src.start(now);
  }

  function playWaterDroplet(delay) {
    var d = delay || 0.012;
    // Organic upward pitch-glide droplet + airy shimmer harmonic
    playTone(510, 0.11, 'sine', 0.11, d, 880);
    playTone(1046.5, 0.19, 'sine', 0.045, d + 0.035, 1318.5);
  }

  function playWoodTap(layer, color) {
    var h = Math.max(1, Math.min(4, layer || 1));
    var baseTable = [245, 315, 395, 480];
    var base = baseTable[h - 1];

    // Warm hollow wooden body resonance
    playTone(base * 1.16, 0.105, 'triangle', 0.19, 0, base * 0.7, 1350);
    playTone(base * 0.58, 0.09, 'sine', 0.11, 0, base * 0.45);
    // Crisp lacquered wooden click overtone
    playTone(base * 2.55, 0.048, 'sine', 0.065, 0, base * 1.85);
    playNoiseBurst(0.042, 860 + h * 240, 2.4, 0.13, 0);

    // Subtle color-matched tactile accents
    if (color === 'blue') {
      playWaterDroplet(0.014);
    } else if (color === 'green') {
      playTone(587.33, 0.14, 'sine', 0.045, 0.018, 659.25);
    } else if (color === 'yellow') {
      playTone(523.25, 0.13, 'triangle', 0.05, 0.015, 587.33, 1800);
    } else if (color === 'gray') {
      playNoiseBurst(0.03, 2200 + h * 300, 3.2, 0.075, 0.004);
    } else if (color === 'red') {
      playTone(392.0, 0.12, 'triangle', 0.055, 0.014, 440.0, 1600);
    }
  }

  function playGroupPickup() {
    playWoodTap(1);
    playTone(349.23, 0.065, 'triangle', 0.085, 0.042, 261.63, 1500);
    playTone(440.0, 0.07, 'triangle', 0.085, 0.085, 329.63, 1600);
  }

  function playCardFlip() {
    playNoiseBurst(0.105, 2200, 1.3, 0.095, 0);
    playTone(523.25, 0.08, 'sine', 0.055, 0.02, 698.46);
  }

  function playAnimalSettle() {
    // Tactile wood tap + crystalline habitat chord (C5-E5-G5-B5 shimmer)
    playWoodTap(2);
    playTone(523.25, 0.28, 'triangle', 0.13, 0.025, null, 2400);
    playTone(659.25, 0.32, 'sine', 0.11, 0.08);
    playTone(783.99, 0.38, 'sine', 0.09, 0.135);
    playTone(1046.5, 0.34, 'sine', 0.045, 0.185);
  }

  function playCardComplete() {
    // Ascending crystalline harp & marimba flourish
    var notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      var d = i * 0.068;
      playTone(notes[i], 0.44, 'triangle', 0.125, d, null, 2800);
      playTone(notes[i] * 2, 0.28, 'sine', 0.042, d + 0.01);
    }
  }

  function playSpiritAwaken() {
    // Mystical pentatonic forest-spirit shimmer
    var notes = [392.0, 493.88, 587.33, 739.99, 783.99, 987.77];
    for (var i = 0; i < notes.length; i++) {
      var d = i * 0.062;
      playTone(notes[i], 0.62, 'sine', 0.105, d);
      playTone(notes[i] * 1.5, 0.32, 'sine', 0.028, d + 0.02);
    }
  }

  function playEndTurn() {
    playTone(220, 0.12, 'triangle', 0.12, 0, 165, 1100);
    playTone(329.63, 0.18, 'sine', 0.08, 0.05, 392.0);
  }

  function playUndo() {
    playTone(440, 0.095, 'triangle', 0.095, 0, 293.66, 1500);
  }

  function playClick() {
    playTone(640, 0.032, 'sine', 0.055, 0, 490);
  }

  function playError() {
    playTone(185, 0.13, 'sawtooth', 0.055, 0, 140, 720);
  }

  function playVictory() {
    // Rich botanical victory cadence: warm bass anchor + ascending major-9th arpeggio + soft final swell
    playTone(130.81, 0.95, 'triangle', 0.11, 0, null, 750);
    playTone(196.0, 0.9, 'sine', 0.07, 0.04);
    var arpeggio = [261.63, 329.63, 392.0, 493.88, 587.33, 659.25, 783.99, 1046.5];
    for (var i = 0; i < arpeggio.length; i++) {
      var d = i * 0.072;
      playTone(arpeggio[i], 0.78, 'triangle', 0.1, d, null, 3000);
      playTone(arpeggio[i] * 2, 0.36, 'sine', 0.03, d + 0.015);
    }
  }

  root.HarmoniesAudio = {
    isMuted: isMuted,
    setMuted: setMuted,
    toggleMuted: toggleMuted,
    playWoodTap: playWoodTap,
    playWaterDroplet: playWaterDroplet,
    playGroupPickup: playGroupPickup,
    playCardFlip: playCardFlip,
    playAnimalSettle: playAnimalSettle,
    playCardComplete: playCardComplete,
    playSpiritAwaken: playSpiritAwaken,
    playEndTurn: playEndTurn,
    playUndo: playUndo,
    playClick: playClick,
    playError: playError,
    playVictory: playVictory,
  };
})(typeof window !== 'undefined' ? window : globalThis);
