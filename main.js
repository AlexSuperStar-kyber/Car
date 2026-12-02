import * as THREE from 'three';
import { createScene } from './scene.js';
import { createCar } from './car.js';
import { io } from 'socket.io-client';

const canvas = document.getElementById('game');
const { renderer, scene, camera, colliders } = createScene(canvas);
const menu = document.getElementById('menu');
const hud = document.getElementById('hud');
const authView = document.getElementById('auth-view');
const gameView = document.getElementById('game-view');
const authMessage = document.getElementById('auth-message');
const gameMessage = document.getElementById('game-message');
const gameover = document.getElementById('gameover');
const socket = io({ autoConnect: false });
const API = '/api';
const state = {
  profile: null, role: null, roomCode: null, myCar: null, otherCar: null,
  speed: 0, keys: {}, playing: false, isBot: false, botCar: null,
  maxSpeed: 50, accel: 22, brakeDecel: 45, friction: 6, turnSpeed: 2,
  timeLeft: 60, countdown: 3, gameStarted: false, spawnSafe: true,
  spawnSafeTimer: 2, otherTargetPos: null, otherTargetRot: 0,
  gameInitDone: false, ended: false,
};

function setMessage(el, text, isError = false) { el.textContent = text; el.style.color = isError ? '#fca5a5' : ''; }
function authHeaders() { return { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('chaseToken') || ''}` }; }
async function api(path, body) {
  const response = await fetch(`${API}${path}`, { method: body ? 'POST' : 'GET', headers: authHeaders(), ...(body ? { body: JSON.stringify(body) } : {}) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Не удалось выполнить запрос');
  return result;
}
function showProfile(profile) {
  state.profile = profile;
  document.getElementById('player-name').textContent = profile.username;
  document.getElementById('coin-count').textContent = profile.coins;
  authView.classList.add('hidden');
  gameView.classList.remove('hidden');
  authMessage.textContent = '';
  renderGarage();
}
const upgradeCatalog = [
  { id: 'engine', title: 'Двигатель', description: 'Максимальная скорость и разгон', price: 100 },
  { id: 'turbo', title: 'Турбонаддув', description: 'Ещё больше ускорения', price: 140 },
  { id: 'handling', title: 'Управляемость', description: 'Быстрее повороты', price: 90 },
];
function renderGarage() {
  if (!state.profile) return;
  const garage = document.getElementById('garage');
  garage.replaceChildren();
  for (const item of upgradeCatalog) {
    const level = state.profile.upgrades?.[item.id] || 0;
    const row = document.createElement('article');
    row.className = 'upgrade';
    const text = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = `${item.title} · ур. ${level}`;
    const desc = document.createElement('p');
    desc.textContent = item.description;
    text.append(title, desc);
    const button = document.createElement('button');
    button.className = 'secondary';
    button.textContent = level >= 5 ? 'Максимум' : `🪙 ${item.price + level * 60}`;
    button.disabled = level >= 5 || state.profile.coins < item.price + level * 60;
    button.title = level >= 5 ? 'Улучшение максимального уровня' : 'Купить улучшение';
    button.addEventListener('click', () => buyUpgrade(item.id));
    row.append(text, button);
    garage.append(row);
  }
}
async function buyUpgrade(id) {
  try { const result = await api('/upgrade', { id }); showProfile(result.profile); setMessage(gameMessage, 'Улучшение установлено!'); }
  catch (error) { setMessage(gameMessage, error.message, true); }
}
async function authenticate(form, endpoint) {
  const data = Object.fromEntries(new FormData(form));
  try {
    setMessage(authMessage, endpoint === '/login' ? 'Выполняется вход…' : 'Создаём аккаунт…');
    const result = await api(endpoint, data);
    localStorage.setItem('chaseToken', result.token);
    showProfile(result.profile);
    socket.auth = { token: result.token };
    socket.connect();
  } catch (error) { setMessage(authMessage, error.message, true); }
}
document.getElementById('login-form').addEventListener('submit', e => { e.preventDefault(); authenticate(e.currentTarget, '/login'); });
document.getElementById('register-form').addEventListener('submit', e => { e.preventDefault(); authenticate(e.currentTarget, '/register'); });
document.getElementById('logout').addEventListener('click', async () => {
  try { await api('/logout', {}); } catch {}
  localStorage.removeItem('chaseToken'); socket.disconnect(); state.profile = null;
  gameView.classList.add('hidden'); authView.classList.remove('hidden'); setMessage(authMessage, 'Вы вышли из аккаунта.');
});
async function restoreSession() {
  const token = localStorage.getItem('chaseToken');
  if (!token) return;
  try { const { profile } = await api('/me'); showProfile(profile); socket.auth = { token }; socket.connect(); }
  catch { localStorage.removeItem('chaseToken'); }
}
restoreSession();

const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
if (isMobile) document.getElementById('mobile-controls').hidden = false;
window.addEventListener('keydown', e => { state.keys[e.code] = true; if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault(); });
window.addEventListener('keyup', e => { state.keys[e.code] = false; });
window.addEventListener('blur', () => { state.keys = {}; });
for (const [id, key] of [['btn-up','KeyW'],['btn-down','KeyS'],['btn-left','KeyA'],['btn-right','KeyD']]) {
  const button = document.getElementById(id);
  for (const eventName of ['pointerdown']) button.addEventListener(eventName, e => { e.preventDefault(); state.keys[key] = true; });
  for (const eventName of ['pointerup','pointercancel','pointerleave']) button.addEventListener(eventName, () => { state.keys[key] = false; });
}
function selectedRole() { return document.querySelector('input[name=role]:checked').value; }
function requireSocket() {
  if (!state.profile || !socket.connected) { setMessage(gameMessage, 'Сначала войдите в аккаунт и дождитесь подключения к серверу.', true); return false; }
  return true;
}
document.getElementById('btnCreate').addEventListener('click', () => {
  if (!requireSocket()) return;
  socket.emit('createRoom', { role: selectedRole() }, result => {
    if (!result || result.error) return setMessage(gameMessage, result?.error || 'Не удалось создать комнату', true);
    state.roomCode = result.code; state.role = selectedRole();
    setMessage(gameMessage, `Код комнаты: ${result.code}. Отправь его другу и дождись подключения.`);
  });
});
document.getElementById('btnJoin').addEventListener('click', () => {
  if (!requireSocket()) return;
  const code = document.getElementById('code').value.trim().toUpperCase();
  socket.emit('joinRoom', { code, role: selectedRole() }, result => {
    if (!result || result.error) return setMessage(gameMessage, result?.error || 'Не удалось войти в комнату', true);
    state.roomCode = code; state.role = selectedRole(); setMessage(gameMessage, 'Подключено! Ожидаем второго игрока…');
  });
});
document.getElementById('btnBot').addEventListener('click', () => {
  if (!requireSocket()) return;
  state.role = selectedRole();
  socket.emit('playBot', { role: state.role }, result => {
    if (!result || result.error) return setMessage(gameMessage, result?.error || 'Не удалось начать игру', true);
    state.roomCode = result.code; state.isBot = true; startGame(result.players);
  });
});
socket.on('connect_error', () => setMessage(gameMessage, 'Нет связи с игровым сервером. Проверь, что сервер запущен.', true));
socket.on('start', ({ players }) => startGame(players));
socket.on('state', snapshot => {
  if (!state.otherCar || snapshot.id === socket.id || !Number.isFinite(snapshot.x) || !Number.isFinite(snapshot.z)) return;
  state.otherTargetPos = { x: snapshot.x, z: snapshot.z }; state.otherTargetRot = Number(snapshot.ry) || 0;
});
socket.on('matchEnd', ({ winnerRole, reward, profile }) => {
  if (state.ended) return;
  state.ended = true; state.playing = false;
  if (profile) showProfile(profile);
  const won = winnerRole === state.role;
  document.getElementById('gameover-text').textContent = won ? '🏆 Победа!' : '🚔 Погоня окончена';
  document.getElementById('gameover-reward').textContent = won ? `Начислено ${reward} монет 🪙` : 'В следующий раз получится!';
  gameover.hidden = false; hud.style.display = 'none';
});
socket.on('playerLeft', () => { if (state.playing) endWithoutReward('Соперник отключился. Победа не засчитана.'); else setMessage(gameMessage, 'Соперник вышел из комнаты.', true); });
function startGame(players) {
  if (state.gameInitDone) return;
  state.gameInitDone = true; state.playing = true; state.ended = false; state.speed = 0;
  state.timeLeft = 60; state.countdown = 3; state.gameStarted = false; state.spawnSafe = true; state.spawnSafeTimer = 2; state.otherTargetPos = null;
  state.maxSpeed = 50 + (state.profile.upgrades.engine || 0) * 4;
  state.accel = 22 + (state.profile.upgrades.engine || 0) * 2 + (state.profile.upgrades.turbo || 0) * 3;
  state.turnSpeed = 2 + (state.profile.upgrades.handling || 0) * 0.18;
  menu.hidden = true; hud.style.display = 'block'; gameover.hidden = true;
  const me = players.find(p => p.id === socket.id);
  state.role = me?.role || state.role;
  state.myCar = createCar(state.role === 'cop' ? 0x1a3a8a : 0x999999, state.role === 'cop'); scene.add(state.myCar);
  const other = players.find(p => p.id !== socket.id);
  if (other) { state.otherCar = createCar(other.role === 'cop' ? 0x1a3a8a : 0x999999, other.role === 'cop'); scene.add(state.otherCar); if (other.id === 'BOT') state.botCar = state.otherCar; }
  if (state.role === 'cop') { state.myCar.position.set(-30,0,60); state.myCar.rotation.y = Math.PI; if (state.otherCar) { state.otherCar.position.set(30,0,-60); state.otherCar.rotation.y=0; } }
  else { state.myCar.position.set(30,0,-60); state.myCar.rotation.y=0; if (state.otherCar) { state.otherCar.position.set(-30,0,60); state.otherCar.rotation.y=Math.PI; } }
}
function updateCar(dt) {
  if (!state.myCar) return;
  const k=state.keys;
  if(k.KeyW||k.ArrowUp) state.speed+=state.accel*dt;
  else if(k.KeyS||k.ArrowDown) { if(state.speed>0) state.speed-=state.brakeDecel*dt; else state.speed-=state.accel*.5*dt; }
  else { const drag=state.friction*dt*Math.sign(state.speed); state.speed=Math.abs(drag)>Math.abs(state.speed)?0:state.speed-drag; }
  state.speed=THREE.MathUtils.clamp(state.speed,-state.maxSpeed*.4,state.maxSpeed);
  const turn=(k.KeyA||k.ArrowLeft?1:0)-(k.KeyD||k.ArrowRight?1:0);
  if(Math.abs(state.speed)>.5) state.myCar.rotation.y+=turn*state.turnSpeed*dt*Math.sign(state.speed);
  const direction=new THREE.Vector3(0,0,1).applyQuaternion(state.myCar.quaternion);
  const next=state.myCar.position.clone().addScaledVector(direction,state.speed*dt);
  const box=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(next.x,.75,next.z),new THREE.Vector3(2,1.5,4));
  if(colliders.some(c=>box.intersectsBox(c))) state.speed=-state.speed*.3; else state.myCar.position.copy(next);
  state.myCar.position.x=THREE.MathUtils.clamp(state.myCar.position.x,-195,195); state.myCar.position.z=THREE.MathUtils.clamp(state.myCar.position.z,-195,195);
  const bar=state.myCar.userData.bar;
  if(bar){const color=Math.sin(performance.now()/180)>0?0xff273b:0x1689ff;bar.material.color.setHex(color);bar.material.emissive.setHex(color);if(state.myCar.userData.glow)state.myCar.userData.glow.color.setHex(color);}
}
function updateBot(dt) {
  if(!state.botCar||!state.myCar) return;
  const bot=state.botCar, botRole=state.role==='cop'?'criminal':'cop';
  const toPlayer=new THREE.Vector3().subVectors(state.myCar.position,bot.position); toPlayer.y=0;
  const dist=toPlayer.length(); if(dist<.01)return; toPlayer.normalize();
  const direction=botRole==='cop'?toPlayer:toPlayer.clone().negate();
  // Bot evades buildings and remains inside the arena.
  const step=direction.clone().multiplyScalar((state.maxSpeed*.72)*dt);
  let next=bot.position.clone().add(step);
  const box=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(next.x,.75,next.z),new THREE.Vector3(2.5,1.5,4.5));
  if(colliders.some(c=>box.intersectsBox(c))){const left=new THREE.Vector3(-direction.z,0,direction.x);next=bot.position.clone().addScaledVector(left,step.length());}
  bot.position.x=THREE.MathUtils.clamp(next.x,-195,195);bot.position.z=THREE.MathUtils.clamp(next.z,-195,195);
  bot.rotation.y=Math.atan2(direction.x,direction.z);
}
function updateOther(dt) {
  if(!state.otherCar) return;
  if(state.isBot){updateBot(dt);return;}
  if(state.otherTargetPos){state.otherCar.position.x+=(state.otherTargetPos.x-state.otherCar.position.x)*Math.min(1,dt*10);state.otherCar.position.z+=(state.otherTargetPos.z-state.otherCar.position.z)*Math.min(1,dt*10);const diff=Math.atan2(Math.sin(state.otherTargetRot-state.otherCar.rotation.y),Math.cos(state.otherTargetRot-state.otherCar.rotation.y));state.otherCar.rotation.y+=diff*Math.min(1,dt*10);}
}
function endWithoutReward(text){state.playing=false;state.ended=true;document.getElementById('gameover-text').textContent=text;document.getElementById('gameover-reward').textContent='';gameover.hidden=false;hud.style.display='none';}
document.getElementById('btnRestart').addEventListener('click', () => {
  if(state.myCar)scene.remove(state.myCar);if(state.otherCar)scene.remove(state.otherCar);
  state.myCar=null;state.otherCar=null;state.botCar=null;state.playing=false;state.isBot=false;state.roomCode=null;state.gameInitDone=false;
  gameover.hidden=true;menu.hidden=false;hud.style.display='none';setMessage(gameMessage,'');
});
let last=performance.now();
function animate(){requestAnimationFrame(animate);const now=performance.now();const dt=Math.min((now-last)/1000,.05);last=now;
  if(state.playing&&state.myCar){
    if(!state.gameStarted){state.countdown-=dt;hud.innerHTML=`Старт через <strong>${Math.max(1,Math.ceil(state.countdown))}</strong>…`;if(state.countdown<=0)state.gameStarted=true;}
    else{
      if(state.spawnSafe){state.spawnSafeTimer-=dt;if(state.spawnSafeTimer<=0)state.spawnSafe=false;}
      updateCar(dt);updateOther(dt);
      if(state.role==='criminal')state.timeLeft-=dt;
      const distance=state.otherCar?state.myCar.position.distanceTo(state.otherCar.position):Infinity;
      const status=state.role==='criminal'?`Продержитесь: ${Math.max(0,state.timeLeft).toFixed(0)}с`:'Поймайте преступника';
      hud.innerHTML=`Скорость: <strong>${Math.round(Math.abs(state.speed))}</strong> · ${status}${state.spawnSafe?' · Защита':''}`;
      const payload={x:state.myCar.position.x,z:state.myCar.position.z,ry:state.myCar.rotation.y};
      if(state.isBot&&state.botCar){payload.botX=state.botCar.position.x;payload.botZ=state.botCar.position.z;}
      if(state.roomCode&&state.gameStarted)socket.emit('state',payload);
      // Immediate local feedback; the server decides and awards the result.
      if(!state.spawnSafe&&state.role==='cop'&&distance<6) socket.emit('checkCapture');
    }
    const offset=new THREE.Vector3(0,7,-14).applyQuaternion(state.myCar.quaternion);
    camera.position.lerp(state.myCar.position.clone().add(offset),Math.min(1,dt*5));camera.lookAt(state.myCar.position.clone().add(new THREE.Vector3(0,1,0)));
  }
  renderer.render(scene,camera);
}
animate();
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2));});
