import React, { useEffect, useState } from 'react';
import { EnginePhaseState } from '../../types/engine';
import { PhaseDefinition, PhaseType } from '../../types/exercise';

interface BreathingOrbProps {
  phaseState: EnginePhaseState | null;
  /** All phases of the running protocol, so the orb knows where the previous phase left it. */
  phases?: PhaseDefinition[];
  reducedMotion?: boolean;
}

/** Orb size (as a fraction of its full size) at the emptiest and fullest moments. */
export const ORB_MIN = 0.6;
export const ORB_MAX = 1.0;
/** visualScale values in the exercise data run from 0.4 (empty) to 1.0 (full). */
const DATA_MIN = 0.4;
const DATA_MAX = 1.0;
/** Size used when the person asks for reduced motion: nothing grows or shrinks. */
const REDUCED_SCALE = 0.85;
/**
 * When the phone asks for reduced motion (iOS «Reducir movimiento», Android «Quitar
 * animaciones») the orb still breathes — it is the guide, not decoration — but over a
 * smaller range. Only the app's own switch keeps it completely still.
 */
const GENTLE_MIN = 0.78;
const GENTLE_MAX = 0.94;

function getSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Maps a phase's visualScale (0.4–1.0) onto the orb's own range. */
function toOrbScale(visualScale: number): number {
  const t = Math.min(1, Math.max(0, (visualScale - DATA_MIN) / (DATA_MAX - DATA_MIN)));
  return ORB_MIN + (ORB_MAX - ORB_MIN) * t;
}

/** Breathing is not linear: it starts gently, flows, and settles. Sine ease-in-out. */
export function easeBreath(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

/**
 * Size the orb should reach by the end of each phase.
 * Inhale/exhale use the data's visualScale (or a sensible default).
 * Hold/pause never change size: they keep whatever the previous phase reached,
 * so a hold can never make the orb jump.
 */
export function phaseTargets(phases: PhaseDefinition[]): number[] {
  const targets: number[] = new Array(phases.length);
  const defaultFor = (id: PhaseType) => (id === 'inhale' ? ORB_MAX : ORB_MIN);

  // Where the cycle ends is where the next cycle begins: find the last
  // inhale/exhale so holds at the start of a cycle know their size.
  let carried = ORB_MIN;
  for (let i = phases.length - 1; i >= 0; i--) {
    const p = phases[i];
    if (p.id === 'inhale' || p.id === 'exhale') {
      carried = p.visualScale !== undefined ? toOrbScale(p.visualScale) : defaultFor(p.id);
      break;
    }
  }

  for (let i = 0; i < phases.length; i++) {
    const p = phases[i];
    if (p.id === 'inhale' || p.id === 'exhale') {
      carried = p.visualScale !== undefined ? toOrbScale(p.visualScale) : defaultFor(p.id);
    }
    targets[i] = carried;
  }
  return targets;
}

/** Orb scale at a given moment: from where the previous phase ended to this phase's target. */
export function orbScaleAt(phases: PhaseDefinition[], phaseIndex: number, progress: number): number {
  if (phases.length === 0) return ORB_MIN;
  const targets = phaseTargets(phases);
  const i = Math.min(Math.max(0, phaseIndex), phases.length - 1);
  const from = targets[(i - 1 + phases.length) % phases.length];
  const to = targets[i];
  return from + (to - from) * easeBreath(progress);
}

const PHASE_COLOR: Record<PhaseType, string> = {
  inhale: 'var(--phase-inhale-rgb)',
  hold: 'var(--phase-hold-rgb)',
  exhale: 'var(--phase-exhale-rgb)',
  pause: 'var(--phase-pause-rgb)',
};

export const BreathingOrb: React.FC<BreathingOrbProps> = ({ phaseState, phases, reducedMotion = false }) => {
  const [systemReducedMotion, setSystemReducedMotion] = useState(getSystemReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setSystemReducedMotion(mediaQuery.matches);
    handleChange();
    mediaQuery.addEventListener?.('change', handleChange);
    return () => mediaQuery.removeEventListener?.('change', handleChange);
  }, []);

  const effectiveReducedMotion = reducedMotion; // app switch only: orb still

  if (!phaseState) {
    return (
      <div className="orb-stage mt-6 mb-20">
        <div className="orb-body" style={{ transform: `scale(${REDUCED_SCALE})`, ['--orb-rgb' as string]: 'var(--phase-pause-rgb)' }} />
        <div className="orb-label">
          <span className="text-sm text-[var(--text-muted)]">Preparando…</span>
        </div>
      </div>
    );
  }

  const { definition, remainingInPhase, progressInPhase, phaseIndex } = phaseState;
  const sequence = phases && phases.length > 0 ? phases : [definition];
  const index = phases && phases.length > 0 ? phaseIndex : 0;

  const natural = orbScaleAt(sequence, index, progressInPhase);
  // How full the lungs are, 0 (empty) to 1 (full). Drives the colour fill, which
  // also runs with reduced motion: a colour fading in and out is not movement.
  const level = (natural - ORB_MIN) / (ORB_MAX - ORB_MIN);
  const scale = effectiveReducedMotion
    ? REDUCED_SCALE
    : systemReducedMotion
      ? GENTLE_MIN + (GENTLE_MAX - GENTLE_MIN) * Math.min(1, Math.max(0, level))
      : natural;
  const color = PHASE_COLOR[definition.id] ?? PHASE_COLOR.pause;
  const secondsDisplay = Math.max(0, Math.ceil(remainingInPhase));

  return (
    <div
      className={`orb-stage mt-6 mb-20 ${effectiveReducedMotion ? 'orb-reduced' : ''}`}
      style={{ ['--orb-rgb' as string]: color }}
      data-phase={definition.id}
      data-testid="breathing-orb"
    >
      {/* Halo and body only change size; colour fades slowly between phases. */}
      <div className="orb-halo" style={{ transform: `scale(${scale * 1.12})` }} aria-hidden="true" />
      <div className="orb-body" style={{ transform: `scale(${scale})` }} aria-hidden="true">
        {/* Fills with colour on the inhale, fades back towards white on the exhale. */}
        <div className="orb-fill" data-testid="orb-fill" style={{ opacity: Math.min(1, Math.max(0, level)).toFixed(3) }} />
      </div>

      {/* Reading text never moves: it sits still on top of the orb. */}
      <div className="orb-label">
        <span className="font-mono text-xs uppercase tracking-[0.08em] font-bold text-[rgb(var(--orb-rgb))]">{definition.label}</span>
        <span className="font-mono text-5xl sm:text-6xl font-light tracking-tight text-[var(--text-primary)] my-2 tabular-nums" aria-hidden="true">
          {secondsDisplay < 10 ? `0${secondsDisplay}` : secondsDisplay}
        </span>
      </div>

      {/* Instruction lives under the orb so it never overflows a small circle. */}
      <p className="orb-instruction text-sm text-[var(--text-secondary)] leading-snug" aria-live="polite">{definition.instruction}</p>
    </div>
  );
};
