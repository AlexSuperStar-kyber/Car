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
  profile: null, role: null, roomCode: null, myCar: null, otherCar: null, botCar: null,
  keys: {}, playing: false, isBot: false, gameStarted: false, countdown: 3,
  timeLeft: 60, spawnSafe: true, spawnSafeTimer: 2, gameInitDone: false, ended: false,
  maxSpeed: 50, accel: 22, brakeDecel: 45, turnSpeed: 2,
  velocity: 0, lateralVelocity: 0, driftScore: 0, otherTargetPos: null, otherTargetRot: 0,
  lastSafePosition: null, collisionHits: 0, botLastPosition: null, botStuckTime: 0,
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
  authView.classList.add('hidden'); gameView.classList.remove('hidden'); authMessage.textContent = '';
  renderGarage();
}
const upgradeCatalog = [
  { id: 'engine', title: 'Двигатель', description: 'Максимальная скорость и разгон', price: 100 },
  { id: 'turbo', title: 'Турбонаддув', description: 'Ещё больше ускорения', price: 140 },
  { id: 'handling', title: 'Управляемость', description: 'Быстрее повороты', price: 90 },
];
function renderGarage() {
  if (!state.profile) return;
  const garage = document.getElementById('garage'); garage.replaceChildren();
  for (const item of upgradeCatalog) {
    const level = state.profile.upgrades?.[item.id] || 0;
    const row = document.createElement('article'); row.className = 'upgrade';
    const text = document.createElement('div');
    const title = document.createElement('strong'); title.textContent = `${item.title} · ур. ${level}`;
    const desc = document.createElement('p'); desc.textContent = item.description;
    text.append(title, desc);
    const button = document.createElement('button'); button.className = 'secondary';
    button.textContent = level >= 5 ? 'Максимум' : `🪙 ${item.price + level * 60}`;
    button.disabled = level >= 5 || state.profile.coins < item.price + level * 60;
    button.addEventListener('click', () => buyUpgrade(item.id));
    row.append(text, button); garage.append(row);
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
    const result = await api(endpoint, data); localStorage.setItem('chaseToken', result.token);
    showProfile(result.profile); socket.auth = { token: result.token }; socket.connect();
  } catch (error) { setMessage(authMessage, error.message, true); }
}
document.getElementById('login-form').addEventListener('submit', event => { event.preventDefault(); authenticate(event.currentTarget, '/login'); });
document.getElementById('register-form').addEventListener('submit', event => { event.preventDefault(); authenticate(event.currentTarget, '/register'); });
document.getElementById('logout').addEventListener('click', async () => {
  try { await api('/logout', {}); } catch {}
  localStorage.removeItem('chaseToken'); socket.disconnect(); state.profile = null;
  gameView.classList.add('hidden'); authView.classList.remove('hidden'); setMessage(authMessage, 'Вы вышли из аккаунта.');
});
async function restoreSession() {
  const token = localStorage.getItem('chaseToken'); if (!token) return;
  try { const { profile } = await api('/me'); showProfile(profile); socket.auth = { token }; socket.connect(); }
  catch { localStorage.removeItem('chaseToken'); }
}
restoreSession();

const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
if (isMobile) document.getElementById('mobile-controls').hidden = false;
window.addEventListener('keydown', event => { state.keys[event.code] = true; if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(event.code)) event.preventDefault(); });
window.addEventListener('keyup', event => { state.keys[event.code] = false; });
window.addEventListener('blur', () => { state.keys = {}; });
for (const [id, key] of [['btn-up','KeyW'],['btn-down','KeyS'],['btn-left','KeyA'],['btn-right','KeyD']]) {
  const button = document.getElementById(id); if (!button) continue;
  button.addEventListener('pointerdown', event => { event.preventDefault(); state.keys[key] = true; button.setPointerCapture?.(event.pointerId); });
  for (const name of ['pointerup','pointercancel','pointerleave','lostpointercapture']) button.addEventListener(name, event => { event.preventDefault(); state.keys[key] = false; });
}
function selectedRole() { return document.querySelector('input[name=role]:checked')?.value || 'cop'; }
function requireSocket() { if (!state.profile || !socket.connected) { setMessage(gameMessage, 'Сначала войдите в аккаунт и дождитесь подключения к серверу.', true); return false; } return true; }

document.getElementById('btnCreate').addEventListener('click', () => {
  if (!requireSocket()) return;
  socket.emit('createRoom', { role: selectedRole() }, result => { if (!result || result.error) return setMessage(gameMessage, result?.error || 'Не удалось создать комнату', true); state.roomCode = result.code; state.role = selectedRole(); setMessage(gameMessage, `Код комнаты: ${result.code}. Отправь его другу и дождись подключения.`); });
});
document.getElementById('btnJoin').addEventListener('click', () => {
  if (!requireSocket()) return;
  const code = document.getElementById('code').value.trim().toUpperCase();
  socket.emit('joinRoom', { code, role: selectedRole() }, result => { if (!result || result.error) return setMessage(gameMessage, result?.error || 'Не удалось войти в комнату', true); state.roomCode = code; state.role = selectedRole(); setMessage(gameMessage, 'Подключено! Ожидаем второго игрока…'); });
});
document.getElementById('btnBot').addEventListener('click', () => {
  if (!requireSocket()) return;
  state.role = selectedRole();
  socket.emit('playBot', { role: state.role }, result => { if (!result || result.error) return setMessage(gameMessage, result?.error || 'Не удалось начать игру', true); state.roomCode = result.code; state.isBot = true; startGame(result.players); });
});

socket.on('connect_error', () => setMessage(gameMessage, 'Нет связи с игровым сервером.', true));
socket.on('disconnect', () => { if (state.playing && !state.ended) endWithoutReward('Соединение потеряно. Погоня остановлена.'); });
socket.on('start', ({ players }) => startGame(players));
socket.on('state', snapshot => { if (!state.otherCar || snapshot.id === socket.id || !Number.isFinite(snapshot.x) || !Number.isFinite(snapshot.z)) return; state.otherTargetPos = { x: snapshot.x, z: snapshot.z }; state.otherTargetRot = Number(snapshot.ry) || 0; });
socket.on('matchEnd', ({ winnerRole, reward, profile }) => { if (state.ended) return; state.ended = true; state.playing = false; if (profile) showProfile(profile); const won = winnerRole === state.role; document.getElementById('gameover-text').textContent = won ? '🏆 Победа!' : '🚔 Погоня окончена'; document.getElementById('gameover-reward').textContent = won ? `Начислено ${reward} монет 🪙` : 'В следующий раз получится!'; gameover.hidden = false; hud.style.display = 'none'; });
socket.on('playerLeft', () => { if (state.playing) endWithoutReward('Соперник отключился. Победа не засчитана.'); else setMessage(gameMessage, 'Соперник вышел из комнаты.'); });

function startGame(players) {
  if (state.gameInitDone) return;
  state.gameInitDone = true; state.playing = true; state.ended = false; state.gameStarted = false;
  state.countdown = 3; state.timeLeft = 60; state.spawnSafe = true; state.spawnSafeTimer = 2;
  state.velocity = 0; state.lateralVelocity = 0; state.driftScore = 0; state.collisionHits = 0;
  state.maxSpeed = 50 + (state.profile.upgrades.engine || 0) * 4;
  state.accel = 22 + (state.profile.upgrades.engine || 0) * 2 + (state.profile.upgrades.turbo || 0) * 3;
  state.turnSpeed = 2 + (state.profile.upgrades.handling || 0) * 0.18;
  menu.hidden = true; hud.style.display = 'block'; gameover.hidden = true;
  const me = players.find(player => player.id === socket.id); state.role = me?.role || state.role;
  state.myCar = createCar(state.role === 'cop' ? 0x1a3a8a : 0x999999, state.role === 'cop'); scene.add(state.myCar);
  state.lastSafePosition = new THREE.Vector3(-30, 0, 60);
  const other = players.find(player => player.id !== socket.id);
  if (other) { state.otherCar = createCar(other.role === 'cop' ? 0x1a3a8a : 0x999999, other.role === 'cop'); scene.add(state.otherCar); if (other.id === 'BOT') { state.botCar = state.otherCar; state.botLastPosition = state.otherCar.position.clone(); } }
  if (state.role === 'cop') { state.myCar.position.set(-30,0,60); state.myCar.rotation.y = Math.PI; if (state.otherCar) { state.otherCar.position.set(30,0,-60); state.otherCar.rotation.y = 0; } }
  else { state.myCar.position.set(30,0,-60); state.myCar.rotation.y = 0; if (state.otherCar) { state.otherCar.position.set(-30,0,60); state.otherCar.rotation.y = Math.PI; } }
  ensureDrivingUi();
}

const trackMarks = [], smokeParticles = []; let lastTrackTime = 0, lastSmokeTime = 0;
function addTireMark(car) {
  if (performance.now() - lastTrackTime < 55) return; lastTrackTime = performance.now();
  for (const side of [-0.78,0.78]) {
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.11,1.25), new THREE.MeshBasicMaterial({color:0x111315,transparent:true,opacity:0.30,depthWrite:false}));
    mark.rotation.x = -Math.PI/2; mark.rotation.z = car.rotation.y;
    const local = new THREE.Vector3(side,0.09,-1.35); car.localToWorld(local); mark.position.copy(local); mark.position.y = 0.09; mark.userData.life = 0;
    scene.add(mark); trackMarks.push(mark);
  }
  if (trackMarks.length > 260) { const old = trackMarks.shift(); scene.remove(old); old.geometry.dispose(); old.material.dispose(); }
}
function addSmoke(car) {
  if (performance.now() - lastSmokeTime < 70) return; lastSmokeTime = performance.now();
  for (const side of [-0.72,0.72]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22+Math.random()*0.12,7,5), new THREE.MeshBasicMaterial({color:0xd8dde0,transparent:true,opacity:0.22,depthWrite:false}));
    const local = new THREE.Vector3(side,0.38,-1.55); car.localToWorld(local); puff.position.copy(local); puff.userData.life = 0;
    puff.userData.velocity = new THREE.Vector3((Math.random()-0.5)*0.8,0.25+Math.random()*0.25,-0.7-Math.random()); scene.add(puff); smokeParticles.push(puff);
  }
}
function updateEffects(dt) {
  for (let i=trackMarks.length-1;i>=0;i--) { const mark=trackMarks[i]; mark.userData.life+=dt; mark.material.opacity=Math.max(0,0.30-mark.userData.life*0.018); if(mark.userData.life>16){scene.remove(mark);mark.geometry.dispose();mark.material.dispose();trackMarks.splice(i,1);} }
  for (let i=smokeParticles.length-1;i>=0;i--) { const puff=smokeParticles[i]; puff.userData.life+=dt; puff.position.addScaledVector(puff.userData.velocity,dt); puff.userData.velocity.multiplyScalar(Math.exp(-1.5*dt)); const life=puff.userData.life/1.15; puff.scale.setScalar(1+life*2.4); puff.material.opacity=Math.max(0,(1-life)*0.22); if(life>=1){scene.remove(puff);puff.geometry.dispose();puff.material.dispose();smokeParticles.splice(i,1);} }
}

function carHit(nextPosition) {
  if (Math.abs(nextPosition.x)>195 || Math.abs(nextPosition.z)>195) return true;
  const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(nextPosition.x,0.75,nextPosition.z),new THREE.Vector3(2.2,1.5,4.3));
  return colliders.some(collider => box.intersectsBox(collider));
}
function updateCar(dt) {
  if (!state.myCar) return;
  const k=state.keys, forward=k.KeyW||k.ArrowUp, brake=k.KeyS||k.ArrowDown;
  const steer=(k.KeyA||k.ArrowLeft?1:0)-(k.KeyD||k.ArrowRight?1:0); const handbrake=k.Space||k.ShiftLeft||k.ShiftRight;
  if(forward) state.velocity+=state.accel*dt;
  else if(brake){ if(state.velocity>1) state.velocity-=state.brakeDecel*dt; else state.velocity-=state.accel*0.5*dt; }
  else { const drag=3.2*dt*Math.sign(state.velocity); state.velocity=Math.abs(drag)>Math.abs(state.velocity)?0:state.velocity-drag; }
  state.velocity=THREE.MathUtils.clamp(state.velocity,-state.maxSpeed*0.4,state.maxSpeed);
  const speedAbs=Math.abs(state.velocity);
  if(speedAbs>0.25){const scale=THREE.MathUtils.clamp(speedAbs/18,.25,1);state.myCar.rotation.y+=steer*state.turnSpeed*dt*scale*Math.sign(state.velocity);} 
  state.lateralVelocity+=steer*speedAbs*(handbrake?0.9:0.12)*dt;
  state.lateralVelocity*=Math.exp(-(handbrake?1.1:5.6)*dt); state.lateralVelocity=THREE.MathUtils.clamp(state.lateralVelocity,-12,12);
  const forwardVector=new THREE.Vector3(0,0,1).applyQuaternion(state.myCar.quaternion); const rightVector=new THREE.Vector3(1,0,0).applyQuaternion(state.myCar.quaternion);
  const next=state.myCar.position.clone().addScaledVector(forwardVector,state.velocity*dt).addScaledVector(rightVector,state.lateralVelocity*dt);
  if(carHit(next)){
    state.collisionHits++;
    state.velocity*=-0.22; state.lateralVelocity*=-0.15;
    if(navigator.vibrate) navigator.vibrate(35);
    // Anti-stuck: after repeated impacts, restore to the latest confirmed clear position.
    if(state.collisionHits>=18 && state.lastSafePosition){ state.myCar.position.copy(state.lastSafePosition); state.velocity=0; state.lateralVelocity=0; state.collisionHits=0; }
  } else {
    state.myCar.position.copy(next); state.collisionHits=0;
    if(!state.lastSafePosition||state.myCar.position.distanceTo(state.lastSafePosition)>1.2) state.lastSafePosition=state.myCar.position.clone();
  }
  const driftAngle=Math.atan2(Math.abs(state.lateralVelocity),Math.max(speedAbs,1))*180/Math.PI;
  const drifting=speedAbs>7&&(driftAngle>9||(handbrake&&Math.abs(steer)>0));
  if(drifting){state.driftScore+=Math.max(1,Math.round((speedAbs*.16+driftAngle*.42)*dt*10));if(handbrake||driftAngle>16)addTireMark(state.myCar);if(handbrake||driftAngle>18)addSmoke(state.myCar);}
  const visual=state.myCar.userData.visualRoot;
  if(visual){const slip=THREE.MathUtils.clamp(state.lateralVelocity/Math.max(speedAbs,4),-.42,.42);visual.rotation.y+=(slip-visual.rotation.y)*Math.min(1,dt*7);visual.rotation.z+=(-steer*THREE.MathUtils.clamp(speedAbs/55,0,1)*.018-visual.rotation.z)*Math.min(1,dt*5);}
  const wheels=state.myCar.userData.wheels||[];
  for(let i=0;i<wheels.length;i++){if(i<2)wheels[i].rotation.y=steer*(handbrake?.34:.24);wheels[i].rotation.x+=speedAbs*dt/.39;}
  updateEffects(dt); updateDrivingUi(driftAngle,drifting,handbrake);
}

function updateBot(dt) {
  if(!state.botCar||!state.myCar||state.ended) return;
  const botRole=state.role==='cop'?'criminal':'cop';
  const desired=new THREE.Vector3().subVectors(state.myCar.position,state.botCar.position); desired.y=0;
  if(desired.lengthSq()<.0001)return;
  desired.normalize();
  const criminal=botRole==='criminal';
  const movementDirection=criminal?desired.clone().negate():desired;
  // Noticeably slower and more predictable than a player: no instant impossible speed.
  const botSpeed=criminal?18:20;
  const step=movementDirection.clone().multiplyScalar(botSpeed*dt);
  let next=state.botCar.position.clone().add(step);
  const boxSize=new THREE.Vector3(2.5,1.5,4.5);
  function blocked(p){const box=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(p.x,.75,p.z),boxSize);return colliders.some(c=>box.intersectsBox(c));}
  if(blocked(next)||Math.abs(next.x)>195||Math.abs(next.z)>195){
    let found=false;
    for(let i=1;i<=12;i++){const angle=i*Math.PI/6;const candidateDirection=movementDirection.clone().applyAxisAngle(new THREE.Vector3(0,1,0),(i%2?1:-1)*angle);const candidate=state.botCar.position.clone().addScaledVector(candidateDirection,botSpeed*dt);if(!blocked(candidate)&&Math.abs(candidate.x)<=195&&Math.abs(candidate.z)<=195){next=candidate;found=true;break;}}
    if(!found&&state.botLastPosition){next=state.botLastPosition.clone();state.botStuckTime+=dt*3;}
  }
  const moved=next.distanceTo(state.botCar.position);
  if(moved<0.03){state.botStuckTime+=dt;}else state.botStuckTime=Math.max(0,state.botStuckTime-dt);
  state.botCar.position.copy(next);
  state.botLastPosition=state.botLastPosition?state.botLastPosition.lerp(next,.08):next.clone();
  state.botCar.rotation.y=Math.atan2(movementDirection.x,movementDirection.z)+(criminal?Math.PI:0);
  if(state.botStuckTime>2){
    // Place the bot back on the last known clear position and give it a new direction.
    const recover=state.botLastPosition||new THREE.Vector3(0,0,criminal?-55:55);
    if(!blocked(recover))state.botCar.position.copy(recover);
    state.botStuckTime=0;
  }
}
function updateOther(dt){if(!state.otherCar)return;if(state.isBot){updateBot(dt);return;}if(state.otherTargetPos){state.otherCar.position.x+=(state.otherTargetPos.x-state.otherCar.position.x)*Math.min(1,dt*10);state.otherCar.position.z+=(state.otherTargetPos.z-state.otherCar.position.z)*Math.min(1,dt*10);const delta=state.otherTargetRot-state.otherCar.rotation.y;state.otherCar.rotation.y+=THREE.MathUtils.clamp(delta,-dt*5,dt*5);}}

function endWithoutReward(text){state.playing=false;state.ended=true;document.getElementById('gameover-text').textContent=text;document.getElementById('gameover-reward').textContent='';gameover.hidden=false;}
document.getElementById('btnRestart').addEventListener('click',()=>{if(state.myCar)scene.remove(state.myCar);if(state.otherCar)scene.remove(state.otherCar);state.myCar=null;state.otherCar=null;state.botCar=null;state.playing=false;state.isBot=false;state.roomCode=null;state.gameInitDone=false;gameover.hidden=true;menu.hidden=false;hud.style.display='none';setMessage(gameMessage,'');});

let dash,dashSpeed,dashRpm,dashGear,dashAngle,dashDrift,handbrakeButton;
function ensureDrivingUi(){if(dash)return;const style=document.createElement('style');style.textContent=`#driving-dash{position:fixed;z-index:8;right:18px;top:18px;width:240px;padding:13px 15px;border:1px solid #ffffff25;border-radius:18px;background:linear-gradient(145deg,#091522ef,#07111fe8);box-shadow:0 12px 40px #0008;backdrop-filter:blur(12px);pointer-events:none}#driving-dash .dash-top{display:flex;justify-content:space-between;color:#91a3b5;font-size:9px}.dash-speed{font-size:44px;font-weight:800;text-align:center;margin:10px}.dash-speed small{display:block;font-size:9px;color:#91a3b5}.dash-readouts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.dash-readout{padding:7px 5px;border-radius:9px;background:#ffffff09;text-align:center}.dash-readout span{display:block;color:#8ea0b3;font-size:8px}.dash-readout b{display:block;font-size:14px}.dash-rpm{height:4px;margin-top:8px;background:#ffffff15}.dash-rpm i{display:block;height:100%;width:0;background:linear-gradient(90deg,#34d399,#facc15 75%,#fb7185)}.dash-drift{display:flex;justify-content:space-between;margin-top:7px;color:#91a3b5;font-size:9px}.dash-drift b{color:#67e8f9}#handbrake-control{display:none;position:fixed;z-index:9;right:16px;bottom:112px;width:68px;height:68px;border-radius:50%;border:2px solid #fff9;background:#8b263ade;color:#fff;font-weight:800;touch-action:none}#handbrake-control.pressed{background:#e11d48;transform:scale(.94)}@media(max-width:680px){#driving-dash{right:8px;top:8px;width:196px;padding:9px 10px}.dash-speed{font-size:34px}#handbrake-control{display:block}}`;document.head.append(style);dash=document.createElement('aside');dash.id='driving-dash';dash.innerHTML=`<div class="dash-top"><span>Drive systems</span><span id="dash-mode">SPORT</span></div><div class="dash-speed"><b id="dash-speed">0</b><small>KM / H</small></div><div class="dash-readouts"><div class="dash-readout"><span>RPM</span><b id="dash-rpm">850</b></div><div class="dash-readout"><span>Передача</span><b id="dash-gear">N</b></div><div class="dash-readout"><span>Занос</span><b id="dash-angle">0°</b></div></div><div class="dash-rpm"><i id="dash-rpm-fill"></i></div><div class="dash-drift"><span id="dash-drift-mode">Сцепление</span><b id="dash-drift">0 очков</b></div>`;document.body.append(dash);dashSpeed=dash.querySelector('#dash-speed');dashRpm=dash.querySelector('#dash-rpm');dashGear=dash.querySelector('#dash-gear');dashAngle=dash.querySelector('#dash-angle');dashDrift=dash.querySelector('#dash-drift');handbrakeButton=document.createElement('button');handbrakeButton.id='handbrake-control';handbrakeButton.type='button';handbrakeButton.textContent='РУЧНИК';document.body.append(handbrakeButton);handbrakeButton.addEventListener('pointerdown',event=>{event.preventDefault();state.keys.Space=true;handbrakeButton.classList.add('pressed');handbrakeButton.setPointerCapture?.(event.pointerId);});for(const name of ['pointerup','pointercancel','lostpointercapture'])handbrakeButton.addEventListener(name,event=>{event.preventDefault();state.keys.Space=false;handbrakeButton.classList.remove('pressed');});}
function updateDrivingUi(driftAngle,drifting,handbrake){if(!dash)return;const kmh=Math.round(Math.abs(state.velocity)*3.6);dashSpeed.textContent=String(kmh);const gear=kmh<2?'N':String(Math.min(6,Math.max(1,Math.ceil(kmh/34))));dashGear.textContent=gear;const rpm=kmh<2?850:Math.min(7600,1050+(kmh%34)/34*3100+Number(gear)*280);dashRpm.textContent=String(rpm);dash.querySelector('#dash-rpm-fill').style.width=`${THREE.MathUtils.clamp((rpm-800)/6800*100,0,100)}%`;dashAngle.textContent=`${Math.round(driftAngle)}°`;dashDrift.textContent=`${state.driftScore.toLocaleString('ru-RU')} очков`;dash.querySelector('#dash-drift-mode').textContent=handbrake?'РУЧНИК':drifting?'ЗАНОС':'СЦЕПЛЕНИЕ';dash.querySelector('#dash-mode').textContent=drifting?'DRIFT':'SPORT';}

let cameraShake=0;
function updateCamera(dt){if(!state.myCar)return;const ratio=THREE.MathUtils.clamp(Math.abs(state.velocity)/state.maxSpeed,0,1);camera.fov+=(58+ratio*9-camera.fov)*Math.min(1,dt*4);camera.updateProjectionMatrix();const baseOffset=new THREE.Vector3(0,7,-14-ratio*3).applyQuaternion(state.myCar.quaternion);const lookAhead=new THREE.Vector3(0,0,7).applyQuaternion(state.myCar.quaternion).multiplyScalar(1+ratio*.8);const target=state.myCar.position.clone().add(baseOffset);camera.position.lerp(target,Math.min(1,dt*5.5));camera.lookAt(state.myCar.position.clone().add(new THREE.Vector3(0,1,0)).add(lookAhead));}

let last=performance.now();
function animate(){requestAnimationFrame(animate);const now=performance.now();const dt=Math.min((now-last)/1000,.05);last=now;if(state.playing&&state.myCar){if(!state.gameStarted){state.countdown-=dt;hud.innerHTML=`Старт через <strong>${Math.max(1,Math.ceil(state.countdown))}</strong>…`;if(state.countdown<=0)state.gameStarted=true;}else{if(state.spawnSafe){state.spawnSafeTimer-=dt;if(state.spawnSafeTimer<=0)state.spawnSafe=false;}updateCar(dt);updateOther(dt);if(state.role==='criminal')state.timeLeft-=dt;const distance=state.otherCar?state.myCar.position.distanceTo(state.otherCar.position):Infinity;const status=state.role==='criminal'?`Продержитесь: ${Math.max(0,state.timeLeft).toFixed(0)}с`:'Поймайте преступника';hud.innerHTML=`Скорость: <strong>${Math.round(Math.abs(state.velocity)*3.6)}</strong> км/ч · ${status}${state.spawnSafe?' · Защита':''}`;const payload={x:state.myCar.position.x,z:state.myCar.position.z,ry:state.myCar.rotation.y};if(state.isBot&&state.botCar){payload.botX=state.botCar.position.x;payload.botZ=state.botCar.position.z;}if(state.roomCode)socket.emit('state',payload);if(!state.spawnSafe&&state.role==='cop'&&distance<6)socket.emit('checkCapture');}updateCamera(dt);}renderer.render(scene,camera);}

function pollGamepad(){const pads=navigator.getGamepads?.()||[];const pad=pads[0];if(!pad)return;state.keys.KeyW=pad.buttons[7]?.pressed||pad.axes[1]<-.35;state.keys.KeyS=pad.buttons[6]?.pressed||pad.axes[1]>0.35;state.keys.KeyA=pad.axes[0]<-.25;state.keys.KeyD=pad.axes[0]>0.25;state.keys.Space=pad.buttons[0]?.pressed||pad.buttons[1]?.pressed;}setInterval(pollGamepad,50);
animate();
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2));});
