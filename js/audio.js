(function () {
  window.NFS = window.NFS || {};

  // 음계 주파수 테이블
  const NOTES = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, Ab3: 207.65, A3: 220.0, B3: 246.94,
    C4: 261.63, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, G4: 392.0, Ab4: 415.3, A4: 440.0, Bb4: 466.16, B4: 493.88,
    C5: 523.25, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0
  };

  const BGM_TRACKS = {
    calm: {
      tempoMs: 260,
      wave: 'triangle',
      melody: ['E4', 'G4', 'A4', null, 'G4', 'E4', 'D4', null, 'C4', 'D4', 'E4', 'G4', 'E4', null, null, null],
      bass: ['C3', null, 'G3', null, 'A3', null, 'E3', null, 'F3', null, 'G3', null, 'C3', null, 'G3', null]
    },
    investigation: {
      tempoMs: 220,
      wave: 'square',
      melody: ['A4', null, 'C5', 'B4', 'A4', null, 'E4', null, 'F4', 'G4', 'A4', null, 'G4', 'E4', 'D4', null],
      bass: ['A3', 'A3', 'E3', null, 'A3', 'A3', 'E3', null, 'F3', null, 'G3', null, 'E3', null, 'E3', null]
    },
    lab: {
      tempoMs: 190,
      wave: 'triangle',
      melody: ['C5', 'G4', 'Eb5', 'G4', 'D5', 'G4', 'C5', 'B4', 'C5', 'G4', 'Ab4', 'G4', 'F4', 'Eb4', 'D4', 'G4'],
      bass: ['C3', null, 'C3', null, 'G3', null, 'G3', null, 'Ab3', null, 'F3', null, 'G3', null, 'G3', null]
    }
  };

  class SoundManager {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.currentTrack = null;
      this.wantedTrack = null;
      this.bgmTimer = null;
      this.bgmStep = 0;
    }

    ensureCtx() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playTone(freq, duration = 0.08, type = 'square', volume = 0.05, delay = 0) {
      if (this.muted || !freq) return;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
        return;
      }
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    playBGM(trackName) {
      if (!BGM_TRACKS[trackName]) return;
      this.wantedTrack = trackName;
      if (this.muted) {
        if (this.bgmTimer) {
          clearInterval(this.bgmTimer);
          this.bgmTimer = null;
        }
        this.currentTrack = null;
        return;
      }
      this.ensureCtx();
      if (this.currentTrack === trackName && this.bgmTimer) return;
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      const track = BGM_TRACKS[trackName];
      this.currentTrack = trackName;
      this.bgmStep = 0;

      this.bgmTimer = setInterval(() => {
        if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const idx = this.bgmStep % track.melody.length;
        const melNote = track.melody[idx];
        const bassNote = track.bass[idx];
        if (melNote && NOTES[melNote]) {
          this.playTone(NOTES[melNote], track.tempoMs / 1000 * 0.85, track.wave, 0.016);
        }
        if (bassNote && NOTES[bassNote]) {
          this.playTone(NOTES[bassNote], track.tempoMs / 1000 * 0.9, 'triangle', 0.014);
        }
        this.bgmStep += 1;
      }, track.tempoMs);
    }

    stopBGM() {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      this.currentTrack = null;
      this.wantedTrack = null;
    }

    blip() {
      this.playTone(520 + Math.random() * 90, 0.035, 'square', 0.022);
    }

    confirm() {
      this.playTone(587, 0.06, 'square', 0.04, 0);
      this.playTone(880, 0.09, 'square', 0.04, 0.06);
    }

    door() {
      this.playTone(220, 0.07, 'triangle', 0.06, 0);
      this.playTone(330, 0.08, 'triangle', 0.05, 0.07);
    }

    newsAlert() {
      this.playTone(880, 0.12, 'sawtooth', 0.05, 0);
      this.playTone(660, 0.12, 'sawtooth', 0.05, 0.13);
      this.playTone(880, 0.12, 'sawtooth', 0.05, 0.26);
      this.playTone(988, 0.22, 'sawtooth', 0.05, 0.39);
    }

    purchase() {
      this.playTone(659, 0.06, 'square', 0.04, 0);
      this.playTone(784, 0.06, 'square', 0.04, 0.06);
      this.playTone(1046, 0.14, 'square', 0.05, 0.12);
    }

    error() {
      this.playTone(220, 0.1, 'sawtooth', 0.05, 0);
      this.playTone(165, 0.16, 'sawtooth', 0.05, 0.1);
    }

    labTick() {
      this.playTone(440, 0.04, 'triangle', 0.032);
    }

    fanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        this.playTone(f, idx === 3 ? 0.28 : 0.1, 'square', 0.05, idx * 0.11);
      });
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        if (this.bgmTimer) {
          clearInterval(this.bgmTimer);
          this.bgmTimer = null;
        }
        this.currentTrack = null;
        if (this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      } else {
        this.ensureCtx();
        if (this.wantedTrack) {
          this.playBGM(this.wantedTrack);
        }
      }
      return this.muted;
    }
  }

  window.NFS.audio = new SoundManager();
})();
