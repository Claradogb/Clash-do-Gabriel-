class SoundFX {
    constructor() { this.ctx = null; this.muted = false; }
    init() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioCtx();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
    }
    toggleMute() { this.muted = !this.muted; return this.muted; }
    tone(freq, type, dur, vol = 0.12, slide = null) {
        if (this.muted || !this.ctx) return;
        try {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
            if (slide) osc.frequency.exponentialRampToValueAtTime(slide, this.ctx.currentTime + dur);
            gain.gain.setValueAtTime(vol, this.ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
            osc.connect(gain); gain.connect(this.ctx.destination);
            osc.start(); osc.stop(this.ctx.currentTime + dur);
        } catch (_) {}
    }
    spawn(type) {
        this.init();
        if (type === 'clara') { this.tone(523.25, 'sine', 0.16, 0.12); setTimeout(() => this.tone(659.25, 'sine', 0.2, 0.12), 70); }
        else if (type === 'gabriel') { this.tone(196, 'triangle', 0.3, 0.18, 293.66); }
        else if (type === 'nicholas') { this.tone(440, 'sine', 0.14, 0.12, 784); }
        else { this.tone(150, 'sawtooth', 0.18, 0.08, 100); }
    }
    attack(type) {
        if (type === 'clara') this.tone(740, 'sine', 0.12, 0.07, 980);
        else if (type === 'gabriel') this.tone(130, 'triangle', 0.2, 0.16, 60);
        else this.tone(240, 'square', 0.09, 0.05, 140);
    }
    win() { this.init(); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => this.tone(f, 'triangle', 0.35, 0.15), i * 130)); }
    lose() { this.init(); [392, 349.23, 311.13, 261.63].forEach((f, i) => setTimeout(() => this.tone(f, 'sine', 0.35, 0.13), i * 150)); }
}

const sfx = new SoundFX();
const UNIT_SPECS = {
    clara: { id: 'clara', team: 'player', cost: 3, maxHp: 340, damage: 58, attackSpeed: 1.15, range: 145, speed: 52, radius: 18 },
    gabriel: { id: 'gabriel', team: 'player', cost: 5, maxHp: 960, damage: 135, attackSpeed: 1.25, range: 44, speed: 40, radius: 23 },
    nicholas: { id: 'nicholas', team: 'player', cost: 2, maxHp: 280, damage: 46, attackSpeed: 0.78, range: 38, speed: 88, radius: 16 },
    bot_scout: { id: 'bot_scout', team: 'enemy', cost: 0, maxHp: 260, damage: 34, attackSpeed: 1.0, range: 40, speed: 58, radius: 16 },
    bot_tank: { id: 'bot_tank', team: 'enemy', cost: 0, maxHp: 780, damage: 85, attackSpeed: 1.35, range: 44, speed: 36, radius: 22 }
};

const canvas = document.getElementById('gameCanvas'), ctx = canvas.getContext('2d');
let width = 0, height = 0, selectedUnit = 'clara', gameRunning = false, timeLeft = 120, energy = 5;
let lastTime = 0, botSpawnTimer = 2.2, stars = [], hearts = [], units = [], projectiles = [], particles = [], towers = [];

function resizeCanvas() {
    const rect = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width; height = rect.height;
    canvas.width = width * dpr; canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (gameRunning) {
        if (towers[0]) { towers[0].x = width / 2; towers[0].y = height - 64; }
        if (towers[1]) { towers[1].x = width / 2; towers[1].y = 66; }
    }
}

function initBackground() {
    stars = Array.from({ length: 40 }, () => ({ x: Math.random() * 480, y: Math.random() * 700, r: Math.random() * 2 + 0.8, phase: Math.random() * Math.PI * 2 }));
    hearts = Array.from({ length: 12 }, () => ({ x: Math.random() * 480, y: Math.random() * 700, size: Math.random() * 8 + 7, speed: Math.random() * 14 + 8, alpha: Math.random() * 0.25 + 0.1 }));
}

function startGame() {
    sfx.init();
    timeLeft = 120; energy = 5; botSpawnTimer = 2.2; units = []; projectiles = []; particles = [];
    towers = [
        { team: 'player', x: width / 2, y: height - 64, hp: 1600, maxHp: 1600, radius: 34 },
        { team: 'enemy', x: width / 2, y: 66, hp: 1500, maxHp: 1500, radius: 34 }
    ];
    ['start-screen', 'gameover-screen'].forEach(id => document.getElementById(id).classList.add('hidden'));
    ['top-hud', 'bottom-hud', 'deploy-hint'].forEach(id => document.getElementById(id).classList.remove('hidden'));
    updateTimerUI(); updateEnergyUI();
    gameRunning = true; lastTime = performance.now();
}

function endGame(victory) {
    gameRunning = false;
    document.getElementById('deploy-hint').classList.add('hidden');
    document.getElementById('gameover-badge').textContent = victory ? '👑' : '💖';
    document.getElementById('gameover-title').textContent = victory ? 'Vitória do Amor!' : 'Quase Lá!';
    document.getElementById('gameover-subtitle').textContent = victory ? 'Você derrotou o Robô e protegeu o Jardim Estrelado!' : 'O Robô avançou, mas o amor sempre vence na próxima!';
    victory ? sfx.win() : sfx.lose();
    document.getElementById('gameover-screen').classList.remove('hidden');
}

function spawnUnit(type, x, y) {
    const spec = UNIT_SPECS[type];
    if (!spec) return;
    units.push({ ...spec, x, y, hp: spec.maxHp, cooldown: 0, walkCycle: Math.random() * Math.PI * 2 });
    sfx.spawn(type);
    for (let i = 0; i < 10; i++) {
        const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.4, spd = 35 + Math.random() * 65;
        particles.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.5, maxLife: 0.5, color: spec.team === 'player' ? '#f472b6' : '#f87171', r: 3.5 });
    }
}

function updateTimerUI() {
    const s = Math.max(0, Math.ceil(timeLeft));
    document.getElementById('timer-display').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function updateEnergyUI() {
    document.getElementById('energy-text').textContent = Math.floor(energy);
    document.getElementById('energy-fill').style.width = `${(energy / 10) * 100}%`;
    document.querySelectorAll('.unit-card').forEach(card => {
        const type = card.dataset.unit;
        card.classList.toggle('card-selected', selectedUnit === type);
        card.classList.toggle('card-disabled', energy < UNIT_SPECS[type].cost);
    });
}

function drawCharacterSprite(c, type, t = 0) {
    c.save(); c.translate(0, Math.sin(t * 7) * 2);
    if (type === 'clara') {
        c.fillStyle = 'rgba(244, 114, 182, 0.28)'; c.beginPath(); c.arc(0, 0, 21, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ec4899'; c.beginPath(); c.moveTo(-11, 13); c.lineTo(11, 13); c.lineTo(7, -1); c.lineTo(-7, -1); c.closePath(); c.fill();
        c.fillStyle = '#fde2c8'; c.beginPath(); c.arc(0, -7, 8, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#5c2d16'; c.beginPath(); c.arc(0, -9, 8.5, Math.PI * 0.9, Math.PI * 2.1); c.fill();
        c.fillStyle = '#fef08a'; c.fillRect(8, 1, 8, 6); c.strokeStyle = '#be185d'; c.lineWidth = 1.2; c.strokeRect(8, 1, 8, 6);
    } else if (type === 'gabriel') {
        c.fillStyle = 'rgba(251, 191, 36, 0.32)'; c.beginPath(); c.arc(0, 0, 25, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#2563eb'; c.beginPath(); c.roundRect(-13, -1, 26, 15, 5); c.fill(); c.strokeStyle = '#fbbf24'; c.lineWidth = 2; c.stroke();
        c.fillStyle = '#f1c27d'; c.beginPath(); c.arc(0, -9, 9, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#1f2937'; c.beginPath(); c.arc(0, -11, 9.5, Math.PI, 0); c.fill();
        c.strokeStyle = '#fde047'; c.lineWidth = 3; c.beginPath(); c.moveTo(13, 6); c.lineTo(19, -11); c.stroke();
    } else if (type === 'nicholas') {
        c.fillStyle = 'rgba(52, 211, 153, 0.25)'; c.beginPath(); c.arc(0, 0, 19, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#10b981'; c.fillRect(-5.5, 0, 11, 13);
        c.fillStyle = '#8d5524'; c.beginPath(); c.arc(0, -8, 7.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#18181b'; c.beginPath(); c.arc(0, -10, 7.8, Math.PI, 0); c.fill();
        c.strokeStyle = '#ffffff'; c.lineWidth = 1.6; c.beginPath(); c.arc(0, -6.5, 4.2, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    } else {
        c.fillStyle = type === 'bot_tank' ? '#475569' : '#64748b'; c.beginPath(); c.roundRect(-12, -11, 24, 22, 5); c.fill();
        c.fillStyle = '#ef4444'; c.fillRect(-7, -5, 5, 5); c.fillRect(2, -5, 5, 5);
    }
    c.restore();
}

function drawArena(dt, nowSec) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#230d33'); grad.addColorStop(0.5, '#3b174a'); grad.addColorStop(1, '#260e36');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, width, height);

    stars.forEach(s => {
        ctx.fillStyle = `rgba(255, 240, 250, ${0.35 + 0.55 * Math.sin(nowSec * 3 + s.phase)})`;
        ctx.beginPath(); ctx.arc((s.x / 480) * width, (s.y / 700) * height, s.r, 0, Math.PI * 2); ctx.fill();
    });

    hearts.forEach(h => {
        h.y -= h.speed * dt;
        if (h.y < -20) { h.y = height + 20; h.x = Math.random() * width; }
        ctx.save(); ctx.globalAlpha = h.alpha; ctx.fillStyle = '#f9a8d4'; ctx.font = `${h.size}px sans-serif`;
        ctx.fillText('♥', (h.x / 480) * width, h.y); ctx.restore();
    });

    const midY = height * 0.52;
    ctx.fillStyle = 'rgba(244, 114, 182, 0.08)'; ctx.fillRect(0, midY, width, height - midY);
    ctx.strokeStyle = 'rgba(251, 207, 232, 0.45)'; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(width, midY); ctx.stroke(); ctx.setLineDash([]);
}

function updateSimulation(dt) {
    timeLeft -= dt;
    if (timeLeft <= 0) { endGame(towers[0].hp / towers[0].maxHp >= towers[1].hp / towers[1].maxHp); return; }
    updateTimerUI();
    energy = Math.min(10, energy + dt * 1.15);
    updateEnergyUI();

    botSpawnTimer -= dt;
    if (botSpawnTimer <= 0) {
        const isTank = Math.random() < 0.35;
        spawnUnit(isTank ? 'bot_tank' : 'bot_scout', 60 + Math.random() * Math.max(40, width - 120), 105);
        botSpawnTimer = isTank ? 4.4 : 2.9;
    }

    units.forEach(u => {
        u.walkCycle += dt * (u.speed / 16);
        if (u.cooldown > 0) u.cooldown -= dt;
        const enemies = [...units.filter(o => o.team !== u.team && o.hp > 0), ...towers.filter(t => t.team !== u.team && t.hp > 0)];
        let target = null, bestDist = Infinity;
        enemies.forEach(e => { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bestDist) { bestDist = d; target = e; } });
        if (!target) return;

        if (bestDist <= u.range + (target.radius || 16)) {
            if (u.cooldown <= 0) {
                u.cooldown = u.attackSpeed; sfx.attack(u.id);
                if (u.id === 'clara') projectiles.push({ x: u.x, y: u.y - 6, target, damage: u.damage, kind: Math.random() < 0.5 ? 'book' : 'heart', speed: 240 });
                else target.hp -= u.damage;
            }
        } else {
            const ang = Math.atan2(target.y - u.y, target.x - u.x);
            u.x += Math.cos(ang) * u.speed * dt; u.y += Math.sin(ang) * u.speed * dt;
        }
    });

    projectiles.forEach(p => {
        if (!p.target || p.target.hp <= 0) { p.done = true; return; }
        const dx = p.target.x - p.x, dy = p.target.y - p.y, dist = Math.hypot(dx, dy);
        if (dist < 14) { p.target.hp -= p.damage; p.done = true; }
        else { p.x += (dx / dist) * p.speed * dt; p.y += (dy / dist) * p.speed * dt; }
    });

    projectiles = projectiles.filter(p => !p.done);
    units = units.filter(u => u.hp > 0);
    particles.forEach(pt => { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; });
    particles = particles.filter(pt => pt.life > 0);

    if (towers[1].hp <= 0) endGame(true);
    else if (towers[0].hp <= 0) endGame(false);
}

function renderScene() {
    towers.forEach(t => {
        if (t.hp <= 0) return;
        ctx.save(); ctx.translate(t.x, t.y);
        ctx.fillStyle = t.team === 'player' ? '#db2777' : '#334155';
        ctx.strokeStyle = t.team === 'player' ? '#fde047' : '#f87171'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, t.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = '24px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(t.team === 'player' ? '🏰' : '🤖', 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(-32, -t.radius - 16, 64, 7);
        ctx.fillStyle = t.team === 'player' ? '#f472b6' : '#ef4444';
        ctx.fillRect(-32, -t.radius - 16, 64 * Math.max(0, t.hp / t.maxHp), 7);
        ctx.restore();
    });

    units.forEach(u => {
        ctx.save(); ctx.translate(u.x, u.y); drawCharacterSprite(ctx, u.id, u.walkCycle);
        ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(-17, -u.radius - 12, 34, 5);
        ctx.fillStyle = u.team === 'player' ? '#4ade80' : '#f87171';
        ctx.fillRect(-17, -u.radius - 12, 34 * Math.max(0, u.hp / u.maxHp), 5); ctx.restore();
    });

    projectiles.forEach(p => {
        ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(p.kind === 'heart' ? '💖' : '📘', p.x, p.y);
    });

    particles.forEach(pt => {
        ctx.save(); ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife); ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    });
}

function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    drawArena(dt, now / 1000);
    if (gameRunning) updateSimulation(dt);
    renderScene();
    requestAnimationFrame(loop);
}

document.querySelectorAll('.unit-card').forEach(card => card.addEventListener('click', () => { selectedUnit = card.dataset.unit; updateEnergyUI(); }));
canvas.addEventListener('click', e => {
    if (!gameRunning) return;
    const rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top, spec = UNIT_SPECS[selectedUnit];
    if (y >= height * 0.52 && energy >= spec.cost) { energy -= spec.cost; spawnUnit(selectedUnit, x, y); updateEnergyUI(); }
});
document.getElementById('mute-btn').addEventListener('click', () => { document.getElementById('mute-btn').textContent = sfx.toggleMute() ? '🔇' : '🔊'; });
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', startGame);
window.addEventListener('resize', resizeCanvas);

initBackground(); resizeCanvas();
['clara', 'gabriel', 'nicholas'].forEach(t => {
    ['icon-', 'preview-'].forEach(p => {
        const el = document.getElementById(p + t);
        if (!el) return;
        const c = el.getContext('2d'); c.clearRect(0, 0, el.width, el.height);
        c.save(); c.translate(el.width / 2, el.height / 2 + 2); drawCharacterSprite(c, t, 0.4); c.restore();
    });
});
requestAnimationFrame(loop);
  
