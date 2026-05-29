/* ═══════════════════════════════════════════════════════════════
   CHANGING DOORS — game.js
   ═══════════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════════════
   AUDIO ENGINE
══════════════════════════════════════════════════ */
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

function playTone(freq, dur, type = 'sine', vol = 0.22) {
  try {
    const ctx  = getAudioCtx();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type          = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch (e) { /* silently ignore if audio blocked */ }
}

function playCorrectTune() {
  [600, 800, 1100].forEach((f, i) =>
    setTimeout(() => playTone(f, 0.15, 'sine', 0.18), i * 70)
  );
}

function playWrongTune() {
  playTone(220, 0.3, 'sawtooth', 0.2);
  setTimeout(() => playTone(180, 0.4, 'sawtooth', 0.15), 100);
}

function playTimeoutTune() {
  playTone(300, 0.5, 'triangle', 0.18);
}

/* ══════════════════════════════════════════════════
   LEVEL DEFINITIONS
══════════════════════════════════════════════════ */
const LEVELS = [
  {
    id: 0, name: 'The Threshold', subtitle: 'Level 1',
    rounds: 5, timeLimit: 5000, doorCount: 4,
    doorSize: { w: 96, h: 160 },
    mode: 'color',
    colors: [
      { name: 'red',    hex: '#d94f4f' },
      { name: 'blue',   hex: '#4a82c4' },
      { name: 'green',  hex: '#4caf7d' },
      { name: 'yellow', hex: '#e8c240' },
    ],
    shapes: ['arch'],
    colorDistinct: true,
  },
  {
    id: 1, name: 'The Corridor', subtitle: 'Level 2',
    rounds: 6, timeLimit: 4500, doorCount: 6,
    doorSize: { w: 84, h: 144 },
    mode: 'color',
    colors: [
      { name: 'red',    hex: '#d94f4f' },
      { name: 'blue',   hex: '#4a82c4' },
      { name: 'green',  hex: '#4caf7d' },
      { name: 'gold',   hex: '#c8a040' },
      { name: 'purple', hex: '#8b6cc4' },
      { name: 'teal',   hex: '#3aadad' },
    ],
    shapes: ['arch', 'square'],
    colorDistinct: true,
  },
  {
    id: 2, name: 'The Fog', subtitle: 'Level 3',
    rounds: 7, timeLimit: 4000, doorCount: 8,
    doorSize: { w: 76, h: 130 },
    mode: 'shape',
    colors: [
      { name: 'slate', hex: '#8896a8' },
    ],
    shapes: ['arch', 'square', 'narrow', 'wide'],
    colorDistinct: false,
  },
  {
    id: 3, name: 'The Labyrinth', subtitle: 'Level 4',
    rounds: 8, timeLimit: 3500, doorCount: 9,
    doorSize: { w: 70, h: 124 },
    mode: 'both',
    colors: [
      { name: 'dusty rose', hex: '#c4867a' },
      { name: 'slate blue', hex: '#7a8fc4' },
      { name: 'sage',       hex: '#7aab8a' },
      { name: 'mauve',      hex: '#a87aab' },
      { name: 'amber',      hex: '#c4a44a' },
    ],
    shapes: ['arch', 'square', 'narrow'],
    colorDistinct: false,
  },
  {
    id: 4, name: 'The Abyss', subtitle: 'Level 5',
    rounds: 10, timeLimit: 3000, doorCount: 12,
    doorSize: { w: 64, h: 112 },
    mode: 'both',
    colors: [
      { name: 'dark rose', hex: '#b0706a' },
      { name: 'steel',     hex: '#6a80b0' },
      { name: 'forest',    hex: '#5a9068' },
      { name: 'violet',    hex: '#9068b0' },
      { name: 'bronze',    hex: '#a88048' },
      { name: 'teal',      hex: '#4898a0' },
    ],
    shapes: ['arch', 'square', 'narrow', 'wide'],
    colorDistinct: false,
  },
];

/* ══════════════════════════════════════════════════
   DOOR SHAPE CONFIGS
══════════════════════════════════════════════════ */
const SHAPE_STYLES = {
  arch:   { borderRadius: '48px 48px 4px 4px', width: 1,    height: 1    },
  square: { borderRadius: '6px 6px 4px 4px',   width: 1,    height: 0.82 },
  narrow: { borderRadius: '40px 40px 4px 4px', width: 0.65, height: 1.1  },
  wide:   { borderRadius: '10px 10px 4px 4px', width: 1.3,  height: 0.75 },
};

/* ══════════════════════════════════════════════════
   GAME STATE
══════════════════════════════════════════════════ */
const gs = {
  currentLevel:    0,
  currentRound:    0,
  running:         false,
  reactionTimes:   [],
  targetColor:     null,
  targetShape:     null,
  roundStart:      0,
  timerInterval:   null,
  completedLevels: new Set(),
};

/* ══════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════ */
function init() {
  buildLevelMap();
  initHandsCanvas();
}

/* ══════════════════════════════════════════════════
   ANIMATED HANDS BACKGROUND CANVAS
══════════════════════════════════════════════════ */
function initHandsCanvas() {
  const canvas = document.getElementById('handsCanvas');
  const ctx    = canvas.getContext('2d');

  function resize() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  // Each hand: angle from center, distance factor, width factor, phase offset
  const handDefs = [
    { angle: -80,  dist: 0.42, w: 0.055, phase: 0    },
    { angle: -50,  dist: 0.40, w: 0.048, phase: 1.1  },
    { angle: -20,  dist: 0.38, w: 0.052, phase: 2.3  },
    { angle:  15,  dist: 0.41, w: 0.050, phase: 0.7  },
    { angle:  50,  dist: 0.39, w: 0.054, phase: 1.8  },
    { angle:  80,  dist: 0.43, w: 0.049, phase: 3.0  },
    { angle: 100,  dist: 0.40, w: 0.052, phase: 0.4  },
    { angle: 130,  dist: 0.41, w: 0.046, phase: 2.1  },
    { angle: 155,  dist: 0.38, w: 0.055, phase: 1.5  },
    { angle: 190,  dist: 0.42, w: 0.050, phase: 2.8  },
    { angle: 220,  dist: 0.44, w: 0.048, phase: 0.9  },
    { angle: 255,  dist: 0.39, w: 0.053, phase: 3.5  },
  ];

  function drawHand(cx, cy, angle, dist, handW, alpha, t, phase) {
    const rad   = (angle * Math.PI) / 180;
    const scale = Math.min(canvas.width, canvas.height);

    const tipDist  = dist * scale * (0.82 + 0.06 * Math.sin(t * 0.4 + phase));
    const baseDist = dist * scale * (1.42 + 0.05 * Math.sin(t * 0.35 + phase + 1));

    const tx = cx + Math.cos(rad) * tipDist;
    const ty = cy + Math.sin(rad) * tipDist;
    const bx = cx + Math.cos(rad) * baseDist;
    const by = cy + Math.sin(rad) * baseDist;

    const perpRad = rad + Math.PI / 2;
    const hw      = handW * scale * 0.5;
    const palmW   = hw * 1.8;

    ctx.save();
    ctx.globalAlpha = alpha * (0.55 + 0.15 * Math.sin(t * 0.5 + phase));

    const grad = ctx.createLinearGradient(bx, by, tx, ty);
    grad.addColorStop(0,    'rgba(80,30,120,0.0)');
    grad.addColorStop(0.3,  'rgba(90,40,140,0.75)');
    grad.addColorStop(0.85, 'rgba(120,60,180,0.65)');
    grad.addColorStop(1,    'rgba(180,120,220,0.2)');

    ctx.beginPath();
    ctx.moveTo(bx + Math.cos(perpRad) * palmW, by + Math.sin(perpRad) * palmW);
    ctx.lineTo(bx - Math.cos(perpRad) * palmW, by - Math.sin(perpRad) * palmW);

    const fingerSpread = hw * 0.9;
    const fingerLen    = hw * 1.1;

    for (let f = -1; f <= 1; f++) {
      const fx  = tx + Math.cos(perpRad) * f * fingerSpread * 0.6;
      const fy  = ty + Math.sin(perpRad) * f * fingerSpread * 0.6;
      const ftx = fx + Math.cos(rad) * fingerLen * (f === 0 ? 1.2 : 0.9);
      const fty = fy + Math.sin(rad) * fingerLen * (f === 0 ? 1.2 : 0.9);

      if (f === -1) {
        ctx.lineTo(fx - Math.cos(perpRad) * hw * 0.4, fy - Math.sin(perpRad) * hw * 0.4);
        ctx.quadraticCurveTo(ftx - Math.cos(perpRad) * hw * 0.2, fty - Math.sin(perpRad) * hw * 0.2, ftx, fty);
      } else if (f === 0) {
        ctx.quadraticCurveTo(fx - Math.cos(perpRad) * hw * 0.3, fy - Math.sin(perpRad) * hw * 0.3, ftx, fty);
      } else {
        ctx.quadraticCurveTo(fx + Math.cos(perpRad) * hw * 0.3, fy + Math.sin(perpRad) * hw * 0.3, ftx, fty);
        ctx.lineTo(tx + Math.cos(perpRad) * hw * 0.4, ty + Math.sin(perpRad) * hw * 0.4);
      }
    }

    ctx.lineTo(bx + Math.cos(perpRad) * palmW, by + Math.sin(perpRad) * palmW);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Gold rim light on fingertips
    ctx.globalAlpha = alpha * 0.18 * (0.6 + 0.4 * Math.sin(t * 0.6 + phase));
    ctx.strokeStyle = 'rgba(220,170,60,0.8)';
    ctx.lineWidth   = 0.8;
    ctx.stroke();

    ctx.restore();
  }

  // Floating gold motes drifting outward from center
  const motes = Array.from({ length: 22 }, () => ({
    angle: Math.random() * 360,
    dist:  0.04 + Math.random() * 0.25,
    size:  1 + Math.random() * 2.5,
    speed: 0.015 + Math.random() * 0.025,
    phase: Math.random() * Math.PI * 2,
    life:  Math.random(),
  }));

  let t = 0;

  function drawFrame() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const cx = W * 0.5;
    const cy = H * 0.48;

    // Draw all hands
    handDefs.forEach(h => drawHand(cx, cy, h.angle, h.dist, h.w, 1.0, t, h.phase));

    // Draw gold motes
    motes.forEach(m => {
      m.life += m.speed * 0.008;
      if (m.life > 1) {
        m.life = 0;
        m.dist = 0.02 + Math.random() * 0.12;
      }
      const scale = Math.min(W, H);
      const rad   = (m.angle * Math.PI) / 180;
      const d     = m.dist * scale * m.life;
      const mx    = cx + Math.cos(rad) * d;
      const my    = cy + Math.sin(rad) * d;
      const a     = Math.sin(m.life * Math.PI) * 0.7;

      ctx.save();
      ctx.globalAlpha = a;
      const grd = ctx.createRadialGradient(mx, my, 0, mx, my, m.size * 2);
      grd.addColorStop(0, 'rgba(255,220,80,1)');
      grd.addColorStop(1, 'rgba(255,180,40,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(mx, my, m.size * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    t += 0.016;
    requestAnimationFrame(drawFrame);
  }

  drawFrame();
}

/* ══════════════════════════════════════════════════
   LEVEL MAP
══════════════════════════════════════════════════ */
function buildLevelMap() {
  const map = document.getElementById('levelMap');
  map.innerHTML = '';

  LEVELS.forEach((lvl, i) => {
    if (i > 0) {
      const conn = document.createElement('div');
      conn.className = 'pip-connector';
      map.appendChild(conn);
    }

    const pip      = document.createElement('div');
    pip.className  = 'level-pip';
    const unlocked = i === 0 || gs.completedLevels.has(i - 1);
    const done     = gs.completedLevels.has(i);
    const active   = gs.currentLevel === i && gs.running;

    pip.innerHTML = `
      <div class="pip-icon ${done ? 'done' : active ? 'active' : unlocked ? '' : 'locked'}">
        ${done ? '✓' : i + 1}
      </div>
      <div class="pip-label">${lvl.subtitle}</div>
    `;

    if (unlocked && !gs.running) {
      pip.onclick = () => beginLevel(i);
    }

    map.appendChild(pip);
  });
}

/* ══════════════════════════════════════════════════
   SCROLL HELPER
══════════════════════════════════════════════════ */
function scrollToGame() {
  document.getElementById('gameSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ══════════════════════════════════════════════════
   BEGIN LEVEL
══════════════════════════════════════════════════ */
function beginLevel(levelIdx) {
  gs.currentLevel  = levelIdx;
  gs.currentRound  = 0;
  gs.reactionTimes = [];
  gs.running       = true;

  document.getElementById('idleScreen').style.display    = 'none';
  document.getElementById('timerStrip').style.display    = 'block';
  document.getElementById('arenaHeader').style.display   = 'flex';
  document.getElementById('gamePrompt').style.display    = 'block';
  document.getElementById('doorGrid').style.display      = 'flex';
  document.getElementById('chartSection').classList.remove('show');

  hideAllOverlays();
  buildLevelMap();
  startRound();
}

/* ══════════════════════════════════════════════════
   ROUND LOGIC
══════════════════════════════════════════════════ */
function startRound() {
  const lvl = LEVELS[gs.currentLevel];
  gs.currentRound++;

  document.getElementById('levelTag').textContent  = `${lvl.subtitle} — ${lvl.name}`;
  document.getElementById('roundInfo').textContent = `Round ${gs.currentRound} of ${lvl.rounds}`;

  hideAllOverlays();

  const targetColor = lvl.colors[Math.floor(Math.random() * lvl.colors.length)];
  const targetShape = lvl.shapes[Math.floor(Math.random() * lvl.shapes.length)];
  gs.targetColor    = targetColor;
  gs.targetShape    = targetShape;

  buildPrompt(lvl, targetColor, targetShape);
  buildDoors(lvl, targetColor, targetShape);
  startTimer(lvl.timeLimit);
  gs.roundStart = performance.now();
}

function buildPrompt(lvl, targetColor, targetShape) {
  const el = document.getElementById('promptText');
  let html  = 'CHOOSE THE ';

  if (lvl.mode === 'color') {
    html += `<span class="highlight" style="color:${targetColor.hex};background:${targetColor.hex}22">${targetColor.name.toUpperCase()}</span> DOOR`;
  } else if (lvl.mode === 'shape') {
    html += `<span class="highlight" style="color:var(--accent);background:rgba(140,127,168,0.12)">${targetShape.toUpperCase()}</span> DOOR`;
  } else {
    html += `<span class="highlight" style="color:${targetColor.hex};background:${targetColor.hex}22">${targetColor.name.toUpperCase()}</span>
             &nbsp;<span class="highlight" style="color:var(--shadow);background:rgba(107,99,130,0.1)">${targetShape.toUpperCase()}</span> DOOR`;
  }

  el.innerHTML = html;
}

function buildDoors(lvl, targetColor, targetShape) {
  const grid = document.getElementById('doorGrid');
  grid.innerHTML = '';

  const allDoors = [{ color: targetColor, shape: targetShape, isCorrect: true }];

  for (let i = 1; i < lvl.doorCount; i++) {
    let c, s, tries = 0;
    do {
      c = lvl.colors[Math.floor(Math.random() * lvl.colors.length)];
      s = lvl.shapes[Math.floor(Math.random() * lvl.shapes.length)];
      tries++;
    } while (tries < 20 && isDuplicate(allDoors, c, s, lvl.mode));

    const isWrong = lvl.mode === 'color'
      ? c.name !== targetColor.name
      : lvl.mode === 'shape'
        ? s !== targetShape
        : !(c.name === targetColor.name && s === targetShape);

    allDoors.push({
      color: isWrong ? c : lvl.colors[Math.floor(Math.random() * lvl.colors.length)],
      shape: s,
      isCorrect: false,
    });
  }

  shuffle(allDoors);
  allDoors.forEach((d, idx) => grid.appendChild(createDoor(d, lvl, idx)));
}

function isDuplicate(existing, c, s, mode) {
  return existing.some(e => {
    if (mode === 'color') return e.color.name === c.name;
    if (mode === 'shape') return e.shape === s;
    return e.color.name === c.name && e.shape === s;
  });
}

function createDoor(d, lvl, idx) {
  const ss  = SHAPE_STYLES[d.shape] || SHAPE_STYLES.arch;
  const bw  = lvl.doorSize.w * ss.width;
  const bh  = lvl.doorSize.h * ss.height;

  const wrap = document.createElement('div');
  wrap.className = 'door-wrap';
  wrap.setAttribute('role', 'button');
  wrap.setAttribute('tabindex', '0');
  wrap.setAttribute('aria-label', `Door: ${d.color.name} ${d.shape}`);
  wrap.style.setProperty('--door-top-r', ss.borderRadius.split(' ')[0]);
  wrap.style.animationDelay = `${idx * 0.06}s`;

  const body = document.createElement('div');
  body.className = 'door-body';
  body.style.cssText = `
    width: ${bw}px;
    height: ${bh}px;
    border-radius: ${ss.borderRadius};
    background: ${d.color.hex}cc;
    border-color: ${d.color.hex};
  `;

  const p1 = document.createElement('div');
  p1.className  = 'door-panel';
  p1.style.cssText = 'top:12%;left:12%;right:12%;height:32%;';
  const p2 = document.createElement('div');
  p2.className  = 'door-panel';
  p2.style.cssText = 'top:52%;left:12%;right:12%;bottom:18%;';
  body.appendChild(p1);
  body.appendChild(p2);

  const knob = document.createElement('div');
  knob.className = 'door-knob';
  body.appendChild(knob);

  const step = document.createElement('div');
  step.className = 'door-step';
  step.style.cssText = `width:${bw + 10}px; background:${d.color.hex}88;`;

  wrap.appendChild(body);
  wrap.appendChild(step);

  wrap.addEventListener('click',   ()  => onDoorClick(wrap, d));
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') onDoorClick(wrap, d); });

  return wrap;
}

function onDoorClick(wrap, d) {
  if (!gs.running) return;

  const lvl     = LEVELS[gs.currentLevel];
  const rt      = Math.round(performance.now() - gs.roundStart);
  const correct = isCorrect(d, lvl);

  clearTimer();

  if (correct) {
    gs.reactionTimes.push({ rt, correct: true });
    wrap.classList.add('correct');
    playCorrectTune();
    showOverlay('overlayCorrect');
    document.getElementById('correctSubText').textContent = `${rt} ms · Round ${gs.currentRound} of ${lvl.rounds}`;

    setTimeout(() => {
      hideAllOverlays();
      if (gs.currentRound >= lvl.rounds) {
        endLevel();
      } else {
        startRound();
      }
    }, 700);

  } else {
    gs.reactionTimes.push({ rt: null, correct: false });
    wrap.classList.add('wrong');
    playWrongTune();
    gs.running = false;
    setTimeout(() => showOverlay('overlayUhOh'), 200);
  }
}

function isCorrect(d, lvl) {
  if (lvl.mode === 'color') return d.color.name === gs.targetColor.name;
  if (lvl.mode === 'shape') return d.shape       === gs.targetShape;
  return d.color.name === gs.targetColor.name && d.shape === gs.targetShape;
}

/* ══════════════════════════════════════════════════
   TIMER
══════════════════════════════════════════════════ */
function startTimer(ms) {
  clearTimer();
  const fill  = document.getElementById('timerFill');
  fill.style.width      = '100%';
  fill.style.background = 'linear-gradient(90deg, var(--gold-light), var(--gold))';

  const start = performance.now();
  gs.timerInterval = setInterval(() => {
    const elapsed = performance.now() - start;
    const pct     = Math.max(0, 100 - (elapsed / ms) * 100);
    fill.style.width = pct + '%';
    if (pct < 25) fill.style.background = 'linear-gradient(90deg,#c88,#a44)';
    if (elapsed >= ms) {
      clearTimer();
      onTimeout();
    }
  }, 50);
}

function clearTimer() {
  if (gs.timerInterval) {
    clearInterval(gs.timerInterval);
    gs.timerInterval = null;
  }
}

function onTimeout() {
  if (!gs.running) return;
  gs.running = false;
  gs.reactionTimes.push({ rt: null, correct: false, timeout: true });
  playTimeoutTune();
  showOverlay('overlayTimeout');
}

/* ══════════════════════════════════════════════════
   OVERLAYS
══════════════════════════════════════════════════ */
function showOverlay(id) {
  document.querySelectorAll('.overlay').forEach(o => o.classList.remove('show'));
  document.getElementById(id).classList.add('show');
}

function hideAllOverlays() {
  document.querySelectorAll('.overlay').forEach(o => o.classList.remove('show'));
}

/* ══════════════════════════════════════════════════
   END LEVEL
══════════════════════════════════════════════════ */
function endLevel() {
  gs.running = false;
  gs.completedLevels.add(gs.currentLevel);
  clearTimer();

  const rts   = gs.reactionTimes.filter(r => r.correct && r.rt != null);
  const avgRT = rts.length ? Math.round(rts.reduce((a, b) => a + b.rt, 0) / rts.length) : '—';
  const bestRT = rts.length ? Math.min(...rts.map(r => r.rt)) : '—';

  document.getElementById('levelDoneSub').textContent =
    `Avg reaction: ${avgRT}ms · Best: ${bestRT}ms · ${rts.length}/${gs.reactionTimes.length} correct`;

  showOverlay('overlayLevelDone');
  buildLevelMap();
  drawChart();
}

/* ══════════════════════════════════════════════════
   RETRY / NEXT LEVEL
══════════════════════════════════════════════════ */
function retryLevel() {
  beginLevel(gs.currentLevel);
}

function nextLevel() {
  hideAllOverlays();
  const next = gs.currentLevel + 1;
  if (next < LEVELS.length) {
    beginLevel(next);
  } else {
    showAllComplete();
  }
}

/* ══════════════════════════════════════════════════
   ALL COMPLETE / RESTART
══════════════════════════════════════════════════ */
const IDLE_SVG = `
  <svg viewBox="0 0 80 100" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="5" y="45" width="16" height="52" fill="rgba(180,140,220,0.25)" rx="2"/>
    <rect x="59" y="45" width="16" height="52" fill="rgba(180,140,220,0.25)" rx="2"/>
    <path d="M5 45 Q5 5 40 5 Q75 5 75 45" stroke="rgba(220,170,50,0.6)" stroke-width="3" fill="none"/>
    <line x1="40" y1="20" x2="40" y2="97" stroke="rgba(220,170,50,0.2)" stroke-width="1.5"/>
    <circle cx="40" cy="52" r="5" fill="rgba(220,170,50,0.5)"/>
  </svg>
`;

function showIdleScreen() {
  document.getElementById('idleScreen').style.display  = 'flex';
  document.getElementById('timerStrip').style.display  = 'none';
  document.getElementById('arenaHeader').style.display = 'none';
  document.getElementById('gamePrompt').style.display  = 'none';
  document.getElementById('doorGrid').style.display    = 'none';
}

function showAllComplete() {
  showIdleScreen();
  document.getElementById('idleScreen').innerHTML = `
    <div class="idle-arch">${IDLE_SVG}</div>
    <div class="idle-title">You've opened every door.</div>
    <div class="idle-sub">All levels complete. You've stepped through the unknown and returned, sharper than before.</div>
    <button class="start-level-btn" onclick="restartAll()">Begin Again</button>
  `;
}

function restartAll() {
  gs.completedLevels.clear();
  gs.currentLevel = 0;
  gs.running      = false;
  showIdleScreen();
  document.getElementById('idleScreen').innerHTML = `
    <div class="idle-arch">${IDLE_SVG}</div>
    <div class="idle-title">Which door calls to you?</div>
    <div class="idle-sub">Select a level below, or begin from the start. React quickly — every millisecond matters.</div>
    <button class="start-level-btn" onclick="beginLevel(0)">Open the First Door</button>
  `;
  buildLevelMap();
}

/* ══════════════════════════════════════════════════
   PROGRESS CHART
══════════════════════════════════════════════════ */
function drawChart() {
  const section = document.getElementById('chartSection');
  section.classList.add('show');

  const lvl = LEVELS[gs.currentLevel];
  document.getElementById('chartSubText').textContent =
    `Reaction times per round · ${lvl.subtitle}: ${lvl.name}`;

  const canvas = document.getElementById('rtChart');
  const ctx    = canvas.getContext('2d');
  const dpr    = window.devicePixelRatio || 1;

  canvas.width  = (canvas.offsetWidth || 800) * dpr;
  canvas.height = 180 * dpr;
  ctx.scale(dpr, dpr);

  const W      = canvas.offsetWidth  || 800;
  const H      = 180;
  const rounds = gs.reactionTimes;
  const validRTs = rounds.filter(r => r.rt != null).map(r => r.rt);
  const maxRT    = validRTs.length ? Math.max(...validRTs, 600) : 1000;
  const avgRT    = validRTs.length ? validRTs.reduce((a, b) => a + b, 0) / validRTs.length : 0;
  const pad      = { top: 16, bottom: 32, left: 14, right: 14 };
  const chartH   = H - pad.top - pad.bottom;
  const bw       = (W - pad.left - pad.right) / rounds.length;

  ctx.clearRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = 'rgba(180,140,220,0.12)';
  ctx.lineWidth   = 1;
  [0.25, 0.5, 0.75, 1].forEach(pct => {
    const y = pad.top + chartH * (1 - pct);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(W - pad.right, y);
    ctx.stroke();
  });

  // Bars
  rounds.forEach((r, i) => {
    const x    = pad.left + i * bw;
    const barW = bw * 0.6;
    const barX = x + (bw - barW) / 2;

    if (r.correct && r.rt != null) {
      const barH = (r.rt / maxRT) * chartH;
      const barY = pad.top + chartH - barH;

      const grad = ctx.createLinearGradient(0, barY, 0, barY + barH);
      grad.addColorStop(0, 'rgba(220,170,60,0.9)');
      grad.addColorStop(1, 'rgba(160,90,200,0.4)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, [4, 4, 0, 0]);
      ctx.fill();

      ctx.fillStyle  = 'rgba(220,200,255,0.7)';
      ctx.font       = '500 10px Jost, sans-serif';
      ctx.textAlign  = 'center';
      ctx.fillText(`${r.rt}`, barX + barW / 2, barY - 4);

    } else {
      const barH = chartH * 0.15;
      const barY = pad.top + chartH - barH;
      ctx.fillStyle = 'rgba(180,110,120,0.3)';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, [3, 3, 0, 0]);
      ctx.fill();

      ctx.fillStyle  = 'rgba(180,110,120,0.7)';
      ctx.font       = '500 9px Jost, sans-serif';
      ctx.textAlign  = 'center';
      ctx.fillText('✗', barX + barW / 2, barY - 4);
    }

    ctx.fillStyle  = 'rgba(180,140,220,0.45)';
    ctx.font       = '9px Jost, sans-serif';
    ctx.textAlign  = 'center';
    ctx.fillText(`R${i + 1}`, barX + barW / 2, H - pad.bottom + 14);
  });

  // Average line
  if (avgRT > 0) {
    const avgY = pad.top + chartH * (1 - avgRT / maxRT);
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(180,120,160,0.55)';
    ctx.lineWidth   = 1.5;
    ctx.moveTo(pad.left, avgY);
    ctx.lineTo(W - pad.right, avgY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle  = 'rgba(180,120,160,0.7)';
    ctx.font       = '500 9px Jost, sans-serif';
    ctx.textAlign  = 'right';
    ctx.fillText(`avg ${Math.round(avgRT)}ms`, W - pad.right - 2, avgY - 4);
  }

  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ══════════════════════════════════════════════════
   UTILITY
══════════════════════════════════════════════════ */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ══════════════════════════════════════════════════
   BOOT
══════════════════════════════════════════════════ */
window.addEventListener('DOMContentLoaded', init);