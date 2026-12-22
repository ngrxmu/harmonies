/* Procedural WebAudio tabletop sound effects for Harmonies (自然和弦).
 * Zero external audio assets; warm organic wood/marimba/harp tones.
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'harmonies_play_muted_v1';
  var ctx = null;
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

  function playTone(freq, duration, type, volume, delay, endFreq) {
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
    gain.gain.linearRampToValueAtTime(volume || 0.12, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoiseBurst(duration, freq, q, volume, delay) {
    var ac = ensureContext();
    if (!ac) return;
    var now = ac.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(ac.sampleRate * duration));
    var buffer = ac.createBuffer(1, len, ac.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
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
    gain.connect(ac.destination);
    src.start(now);
  }

  function playWoodTap(layer) {
    var h = Math.max(1, Math.min(3, layer || 1));
    var base = h === 1 ? 260 : h === 2 ? 330 : 415;
    playTone(base * 1.18, 0.09, 'triangle', 0.18, 0, base * 0.72);
    playTone(base * 2.4, 0.045, 'sine', 0.07, 0, base * 1.8);
    playNoiseBurst(0.045, 900 + h * 260, 2.2, 0.14, 0);
  }

  function playGroupPickup() {
    playWoodTap(1);
    playTone(340, 0.06, 'triangle', 0.09, 0.045, 250);
    playTone(420, 0.06, 'triangle', 0.09, 0.09, 310);
  }

  function playCardFlip() {
    playNoiseBurst(0.11, 2100, 1.2, 0.1, 0);
    playTone(520, 0.07, 'sine', 0.06, 0.02, 660);
  }

  function playAnimalSettle() {
    playWoodTap(2);
    playTone(523.25, 0.24, 'triangle', 0.14, 0.03);
    playTone(659.25, 0.28, 'sine', 0.12, 0.09);
    playTone(783.99, 0.34, 'sine', 0.08, 0.14);
  }

  function playCardComplete() {
    var notes = [523.25, 659.25, 783.99, 1046.5];
    for (var i = 0; i < notes.length; i++) {
      playTone(notes[i], 0.38, 'triangle', 0.13, i * 0.075);
      playTone(notes[i] * 2, 0.22, 'sine', 0.04, i * 0.075);
    }
  }

  function playSpiritAwaken() {
    var notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    for (var i = 0; i < notes.length; i++) {
      playTone(notes[i], 0.55, 'sine', 0.11, i * 0.065);
    }
  }

  function playEndTurn() {
    playTone(210, 0.12, 'triangle', 0.13, 0, 155);
    playTone(315, 0.16, 'sine', 0.08, 0.05, 392);
  }

  function playUndo() {
    playTone(440, 0.09, 'triangle', 0.1, 0, 300);
  }

  function playClick() {
    playTone(620, 0.035, 'sine', 0.06, 0, 480);
  }

  function playError() {
    playTone(190, 0.12, 'sawtooth', 0.06, 0, 145);
  }

  function playVictory() {
    var chord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    for (var i = 0; i < chord.length; i++) {
      playTone(chord[i], 0.72, 'triangle', 0.11, i * 0.08);
    }
  }

  root.HarmoniesAudio = {
    isMuted: isMuted,
    setMuted: setMuted,
    toggleMuted: toggleMuted,
    playWoodTap: playWoodTap,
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
