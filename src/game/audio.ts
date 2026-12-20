import type { WeaponId } from './types';

class AudioSynth {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.72;
  private muted = false;

  public setConfig(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private getReadyCtx(): AudioContext | null {
    if (this.muted || this.volume <= 0.01) return null;
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private makeGain(ctx: AudioContext, level: number): GainNode {
    const g = ctx.createGain();
    g.gain.value = level * this.volume;
    g.connect(ctx.destination);
    return g;
  }

  public playClick(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = this.makeGain(ctx, 0.09);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.055);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playGunshot(weaponId: WeaponId, distanceScale = 1): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;
    const vol = Math.max(0.05, Math.min(1, distanceScale));
    const now = ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    // Noise burst (muzzle blast)
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    const g = this.makeGain(ctx, (weaponId === 'awm' ? 0.34 : weaponId === 'm1887' ? 0.32 : 0.22) * vol);

    const osc = ctx.createOscillator();
    const og = this.makeGain(ctx, (weaponId === 'awm' ? 0.28 : 0.16) * vol);

    if (weaponId === 'ak47') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150 * pitchJitter, now);
      filter.Q.value = 0.8;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    } else if (weaponId === 'mp40') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850 * pitchJitter, now);
      filter.Q.value = 1.2;
      osc.type = 'square';
      osc.frequency.setValueAtTime(240 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    } else if (weaponId === 'm1887') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1500 * pitchJitter, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.26);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(135 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    } else if (weaponId === 'awm') {
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400 * pitchJitter, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.42);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.36);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    } else {
      // desert_eagle
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450 * pitchJitter, now);
      filter.Q.value = 0.7;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    }

    src.connect(filter);
    filter.connect(g);
    osc.connect(og);
    src.start(now);
    src.stop(now + 0.46);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playReload(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.24, 0.48].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = this.makeGain(ctx, 0.08);
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 2 ? 780 : 420 + idx * 110, now + offset);
      osc.frequency.exponentialRampToValueAtTime(190, now + offset + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);
      osc.connect(g);
      osc.start(now + offset);
      osc.stop(now + offset + 0.075);
    });
  }

  public playFootstep(sprint = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = sprint ? 480 + Math.random() * 140 : 320 + Math.random() * 90;
    const g = this.makeGain(ctx, sprint ? 0.065 : 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter);
    filter.connect(g);
    src.start(now);
    src.stop(now + 0.08);
  }

  public playHitMarker(crit = false): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = this.makeGain(ctx, crit ? 0.14 : 0.09);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(crit ? 1480 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(crit ? 740 : 520, now + 0.075);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playLoot(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = this.makeGain(ctx, 0.09);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.18);
      osc.connect(g);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.19);
    });
  }

  public playWallDeploy(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = this.makeGain(ctx, 0.14);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playExplosion(): void {
    const ctx = this.getReadyCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(700, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + 0.65);
    const g = this.makeGain(ctx, 0.36);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    src.connect(filter);
    filter.connect(g);
    src.start(now);
    src.stop(now + 0.72);
  }

  public playHurt(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = this.makeGain(ctx, 0.12);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playVictoryFanfare(): void {
    const ctx = this.getReadyCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = this.makeGain(ctx, 0.12);
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(f, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (idx === notes.length - 1 ? 0.9 : 0.34));
      osc.connect(g);
      osc.start(t);
      osc.stop(t + 0.92);
    });
  }
}

export const audio = new AudioSynth();
