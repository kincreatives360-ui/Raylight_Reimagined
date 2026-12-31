export type SnapDivision = 'Bar' | '1/1' | '1/2' | '1/4';

/**
 * Converts seconds at a given BPM (4/4 time) into Raylight's `bar:beat:tick` format (e.g. `1:1:00`).
 */
export function secondsToBarBeatTick(seconds: number, bpm = 128): string {
  const safeSec = Math.max(0, seconds);
  const safeBpm = Math.max(20, Math.min(300, bpm));
  const beatsTotal = (safeSec * safeBpm) / 60;
  const bar = Math.floor(beatsTotal / 4) + 1;
  const beat = Math.floor(beatsTotal % 4) + 1;
  const tick = Math.floor((beatsTotal - Math.floor(beatsTotal)) * 96);
  return `${bar}:${beat}:${String(tick).padStart(2, '0')}`;
}

/**
 * Snaps a time in seconds to the active DAW musical grid (`Bar`, `1/1`, `1/2`, `1/4`).
 */
export function snapTimeToGrid(seconds: number, bpm: number, division: SnapDivision): number {
  const beatSec = 60 / Math.max(20, bpm);
  const stepSec =
    division === 'Bar'
      ? beatSec * 4
      : division === '1/1'
        ? beatSec
        : division === '1/2'
          ? beatSec / 2
          : beatSec / 4;
  return Math.max(0, Math.round(seconds / stepSec) * stepSec);
}

export function dbToLinear(db: number): number {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

/**
 * Web Audio multi-track DSP engine powering Raylight's `Audio (⌥3)` DAW:
 * Master Gain (dB), BiquadFilter EQ, DynamicsCompressor, Analyser peak meter,
 * Metronome click synthesizer, and instant SFX audition synthesizer.
 */
export class DawAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private insertGain: GainNode | null = null;
  private eqNode: BiquadFilterNode | null = null;
  private compNode: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbWet: GainNode | null = null;
  private reverbDry: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private decodedBuffers = new Map<string, AudioBuffer>();
  private activeSources = new Set<AudioBufferSourceNode>();
  private meterBuf: Uint8Array<ArrayBuffer> | null = null;
  private bufferGeneration = 0;

  private createImpulseResponse(ctx: AudioContext, durationSec = 1.4): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.4);
      }
    }
    return buffer;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.eqNode = this.ctx.createBiquadFilter();
      this.eqNode.type = 'peaking';
      this.eqNode.frequency.value = 1200;
      this.eqNode.gain.value = 0;

      this.compNode = this.ctx.createDynamicsCompressor();
      this.compNode.threshold.value = -18;
      this.compNode.ratio.value = 4;

      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createImpulseResponse(this.ctx, 1.4);
      this.reverbWet = this.ctx.createGain();
      this.reverbWet.gain.value = 0;
      this.reverbDry = this.ctx.createGain();
      this.reverbDry.gain.value = 1;

      this.insertGain = this.ctx.createGain();
      this.insertGain.gain.value = 1;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;

      this.eqNode.connect(this.compNode);
      this.compNode.connect(this.reverbDry);
      this.compNode.connect(this.reverbNode);
      this.reverbNode.connect(this.reverbWet);
      this.reverbDry.connect(this.insertGain);
      this.reverbWet.connect(this.insertGain);
      this.insertGain.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMasterVolumeDb(db: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(dbToLinear(db), ctx.currentTime, 0.015);
  }

  setEqParams(frequencyHz: number, gainDb: number, enabled: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.eqNode) return;
    this.eqNode.frequency.setTargetAtTime(Math.max(40, Math.min(18000, frequencyHz)), ctx.currentTime, 0.02);
    this.eqNode.gain.setTargetAtTime(enabled ? gainDb : 0, ctx.currentTime, 0.02);
  }

  setCompressorParams(thresholdDb: number, ratio: number, enabled: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.compNode) return;
    this.compNode.threshold.setTargetAtTime(enabled ? thresholdDb : 0, ctx.currentTime, 0.02);
    this.compNode.ratio.setTargetAtTime(enabled ? Math.max(1, ratio) : 1, ctx.currentTime, 0.02);
  }

  setReverbMix(mixPct: number, enabled: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.reverbWet || !this.reverbDry) return;
    const wet = enabled ? Math.min(1, Math.max(0, mixPct / 100)) : 0;
    this.reverbWet.gain.setTargetAtTime(wet, ctx.currentTime, 0.02);
    this.reverbDry.gain.setTargetAtTime(1 - wet * 0.5, ctx.currentTime, 0.02);
  }

  setInsertGainDb(db: number, enabled: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.insertGain) return;
    this.insertGain.gain.setTargetAtTime(enabled ? dbToLinear(db) : 1, ctx.currentTime, 0.02);
  }

  playMetronomeTick(accent = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.eqNode) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = accent ? 1320 : 880;
    gain.gain.setValueAtTime(accent ? 0.22 : 0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
    osc.connect(gain);
    gain.connect(this.eqNode);
    osc.start();
    osc.stop(ctx.currentTime + 0.05);
  }

  async decodeAudioFile(key: string, file: File): Promise<AudioBuffer | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    const generation = this.bufferGeneration;
    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      if (generation === this.bufferGeneration) this.decodedBuffers.set(key, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  async decodeAudioUrl(url: string): Promise<AudioBuffer | null> {
    const cached = this.decodedBuffers.get(url);
    if (cached) return cached;
    const ctx = this.ensureContext();
    if (!ctx) return null;
    const generation = this.bufferGeneration;
    try {
      const res = await fetch(url);
      const arrayBuf = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      if (generation !== this.bufferGeneration) return null;
      this.decodedBuffers.set(url, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  clearBuffers(): void {
    this.bufferGeneration++;
    this.stopAllClips();
    this.decodedBuffers.clear();
  }

  /**
   * Plays a decoded AudioBuffer routed through the full DAW DSP chain
   * (EQ -> Compressor -> Convolution Reverb -> Insert Gain -> Master Gain -> Analyser).
   */
  playBuffer(key: string, gainLinear = 1, offsetSec = 0, durationSec?: number): boolean {
    if (gainLinear <= 0) return false;
    const buffer = this.decodedBuffers.get(key);
    const ctx = this.ensureContext();
    if (!buffer || !ctx || !this.eqNode) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const clipGain = ctx.createGain();
    clipGain.gain.value = Math.min(2, gainLinear);
    source.connect(clipGain);
    clipGain.connect(this.eqNode);
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      source.disconnect();
      clipGain.disconnect();
    };
    const safeOffset = Math.max(0, Math.min(offsetSec, Math.max(0, buffer.duration - 0.01)));
    if (durationSec !== undefined && durationSec > 0) {
      source.start(ctx.currentTime, safeOffset, durationSec);
    } else {
      source.start(ctx.currentTime, safeOffset);
    }
    return true;
  }

  stopAllClips(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
  }

  auditionSfx(seed: string, gainLinear = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.eqNode) return;
    const clampedGain = Math.min(2, Math.max(0.001, gainLinear));
    let hash = 0;
    for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    const baseFreq = 220 + (Math.abs(hash) % 660);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = Math.abs(hash) % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.6, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.18 * clampedGain, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(this.eqNode);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
  }

  getPeakLevel(): number {
    if (!this.analyser) return 0;
    if (!this.meterBuf || this.meterBuf.length !== this.analyser.frequencyBinCount) {
      this.meterBuf = new Uint8Array(this.analyser.frequencyBinCount);
    }
    this.analyser.getByteTimeDomainData(this.meterBuf);
    let peak = 0;
    for (let i = 0; i < this.meterBuf.length; i++) {
      const v = Math.abs((this.meterBuf[i] - 128) / 128);
      if (v > peak) peak = v;
    }
    return peak;
  }
}

export const dawAudioEngine = new DawAudioEngine();
