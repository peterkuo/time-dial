import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const E = createRequire(import.meta.url)('../clock-engine.js');

test('exact mechanical gear coupling angles across 12-hour dial', () => {
  assert.deepEqual(E.handAngles(0), { minuteAngle: 0, hourAngle: 0 });
  assert.deepEqual(E.handAngles(9 * 60 + 30), { minuteAngle: 180, hourAngle: 285 });
  assert.deepEqual(E.handAngles(15 * 60 + 15), { minuteAngle: 90, hourAngle: 97.5 });
  // 1 minute advances minute hand by 6 deg and hour hand by 0.5 deg
  const a = E.handAngles(10 * 60 + 20);
  const b = E.handAngles(10 * 60 + 21);
  assert.equal(b.minuteAngle - a.minuteAngle, 6);
  assert.equal(b.hourAngle - a.hourAngle, 0.5);
});

test('continuous minute dragging wraps cleanly across 12 o clock', () => {
  // Dragging from 58 min (348 deg) forward to 02 min (12 deg) adds +4 minutes (+24 deg).
  const next = E.dragMinuteStep(9 * 60 + 58, 348, 12);
  assert.equal(Math.round(next), 10 * 60 + 2);
  // Dragging backwards from 02 min (12 deg) to 58 min (348 deg) subtracts 4 minutes.
  const prev = E.dragMinuteStep(10 * 60 + 2, 12, 348);
  assert.equal(Math.round(prev), 9 * 60 + 58);
});

test('60-base elapsed breakdown handles same-day and overnight spans', () => {
  const e1 = E.elapsedInfo(9 * 60 + 40, 11 * 60 + 15);
  assert.equal(e1.totalMinutes, 95);
  assert.equal(e1.hours, 1);
  assert.equal(e1.minutes, 35);
  assert.equal(e1.crossesMidnight, false);
  assert.deepEqual(
    e1.steps.map(s => s.deltaMin),
    [20, 60, 15]
  );

  const e2 = E.elapsedInfo(22 * 60 + 30, 1 * 60 + 15);
  assert.equal(e2.totalMinutes, 165);
  assert.equal(e2.hours, 2);
  assert.equal(e2.minutes, 45);
  assert.equal(e2.crossesMidnight, true);
  assert.deepEqual(
    e2.steps.map(s => s.deltaMin),
    [30, 120, 15]
  );

  const zero = E.elapsedInfo(600, 600);
  assert.equal(zero.totalMinutes, 0);
  assert.equal(zero.steps.length, 0);
});

test('quiz generation respects difficulty step sizes and answer checking', () => {
  let seed = 0.17;
  const rng = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let i = 0; i < 20; i++) {
    const q1 = E.generateQuestion('read', 1, false, rng);
    assert.equal(q1.target % 30, 0);
    const q2 = E.generateQuestion('set', 2, true, rng);
    assert.equal(q2.target % 5, 0);
    const q3 = E.generateQuestion('elapsed', 3, false, rng);
    assert.ok(q3.target >= 12);
  }
  // 12h mode accepts AM/PM equivalent clock positions
  assert.equal(E.checkTimeAnswer(2 * 60 + 15, 14 * 60 + 15, false), true);
  // 24h mode enforces exact hour
  assert.equal(E.checkTimeAnswer(2 * 60 + 15, 14 * 60 + 15, true), false);
  assert.equal(E.checkTimeAnswer(14 * 60 + 15, 14 * 60 + 15, true), true);
  assert.equal(E.checkElapsedAnswer(1, 35, 95), true);
  assert.equal(E.checkElapsedAnswer(1, 30, 95), false);
});

test('URL hash codec validates allowlisted fields safely', () => {
  const hash = E.buildHash({
    mode: 'elapsed',
    time: 540,
    start: 580,
    end: 675,
    use24h: true,
    showFiveTicks: false,
    level: 3
  });
  const parsed = E.parseHash(hash);
  assert.equal(parsed.mode, 'elapsed');
  assert.equal(parsed.start, 580);
  assert.equal(parsed.end, 675);
  assert.equal(parsed.use24h, true);
  assert.equal(parsed.showFiveTicks, false);
  assert.equal(parsed.level, 3);
  assert.equal(parsed.isChallenge, true);

  // Invalid / out-of-range values are safely dropped
  assert.equal(E.parseHash('#mode=hacked&t=99999&evil=<script>'), null);
  const partial = E.parseHash('#mode=read&t=905&bad=1');
  assert.deepEqual(partial, { mode: 'read', time: 905 });
});

test('SVG sector path handles valid sweeps without NaN', () => {
  assert.equal(E.describeSectorPath(180, 180, 60, 140, 0, 0), '');
  const arc = E.describeSectorPath(180, 180, 60, 140, 90, 180);
  assert.ok(arc.startsWith('M ') && arc.endsWith('Z') && !arc.includes('NaN'));
  const ring = E.describeRingPath(180, 180, 80, 140);
  assert.ok(ring.includes('A ') && !ring.includes('NaN'));
});
