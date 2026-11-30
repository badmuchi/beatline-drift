export class SynthAudioEngine {
  private bpm: number;
  private stageLevel = 0;
  private isOverdrive = false;
  private ctx: AudioContext | null = null;
  private isPlaying = false;
  private nextNoteTime = 0;
  private beatCount = 0;
  private timerId: number | null = null;

  constructor(bpm = 112) {
    this.bpm = bpm;
  }

  private get beatInterval(): number {
    return 60 / this.bpm;
  }

  public setStage(bpm: number, stageLevel: number): void {
    this.bpm = bpm;
    this.stageLevel = stageLevel;
  }

  public setOverdrive(active: boolean): void {
    this.isOverdrive = active;
  }

  public start(bpm: number, onBeat: () => void): void {
    this.bpm = bpm;
    this.stageLevel = 0;
    this.isOverdrive = false;
    this.ensureContext();
    if (!this.ctx) return;

    this.isPlaying = true;
    this.beatCount = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.schedule(onBeat);
  }

  public pause(): void {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  public resume(onBeat: () => void): void {
    if (!this.ctx) return;
    this.isPlaying = true;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.schedule(onBeat);
  }

  public stop(): void {
    this.pause();
  }

  public playShiftFx(isPerfect: boolean): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = isPerfect ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(isPerfect ? 540 : 150, now);
    osc.frequency.exponentialRampToValueAtTime(isPerfect ? 920 : 85, now + 0.1);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playPickupFx(kind: 'ORB' | 'SHIELD' | 'BOOST'): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes =
      kind === 'SHIELD'
        ? [440, 554.37, 659.25, 880]
        : kind === 'BOOST'
        ? [329.63, 493.88, 659.25, 987.77]
        : [659.25, 880, 1174.66];

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.03);
      gain.gain.setValueAtTime(0.12, now + idx * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.03 + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.03);
      osc.stop(now + idx * 0.03 + 0.15);
    });
  }

  private ensureContext(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private schedule(onBeat: () => void): void {
    if (!this.isPlaying || !this.ctx) return;

    while (this.nextNoteTime < this.ctx.currentTime + 0.1) {
      this.triggerBeat(this.nextNoteTime, this.beatCount);
      onBeat();
      this.nextNoteTime += this.beatInterval;
      this.beatCount++;
    }

    this.timerId = window.setTimeout(() => this.schedule(onBeat), 25);
  }

  private triggerBeat(time: number, beatIdx: number): void {
    if (!this.ctx) return;

    // 1. Kick
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(beatIdx % 4 === 0 ? 145 : 115, time);
    osc.frequency.exponentialRampToValueAtTime(40, time + 0.12);

    gain.gain.setValueAtTime(0.36, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + 0.16);

    // 2. Off-beat Hi-Hat (Stage 2+)
    if (this.stageLevel >= 1) {
      const hatTime = time + this.beatInterval * 0.5;
      const hat = this.ctx.createOscillator();
      const hatGain = this.ctx.createGain();
      hat.type = 'square';
      hat.frequency.setValueAtTime(this.stageLevel >= 2 ? 4200 : 3200, hatTime);
      hatGain.gain.setValueAtTime(0.035, hatTime);
      hatGain.gain.exponentialRampToValueAtTime(0.0001, hatTime + 0.04);
      hat.connect(hatGain);
      hatGain.connect(this.ctx.destination);
      hat.start(hatTime);
      hat.stop(hatTime + 0.045);
    }

    // 3. Бас-линия (Stage 2+)
    if (this.stageLevel >= 1) {
      const bassNotes = [110, 110, 130.81, 98];
      const bassFreq = bassNotes[beatIdx % 4];
      const bass = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(bassFreq, time);
      bassGain.gain.setValueAtTime(0.07, time);
      bassGain.gain.exponentialRampToValueAtTime(0.001, time + this.beatInterval * 0.85);
      bass.connect(bassGain);
      bassGain.connect(this.ctx.destination);
      bass.start(time);
      bass.stop(time + this.beatInterval * 0.9);
    }

    // 4. Ведущий арпеджиатор (Overdrive x4+)
    if (this.isOverdrive) {
      const arpScale = [440, 523.25, 659.25, 783.99, 659.25, 523.25];
      const note = arpScale[beatIdx % arpScale.length];
      const arp = this.ctx.createOscillator();
      const arpGain = this.ctx.createGain();
      arp.type = 'sine';
      arp.frequency.setValueAtTime(note, time);
      arpGain.gain.setValueAtTime(0.08, time);
      arpGain.gain.exponentialRampToValueAtTime(0.001, time + this.beatInterval * 0.6);
      arp.connect(arpGain);
      arpGain.connect(this.ctx.destination);
      arp.start(time);
      arp.stop(time + this.beatInterval * 0.65);
    }

    // 5. Пэд-аккорд в начале такта
    if (beatIdx % 4 === 0) {
      const chord = this.stageLevel === 2 ? [220, 261.63, 329.63, 392] : [220, 261.63, 329.63];
      for (const freq of chord) {
        const pad = this.ctx.createOscillator();
        const padGain = this.ctx.createGain();
        pad.type = 'triangle';
        pad.frequency.setValueAtTime(freq, time);
        padGain.gain.setValueAtTime(0.04, time);
        padGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.55);
        pad.connect(padGain);
        padGain.connect(this.ctx.destination);
        pad.start(time);
        pad.stop(time + 0.56);
      }
    }
  }
}
