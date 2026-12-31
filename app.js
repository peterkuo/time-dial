'use strict';

(() => {
  const E = window.TimeDialEngine;
  const el = id => document.getElementById(id);
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STORAGE_KEY_LANG = 'time-dial.language';
  const STORAGE_KEY_PREFS = 'time-dial.prefs';
  const SCHEMA_VERSION = 1;
  const CX = 180;
  const CY = 180;
  const TL_LEFT = 22;
  const TL_RIGHT = 338;
  const TL_WIDTH = TL_RIGHT - TL_LEFT;

  const versionLabel = (typeof RELEASE === 'string' ? RELEASE : 'v002') + ' · Beta';
  el('version').textContent = versionLabel;

  // Global error escape hatch
  function showErrorBanner() {
    const banner = el('errorBanner');
    if (banner) banner.hidden = false;
  }
  window.addEventListener('error', showErrorBanner);
  window.addEventListener('unhandledrejection', showErrorBanner);
  el('errorReload').onclick = () => history.go(0);
  el('errorReset').onclick = () => {
    try { localStorage.removeItem(STORAGE_KEY_PREFS); } catch {}
    try { localStorage.removeItem(STORAGE_KEY_LANG); } catch {}
    history.go(0);
  };

  // Safe persistence with schemaVersion
  function readPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PREFS);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      if (parsed.schemaVersion !== SCHEMA_VERSION) return null;
      return {
        use24h: Boolean(parsed.use24h),
        showFiveTicks: parsed.showFiveTicks !== false,
        soundOn: parsed.soundOn !== false,
        showDialElapsed: Boolean(parsed.showDialElapsed),
        level: E.LEVELS.includes(Number(parsed.level)) ? Number(parsed.level) : 2
      };
    } catch {
      return null;
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        use24h: state.use24h,
        showFiveTicks: state.showFiveTicks,
        soundOn: state.soundOn,
        showDialElapsed: state.showDialElapsed,
        level: state.level
      }));
    } catch {}
  }

  // Language initialization
  const languageSelect = el('language');
  let langChoice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { langChoice ||= matchLanguage(localStorage.getItem(STORAGE_KEY_LANG)); } catch {}
  languageSelect.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    languageSelect.add(new Option(text.name, code));
  }

  function currentLang() {
    return langChoice || detectLanguage(navigator.languages, navigator.language);
  }
  function T() {
    return messages[currentLang()] || messages.en;
  }

  // Application state
  const saved = readPrefs();
  const state = {
    mode: 'dial',
    time: 9 * 60,        // 09:00
    start: 9 * 60,       // 09:00
    end: 10 * 60 + 30,   // 10:30
    use24h: saved ? saved.use24h : false,
    showFiveTicks: saved ? saved.showFiveTicks : true,
    soundOn: saved ? saved.soundOn : true,
    showDialElapsed: saved ? saved.showDialElapsed : false,
    level: saved ? saved.level : 2,
    streak: 0,
    quiz: null,          // { mode, target, start, end }
    quizChecked: false,
    quizCorrect: false,
    quizTriedWrong: false,
    showHintHands: false,
    isChallenge: false,
    dragging: null,      // 'minute' | 'hour' | 'start' | 'end'
    dragPrevAngle: 0,
    dragFloatTime: 0,
    lastTickInt: 9 * 60,
    animId: null,
    toastTimer: null
  };

  // Expose busy state so site.js defers forced reloads while answering or animating.
  window.__timeDialBusy = () => Boolean(state.animId || state.dragging || (state.mode !== 'dial' && !state.quizChecked));

  // Lightweight WebAudio wooden tick / chime (never silent keep-alive; suspends on hidden)
  let audioCtx = null;
  function ensureAudio() {
    if (!state.soundOn) return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTick(kind) {
    if (!state.soundOn) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      if (kind === 'hour') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(740, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
        gain.gain.setValueAtTime(0.085, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (kind === 'five') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(980, now);
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.05);
      } else if (kind === 'correct') {
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(freq, now + i * 0.075);
          g.gain.setValueAtTime(0.08, now + i * 0.075);
          g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.075 + 0.22);
          o.connect(g).connect(ctx.destination);
          o.start(now + i * 0.075);
          o.stop(now + i * 0.075 + 0.23);
        });
      } else if (kind === 'wrong') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.linearRampToValueAtTime(210, now + 0.12);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1250, now);
        gain.gain.setValueAtTime(0.028, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.028);
      }
    } catch {}
  }

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  // Safe rich text renderer supporting **bold** without innerHTML.
  function setRichText(node, raw) {
    node.replaceChildren();
    const parts = String(raw || '').split(/(\*\*[^*]+\*\*)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const b = document.createElement('strong');
        b.textContent = part.slice(2, -2);
        node.append(b);
      } else if (part) {
        node.append(document.createTextNode(part));
      }
    }
  }

  function formatTemplate(str, vars) {
    return String(str || '').replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : ''));
  }

  function showToast(msg) {
    const toast = el('toast');
    toast.textContent = msg;
    toast.hidden = false;
    if (typeof toast.showPopover === 'function') {
      try { toast.showPopover(); } catch {}
    }
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      if (typeof toast.hidePopover === 'function') {
        try { toast.hidePopover(); } catch {}
      }
      toast.hidden = true;
    }, 1800);
  }

  // Build static clock face layers once
  function buildClockStatic() {
    const ticksLayer = el('ticksLayer');
    const fiveLayer = el('fiveMinLayer');
    const h24Layer = el('hours24Layer');
    const hoursLayer = el('hoursLayer');
    ticksLayer.replaceChildren();
    fiveLayer.replaceChildren();
    h24Layer.replaceChildren();
    hoursLayer.replaceChildren();

    for (let i = 0; i < 60; i++) {
      const ang = i * 6;
      const major = i % 5 === 0;
      const p1 = E.polarPoint(CX, CY, major ? 126 : 131, ang);
      const p2 = E.polarPoint(CX, CY, 137, ang);
      ticksLayer.append(svgEl('line', {
        x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
        class: major ? 'tick-major' : 'tick-minor'
      }));
    }

    for (let h = 1; h <= 12; h++) {
      const ang = h * 30;
      const pHour = E.polarPoint(CX, CY, 100, ang);
      const tHour = svgEl('text', { x: pHour.x, y: pHour.y, class: 'num-hour' });
      tHour.textContent = String(h);
      hoursLayer.append(tHour);

      const p5 = E.polarPoint(CX, CY, 149, ang);
      const t5 = svgEl('text', { x: p5.x, y: p5.y, class: 'num-5m' });
      t5.textContent = E.pad2(h === 12 ? 0 : h * 5);
      fiveLayer.append(t5);

      const p24 = E.polarPoint(CX, CY, 74, ang);
      const t24 = svgEl('text', { x: p24.x, y: p24.y, class: 'num-24h' });
      t24.textContent = h === 12 ? '00' : String(h + 12);
      h24Layer.append(t24);
    }

    // Build static timeline grid (0..24h)
    const tlGrid = el('timelineGrid');
    tlGrid.replaceChildren();
    tlGrid.append(svgEl('rect', {
      x: TL_LEFT, y: 31, width: TL_WIDTH, height: 14, rx: 7, class: 'tl-track'
    }));
    for (let h = 0; h <= 24; h++) {
      const x = TL_LEFT + (h / 24) * TL_WIDTH;
      const major = h % 3 === 0;
      tlGrid.append(svgEl('line', {
        x1: x.toFixed(2), y1: 68, x2: x.toFixed(2), y2: major ? 74 : 71,
        class: major ? 'tl-tick-major' : 'tl-tick'
      }));
      if (major) {
        const lbl = svgEl('text', { x: x.toFixed(2), y: 84, class: 'tl-label' });
        lbl.textContent = String(h);
        tlGrid.append(lbl);
      }
    }
  }

  function renderHands() {
    const { minuteAngle, hourAngle } = E.handAngles(state.time);
    el('hourHandGroup').setAttribute('transform', `rotate(${hourAngle.toFixed(2)} ${CX} ${CY})`);
    el('minuteHandGroup').setAttribute('transform', `rotate(${minuteAngle.toFixed(2)} ${CX} ${CY})`);
  }

  function renderHintHands() {
    const layer = el('hintHandsLayer');
    if (state.mode !== 'set' || !state.showHintHands || !state.quiz) {
      layer.hidden = true;
      return;
    }
    layer.hidden = false;
    layer.replaceChildren();
    const { minuteAngle, hourAngle } = E.handAngles(state.quiz.target);
    const hg = svgEl('g', { transform: `rotate(${hourAngle.toFixed(2)} ${CX} ${CY})` });
    hg.append(svgEl('line', { x1: CX, y1: 192, x2: CX, y2: 112, class: 'hint-hand-hour' }));
    const mg = svgEl('g', { transform: `rotate(${minuteAngle.toFixed(2)} ${CX} ${CY})` });
    mg.append(svgEl('line', { x1: CX, y1: 196, x2: CX, y2: 64, class: 'hint-hand-minute' }));
    layer.append(hg, mg);
  }

  function renderElapsedArc() {
    const layer = el('elapsedLayer');
    layer.replaceChildren();
    if (state.mode !== 'elapsed' && !(state.mode === 'dial' && state.showDialElapsed)) return;

    const info = E.elapsedInfo(state.start, state.end);
    const sHand = E.handAngles(info.start);
    const eHand = E.handAngles(info.end);

    if (info.totalMinutes > 0 && info.totalMinutes < 60) {
      // Single clear minute-ring sector showing exact minutes swept.
      const sweep = info.totalMinutes * 6;
      const d = E.describeSectorPath(CX, CY, 60, 122, sHand.minuteAngle, sweep);
      if (d) layer.append(svgEl('path', { d, class: 'elapsed-sector' }));
      const edge = E.describeSectorPath(CX, CY, 119, 122, sHand.minuteAngle, sweep);
      if (edge) layer.append(svgEl('path', { d: edge, class: 'elapsed-edge' }));
    } else if (info.totalMinutes >= 60 && info.totalMinutes < 720) {
      // True hour-hand elapsed wedge inside the tick ring so numbers remain crystal clear.
      const sweepHour = info.totalMinutes * 0.5;
      const wedge = E.describeSectorPath(CX, CY, 26, 122, sHand.hourAngle, sweepHour);
      if (wedge) layer.append(svgEl('path', { d: wedge, class: 'elapsed-sector' }));
      const arcRim = E.describeSectorPath(CX, CY, 118.5, 122, sHand.hourAngle, sweepHour);
      if (arcRim) layer.append(svgEl('path', { d: arcRim, class: 'elapsed-edge' }));
    } else if (info.totalMinutes >= 720) {
      // Half-day+ full wash + inner extra turn wedge.
      const fullWash = E.describeRingPath(CX, CY, 68, 122);
      layer.append(svgEl('path', { d: fullWash, class: 'elapsed-sector-base', 'fill-rule': 'evenodd' }));
      const remSweep = info.remainderMin * 0.5;
      if (remSweep > 0.2) {
        const inner = E.describeSectorPath(CX, CY, 26, 86, sHand.hourAngle, remSweep);
        if (inner) layer.append(svgEl('path', { d: inner, class: 'elapsed-sector' }));
      }
      layer.append(svgEl('circle', {
        cx: CX, cy: CY, r: 120.5, fill: 'none', stroke: '#c45e24', 'stroke-width': 2.5, 'stroke-dasharray': '6 5'
      }));
    }

    // Start & end rim markers along clean inner-tick track
    const pStart = E.polarPoint(CX, CY, 120.5, info.totalMinutes > 0 && info.totalMinutes < 60 ? sHand.minuteAngle : sHand.hourAngle);
    const pEnd = E.polarPoint(CX, CY, 120.5, info.totalMinutes > 0 && info.totalMinutes < 60 ? eHand.minuteAngle : eHand.hourAngle);
    layer.append(svgEl('circle', { cx: pStart.x, cy: pStart.y, r: 5.5, class: 'elapsed-marker-start' }));
    if (info.totalMinutes > 0) {
      layer.append(svgEl('circle', { cx: pEnd.x, cy: pEnd.y, r: 5.5, class: 'elapsed-marker-end' }));
    }
  }

  function formatDuration(totalMin, t) {
    if (totalMin === 0) return t.elapsedZero;
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return formatTemplate(t.elapsedSummary, { h, m });
  }

  function renderTimeline() {
    const t = T();
    const info = E.elapsedInfo(state.start, state.end);
    const sx = TL_LEFT + (info.start / E.MINUTES_PER_DAY) * TL_WIDTH;
    const ex = TL_LEFT + (info.end / E.MINUTES_PER_DAY) * TL_WIDTH;
    const tlRange = el('timelineRange');
    tlRange.replaceChildren();

    if (info.totalMinutes > 0) {
      if (!info.crossesMidnight) {
        tlRange.append(svgEl('rect', {
          x: sx.toFixed(2), y: 31, width: Math.max(2, ex - sx).toFixed(2), height: 14, rx: 4, class: 'tl-range'
        }));
      } else {
        tlRange.append(svgEl('rect', {
          x: sx.toFixed(2), y: 31, width: Math.max(2, TL_RIGHT - sx).toFixed(2), height: 14, rx: 4, class: 'tl-range'
        }));
        tlRange.append(svgEl('rect', {
          x: TL_LEFT.toFixed(2), y: 31, width: Math.max(2, ex - TL_LEFT).toFixed(2), height: 14, rx: 4, class: 'tl-range'
        }));
      }
    }

    el('startHandle').setAttribute('transform', `translate(${sx.toFixed(2)}, 0)`);
    el('endHandle').setAttribute('transform', `translate(${ex.toFixed(2)}, 0)`);
    el('startHandle').setAttribute('aria-valuenow', String(info.start));
    el('endHandle').setAttribute('aria-valuenow', String(info.end));
    el('startHandle').setAttribute('aria-valuetext', E.formatClock(info.start, true));
    el('endHandle').setAttribute('aria-valuetext', E.formatClock(info.end, true));

    el('startTimeText').textContent = E.formatClock(info.start, state.use24h);
    el('endTimeText').textContent = E.formatClock(info.end, state.use24h);
    el('crossDayBadge').hidden = !info.crossesMidnight;
    el('elapsedMainText').textContent = formatDuration(info.totalMinutes, t);
    el('elapsedTotalText').textContent = `${t.totalMinsPrefix} ${info.totalMinutes} ${t.minUnit}`;

    const bridge = el('bridgeSteps');
    bridge.replaceChildren();
    for (const step of info.steps) {
      const pill = document.createElement('span');
      pill.className = 'bridge-pill';
      const label = `${E.formatClock(step.from, state.use24h)} → ${E.formatClock(step.to, state.use24h)}`;
      pill.append(document.createTextNode(label));
      const delta = document.createElement('strong');
      delta.textContent = step.kind === 'hour'
        ? `+${step.deltaHours}${t.hrUnit}`
        : `+${step.deltaMin}${t.minUnit}`;
      pill.append(delta);
      bridge.append(pill);
    }
    if (!info.steps.length) {
      const pill = document.createElement('span');
      pill.className = 'bridge-pill';
      pill.textContent = t.elapsedZero;
      bridge.append(pill);
    }
  }

  function renderReadout() {
    const t = T();
    const parts = E.splitTime(state.time);
    el('digitalTime').textContent = E.formatClock(state.time, state.use24h);
    el('periodLabel').textContent = state.use24h ? '24h' : (parts.isPM ? t.pm : t.am);
    const isSet24 = state.mode === 'set' && state.use24h;
    el('ampmToggle').textContent = isSet24
      ? (parts.isPM ? `${t.pm} (12–23)` : `${t.am} (00–11)`)
      : (parts.isPM ? t.pm : t.am);
    el('ampmToggle').setAttribute('aria-pressed', String(isSet24));
    el('ampmToggle').hidden = state.mode === 'read' || (state.use24h && state.mode !== 'set') || (state.mode === 'set' && !state.use24h);
  }

  function syncReadHourBounds() {
    const inp = el('ansHour');
    inp.max = state.use24h ? '23' : '12';
    inp.min = state.use24h ? '0' : '1';
    const cur = parseInt(inp.value, 10);
    if (!Number.isNaN(cur)) {
      if (!state.use24h && cur === 0) inp.value = '12';
      else if (!state.use24h && cur > 12) inp.value = String(cur - 12);
    }
  }

  function renderVisibilityAndModes() {
    const t = T();
    const isDial = state.mode === 'dial';
    const isRead = state.mode === 'read';
    const isSet = state.mode === 'set';
    const isElapsed = state.mode === 'elapsed';
    const isElapsedLocked = isElapsed && state.isChallenge;

    for (const btn of document.querySelectorAll('.mode-btn')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === state.mode));
    }
    for (const btn of document.querySelectorAll('.lv-btn')) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.level) === state.level));
    }

    el('clockSvg').classList.toggle('locked', isRead);
    document.querySelector('.control-stage').classList.toggle('mode-elapsed', isElapsed);
    el('startHandle').classList.toggle('locked', isElapsedLocked);
    el('endHandle').classList.toggle('locked', isElapsedLocked);
    el('startHandle').setAttribute('aria-disabled', String(isElapsedLocked));
    el('endHandle').setAttribute('aria-disabled', String(isElapsedLocked));

    el('fiveMinLayer').style.display = state.showFiveTicks ? '' : 'none';
    el('hours24Layer').style.display = state.use24h ? '' : 'none';
    el('toggleFive').setAttribute('aria-pressed', String(state.showFiveTicks));
    el('toggle24h').setAttribute('aria-pressed', String(state.use24h));
    el('toggle24h').textContent = state.use24h ? t.toggle24h : t.toggle12h;
    el('prefSound').checked = state.soundOn;

    // Show digital readout only in Dial mode; hide during Read / Set / Elapsed challenges.
    el('readoutPanel').hidden = !isDial;
    el('quizPanel').hidden = isDial;
    el('toggleDialElapsed').hidden = !isDial;
    el('toggleDialElapsed').setAttribute('aria-expanded', String(state.showDialElapsed));
    el('toggleDialElapsedText').textContent = state.showDialElapsed ? t.hideElapsedBar : t.toggleElapsedBar;
    el('elapsedPanel').hidden = isRead || isSet || (isDial && !state.showDialElapsed);
    el('elapsedSetRow').hidden = !isDial;
    el('elapsedReadoutBox').hidden = isElapsed && !state.quizCorrect;
    el('bridgeWrap').hidden = isElapsed && !state.quizCorrect;
    el('challengeBanner').hidden = !state.isChallenge;

    const periodCue = el('readPeriodCue');
    if (!isDial && state.quiz) {
      el('streakCount').textContent = String(state.streak);
      el('readAnswerRow').hidden = !isRead;
      el('elapsedAnswerRow').hidden = !isElapsed;
      el('quizTargetWrap').hidden = !isSet;
      if (isRead) {
        el('quizPrompt').textContent = t.readPrompt;
        const tp = E.splitTime(state.quiz.target);
        periodCue.hidden = !state.use24h;
        periodCue.textContent = tp.isPM ? `${t.pm} (12–23)` : `${t.am} (00–11)`;
      } else if (isSet) {
        periodCue.hidden = true;
        el('quizPrompt').textContent = t.setPrompt;
        const tp = E.splitTime(state.quiz.target);
        el('quizTargetPeriod').textContent = state.use24h
          ? `24h · ${tp.isPM ? t.pm : t.am}`
          : (tp.isPM ? t.pm : t.am);
        el('quizTargetText').textContent = E.formatClock(state.quiz.target, state.use24h);
      } else if (isElapsed) {
        periodCue.hidden = true;
        el('quizPrompt').textContent = t.elapsedPrompt;
      }
      el('checkBtn').hidden = state.quizCorrect;
      el('nextBtn').hidden = !state.quizChecked;
    } else {
      periodCue.hidden = true;
    }
  }

  function renderAll() {
    renderVisibilityAndModes();
    renderHands();
    renderHintHands();
    renderReadout();
    renderElapsedArc();
    renderTimeline();
  }

  function setClockTime(newTotal, fromUser) {
    const next = E.normDay(newTotal);
    const prevInt = state.lastTickInt;
    state.time = next;
    if (fromUser && next !== prevInt) {
      state.lastTickInt = next;
      if (next % 60 === 0) playTick('hour');
      else if (next % 5 === 0) playTick('five');
      else playTick('min');
    } else {
      state.lastTickInt = next;
    }
    renderHands();
    renderReadout();
  }

  function stopAnimation() {
    if (state.animId !== null) {
      cancelAnimationFrame(state.animId);
      state.animId = null;
    }
    el('playElapsedBtn').setAttribute('aria-pressed', 'false');
    el('playElapsedLabel').textContent = T().playElapsed;
    el('playIconPoly').setAttribute('points', '7,5 19,12 7,19');
  }

  function playElapsedAnimation() {
    if (state.animId !== null) {
      stopAnimation();
      return;
    }
    const info = E.elapsedInfo(state.start, state.end);
    if (info.totalMinutes <= 0) return;
    ensureAudio();
    const durationMs = Math.min(3600, Math.max(1200, info.totalMinutes * 10));
    const startTs = performance.now();
    el('playElapsedBtn').setAttribute('aria-pressed', 'true');
    el('playElapsedLabel').textContent = T().stopElapsed;
    el('playIconPoly').setAttribute('points', '7,6 17,6 17,18 7,18');

    const step = now => {
      const p = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - p, 2);
      const cur = E.normDay(info.start + Math.round(eased * info.totalMinutes));
      if (cur !== state.time) {
        state.time = cur;
        state.lastTickInt = cur;
        renderHands();
        renderReadout();
      }
      if (p < 1) {
        state.animId = requestAnimationFrame(step);
      } else {
        playTick('hour');
        stopAnimation();
      }
    };
    state.animId = requestAnimationFrame(step);
  }

  function setFeedback(text, kind) {
    const fb = el('quizFeedback');
    fb.textContent = text;
    fb.className = 'quiz-feedback' + (kind ? ' ' + kind : '');
  }

  function startQuiz(mode, preset) {
    stopAnimation();
    state.mode = mode;
    state.quizChecked = false;
    state.quizCorrect = false;
    state.quizTriedWrong = false;
    state.showHintHands = false;
    setFeedback('', '');
    if (preset) {
      state.quiz = preset;
    } else {
      state.quiz = E.generateQuestion(mode, state.level, state.use24h, Math.random, state.time);
    }

    if (mode === 'read') {
      state.time = state.quiz.target;
      state.lastTickInt = state.time;
      el('ansHour').value = state.use24h ? '12' : '12';
      el('ansMin').value = '0';
      syncReadHourBounds();
    } else if (mode === 'set') {
      // Place hands away from the target so the learner drags to solve.
      const offset = (state.quiz.target % 720) === 0 ? 150 : 0;
      state.time = E.normDay(offset);
      state.lastTickInt = state.time;
    } else if (mode === 'elapsed') {
      state.start = state.quiz.start;
      state.end = state.quiz.end;
      state.time = state.quiz.start;
      state.lastTickInt = state.time;
      el('durHour').value = '1';
      el('durMin').value = '0';
    }
    renderAll();
  }

  function checkQuizAnswer() {
    if (!state.quiz) return;
    const t = T();
    state.quizChecked = true;
    let ok = false;

    if (state.mode === 'read') {
      const h = Number(el('ansHour').value);
      const m = Number(el('ansMin').value);
      if (Number.isInteger(h) && Number.isInteger(m) && m >= 0 && m <= 59 &&
          ((state.use24h && h >= 0 && h <= 23) || (!state.use24h && h >= 1 && h <= 12))) {
        const candidate = (state.use24h ? h : (h % 12)) * 60 + m;
        ok = E.checkTimeAnswer(candidate, state.quiz.target, state.use24h);
      }
      if (ok) {
        if (!state.quizTriedWrong) state.streak += 1;
        setFeedback(t.correctMsg, 'ok');
        playTick('correct');
      } else {
        state.streak = 0;
        state.quizTriedWrong = true;
        setFeedback(t.wrongReadTry, 'err');
        playTick('wrong');
      }
    } else if (state.mode === 'set') {
      ok = E.checkTimeAnswer(state.time, state.quiz.target, state.use24h);
      if (ok) {
        if (!state.quizTriedWrong) state.streak += 1;
        state.showHintHands = false;
        setFeedback(t.correctMsg, 'ok');
        playTick('correct');
      } else {
        state.streak = 0;
        state.quizTriedWrong = true;
        const sameDialPos = (E.normDay(state.time) % E.MINUTES_PER_HALF_DAY) === (E.normDay(state.quiz.target) % E.MINUTES_PER_HALF_DAY);
        if (state.use24h && sameDialPos) {
          state.showHintHands = false;
          setFeedback(t.wrongSetPeriodMsg, 'err');
        } else {
          state.showHintHands = true;
          setFeedback(t.wrongSetTry, 'err');
        }
        playTick('wrong');
      }
    } else if (state.mode === 'elapsed') {
      const dh = Number(el('durHour').value);
      const dm = Number(el('durMin').value);
      const targetDur = E.elapsedInfo(state.quiz.start, state.quiz.end).totalMinutes;
      ok = E.checkElapsedAnswer(dh, dm, targetDur);
      if (ok) {
        if (!state.quizTriedWrong) state.streak += 1;
        setFeedback(t.correctMsg, 'ok');
        playTick('correct');
      } else {
        state.streak = 0;
        state.quizTriedWrong = true;
        const entered = (Number.isFinite(dh) ? dh : 0) * 60 + (Number.isFinite(dm) ? dm : 0);
        setFeedback(entered < targetDur ? t.wrongElapsedLow : t.wrongElapsedHigh, 'err');
        playTick('wrong');
      }
    }

    state.quizCorrect = ok;
    renderAll();
  }

  function switchMode(mode) {
    stopAnimation();
    state.isChallenge = false;
    if (mode === 'dial') {
      state.mode = 'dial';
      state.quiz = null;
      state.showHintHands = false;
      setFeedback('', '');
      renderAll();
    } else {
      startQuiz(mode);
    }
  }

  // Translation
  function translate() {
    const code = currentLang();
    const t = messages[code] || messages.en;
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle;
    languageSelect.options[0].textContent = t.auto;
    languageSelect.value = langChoice || 'auto';
    for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key] !== undefined) node.textContent = t[key];
    }
    for (const node of document.querySelectorAll('[data-rich]')) {
      const key = node.dataset.rich;
      if (t[key] !== undefined) setRichText(node, t[key]);
    }
    for (const node of document.querySelectorAll('[data-aria-text]')) {
      const key = node.dataset.ariaText;
      if (t[key] !== undefined) node.setAttribute('aria-label', t[key]);
    }
    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'time-dial', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    renderAll();
  }

  languageSelect.onchange = () => {
    langChoice = matchLanguage(languageSelect.value);
    try {
      if (langChoice) localStorage.setItem(STORAGE_KEY_LANG, langChoice);
      else localStorage.removeItem(STORAGE_KEY_LANG);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!langChoice) translate(); });

  // Clock dragging (pointer events with real gear coupling)
  const clockSvg = el('clockSvg');
  function svgCoords(svg, clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    return {
      x: ((clientX - rect.left) / rect.width) * vb.width,
      y: ((clientY - rect.top) / rect.height) * vb.height
    };
  }

  clockSvg.addEventListener('pointerdown', e => {
    if (state.mode === 'read') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    stopAnimation();
    ensureAudio();
    const pt = svgCoords(clockSvg, e.clientX, e.clientY);
    const angle = E.pointerToAngle(pt.x - CX, pt.y - CY);
    const targetId = e.target?.id || '';
    state.dragging = targetId === 'hourHit' ? 'hour' : 'minute';
    state.dragPrevAngle = angle;
    state.dragFloatTime = state.time;
    clockSvg.classList.add('dragging');
    try { clockSvg.setPointerCapture(e.pointerId); } catch {}
    if (state.dragging === 'minute' && Math.hypot(pt.x - CX, pt.y - CY) > 28) {
      // Smoothly move minute hand only if clicked noticeably off-center without jumping hours unexpectedly.
      const diff = E.signedAngleDelta(E.handAngles(state.time).minuteAngle, angle);
      if (Math.abs(diff) > 10) {
        const stepped = state.dragFloatTime + diff / 6;
        state.dragFloatTime = stepped;
        setClockTime(stepped, true);
        state.dragPrevAngle = E.handAngles(state.time).minuteAngle;
      }
    }
  });

  clockSvg.addEventListener('pointermove', e => {
    if (state.dragging !== 'minute' && state.dragging !== 'hour') return;
    const pt = svgCoords(clockSvg, e.clientX, e.clientY);
    const nextAngle = E.pointerToAngle(pt.x - CX, pt.y - CY);
    if (state.dragging === 'minute') {
      state.dragFloatTime = E.dragMinuteStep(state.dragFloatTime, state.dragPrevAngle, nextAngle);
    } else {
      state.dragFloatTime = E.dragHourStep(state.dragFloatTime, state.dragPrevAngle, nextAngle);
    }
    state.dragPrevAngle = nextAngle;
    setClockTime(state.dragFloatTime, true);
  });

  function endClockDrag(e) {
    if (state.dragging === 'minute' || state.dragging === 'hour') {
      try { clockSvg.releasePointerCapture(e.pointerId); } catch {}
      state.dragging = null;
      clockSvg.classList.remove('dragging');
      setClockTime(Math.round(state.time), false);
    }
  }
  clockSvg.addEventListener('pointerup', endClockDrag);
  clockSvg.addEventListener('pointercancel', endClockDrag);

  // Keyboard support on clock face
  clockSvg.addEventListener('keydown', e => {
    if (state.mode === 'read') return;
    let delta = 0;
    if (e.key === 'ArrowRight') delta = e.shiftKey ? 5 : 1;
    else if (e.key === 'ArrowLeft') delta = e.shiftKey ? -5 : -1;
    else if (e.key === 'ArrowUp') delta = 5;
    else if (e.key === 'ArrowDown') delta = -5;
    else if (e.key === 'PageUp') delta = 60;
    else if (e.key === 'PageDown') delta = -60;
    if (!delta) return;
    e.preventDefault();
    stopAnimation();
    setClockTime(state.time + delta, true);
  });

  // Timeline handle dragging (snaps to 5-min steps for kid-friendly accuracy)
  const timelineSvg = el('timelineSvg');
  function xToMinutes(clientX) {
    const pt = svgCoords(timelineSvg, clientX, 0);
    const ratio = Math.max(0, Math.min(1, (pt.x - TL_LEFT) / TL_WIDTH));
    return Math.min(1435, Math.round((ratio * E.MINUTES_PER_DAY) / 5) * 5);
  }

  for (const [id, kind] of [['startHandle', 'start'], ['endHandle', 'end']]) {
    const handle = el(id);
    handle.addEventListener('pointerdown', e => {
      if (state.mode === 'elapsed' && state.isChallenge) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();
      stopAnimation();
      ensureAudio();
      state.dragging = kind;
      try { timelineSvg.setPointerCapture(e.pointerId); } catch {}
    });
    handle.addEventListener('keydown', e => {
      if (state.mode === 'elapsed' && state.isChallenge) return;
      const step = e.shiftKey ? 5 : 15;
      let d = 0;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') d = step;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') d = -step;
      if (!d) return;
      e.preventDefault();
      state[kind] = E.normDay(state[kind] + d);
      if (state.mode === 'elapsed') {
        state.quizChecked = false;
        state.quizCorrect = false;
        state.quiz = { mode: 'elapsed', start: state.start, end: state.end, target: E.elapsedInfo(state.start, state.end).totalMinutes };
        setFeedback('', '');
      }
      playTick('five');
      renderAll();
    });
  }

  timelineSvg.addEventListener('pointermove', e => {
    if (state.dragging !== 'start' && state.dragging !== 'end') return;
    const minVal = xToMinutes(e.clientX);
    if (state[state.dragging] !== minVal) {
      state[state.dragging] = minVal;
      if (state.mode === 'elapsed') {
        state.quizChecked = false;
        state.quizCorrect = false;
        state.quiz = { mode: 'elapsed', start: state.start, end: state.end, target: E.elapsedInfo(state.start, state.end).totalMinutes };
        setFeedback('', '');
      }
      playTick('min');
      renderElapsedArc();
      renderTimeline();
      renderVisibilityAndModes();
    }
  });

  function endTimelineDrag(e) {
    if (state.dragging === 'start' || state.dragging === 'end') {
      try { timelineSvg.releasePointerCapture(e.pointerId); } catch {}
      state.dragging = null;
    }
  }
  timelineSvg.addEventListener('pointerup', endTimelineDrag);
  timelineSvg.addEventListener('pointercancel', endTimelineDrag);

  // Wire controls
  for (const btn of document.querySelectorAll('.mode-btn')) {
    btn.onclick = () => switchMode(btn.dataset.mode);
  }
  for (const btn of document.querySelectorAll('.lv-btn')) {
    btn.onclick = () => {
      state.level = Number(btn.dataset.level);
      savePrefs();
      if (state.mode !== 'dial') startQuiz(state.mode);
      else renderVisibilityAndModes();
    };
  }
  for (const btn of document.querySelectorAll('.step-grid button')) {
    btn.onclick = () => {
      stopAnimation();
      setClockTime(state.time + Number(btn.dataset.step), true);
    };
  }

  el('toggleFive').onclick = () => {
    state.showFiveTicks = !state.showFiveTicks;
    savePrefs();
    renderVisibilityAndModes();
  };
  el('toggle24h').onclick = () => {
    state.use24h = !state.use24h;
    savePrefs();
    if (state.mode === 'read') syncReadHourBounds();
    renderAll();
  };
  el('toggleDialElapsed').onclick = () => {
    state.showDialElapsed = !state.showDialElapsed;
    savePrefs();
    renderAll();
  };
  el('ampmToggle').onclick = () => {
    stopAnimation();
    setClockTime(state.time + 720, true);
  };
  el('setStartBtn').onclick = () => {
    state.start = state.time;
    playTick('five');
    renderElapsedArc();
    renderTimeline();
  };
  el('setEndBtn').onclick = () => {
    state.end = state.time;
    playTick('five');
    renderElapsedArc();
    renderTimeline();
  };
  el('playElapsedBtn').onclick = playElapsedAnimation;

  // Answer steppers
  function bindStepper(minusId, plusId, inputId, minFn, maxFn, wrap, stepFn) {
    const inp = el(inputId);
    const apply = dir => {
      const lo = minFn();
      const hi = maxFn();
      const step = stepFn ? stepFn() : 1;
      let v = parseInt(inp.value, 10);
      if (Number.isNaN(v)) v = lo;
      v += dir * step;
      if (wrap) {
        const span = hi - lo + 1;
        v = lo + (((v - lo) % span) + span) % span;
      } else {
        v = Math.max(lo, Math.min(hi, v));
      }
      inp.value = String(v);
    };
    el(minusId).onclick = () => apply(-1);
    el(plusId).onclick = () => apply(1);
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!el('checkBtn').hidden) checkQuizAnswer();
        else if (!el('nextBtn').hidden) startQuiz(state.mode);
      }
    });
  }
  bindStepper('ansHourMinus', 'ansHourPlus', 'ansHour', () => (state.use24h ? 0 : 1), () => (state.use24h ? 23 : 12), true);
  bindStepper('ansMinMinus', 'ansMinPlus', 'ansMin', () => 0, () => 59, true, () => E.stepForLevel(state.level));
  bindStepper('durHourMinus', 'durHourPlus', 'durHour', () => 0, () => 23, false);
  bindStepper('durMinMinus', 'durMinPlus', 'durMin', () => 0, () => 59, true, () => (state.level === 1 ? 30 : state.level === 2 ? 5 : 1));

  el('checkBtn').onclick = checkQuizAnswer;
  el('nextBtn').onclick = () => startQuiz(state.mode);
  el('hintBtn').onclick = () => {
    const t = T();
    if (state.mode === 'read') setFeedback(t.hintRead, 'hint');
    else if (state.mode === 'set') {
      state.showHintHands = true;
      renderHintHands();
      setFeedback(t.hintSet, 'hint');
    } else if (state.mode === 'elapsed') {
      setFeedback(t.hintElapsed, 'hint');
    }
  };

  el('dismissChallenge').onclick = () => switchMode('dial');

  // Share URL hash button (R053: main screen because quiz/settings are shareable!)
  el('shareBtn').onclick = async () => {
    const t = T();
    const base = location.protocol === 'file:'
      ? 'https://peterkuo.github.io/time-dial/'
      : location.origin + location.pathname;
    const hash = E.buildHash({
      mode: state.mode,
      time: state.time,
      start: state.start,
      end: state.end,
      use24h: state.use24h,
      showFiveTicks: state.showFiveTicks,
      level: state.level,
      target: state.quiz?.target
    });
    const url = base + hash;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        el('shareFallbackBox').hidden = true;
        showToast(t.shareLinkCopied);
        return;
      }
      throw Error('Clipboard unavailable');
    } catch {
      el('shareFallbackInput').value = url;
      el('shareFallbackBox').hidden = false;
      el('shareFallbackInput').select();
      showToast(t.shareFailed);
    }
  };

  // Preferences inside Help dialog
  const dialog = document.querySelector('dialog');
  el('help').onclick = () => dialog.showModal();
  el('prefSound').onchange = e => { state.soundOn = e.target.checked; savePrefs(); };

  // Global '?' keyboard shortcut to open Help when not typing in an input.
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === '?' && !dialog.open) {
      e.preventDefault();
      dialog.showModal();
    }
  });

  // Pause animation & suspend AudioContext when tab goes hidden (lifecycle hygiene).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopAnimation();
      if (audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
      }
    }
  });

  // Apply URL hash parameters on initial load or hashchange
  function applyHash() {
    const parsed = E.parseHash(location.hash);
    if (!parsed) return false;
    if (parsed.use24h !== undefined) state.use24h = parsed.use24h;
    if (parsed.showFiveTicks !== undefined) state.showFiveTicks = parsed.showFiveTicks;
    if (parsed.level !== undefined) state.level = parsed.level;
    if (parsed.start !== undefined) state.start = parsed.start;
    if (parsed.end !== undefined) state.end = parsed.end;
    if (parsed.time !== undefined) {
      state.time = parsed.time;
      state.lastTickInt = parsed.time;
    }
    state.isChallenge = Boolean(parsed.isChallenge);
    const mode = parsed.mode || 'dial';
    if (mode === 'elapsed') {
      startQuiz('elapsed', {
        mode: 'elapsed',
        start: state.start,
        end: state.end,
        target: E.elapsedInfo(state.start, state.end).totalMinutes
      });
    } else if (mode === 'read' || mode === 'set') {
      startQuiz(mode, {
        mode,
        target: parsed.time !== undefined ? parsed.time : state.time
      });
    } else {
      state.mode = 'dial';
      state.quiz = null;
      if (parsed.start !== undefined && parsed.end !== undefined) {
        state.showDialElapsed = true;
      }
      renderAll();
    }
    return true;
  }

  window.addEventListener('hashchange', applyHash);

  buildClockStatic();
  const hadHash = applyHash();
  translate();
  if (!hadHash) renderAll();
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
