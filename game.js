const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("score");
const bestScoreEl = document.getElementById("best-score");
const waveEl = document.getElementById("wave");
const shardsEl = document.getElementById("shards");
const hpEl = document.getElementById("hp");
const energyEl = document.getElementById("energy");
const comboEl = document.getElementById("combo");
const dangerEl = document.getElementById("danger");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlay-title");
const overlayText = document.getElementById("overlay-text");
const overlayBtn = document.getElementById("overlay-button");

const upgradesContainer = document.getElementById("upgrades");

const TAU = Math.PI * 2;
const keys = new Set();
const pointer = { x: canvas.width / 2, y: canvas.height / 2, down: false };

let best = Number(localStorage.getItem("neon-rift-best") || 0);

const game = {
  running: false,
  pausedForDraft: false,
  score: 0,
  wave: 1,
  shards: 0,
  enemiesToSpawn: 8,
  spawnTimer: 0,
  spawnRate: 1,
  particles: [],
  bullets: [],
  enemies: [],
  dt: 0,
  timeScale: 1,
  combo: 1,
  comboTimer: 0,
  player: null,
  upgrades: {
    damage: 1,
    fireRate: 1,
    maxHp: 100,
    maxEnergy: 100,
    speed: 1,
    chainChance: 0,
    pulsePower: 1,
  },
};

function resetRun() {
  game.running = true;
  game.pausedForDraft = false;
  game.score = 0;
  game.wave = 1;
  game.shards = 0;
  game.enemiesToSpawn = 9;
  game.spawnTimer = 0;
  game.spawnRate = 1;
  game.particles.length = 0;
  game.bullets.length = 0;
  game.enemies.length = 0;
  game.combo = 1;
  game.comboTimer = 0;
  game.timeScale = 1;

  game.upgrades = {
    damage: 1,
    fireRate: 1,
    maxHp: 100,
    maxEnergy: 100,
    speed: 1,
    chainChance: 0,
    pulsePower: 1,
  };

  game.player = {
    x: canvas.width / 2,
    y: canvas.height / 2,
    vx: 0,
    vy: 0,
    radius: 14,
    hp: 100,
    energy: 100,
    fireCooldown: 0,
    dashCooldown: 0,
    pulseCooldown: 0,
    invuln: 0,
  };

  renderUpgradeOptions([]);
  hideOverlay();
}

const upgradeDeck = [
  {
    name: "Overclocked Coil",
    desc: "+18% fire rate and +10% projectile speed.",
    apply: () => {
      game.upgrades.fireRate *= 1.18;
    },
  },
  {
    name: "Fracture Lens",
    desc: "+20% weapon damage.",
    apply: () => {
      game.upgrades.damage *= 1.2;
    },
  },
  {
    name: "Ion Veins",
    desc: "+15 max HP and full repair.",
    apply: () => {
      game.upgrades.maxHp += 15;
      game.player.hp = game.upgrades.maxHp;
    },
  },
  {
    name: "Flux Reactor",
    desc: "+20 max energy and +30% energy regen.",
    apply: () => {
      game.upgrades.maxEnergy += 20;
      game.player.energy = game.upgrades.maxEnergy;
    },
  },
  {
    name: "Slipstream Greaves",
    desc: "+12% movement speed.",
    apply: () => {
      game.upgrades.speed *= 1.12;
    },
  },
  {
    name: "Arc Cascade",
    desc: "+10% chance bullets chain to nearby foes.",
    apply: () => {
      game.upgrades.chainChance = Math.min(0.6, game.upgrades.chainChance + 0.1);
    },
  },
  {
    name: "Pulse Amplifier",
    desc: "+35% Time Pulse burst damage.",
    apply: () => {
      game.upgrades.pulsePower *= 1.35;
    },
  },
];

function getDraftChoices() {
  const choices = [];
  const deck = [...upgradeDeck];
  for (let i = 0; i < 3 && deck.length; i += 1) {
    const idx = (Math.random() * deck.length) | 0;
    choices.push(deck.splice(idx, 1)[0]);
  }
  return choices;
}

function renderUpgradeOptions(list) {
  upgradesContainer.innerHTML = "";
  list.forEach((u) => {
    const item = document.createElement("button");
    item.className = "upgrade";
    item.innerHTML = `<h4>${u.name}</h4><p>${u.desc}</p>`;
    item.onclick = () => {
      u.apply();
      game.pausedForDraft = false;
      renderUpgradeOptions([]);
      hideOverlay();
    };
    upgradesContainer.appendChild(item);
  });
}

function showOverlay(title, text, buttonText, callback) {
  overlay.classList.remove("hidden");
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlayBtn.textContent = buttonText;
  overlayBtn.onclick = callback;
}

function hideOverlay() {
  overlay.classList.add("hidden");
}

function spawnEnemy() {
  const edge = (Math.random() * 4) | 0;
  let x = 0;
  let y = 0;
  if (edge === 0) {
    x = Math.random() * canvas.width;
    y = -25;
  } else if (edge === 1) {
    x = canvas.width + 25;
    y = Math.random() * canvas.height;
  } else if (edge === 2) {
    x = Math.random() * canvas.width;
    y = canvas.height + 25;
  } else {
    x = -25;
    y = Math.random() * canvas.height;
  }

  const typeRoll = Math.random();
  let kind = "raider";
  if (typeRoll > 0.88) kind = "juggernaut";
  else if (typeRoll > 0.62) kind = "striker";

  const data = {
    raider: { hp: 26, speed: 85, radius: 12, color: "#ff6d87", value: 30 },
    striker: { hp: 18, speed: 140, radius: 10, color: "#ffd166", value: 42 },
    juggernaut: { hp: 70, speed: 58, radius: 18, color: "#a78bfa", value: 85 },
  }[kind];

  const scale = 1 + (game.wave - 1) * 0.16;
  game.enemies.push({
    x,
    y,
    hp: data.hp * scale,
    maxHp: data.hp * scale,
    speed: data.speed * Math.min(2.2, 1 + (game.wave - 1) * 0.05),
    radius: data.radius,
    color: data.color,
    value: Math.floor(data.value * scale),
  });
}

function fireBullet() {
  const p = game.player;
  const dx = pointer.x - p.x;
  const dy = pointer.y - p.y;
  const mag = Math.hypot(dx, dy) || 1;
  const speed = 560;

  game.bullets.push({
    x: p.x,
    y: p.y,
    vx: (dx / mag) * speed,
    vy: (dy / mag) * speed,
    radius: 4,
    ttl: 1.1,
    damage: 16 * game.upgrades.damage,
  });

  const recoil = 35;
  p.vx -= (dx / mag) * recoil;
  p.vy -= (dy / mag) * recoil;
}

function useDash() {
  const p = game.player;
  if (p.dashCooldown > 0 || p.energy < 22) return;
  const move = getMovementVector();
  if (!move.mag) return;
  p.energy -= 22;
  p.dashCooldown = 1.15;
  p.invuln = 0.15;
  p.x += move.x * 135;
  p.y += move.y * 135;
  burst(p.x, p.y, "#6af6ff", 14, 190);
}

function usePulse() {
  const p = game.player;
  if (p.pulseCooldown > 0 || p.energy < 55) return;
  p.energy -= 55;
  p.pulseCooldown = 5.2;
  burst(p.x, p.y, "#ff66f5", 28, 310);

  for (const enemy of game.enemies) {
    const d = Math.hypot(enemy.x - p.x, enemy.y - p.y);
    if (d < 180) {
      enemy.hp -= 30 * game.upgrades.pulsePower * (1.08 - d / 220);
      enemy.x += ((enemy.x - p.x) / (d || 1)) * 22;
      enemy.y += ((enemy.y - p.y) / (d || 1)) * 22;
    }
  }

  game.timeScale = 0.45;
  setTimeout(() => {
    game.timeScale = 1;
  }, 260);
}

function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * TAU;
    const s = speed * (0.3 + Math.random() * 0.7);
    game.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.55 + Math.random() * 0.35,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

function getMovementVector() {
  let x = 0;
  let y = 0;
  if (keys.has("w")) y -= 1;
  if (keys.has("s")) y += 1;
  if (keys.has("a")) x -= 1;
  if (keys.has("d")) x += 1;
  const mag = Math.hypot(x, y);
  return { x: x / (mag || 1), y: y / (mag || 1), mag };
}

function update(dt) {
  if (!game.running || game.pausedForDraft) return;

  const p = game.player;
  const mv = getMovementVector();
  const accel = 860 * game.upgrades.speed;
  p.vx += mv.x * accel * dt;
  p.vy += mv.y * accel * dt;

  p.vx *= Math.pow(0.0008, dt);
  p.vy *= Math.pow(0.0008, dt);

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  p.x = Math.max(p.radius, Math.min(canvas.width - p.radius, p.x));
  p.y = Math.max(p.radius, Math.min(canvas.height - p.radius, p.y));

  p.energy = Math.min(game.upgrades.maxEnergy, p.energy + dt * 21);
  p.fireCooldown = Math.max(0, p.fireCooldown - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.pulseCooldown = Math.max(0, p.pulseCooldown - dt);
  p.invuln = Math.max(0, p.invuln - dt);

  if (pointer.down && p.fireCooldown <= 0) {
    fireBullet();
    p.fireCooldown = 0.165 / game.upgrades.fireRate;
  }

  game.spawnTimer -= dt;
  if (game.enemiesToSpawn > 0 && game.spawnTimer <= 0) {
    spawnEnemy();
    game.enemiesToSpawn -= 1;
    game.spawnTimer = Math.max(0.21, 1 / (game.spawnRate + game.wave * 0.08));
  }

  for (let i = game.bullets.length - 1; i >= 0; i -= 1) {
    const b = game.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.ttl -= dt;
    if (b.ttl <= 0 || b.x < -20 || b.x > canvas.width + 20 || b.y < -20 || b.y > canvas.height + 20) {
      game.bullets.splice(i, 1);
      continue;
    }

    for (let j = game.enemies.length - 1; j >= 0; j -= 1) {
      const e = game.enemies[j];
      const d = Math.hypot(e.x - b.x, e.y - b.y);
      if (d < e.radius + b.radius) {
        e.hp -= b.damage;
        game.bullets.splice(i, 1);
        burst(b.x, b.y, "#6af6ff", 5, 80);

        if (Math.random() < game.upgrades.chainChance) {
          const target = game.enemies.find((x) => x !== e && Math.hypot(x.x - e.x, x.y - e.y) < 160);
          if (target) {
            target.hp -= b.damage * 0.65;
            burst(target.x, target.y, "#a5b4fc", 6, 90);
          }
        }
        break;
      }
    }
  }

  for (let i = game.enemies.length - 1; i >= 0; i -= 1) {
    const e = game.enemies[i];
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.x += (dx / d) * e.speed * dt;
    e.y += (dy / d) * e.speed * dt;

    if (d < e.radius + p.radius && p.invuln <= 0) {
      p.hp -= 12;
      p.invuln = 0.35;
      p.vx += (dx / d) * 420;
      p.vy += (dy / d) * 420;
      burst(p.x, p.y, "#ff5d73", 12, 160);
    }

    if (e.hp <= 0) {
      game.enemies.splice(i, 1);
      game.score += Math.floor(e.value * game.combo);
      game.shards += 1 + ((Math.random() * 3) | 0);
      game.combo = Math.min(5, game.combo + 0.07);
      game.comboTimer = 2.2;
      burst(e.x, e.y, e.color, 12, 140);
    }
  }

  game.comboTimer -= dt;
  if (game.comboTimer <= 0) {
    game.combo = Math.max(1, game.combo - dt * 0.95);
  }

  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const ptx = game.particles[i];
    ptx.x += ptx.vx * dt;
    ptx.y += ptx.vy * dt;
    ptx.vx *= 0.96;
    ptx.vy *= 0.96;
    ptx.life -= dt;
    if (ptx.life <= 0) game.particles.splice(i, 1);
  }

  if (game.enemiesToSpawn <= 0 && game.enemies.length === 0) {
    game.wave += 1;
    game.enemiesToSpawn = 8 + game.wave * 3;
    game.spawnRate += 0.22;

    const draft = getDraftChoices();
    renderUpgradeOptions(draft);
    game.pausedForDraft = true;
    showOverlay(
      `Wave ${game.wave - 1} cleared!`,
      "Choose one upgrade to shape your build.",
      "Continue",
      () => {
        hideOverlay();
      }
    );
  }

  if (p.hp <= 0) {
    game.running = false;
    best = Math.max(best, game.score);
    localStorage.setItem("neon-rift-best", String(best));
    showOverlay(
      "Run Terminated",
      `You reached wave ${game.wave}. Final score: ${game.score}`,
      "Start New Run",
      resetRun
    );
  }
}

function drawGrid() {
  const t = performance.now() * 0.00007;
  ctx.save();
  ctx.strokeStyle = "rgba(65, 92, 159, 0.25)";
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(t + x * 0.01) * 4, 0);
    ctx.lineTo(x + Math.sin(t + x * 0.01) * 4, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y + Math.cos(t + y * 0.01) * 4);
    ctx.lineTo(canvas.width, y + Math.cos(t + y * 0.01) * 4);
    ctx.stroke();
  }
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life * 1.2);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const b of game.bullets) {
    ctx.fillStyle = "#7dd3fc";
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, TAU);
    ctx.fill();
  }

  for (const e of game.enemies) {
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius, 0, TAU);
    ctx.fill();

    const w = e.radius * 2;
    ctx.fillStyle = "rgba(8,12,24,0.7)";
    ctx.fillRect(e.x - e.radius, e.y - e.radius - 8, w, 4);
    ctx.fillStyle = "#73ffb6";
    ctx.fillRect(e.x - e.radius, e.y - e.radius - 8, w * (e.hp / e.maxHp), 4);
  }

  const p = game.player;
  const glow = 10 + Math.sin(performance.now() * 0.01) * 4;
  ctx.shadowColor = "#6af6ff";
  ctx.shadowBlur = glow;
  ctx.fillStyle = p.invuln > 0 ? "#e0fbff" : "#6af6ff";
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;

  const angle = Math.atan2(pointer.y - p.y, pointer.x - p.x);
  ctx.strokeStyle = "#c7d2fe";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(angle) * 24, p.y + Math.sin(angle) * 24);
  ctx.stroke();
}

function updateHud() {
  scoreEl.textContent = Math.floor(game.score);
  bestScoreEl.textContent = best;
  waveEl.textContent = game.wave;
  shardsEl.textContent = game.shards;
  hpEl.textContent = Math.max(0, Math.floor(game.player.hp));
  energyEl.textContent = Math.floor(game.player.energy);
  comboEl.textContent = `x${game.combo.toFixed(1)}`;

  const activeThreat = game.enemies.length + game.enemiesToSpawn * 0.5;
  dangerEl.textContent = activeThreat > 22 ? "Critical" : activeThreat > 12 ? "High" : activeThreat > 6 ? "Medium" : "Low";
  dangerEl.style.color = activeThreat > 22 ? "#ff5d73" : activeThreat > 12 ? "#ffc266" : "#73ffb6";
}

let prev = performance.now();
function loop(ts) {
  const rawDt = Math.min(0.033, (ts - prev) / 1000);
  prev = ts;
  game.dt = rawDt * game.timeScale;

  update(game.dt);
  render();
  updateHud();
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["w", "a", "s", "d"].includes(key)) keys.add(key);
  if (e.code === "Space") {
    e.preventDefault();
    useDash();
  }
  if (e.key === "Shift") {
    usePulse();
  }
});

window.addEventListener("keyup", (e) => {
  const key = e.key.toLowerCase();
  keys.delete(key);
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
  pointer.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
});

canvas.addEventListener("mousedown", () => {
  pointer.down = true;
});

window.addEventListener("mouseup", () => {
  pointer.down = false;
});

overlayBtn.addEventListener("click", resetRun);

showOverlay(
  "Welcome, Timebreaker",
  "Build your weapon system, chain kills for huge multipliers, and survive escalating waves.",
  "Start Run",
  resetRun
);
bestScoreEl.textContent = best;

requestAnimationFrame(loop);
