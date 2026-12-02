import * as THREE from 'three';
import { createScene } from './scene.js';
import { createCar } from './car.js';
import { io } from 'socket.io-client';

const canvas = document.getElementById('game');
const { renderer, scene, camera } = createScene(canvas);

// состояние
const state = {
  myRole: null,       // 'cop' | 'criminal'
  myCar: null,
  otherCar: null,
  speed: 0,
  maxSpeed: 45,
  accel: 30,
  brake: 60,
  turnSpeed: 2.2,
  keys: {},
  playing: false,
  isBot: false,
  botCar: null,
  roomCode: null,
};

// ввод
addEventListener('keydown', e => {
  state.keys[e.code] = true;
});
addEventListener('keyup', e => {
  state.keys[e.code] = false;
});

// ==== UI ====
const menu = document.getElementById('menu');
const hud = document.getElementById('hud');
const codeInput = document.getElementById('code');
const msg = document.getElementById('msg');

function showMsg(t) { msg.textContent = t; }

const socket = io('http://localhost:3000');

document.getElementById('btnCreate').onclick = () => {
  const role = document.querySelector('input[name=role]:checked').value;
  socket.emit('createRoom', { role }, ({ code }) => {
    state.roomCode = code;
    state.myRole = role;
    showMsg(`Код комнаты: ${code} — ждём второго игрока`);
    socket.on('start', onStart);
  });
};

document.getElementById('btnJoin').onclick = () => {
  const code = codeInput.value.trim().toUpperCase();
  const role = document.querySelector('input[name=role]:checked').value;
  socket.emit('joinRoom', { code, role }, (res) => {
    if (res.error) return showMsg(res.error);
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
    // создаём бота локально
    startGame([{ id: socket.id, role }, { id: 'BOT', role: role === 'cop' ? 'criminal' : 'cop' }]);
  });
};

function onStart({ players }) {
  startGame(players);
}

function startGame(players) {
  menu.style.display = 'none';
  hud.style.display = 'block';
  state.playing = true;

  const myColor = state.myRole === 'cop' ? 0x1a3a8a : 0xaaaaaa;
  state.myCar = createCar(myColor, state.myRole === 'cop');
  scene.add(state.myCar);

  const other = players.find(p => p.id !== socket.id);
  if (other) {
    const otherRole = other.role;
    const otherColor = otherRole === 'cop' ? 0x1a3a8a : 0xaaaaaa;
    state.otherCar = createCar(otherColor, otherRole === 'cop');
    scene.add(state.otherCar);
    if (other.id === 'BOT') {
      state.botCar = state.otherCar;
    }
  }

  // стартовые позиции
  if (state.myRole === 'cop') {
    state.myCar.position.set(-3, 0, 50);
    if (state.otherCar) state.otherCar.position.set(3, 0, -50);
  } else {
    state.myCar.position.set(3, 0, -50);
    if (state.otherCar) state.otherCar.position.set(-3, 0, 50);
  }

  // сеть
  socket.on('state', (s) => {
    if (state.otherCar) {
      state.otherCar.position.set(s.x, 0, s.z);
      state.otherCar.rotation.y = s.ry;
    }
  });

  socket.on('playerLeft', () => {
    showMsg('Соперник вышел');
    state.playing = false;
    setTimeout(() => location.reload(), 1500);
  });

  animate();
}

// ==== Физика ====
function updateCar(dt) {
  if (!state.myCar) return;
  const k = state.keys;

  // газ / тормоз
  if (k['KeyW'] || k['ArrowUp']) state.speed += state.accel * dt;
  else if (k['KeyS'] || k['ArrowDown']) state.speed -= state.brake * dt;
  else state.speed *= 0.98;

  state.speed = Math.max(-state.maxSpeed * 0.4, Math.min(state.maxSpeed, state.speed));

  // поворот
  const turn = (k['KeyA'] || k['ArrowLeft'] ? 1 : 0) - (k['KeyD'] || k['ArrowRight'] ? 1 : 0);
  if (Math.abs(state.speed) > 0.5) {
    state.myCar.rotation.y += turn * state.turnSpeed * dt * Math.sign(state.speed);
  }

  // движение
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(state.myCar.quaternion);
  state.myCar.position.addScaledVector(dir, state.speed * dt);

  // мигалка
  if (state.myCar.userData.bar) {
    const t = performance.now() / 300;
    state.myCar.userData.bar.material.color.setHex(Math.sin(t) > 0 ? 0xff0000 : 0x0000ff);
  }
}

// ==== Бот ====
function updateBot(dt) {
  if (!state.botCar || !state.myCar) return;
  const bot = state.botCar;
  const target = state.myCar.position;

  // если бот — полиция, он едет к игроку; если преступник — убегает
  const botRole = state.myRole === 'cop' ? 'criminal' : 'cop';
  const dir = new THREE.Vector3().subVectors(target, bot.position);

  // не ехать вперёд, если далеко
  const dist = dir.length();
  dir.normalize();

  if (botRole === 'cop') {
    // к игроку
    bot.position.addScaledVector(dir, 12 * dt);
  } else {
    // от игрока
    bot.position.addScaledVector(dir, -12 * dt);
    // ограничим по трассе
  }

  // держим на дороге
  bot.position.x = THREE.MathUtils.clamp(bot.position.x, -5, 5);
  bot.position.z = THREE.MathUtils.clamp(bot.position.z, -190, 190);

  // поворот по направлению движения
  const lookAt = new THREE.Vector3().addVectors(bot.position, botRole === 'cop' ? dir : dir.negate());
  const angle = Math.atan2(lookAt.x - bot.position.x, lookAt.z - bot.position.z);
  bot.rotation.y = angle;
}

// ==== Коллизии / ловля ====
function checkCapture() {
  if (!state.myCar || !state.otherCar) return;
  const d = state.myCar.position.distanceTo(state.otherCar.position);
  if (d < 4) {
    const winner = state.myRole === 'cop' ? 'Полиция' : 'Преступник';
    showMsg(`Догнал! Победа: ${winner}`);
    state.playing = false;
  }
}

// ==== Цикл ====
let last = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  if (state.playing) {
    updateCar(dt);
    if (state.isBot) updateBot(dt);
    checkCapture();

    // камера сзади
    if (state.myCar) {
      const offset = new THREE.Vector3(0, 6, -12).applyQuaternion(state.myCar.quaternion);
      camera.position.lerp(
        new THREE.Vector3().addVectors(state.myCar.position, offset),
        0.1
      );
      camera.lookAt(state.myCar.position.clone().add(new THREE.Vector3(0, 1, 0)));
    }

    // сеть
    if (!state.isBot && state.roomCode) {
      socket.emit('state', {
        x: state.myCar.position.x,
        z: state.myCar.position.z,
        ry: state.myCar.rotation.y,
      });
    }
  }

  renderer.render(scene, camera);
}

// показ HUD
hud.style.display = 'none';