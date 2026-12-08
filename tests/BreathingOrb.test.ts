import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES } from '../src/data/exercises';
import { ORB_MAX, ORB_MIN, easeBreath, orbScaleAt, phaseTargets } from '../src/components/session/BreathingOrb';

const EPS = 1e-9;

test('easing starts and ends at rest (no sudden start or stop)', () => {
  assert.equal(easeBreath(0), 0);
  assert.ok(Math.abs(easeBreath(1) - 1) < EPS);
  assert.ok(Math.abs(easeBreath(0.5) - 0.5) < EPS);
  // Slope near the ends is much gentler than in the middle.
  const startSlope = easeBreath(0.05) / 0.05;
  const midSlope = (easeBreath(0.55) - easeBreath(0.45)) / 0.1;
  assert.ok(startSlope < midSlope / 3);
});

test('orb never jumps between phases, across every protocol and cycle boundary', () => {
  for (const exercise of EXERCISES) {
    for (const protocol of exercise.protocols) {
      const phases = protocol.phases;
      for (let i = 0; i < phases.length; i++) {
        const endOfThis = orbScaleAt(phases, i, 1);
        const startOfNext = orbScaleAt(phases, (i + 1) % phases.length, 0);
        assert.ok(
          Math.abs(endOfThis - startOfNext) < EPS,
          `${exercise.id}/${protocol.id}: jump from phase ${i} (${endOfThis}) to ${(i + 1) % phases.length} (${startOfNext})`,
        );
      }
    }
  }
});

test('orb stays inside its size range', () => {
  for (const exercise of EXERCISES) {
    for (const protocol of exercise.protocols) {
      for (let i = 0; i < protocol.phases.length; i++) {
        for (const p of [0, 0.25, 0.5, 0.75, 1]) {
          const s = orbScaleAt(protocol.phases, i, p);
          assert.ok(s >= ORB_MIN - EPS && s <= ORB_MAX + EPS, `${exercise.id}: ${s}`);
        }
      }
    }
  }
});

test('hold and pause keep the orb still', () => {
  for (const exercise of EXERCISES) {
    for (const protocol of exercise.protocols) {
      protocol.phases.forEach((phase, i) => {
        if (phase.id !== 'hold' && phase.id !== 'pause') return;
        assert.ok(Math.abs(orbScaleAt(protocol.phases, i, 0) - orbScaleAt(protocol.phases, i, 1)) < EPS);
      });
    }
  }
});

test('cyclic sighing: second sip keeps growing from where the first inhale left it', () => {
  const sigh = EXERCISES.find((e) => e.id === 'cyclic-sighing');
  assert.ok(sigh, 'cyclic-sighing exists');
  const phases = sigh!.protocols[0].phases;
  const targets = phaseTargets(phases);
  assert.ok(targets[0] < targets[1], 'first inhale ends below full');
  assert.ok(Math.abs(orbScaleAt(phases, 1, 0) - targets[0]) < EPS, 'sip starts where the main inhale ended');
  assert.ok(Math.abs(targets[1] - ORB_MAX) < EPS, 'sip ends full');
});
