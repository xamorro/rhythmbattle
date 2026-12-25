// Minimal Web Audio synthesizer for Lint-style SFX & ambient loop
(function () {
  class LintAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.musicTimer = null;
      this.stepIndex = 0;
      this.musicStarted = false;
      // Soft atmospheric minor pentatonic sequence
      this.notes = [220, 261.63, 293.66, 329.63, 293.66, 261.63, 196.0, 220];
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      if (!this.musicStarted && this.ctx) {
        this.musicStarted = true;
        this.startMusicLoop();
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    startMusicLoop() {
      if (this.musicTimer) clearInterval(this.musicTimer);
      this.musicTimer = setInterval(() => {
        if (this.muted || !this.ctx || this.ctx.state !== "running") return;
        const freq = this.notes[this.stepIndex % this.notes.length];
        this.stepIndex++;
        this.playTone(freq, "triangle", 0.32, 0.032, freq * 0.995);
        if (this.stepIndex % 4 === 1) {
          this.playTone(freq / 2, "sine", 0.55, 0.038, freq / 2);
        }
      }, 420);
    }

    playTone(startFreq, type, duration, volume, endFreq) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, now);
      if (endFreq && endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    jump() {
      this.init();
      this.playTone(260, "sine", 0.11, 0.09, 460);
    }

    doubleJump() {
      this.init();
      this.playTone(360, "sine", 0.11, 0.09, 640);
    }

    wallJump() {
      this.init();
      this.playTone(320, "triangle", 0.11, 0.09, 560);
    }

    trampoline() {
      this.init();
      this.playTone(210, "triangle", 0.22, 0.14, 720);
      setTimeout(() => this.playTone(440, "sine", 0.14, 0.07, 880), 35);
    }

    death() {
      this.init();
      this.playTone(220, "sawtooth", 0.18, 0.11, 65);
      setTimeout(() => this.playTone(130, "square", 0.15, 0.08, 45), 40);
    }

    roomChange() {
      this.init();
      this.playTone(440, "sine", 0.08, 0.05, 520);
    }

    victory() {
      this.init();
      const chord = [329.63, 392.0, 493.88, 659.25];
      chord.forEach((f, i) => {
        setTimeout(() => this.playTone(f, "triangle", 0.35, 0.1, f * 1.01), i * 85);
      });
    }
  }

  window.LintAudio = new LintAudio();
})();
