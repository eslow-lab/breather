const GESTURES = ['pointerdown', 'touchend', 'click', 'keydown'] as const;

export class AudioService {
  private ctx: AudioContext | null = null;
  private isMuted = false;

  constructor() {
    // Safari (and every browser on iPhone) only lets audio start inside a real
    // tap or key press. The session starts a moment *after* the tap, which is too
    // late, so we unlock on the first gesture anywhere in the page.
    if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      // Kept for the whole visit: iOS puts the audio back to sleep after a session,
      // a call or the screen lock, and only a new tap can wake it again.
      const unlock = () => {
        if (this.ctx?.state !== 'running') this.unlockFromGesture();
      };
      GESTURES.forEach((g) => document.addEventListener(g, unlock, true));
      // iOS pauses audio when the screen locks or another app takes the sound.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.resumeIfNeeded();
      });
    }
  }

  private createContext(): void {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) this.ctx = new AudioCtx();
  }

  private resumeIfNeeded(): void {
    // 'interrupted' is a Safari-only state (phone call, screen lock).
    if (this.ctx && (this.ctx.state as string) !== 'running' && (this.ctx.state as string) !== 'closed') {
      this.ctx.resume().catch(() => {});
    }
  }

  /** Must run synchronously inside a user gesture. */
  private unlockFromGesture(): void {
    this.createContext();
    if (!this.ctx) return;
    this.resumeIfNeeded();
    try {
      // Older iOS also needs a sound to be started within the gesture: one silent sample.
      const buffer = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  private initContext(): void {
    this.createContext();
    this.resumeIfNeeded();
  }

  /**
   * iOS 17+ (Safari and every iOS browser): web sounds follow the ring/silent switch.
   * From the first session on we ask for "playback", like a music app, and wake the
   * audio up again at every session start. Other browsers ignore this.
   */
  public setSessionActive(active: boolean): void {
    const nav = typeof navigator !== 'undefined' ? (navigator as unknown as { audioSession?: { type: string } }) : undefined;
    // Set once and left as is: switching it back at the end of a session made iOS
    // suspend the audio, so the next session was silent.
    if (!active || !nav?.audioSession || nav.audioSession.type === 'playback') { this.resumeIfNeeded(); return; }
    try { nav.audioSession.type = 'playback'; } catch { /* not allowed */ }
    this.resumeIfNeeded();
  }

  /** True once the browser has let the audio start. */
  public isReady(): boolean {
    return this.ctx?.state === 'running';
  }

  /** For the ?diagnostico overlay. */
  public lastCueAt = 0;
  public lastCueError = '';
  public diagnostics(): { context: string; muted: boolean; lastCueAgoMs: number | null; error: string } {
    return {
      context: this.ctx ? String(this.ctx.state) : 'sin crear',
      muted: this.isMuted,
      lastCueAgoMs: this.lastCueAt ? Math.round(performance.now() - this.lastCueAt) : null,
      error: this.lastCueError,
    };
  }

  public unlockAudio(): void {
    this.initContext();
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
  }

  public playPhaseCue(phaseType: 'inhale' | 'hold' | 'exhale' | 'pause'): void {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) { this.lastCueError = 'el navegador no tiene audio web'; return; }
    this.lastCueAt = performance.now();

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);

      // These tunings are an experiential sound-design choice.
      // Breather does not present them as therapeutic frequencies.
      if (phaseType === 'inhale') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(432, now);
        osc.frequency.exponentialRampToValueAtTime(528, now + 0.8);
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.2);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        osc.start(now);
        osc.stop(now + 1.3);
      } else if (phaseType === 'exhale') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(528, now);
        osc.frequency.exponentialRampToValueAtTime(396, now + 0.9);
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.2);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
        osc.start(now);
        osc.stop(now + 1.5);
      } else if (phaseType === 'hold') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(432, now);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
        osc.start(now);
        osc.stop(now + 1.9);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(360, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
        osc.start(now);
        osc.stop(now + 1.6);
      }
    } catch (err) {
      this.lastCueError = err instanceof Error ? err.message : String(err);
      console.warn('Audio playback inhibited by browser policy:', err);
    }
  }

  public playCompletionChime(): void {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const now = this.ctx.currentTime;
      // Experiential completion chord. The tuning is not presented as a therapeutic claim.
      const freqs = [528, 660, 792];
      freqs.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.25);
        gain.gain.setValueAtTime(0.001, now + idx * 0.25);
        gain.gain.linearRampToValueAtTime(0.12, now + idx * 0.25 + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.25 + 2.5);
        osc.start(now + idx * 0.25);
        osc.stop(now + idx * 0.25 + 2.6);
      });
    } catch (err) {
      console.warn('Completion audio error:', err);
    }
  }
}

export const audioService = new AudioService();
