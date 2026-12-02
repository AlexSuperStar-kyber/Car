import * as THREE from 'three';
import { createScene } from './scene.js';
import { createCar } from './car.js';
import { io } from 'socket.io-client';

const canvas = document.getElementById('game');
const { renderer, scene, camera, colliders } = createScene(canvas);

const ARENA_HALF = 200;
const CAR_LIMIT = ARENA_HALF - 3;

const state = {
  myRole: null,
  myCar: null,
  otherCar: null,
  speed: 0,
  maxSpeed: 50,
  accel: 22,
  brakeDecel: 45,
  friction: 6,
  turnSpeed: 2.0,
  keys: {},
  playing: false,
  isBot: false,
  botCar: null,
  roomCode: null,
  isMobile: /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent),
  surviveTime: 60,
  timeLeft: 60,
  countdown: 3.0,
  gameStarted: false,
  gameInitDone: false,
  spawnSafe: true,
  spawnSafeTimer: 2.0,
  otherTargetPos: null,
  otherTargetRot: 0,
};

window.addEventListener('keydown', (e) => {
  state.keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => { state.keys[e.code] = false; });
window.addEventListener('blur', () => state.keys = {});

if (state.isMobile) {
  const mc = document.getElementById('mobile-controls');
  if (mc) mc.style.display = 'flex';
  const bindTouch = (id, key) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); state.keys[key] = true; });
    btn.addEventListener('touchend', (e) => { e.preventDefault(); state.keys[key] = false; });
    btn.addEventListener('touchcancel', (e) => { e.preventDefault(); state.keys[key] = false; });
  };
  bindTouch('btn-up', 'KeyW');
  bindTouch('btn-down', 'KeyS');
  bindTouch('btn-left', 'KeyA');
  bindTouch('btn-right', 'KeyD');
}

const menu = document.getElementById('menu');
const hud = document.getElementById('hud');
const codeInput = document.getElementById('code');
const msg = document.getElementById('msg');
const gameover = document.getElementById('gameover');
const gameoverText = document.getElementById('gameover-text');

function showMsg(t) { msg.textContent = t; }

const socket = io();

document.getElementById('btnCreate').onclick = () => {
  const role = document.querySelector('input[name=role]:checked').value;
  const btn = document.getElementById('btnCreate');
  btn.disabled = true;
  socket.emit('createRoom', { role }, ({ code }) => {
    btn.disabled = false;
    state.roomCode = code;
    state.myRole = role;
    showMsg(`Код: ${code} — ждём игрока. Ваша роль: ${role === 'cop' ? 'Полиция' : 'Преступник'}`);
    socket.on('start', onStart);
  });
};

document.getElementById('btnJoin').onclick = () => {
  const code = codeInput.value.trim().toUpperCase();
  const role = document.querySelector('input[name=role]:checked').value;
  const btn = document.getElementById('btnJoin');
  btn.disabled = true;
  socket.emit('joinRoom', { code, role }, (res) => {
    btn.disabled = false;
    if (res.error) {
      showMsg(`❌ ${res.error}`);
      return;
    }
    state.roomCode = code;
    state.myRole = role;
    showMsg('Подключено, ждём старта...');
  });
  socket.on('start', onStart);
};

document.getElementById('btnBot').onclick = () => {
  const role = document.querySelector('input[name=role]:checked').value;
  socket.emit('playBot', { role }, ({ code }) => {
    state.roomCode = code;
    state.myRole = role;
    state.isBot = true;
    startGame([{ id: socket.id, role }, { id: 'BOT', role: role === 'cop' ? 'criminal' : 'cop' }]);
  });
};

document.getElementById('btnRestart').onclick = () => location.reload();

function onStart({ players }) { startGame(players); }

function startGame(players) {
  if (state.gameInitDone) return;
  state.gameInitDone = true;

  state.speed = 0;
  state.keys = {};
  state.timeLeft = state.surviveTime;
  state.countdown = 3.0;
  state.gameStarted = false;
  state.spawnSafe = true;
  state.spawnSafeTimer = 2.0;
  state.otherTargetPos = null;

  menu.style.display = 'none';
  hud.style.display = 'block';
  gameover.style.display = 'none';
  state.playing = true;

  const myColor = state.myRole === 'cop' ? 0x1a3a8a : 0x999999;
  state.myCar = createCar(myColor, state.myRole === 'cop');
  scene.add(state.myCar);

  const other = players.find(p => p.id !== socket.id);
  if (other) {
    const otherColor = other.role === 'cop' ? 0x1a3a8a : 0x999999;
    state.otherCar = createCar(otherColor, other.role === 'cop');
    scene.add(state.otherCar);
    if (other.id === 'BOT') state.botCar = state.otherCar;
  }

  // Спавн в пределах арены
  if (state.myRole === 'cop') {
    state.myCar.position.set(-30, 0, 60);
    state.myCar.rotation.y = Math.PI;
    if (state.otherCar) {
      state.otherCar.position.set(30, 0, -60);
      state.otherCar.rotation.y = 0;
    }
  } else {
    state.myCar.position.set(30, 0, -60);
    state.myCar.rotation.y = 0;
    if (state.otherCar) {
      state.otherCar.position.set(-30, 0, 60);
      state.otherCar.rotation.y = Math.PI;
    }
  }

  socket.on('state', (s) => {
    if (!state.gameStarted) return;
    if (s.x !== undefined && Number.isFinite(s.x) && Number.isFinite(s.z)) {
      state.otherTargetPos = { x: s.x, z: s.z };
      state.otherTargetRot = s.ry;
    }
  });

  socket.on('playerLeft', () => {
    showMsg('Соперник вышел');
    state.playing = false;
  });

  animate();
}

function updateCar(dt) {
  if (!state.myCar) return;
  const k = state.keys;

  const forward = k['KeyW'] || k['ArrowUp'];
  const back = k['KeyS'] || k['ArrowDown'];

  if (forward) {
    state.speed += state.accel * dt;
  } else if (back) {
    if (state.speed > 0) state.speed -= state.brakeDecel * dt;
    else state.speed -= state.accel * 0.5 * dt;
  } else {
    const decel = state.friction * dt * Math.sign(state.speed);
    if (Math.abs(decel) > Math.abs(state.speed)) state.speed = 0;
    else state.speed -= decel;
  }

  state.speed = Math.max(-state.maxSpeed * 0.4, Math.min(state.maxSpeed, state.speed));

  const turn = (k['KeyA'] || k['ArrowLeft'] ? 1 : 0) - (k['KeyD'] || k['ArrowRight'] ? 1 : 0);
  if (Math.abs(state.speed) > 0.5) {
    state.myCar.rotation.y += turn * state.turnSpeed * dt * Math.sign(state.speed);
  }

  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(state.myCar.quaternion);
  const nextPos = state.myCar.position.clone().addScaledVector(dir, state.speed * dt);

  // Коллизия со стенами и препятствиями
  const carBox = new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(nextPos.x, 0.75, nextPos.z),
    new THREE.Vector3(2, 1.5, 4)
  );

  let blocked = false;
  for (const box of colliders) {
    if (carBox.intersectsBox(box)) { blocked = true; break; }
  }

  if (blocked) {
    state.speed = -state.speed * 0.35;
  } else {
    state.myCar.position.copy(nextPos);
  }

  // Абсолютные границы (защита от вылета)
  state.myCar.position.x = THREE.MathUtils.clamp(state.myCar.position.x, -CAR_LIMIT, CAR_LIMIT);
  state.myCar.position.z = THREE.MathUtils.clamp(state.myCar.position.z, -CAR_LIMIT, CAR_LIMIT);

  // Мигалка
  if (state.myCar.userData.bar) {
    const t = performance.now() / 300;
    const isRed = Math.sin(t) > 0;
    const color = isRed ? 0xff0000 : 0x0000ff;
    state.myCar.userData.bar.material.color.setHex(color);
    state.myCar.userData.bar.material.emissive.setHex(color);
    if (state.myCar.userData.glow) {
      state.myCar.userData.glow.color.setHex(color);
    }
  }
}

function botWouldHit(pos) {
  const box = new THREE.Box3().setFromCenterAndSize(
    new THREE.Vector3(pos.x, 0.75, pos.z),
    new THREE.Vector3(2.5, 1.5, 4.5)
  );
  for (const col of colliders) {
    if (box.intersectsBox(col)) return true;
  }
  return false;
}

function updateOtherCar(dt) {
  if (!state.otherCar) return;

  if (state.isBot) {
    if (!state.gameStarted) return;
    const bot = state.otherCar;
    const botRole = state.myRole === 'cop' ? 'criminal' : 'cop';
    const target = state.myCar.position;

    const toPlayer = new THREE.Vector3().subVectors(target, bot.position);
    toPlayer.y = 0;
    const distToPlayer = toPlayer.length();
    toPlayer.normalize();

    // Ограничение дистанции
    const MAX_DISTANCE = 70;
    if (distToPlayer > MAX_DISTANCE) {
      const forcedDir = toPlayer.clone();
      const step = 15 * dt;
      const testPos = bot.position.clone().addScaledVector(forcedDir, step);
      if (!botWouldHit(testPos)) bot.position.copy(testPos);
      const lookAt = new THREE.Vector3().addVectors(bot.position, forcedDir);
      bot.rotation.y = Math.atan2(lookAt.x - bot.position.x, lookAt.z - bot.position.z);
      return;
    }

    const desiredDir = botRole === 'criminal' ? toPlayer.clone().negate() : toPlayer.clone();
    const botSpeed = state.maxSpeed * 0.85;
    const step = botSpeed * dt;

    const testPos = bot.position.clone().addScaledVector(desiredDir, step * 1.5);
    if (botWouldHit(testPos)) {
      const left = new THREE.Vector3(-desiredDir.z, 0, desiredDir.x);
      const right = new THREE.Vector3(desiredDir.z, 0, -desiredDir.x);
      const leftPos = bot.position.clone().addScaledVector(left, step * 2);
      const rightPos = bot.position.clone().addScaledVector(right, step * 2);

      let finalDir = null;
      if (!botWouldHit(leftPos)) finalDir = left.clone().lerp(desiredDir, 0.3).normalize();
      else if (!botWouldHit(rightPos)) finalDir = right.clone().lerp(desiredDir, 0.3).normalize();
      else finalDir = desiredDir.clone().negate();
      desiredDir.lerp(finalDir, 0.5).normalize();
    }

    if (botWouldHit(bot.position)) {
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
        const testX = bot.position.x + Math.cos(angle) * 15;
        const testZ = bot.position.z + Math.sin(angle) * 15;
        if (!botWouldHit(new THREE.Vector3(testX, 0.75, testZ))) {
          bot.position.x = testX;
          bot.position.z = testZ;
          break;
        }
      }
    }

    bot.position.addScaledVector(desiredDir, step);

    // Абсолютные границы для бота
    bot.position.x = THREE.MathUtils.clamp(bot.position.x, -CAR_LIMIT, CAR_LIMIT);
    bot.position.z = THREE.MathUtils.clamp(bot.position.z, -CAR_LIMIT, CAR_LIMIT);

    const lookAt = new THREE.Vector3().addVectors(bot.position, desiredDir);
    bot.rotation.y = Math.atan2(lookAt.x - bot.position.x, lookAt.z - bot.position.z);
  } else {
    if (state.otherTargetPos) {
      const targetX = state.otherTargetPos.x;
      const targetZ = state.otherTargetPos.z;
      const lerpFactor = 0.15;
      state.otherCar.position.x += (targetX - state.otherCar.position.x) * lerpFactor;
      state.otherCar.position.z += (targetZ - state.otherCar.position.z) * lerpFactor;

      const targetRot = state.otherTargetRot;
      const diff = ((targetRot - state.otherCar.rotation.y + Math.PI) % (2 * Math.PI)) - Math.PI;
      state.otherCar.rotation.y += diff * 0.2;
    }
  }
}

function handleCollisionAndCapture() {
  if (!state.myCar || !state.otherCar || !state.playing) return;

  const dx = state.myCar.position.x - state.otherCar.position.x;
  const dz = state.myCar.position.z - state.otherCar.position.z;
  const dist = Math.sqrt(dx * dx + dz * dz);

  const CAPTURE_DIST = 6.0;

  if (state.gameStarted && !state.spawnSafe && dist < CAPTURE_DIST) {
    const iAmCop = state.myRole === 'cop';
    if (iAmCop) endGame('👮 Вы поймали преступника! Победа полиции.');
    else endGame('🚔 Вас поймали! Победа полиции.');
    return;
  }

  const HARD_PUSH = 3.0;
  if (dist < HARD_PUSH && dist > 0.01) {
    const nx = dx / dist;
    const nz = dz / dist;
    const overlap = HARD_PUSH - dist;
    state.myCar.position.x += nx * overlap;
    state.myCar.position.z += nz * overlap;
    state.speed = 0;
  }
}

function endGame(text) {
  state.playing = false;
  gameoverText.textContent = text;
  gameover.style.display = 'flex';
  hud.textContent = 'Игра окончена';
}

let last = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  if (state.playing && state.myCar) {
    if (!state.gameStarted) {
      state.countdown -= dt;
      hud.textContent = `Старт через ${Math.max(1, Math.ceil(state.countdown))}...`;
      if (state.countdown <= 0) state.gameStarted = true;
    } else {
      if (state.spawnSafe) {
        state.spawnSafeTimer -= dt;
        if (state.spawnSafeTimer <= 0) state.spawnSafe = false;
      }

      updateCar(dt);
      updateOtherCar(dt);
      handleCollisionAndCapture();

      if (state.myRole === 'criminal') {
        state.timeLeft -= dt;
        if (state.timeLeft <= 0) endGame('🏃 Вы продержались! Победа преступника.');
      }

      let hudText = `Скорость: ${Math.round(Math.abs(state.speed))}`;
      if (state.myRole === 'criminal') hudText += ` | Продержитесь: ${Math.max(0, state.timeLeft).toFixed(1)}с`;
      else hudText += ` | Поймайте преступника`;
      if (state.spawnSafe) hudText += ' | ⚠️ Защита';
      hud.textContent = hudText;
    }

    const cameraOffset = new THREE.Vector3(0, 6, -12).applyQuaternion(state.myCar.quaternion);
    const targetCamPos = new THREE.Vector3().addVectors(state.myCar.position, cameraOffset);
    camera.position.lerp(targetCamPos, 0.15);
    camera.lookAt(state.myCar.position.clone().add(new THREE.Vector3(0, 1, 0)));

    if (!state.isBot && state.roomCode && state.gameStarted) {
      socket.emit('state', {
        x: state.myCar.position.x,
        z: state.myCar.position.z,
        ry: state.myCar.rotation.y,
      });
    }
  }

  renderer.render(scene, camera);
}

hud.style.display = 'none';