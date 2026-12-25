/**
 * AudioManager.js
 * Sintetizador procedural mediante Web Audio API (sin archivos externos).
 * Efectos de pistón neumático, impacto, combos ascendentes, bombas, mapa y música opcional.
 */
(function (global) {
  'use strict';

  const App = (global.ClasificadorApp = global.ClasificadorApp || {});

  class AudioManager {
    constructor() {
      this.ctx = null;
      this.soundEnabled = true;
      this.musicEnabled = false;
      this.musicTimer = null;
      this.musicStep = 0;
      this.musicMode = 'map'; // 'map' | 'factory_day' | 'factory_night'
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    setSoundEnabled(enabled) {
      this.soundEnabled = enabled;
      if (!enabled) {
        this.stopMusic();
      } else {
        this.init();
        if (this.musicEnabled) this.startMusic(this.musicMode);
      }
    }

    toggleSound() {
      this.setSoundEnabled(!this.soundEnabled);
      return this.soundEnabled;
    }

    toggleMusic() {
      this.musicEnabled = !this.musicEnabled;
      if (this.musicEnabled && this.soundEnabled) {
        this.init();
        this.startMusic(this.musicMode);
      } else {
        this.stopMusic();
      }
      return this.musicEnabled;
    }

    playTone(freq, endFreq, duration, type = 'triangle', gainVal = 0.14, delay = 0) {
      if (!this.soundEnabled) return;
      this.init();
      if (!this.ctx) return;

      const start = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);

      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.01);
    }

    playNoiseBurst(duration = 0.12, gainVal = 0.12, filterFreq = 1200) {
      if (!this.soundEnabled) return;
      this.init();
      if (!this.ctx) return;

      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;

      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      source.start(now);
    }

    // --- Efectos de fábrica ---
    playPiston() {
      this.playTone(175, 62, 0.11, 'sawtooth', 0.12);
      this.playNoiseBurst(0.09, 0.08, 1800);
    }

    playHit() {
      this.playTone(300, 540, 0.09, 'square', 0.1);
    }

    playSuccess(combo = 1, isGolden = false) {
      const pitchBoost = Math.min((combo - 1) * 32, 260);
      if (isGolden) {
        this.playTone(587.33 + pitchBoost, 880 + pitchBoost, 0.11, 'triangle', 0.18, 0);
        this.playTone(880 + pitchBoost, 1174.66 + pitchBoost, 0.14, 'triangle', 0.18, 0.06);
        this.playTone(1174.66 + pitchBoost, 1567.98 + pitchBoost, 0.2, 'sine', 0.16, 0.12);
      } else {
        this.playTone(523.25 + pitchBoost, 659.25 + pitchBoost, 0.11, 'triangle', 0.16, 0);
        this.playTone(659.25 + pitchBoost, 1046.5 + pitchBoost, 0.16, 'triangle', 0.16, 0.065);
      }
    }

    playError() {
      this.playTone(200, 82, 0.28, 'sawtooth', 0.18);
      this.playTone(150, 65, 0.28, 'square', 0.1, 0.04);
    }

    playExplosion() {
      this.playTone(130, 32, 0.42, 'sawtooth', 0.24);
      this.playNoiseBurst(0.35, 0.22, 420);
    }

    playMysteryReveal() {
      this.playTone(420, 840, 0.12, 'sine', 0.1);
      this.playTone(640, 960, 0.12, 'triangle', 0.08, 0.06);
    }

    playBombSafe() {
      this.playTone(340, 440, 0.08, 'sine', 0.06);
    }

    // --- Efectos de mapa y UI ---
    playMapHop() {
      this.playTone(280, 460, 0.09, 'sine', 0.11);
    }

    playNodeSelect() {
      this.playTone(523.25, 783.99, 0.11, 'triangle', 0.14);
    }

    playLocked() {
      this.playTone(170, 120, 0.14, 'square', 0.1);
    }

    playLevelComplete() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, i) => {
        this.playTone(n, n * 1.02, 0.18, 'triangle', 0.16, i * 0.09);
      });
    }

    // --- Música ambiental procedural opcional ---
    startMusic(mode = 'map') {
      this.musicMode = mode;
      this.stopMusic();
      if (!this.soundEnabled || !this.musicEnabled) return;

      const patterns = {
        map: {
          tempoMs: 260,
          notes: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0],
          type: 'triangle',
          gain: 0.045
        },
        factory_day: {
          tempoMs: 210,
          notes: [220.0, 261.63, 329.63, 261.63, 293.66, 329.63, 392.0, 329.63],
          type: 'square',
          gain: 0.032
        },
        factory_night: {
          tempoMs: 185,
          notes: [196.0, 233.08, 293.66, 349.23, 293.66, 233.08, 261.63, 196.0],
          type: 'sawtooth',
          gain: 0.028
        }
      };

      const p = patterns[mode] || patterns.map;
      this.musicTimer = global.setInterval(() => {
        if (!this.soundEnabled || !this.musicEnabled) return;
        const note = p.notes[this.musicStep % p.notes.length];
        this.playTone(note, note * 0.995, p.tempoMs / 1000 * 0.78, p.type, p.gain);
        this.musicStep++;
      }, p.tempoMs);
    }

    stopMusic() {
      if (this.musicTimer) {
        global.clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }
  }

  App.AudioManager = AudioManager;
})(window);
