'use strict';

// Pure gear-coupled clock math, elapsed time breakdown, URL hash codec, and quiz generator.
// Usable in both browser (global TimeDialEngine) and Node.js tests (module.exports).
(function (root) {
  const MINUTES_PER_HOUR = 60;
  const MINUTES_PER_DAY = 1440;
  const MINUTES_PER_HALF_DAY = 720;
  const MODES = Object.freeze(['dial', 'read', 'set', 'elapsed']);
  const LEVELS = Object.freeze([1, 2, 3]);

  function normDay(totalMinutes) {
    const n = Math.round(Number(totalMinutes));
    if (!Number.isFinite(n)) return 0;
    return ((n % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  }

  function splitTime(totalMinutes) {
    const t = normDay(totalMinutes);
    const hour24 = Math.floor(t / MINUTES_PER_HOUR);
    const minute = t % MINUTES_PER_HOUR;
    const isPM = hour24 >= 12;
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return { total: t, hour24, hour12, minute, isPM };
  }

  function pad2(n) {
    return String(Math.max(0, Math.floor(n))).padStart(2, '0');
  }

  function formatClock(totalMinutes, use24h) {
    const { hour24, hour12, minute } = splitTime(totalMinutes);
    return `${pad2(use24h ? hour24 : hour12)}:${pad2(minute)}`;
  }

  // Exact mechanical gear ratio: minute hand rotates 6 deg/min, hour hand rotates 0.5 deg/min.
  function handAngles(totalMinutes) {
    const t = normDay(totalMinutes);
    const minuteAngle = (t % MINUTES_PER_HOUR) * 6;
    const hourAngle = (t % MINUTES_PER_HALF_DAY) * 0.5;
    return { minuteAngle, hourAngle };
  }

  function pointerToAngle(dx, dy) {
    let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    return deg;
  }

  // Shortest signed angular difference in (-180, 180]
  function signedAngleDelta(fromDeg, toDeg) {
    let diff = ((toDeg - fromDeg + 540) % 360) - 180;
    if (diff === -180) diff = 180;
    return diff;
  }

  // Continuous dragging of the minute hand advances or rewinds total minutes smoothly across 12 o'clock.
  function dragMinuteStep(currentTotal, prevAngleDeg, nextAngleDeg) {
    const dDeg = signedAngleDelta(prevAngleDeg, nextAngleDeg);
    return currentTotal + dDeg / 6;
  }

  // Continuous dragging of the hour hand adjusts the hour while keeping minute precision proportional (or snapped).
  function dragHourStep(currentTotal, prevAngleDeg, nextAngleDeg) {
    const dDeg = signedAngleDelta(prevAngleDeg, nextAngleDeg);
    return currentTotal + dDeg * 2;
  }

  // Elapsed minutes moving forward clockwise from start to end (0..1439).
  function elapsedInfo(startMin, endMin) {
    const start = normDay(startMin);
    const end = normDay(endMin);
    const crossesMidnight = end < start;
    const totalMinutes = end >= start ? end - start : MINUTES_PER_DAY - start + end;
    const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
    const minutes = totalMinutes % MINUTES_PER_HOUR;
    const fullTurns = Math.floor(totalMinutes / MINUTES_PER_HALF_DAY);
    const remainderMin = totalMinutes % MINUTES_PER_HALF_DAY;

    // Build 60-base bridge steps (friendly for Grade 3-4 elapsed time teaching).
    const steps = [];
    if (totalMinutes > 0) {
      let cursor = start;
      let left = totalMinutes;
      const startMod = cursor % MINUTES_PER_HOUR;
      if (startMod !== 0 && left > 0) {
        const toHour = Math.min(left, MINUTES_PER_HOUR - startMod);
        const next = normDay(cursor + toHour);
        steps.push({ from: cursor, to: next, deltaMin: toHour, kind: 'minute' });
        cursor = next;
        left -= toHour;
      }
      if (left >= MINUTES_PER_HOUR) {
        const wholeHours = Math.floor(left / MINUTES_PER_HOUR);
        const hDelta = wholeHours * MINUTES_PER_HOUR;
        const next = normDay(cursor + hDelta);
        steps.push({ from: cursor, to: next, deltaMin: hDelta, deltaHours: wholeHours, kind: 'hour' });
        cursor = next;
        left -= hDelta;
      }
      if (left > 0) {
        const next = normDay(cursor + left);
        steps.push({ from: cursor, to: next, deltaMin: left, kind: 'minute' });
      }
    }

    return {
      start,
      end,
      totalMinutes,
      hours,
      minutes,
      crossesMidnight,
      fullTurns,
      remainderMin,
      steps
    };
  }

  // Convert clockwise angle (0 = 12 o'clock) to SVG cartesian point.
  function polarPoint(cx, cy, r, angleDeg) {
    const rad = (angleDeg * Math.PI) / 180;
    return {
      x: Number((cx + Math.sin(rad) * r).toFixed(3)),
      y: Number((cy - Math.cos(rad) * r).toFixed(3))
    };
  }

  // SVG arc path for a clockwise sweep from startAngleDeg by sweepDeg (0..359.99).
  function describeSectorPath(cx, cy, innerR, outerR, startAngleDeg, sweepDeg) {
    const sweep = Math.max(0, Math.min(359.95, sweepDeg));
    if (sweep <= 0.1) return '';
    const endAngleDeg = startAngleDeg + sweep;
    const largeArc = sweep > 180 ? 1 : 0;
    const p1 = polarPoint(cx, cy, outerR, startAngleDeg);
    const p2 = polarPoint(cx, cy, outerR, endAngleDeg);
    const p3 = polarPoint(cx, cy, innerR, endAngleDeg);
    const p4 = polarPoint(cx, cy, innerR, startAngleDeg);
    return [
      `M ${p1.x} ${p1.y}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
      `L ${p3.x} ${p3.y}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
      'Z'
    ].join(' ');
  }

  // Full 360-degree ring path when elapsed time spans 60 minutes or more (or 12+ hours).
  function describeRingPath(cx, cy, innerR, outerR) {
    return [
      `M ${cx} ${cy - outerR}`,
      `A ${outerR} ${outerR} 0 1 1 ${cx} ${cy + outerR}`,
      `A ${outerR} ${outerR} 0 1 1 ${cx} ${cy - outerR}`,
      `M ${cx} ${cy - innerR}`,
      `A ${innerR} ${innerR} 0 1 0 ${cx} ${cy + innerR}`,
      `A ${innerR} ${innerR} 0 1 0 ${cx} ${cy - innerR}`,
      'Z'
    ].join(' ');
  }

  // Simple deterministic PRNG fallback support for reproducible quizzes/tests.
  function pickInt(min, max, rng) {
    const r = typeof rng === 'function' ? rng() : Math.random();
    return min + Math.floor(Math.max(0, Math.min(0.999999, r)) * (max - min + 1));
  }

  function stepForLevel(level) {
    if (level === 1) return 30; // Grade 1: o'clock & half-hour
    if (level === 2) return 5;  // Grade 2: 5-minute intervals
    return 1;                   // Grade 3+: exact minute
  }

  function generateQuestion(mode, level, use24h, rng, avoidTotal) {
    const lv = LEVELS.includes(Number(level)) ? Number(level) : 2;
    const step = stepForLevel(lv);

    if (mode === 'elapsed') {
      const startStep = lv === 1 ? 30 : lv === 2 ? 15 : 5;
      const startMin = pickInt(0, Math.floor(MINUTES_PER_DAY / startStep) - 1, rng) * startStep;
      const durCandidates = lv === 1
        ? [30, 60, 90, 120, 150, 180]
        : lv === 2
          ? [15, 20, 25, 30, 35, 40, 45, 50, 65, 75, 80, 95, 105, 110, 135, 150]
          : null;
      let dur;
      if (durCandidates) {
        dur = durCandidates[pickInt(0, durCandidates.length - 1, rng)];
      } else {
        const hrs = pickInt(0, 4, rng);
        const mins = pickInt(1, 59, rng);
        dur = Math.max(12, hrs * 60 + mins);
      }
      const endMin = normDay(startMin + dur);
      return { mode: 'elapsed', level: lv, start: startMin, end: endMin, target: dur };
    }

    let total = 0;
    for (let attempt = 0; attempt < 12; attempt++) {
      const h = use24h ? pickInt(0, 23, rng) : pickInt(6, 21, rng);
      const m = pickInt(0, Math.floor(59 / step), rng) * step;
      total = normDay(h * 60 + m);
      if (avoidTotal == null || normDay(avoidTotal) !== total) break;
    }
    return { mode: mode === 'set' ? 'set' : 'read', level: lv, target: total };
  }

  // Validate an answer in 'read' or 'set' mode.
  // In 12h mode, accept matching clock face position (modulo 720) so kids aren't penalized for AM/PM ambiguity.
  function checkTimeAnswer(actualTotal, targetTotal, use24h) {
    const a = normDay(actualTotal);
    const t = normDay(targetTotal);
    if (use24h) return a === t;
    return (a % MINUTES_PER_HALF_DAY) === (t % MINUTES_PER_HALF_DAY);
  }

  function checkElapsedAnswer(hours, minutes, targetDurationMin) {
    const h = Number(hours);
    const m = Number(minutes);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return false;
    return h * 60 + m === targetDurationMin;
  }

  // URL Hash serialization & safe strict allowlist parser.
  function parseHash(hashStr) {
    const clean = String(hashStr || '').replace(/^#/, '');
    if (!clean) return null;
    const params = new URLSearchParams(clean);
    const out = {};
    const mode = params.get('mode');
    if (mode && MODES.includes(mode)) out.mode = mode;

    const parseMin = key => {
      if (!params.has(key)) return undefined;
      const raw = params.get(key);
      if (!/^-?\d{1,5}$/.test(raw || '')) return undefined;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n >= MINUTES_PER_DAY) return undefined;
      return n;
    };

    const t = parseMin('t');
    const start = parseMin('start');
    const end = parseMin('end');
    if (t !== undefined) out.time = t;
    if (start !== undefined) out.start = start;
    if (end !== undefined) out.end = end;

    if (params.get('h24') === '1') out.use24h = true;
    else if (params.get('h24') === '0') out.use24h = false;

    if (params.get('ticks') === '1') out.showFiveTicks = true;
    else if (params.get('ticks') === '0') out.showFiveTicks = false;

    if (params.get('level') && ['1', '2', '3'].includes(params.get('level'))) {
      out.level = Number(params.get('level'));
    }

    if (params.get('q') === '1') out.isChallenge = true;

    return Object.keys(out).length ? out : null;
  }

  function buildHash(state) {
    const p = new URLSearchParams();
    p.set('mode', MODES.includes(state.mode) ? state.mode : 'dial');
    p.set('h24', state.use24h ? '1' : '0');
    p.set('ticks', state.showFiveTicks ? '1' : '0');
    p.set('level', String(LEVELS.includes(Number(state.level)) ? Number(state.level) : 2));
    if (state.mode === 'elapsed') {
      p.set('start', String(normDay(state.start)));
      p.set('end', String(normDay(state.end)));
      p.set('q', '1');
    } else if (state.mode === 'read' || state.mode === 'set') {
      p.set('t', String(normDay(state.target !== undefined ? state.target : state.time)));
      p.set('q', '1');
    } else {
      p.set('t', String(normDay(state.time)));
      p.set('start', String(normDay(state.start)));
      p.set('end', String(normDay(state.end)));
    }
    return '#' + p.toString();
  }

  const api = {
    MINUTES_PER_HOUR,
    MINUTES_PER_DAY,
    MINUTES_PER_HALF_DAY,
    MODES,
    LEVELS,
    normDay,
    splitTime,
    pad2,
    formatClock,
    handAngles,
    pointerToAngle,
    signedAngleDelta,
    dragMinuteStep,
    dragHourStep,
    elapsedInfo,
    polarPoint,
    describeSectorPath,
    describeRingPath,
    stepForLevel,
    generateQuestion,
    checkTimeAnswer,
    checkElapsedAnswer,
    parseHash,
    buildHash
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TimeDialEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
