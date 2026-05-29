'use strict';

// ============================================================
// DYNAMIC BACKGROUND (GREEN HILLS)
// ============================================================
const BgEngine = (() => {
  const canvas = document.getElementById('bg-canvas');
  const ctx = canvas.getContext('2d');
  let W, H;
  let offset1 = 0, offset2 = 0, offset3 = 0;
  let isScrolling = false;

  function resize() { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; }

  function drawHills(offset, color, amplitude, frequency, baseY) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 20) {
      let y = baseY + Math.sin((x + offset) * frequency) * amplitude;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.fill();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255, 215, 0, 0.7)';
    ctx.beginPath(); ctx.arc(W * 0.8, H * 0.2, 80, 0, Math.PI * 2); ctx.fill();

    if (isScrolling) { offset1 += 0.5; offset2 += 1.5; offset3 += 3.0; }
    drawHills(offset1, '#2E7D32', 40, 0.003, H * 0.60); 
    drawHills(offset2, '#43A047', 50, 0.005, H * 0.75); 
    drawHills(offset3, '#66BB6A', 30, 0.008, H * 0.85); 
    requestAnimationFrame(draw);
  }

  window.addEventListener('resize', resize);
  resize(); draw();
  return { setScroll: (val) => isScrolling = val };
})();

// ============================================================
// DATA & STATE
// ============================================================
const Config = { mode: 'normal' };
const SPEED_MODS = { easy: 2.0, normal: 3.5, hard: 5.0 }; 

const OBJS = {
  fruits:   [{e:'🍎',n:'APPLE'},{e:'🍊',n:'ORANGE'},{e:'🍌',n:'BANANA'},{e:'🍉',n:'MELON'},{e:'🍇',n:'GRAPES'},{e:'🍓',n:'STRAWBERRY'}],
  animals:  [{e:'🐶',n:'DOG'},{e:'🐱',n:'CAT'},{e:'🦊',n:'FOX'},{e:'🦁',n:'LION'},{e:'🐸',n:'FROG'},{e:'🐧',n:'PENGUIN'}],
  vehicles: [{e:'🚗',n:'CAR'},{e:'🚲',n:'BICYCLE'},{e:'🚁',n:'CHOPPER'},{e:'🚀',n:'ROCKET'},{e:'✈️',n:'PLANE'},{e:'⛵',n:'BOAT'}],
};

const LEVELS = [
  { id:1, name:'Clear Skies', sector:'ZONE I', cats:['fruits'], targetCount: 3, timeLimit: 40000 },
  { id:2, name:'Mixed Flight', sector:'ZONE II', cats:['fruits','animals'], targetCount: 5, timeLimit: 50000 },
  { id:3, name:'Busy Airspace', sector:'ZONE III', cats:['fruits','animals','vehicles'], targetCount: 6, timeLimit: 60000 },
];

const State = {
  levelIdx: 0, score: 0, targetsCaught: 0,
  targetObj: null, currentLevelCats: [], levelTargets: [],
  isFlying: false, activeEntities: [], activeTrees: [],
  spawnTimer: null, treeTimer: null, levelStartTime: 0,
  planeY: window.innerHeight / 2, planeSpeed: 7
};

function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

// ============================================================
// INPUT & COLLISIONS
// ============================================================
const Input = { up: false, down: false };
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'w') Input.up = true;
  if (e.key === 'ArrowDown' || e.key === 's') Input.down = true;
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'w') Input.up = false;
  if (e.key === 'ArrowDown' || e.key === 's') Input.down = false;
});

function checkCollision(r1, r2) {
  const pad = 15; // Shrink hitbox slightly for fairness
  return !(r1.top + pad > r2.bottom - pad || r1.right - pad < r2.left + pad || r1.bottom - pad < r2.top + pad || r1.left + pad > r2.right - pad);
}

// ============================================================
// FLIGHT ENGINE (Game Loop)
// ============================================================
let gameLoopRAF;

function startGameLoop() {
  if (gameLoopRAF) cancelAnimationFrame(gameLoopRAF);
  State.isFlying = true;
  BgEngine.setScroll(true);
  
  const planeEl = document.getElementById('char-wrap');
  const altIndicator = document.getElementById('alt-indicator');
  const lv = LEVELS[State.levelIdx];
  
  function loop() {
    if (!State.isFlying) return;
    
    // 1. Plane Movement & Altitude Meter
    if (Input.up) State.planeY -= State.planeSpeed;
    if (Input.down) State.planeY += State.planeSpeed;
    
    const minH = 130, maxH = window.innerHeight - 110; 
    State.planeY = Math.max(minH, Math.min(State.planeY, maxH));
    planeEl.style.transform = `translateY(${State.planeY}px)`;
    altIndicator.style.bottom = `${100 - ((State.planeY - minH) / (maxH - minH)) * 100}%`;

    // 2. Move Objects & Check Collision
    const baseSpeed = SPEED_MODS[Config.mode];
    const planeRect = planeEl.getBoundingClientRect();

    State.activeEntities.forEach(ent => {
      ent.x -= baseSpeed;
      ent.el.style.transform = `translate(${ent.x}px, ${ent.y}px)`;
      
      if (!ent.dead && checkCollision(planeRect, ent.el.getBoundingClientRect())) {
        handleCollision(ent);
      }
      if (ent.x < -100) { ent.el.remove(); ent.dead = true; } 
    });
    State.activeEntities = State.activeEntities.filter(e => !e.dead);

    // 3. Move Trees
    State.activeTrees.forEach(t => {
      t.x -= (baseSpeed * 0.8);
      t.el.style.left = `${t.x}px`;
      if (t.x < -150) { t.el.remove(); t.dead = true; }
    });
    State.activeTrees = State.activeTrees.filter(t => !t.dead);
    
    // 4. Time Limit Update
    const elapsed = performance.now() - State.levelStartTime;
    const pct = Math.max(0, 1 - (elapsed / lv.timeLimit));
    document.getElementById('timer-fill').style.width = `${pct * 100}%`;
    
    if (pct <= 0 && State.isFlying) {
      failLevel();
      return; // Stop loop
    }

    gameLoopRAF = requestAnimationFrame(loop);
  }
  loop();
}

// ============================================================
// LOGIC: SPAWN, COLLISION, FAIL, ADVANCE
// ============================================================
function startLevel(idx) {
  State.levelIdx = idx;
  const lv = LEVELS[idx];
  State.targetsCaught = 0;
  State.planeY = window.innerHeight / 2;
  State.currentLevelCats = lv.cats;
  
  // Clean UI
  document.getElementById('hud-sector-chip').textContent = lv.sector;
  document.getElementById('objects-layer').innerHTML = '';
  document.getElementById('trees-layer').innerHTML = '';
  document.getElementById('cargo-box-items').innerHTML = '';
  State.activeEntities = []; State.activeTrees = [];
  
  // Create Target Queue
  let allObjs = [];
  lv.cats.forEach(c => allObjs.push(...OBJS[c]));
  allObjs = allObjs.sort(() => 0.5 - Math.random());
  State.levelTargets = allObjs.slice(0, lv.targetCount);
  
  show('screen-game');
  pickNewTarget();
  
  State.levelStartTime = performance.now();
  startGameLoop();
  
  clearInterval(State.spawnTimer); clearInterval(State.treeTimer);
  State.spawnTimer = setInterval(spawnObject, 1200);
  State.treeTimer = setInterval(spawnTree, 2000); 
}

function pickNewTarget() {
  State.targetObj = State.levelTargets[State.targetsCaught]; 
  document.getElementById('target-word').textContent = State.targetObj.n;
  document.getElementById('round-info').textContent  = `Target ${State.targetsCaught + 1} of ${LEVELS[State.levelIdx].targetCount}`;
  document.getElementById('hud-score').textContent   = State.score;
}

function spawnObject() {
  if (!State.isFlying) return;
  const W = window.innerWidth, H = window.innerHeight - 150; 
  
  // High chance to spawn target so player doesn't wait
  const isTarget = Math.random() < 0.40;
  let objData = isTarget ? State.targetObj : getRandomDistractor();

  const btn = document.createElement('div');
  btn.className = `obj-btn`;
  btn.innerHTML = `<span class="obj-emoji">${objData.e}</span>`;
  
  const startY = 130 + Math.random() * (H - 250);
  btn.style.transform = `translate(${W}px, ${startY}px)`;
  document.getElementById('objects-layer').appendChild(btn);

  State.activeEntities.push({ el: btn, x: W, y: startY, data: objData, dead: false });
}

function spawnTree() {
  if (!State.isFlying) return;
  const W = window.innerWidth;
  const treeEmojis = ['🌲', '🌳', '🌲', '🌴']; 
  const el = document.createElement('div');
  el.className = 'env-tree';
  el.textContent = treeEmojis[Math.floor(Math.random() * treeEmojis.length)];
  el.style.left = `${W}px`;
  document.getElementById('trees-layer').appendChild(el);
  State.activeTrees.push({ el: el, x: W, dead: false });
}

function getRandomDistractor() {
  const cat = State.currentLevelCats[Math.floor(Math.random() * State.currentLevelCats.length)];
  const dists = OBJS[cat].filter(o => o.n !== State.targetObj.n);
  return dists[Math.floor(Math.random() * dists.length)];
}

function handleCollision(entity) {
  entity.dead = true; 
  const rect = entity.el.getBoundingClientRect();
  
  if (entity.data.n === State.targetObj.n) {
    // CORRECT! Catch it and keep flying
    State.score += 150;
    State.targetsCaught++;
    flash('f-ok');
    
    animateToCargoBox(entity.data.e, rect.left, rect.top);
    saveToCargo(entity.data);
    entity.el.remove(); 
    
    if (State.targetsCaught >= LEVELS[State.levelIdx].targetCount) {
      // LEVEL COMPLETE -> AUTO ADVANCE
      State.isFlying = false; 
      BgEngine.setScroll(false);
      flash('f-ok');
      
      setTimeout(() => {
        if (State.levelIdx + 1 < LEVELS.length) {
          startLevel(State.levelIdx + 1); // Next Zone
        } else {
          finishGame(); // Won everything
        }
      }, 1000);
    } else {
      pickNewTarget(); // Next word
    }

  } else {
    // WRONG! Instant Fail Restart
    flash('f-bad');
    failLevel();
  }
}

function failLevel() {
  State.isFlying = false; 
  BgEngine.setScroll(false);
  clearInterval(State.spawnTimer);
  clearInterval(State.treeTimer);

  setTimeout(() => startLevel(State.levelIdx), 1000);
}

function flash(cls) {
  const f = document.getElementById('game-flash');
  f.className = `game-flash ${cls}`;
  setTimeout(() => f.className = 'game-flash', 200);
}

function animateToCargoBox(emoji, startX, startY) {
  const animEl = document.createElement('div');
  animEl.className = 'anim-cargo';
  animEl.textContent = emoji;
  animEl.style.left = `${startX}px`;
  animEl.style.top = `${startY}px`;
  document.body.appendChild(animEl);
  
  void animEl.offsetWidth; // Force CSS apply
  
  const box = document.getElementById('cargo-box').getBoundingClientRect();
  animEl.style.left = `${box.left + 50}px`;
  animEl.style.top = `${box.top + 20}px`;
  animEl.style.transform = 'scale(0.5)';
  animEl.style.opacity = '0';
  
  setTimeout(() => {
    animEl.remove();
    const sp = document.createElement('span');
    sp.textContent = emoji;
    document.getElementById('cargo-box-items').appendChild(sp);
  }, 500);
}

// ============================================================
// UI & MENUS
// ============================================================
function loadCargo() { return JSON.parse(localStorage.getItem('nf_cargo') || '[]'); }
function saveToCargo(obj) {
  let cargo = loadCargo();
  if (!cargo.find(c => c.n === obj.n)) {
    cargo.push(obj);
    localStorage.setItem('nf_cargo', JSON.stringify(cargo));
  }
}

function renderHomeCargo() {
  const grid = document.getElementById('collection-grid');
  const count = document.getElementById('collection-count');
  const cargo = loadCargo();
  
  if (!cargo.length) {
    grid.innerHTML = '<span class="empty-msg">No cargo yet — start your flight</span>';
    count.textContent = '0 items';
  } else {
    grid.innerHTML = '';
    cargo.forEach(c => {
      const sp = document.createElement('span');
      sp.className = 'coll-item';
      sp.textContent = c.e;
      grid.appendChild(sp);
    });
    count.textContent = `${cargo.length} items`;
  }
}

function finishGame() {
  document.getElementById('lc-stats').innerHTML = `<div><span class="fs-val">${State.score}</span><span class="fs-lbl">Final Score</span></div>`;
  show('screen-lc');
}

// Listeners
document.getElementById('btn-home-global').addEventListener('click', () => { 
  State.isFlying = false; clearInterval(State.spawnTimer); clearInterval(State.treeTimer);
  renderHomeCargo(); show('screen-home'); 
});

document.getElementById('btn-start').addEventListener('click', () => { show('screen-intro'); });
document.getElementById('btn-go').addEventListener('click', () => { startLevel(0); });
document.getElementById('btn-next').addEventListener('click', () => { renderHomeCargo(); show('screen-home'); });

document.querySelectorAll('.diff-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active'); Config.mode = e.target.dataset.mode;
  });
});

renderHomeCargo();