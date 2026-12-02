import * as THREE from 'three';

const state = {
  car: null,
  previous: null,
  speed: 0,
  lateralSpeed: 0,
  heading: 0,
  driftScore: 0,
  peakDrift: 0,
  lastSmoke: 0,
  particles: [],
  colliders: [],
  keys: Object.create(null),
  lastHud: 0,
};

const clamp = THREE.MathUtils.clamp;
window.addEventListener('keydown', event => { state.keys[event.code] = true; });
window.addEventListener('keyup', event => { state.keys[event.code] = false; });
window.addEventListener('blur', () => { state.keys = Object.create(null); });
window.addEventListener('chase:car-created', event => {
  state.car = event.detail.car;
  state.previous = null;
  state.speed = 0;
  state.lateralSpeed = 0;
  state.heading = state.car.rotation.y;
  state.driftScore = 0;
  state.peakDrift = 0;
  state.particles.length = 0;
  ensureHud();
});

const style = document.createElement('style');
style.textContent = `
#driving-dash{position:fixed;z-index:7;top:18px;right:18px;width:268px;padding:14px 16px 13px;border:1px solid #ffffff2c;border-radius:20px;background:linear-gradient(145deg,#091522eF,#07111fe8);box-shadow:0 12px 40px #0008,inset 0 1px #ffffff12;color:#f8fafc;backdrop-filter:blur(12px);font:600 12px/1.3 Inter,system-ui,sans-serif;opacity:0;transform:translateY(-8px);transition:opacity .25s,transform .25s;pointer-events:none}
#driving-dash.active{opacity:1;transform:none}.dash-head{display:flex;justify-content:space-between;align-items:center;color:#95a9c0;letter-spacing:.13em;text-transform:uppercase;font-size:10px}.dash-status{display:flex;align-items:center;gap:6px;color:#81e6bd;letter-spacing:.08em}.dash-dot{width:7px;height:7px;border-radius:50%;background:#34d399;box-shadow:0 0 10px #34d399}.dash-gauge{height:120px;position:relative;margin:0 auto -2px;width:220px}.dash-gauge svg{width:100%;height:100%;overflow:visible}.gauge-track{fill:none;stroke:#ffffff17;stroke-width:11;stroke-linecap:round}.gauge-progress{fill:none;stroke:#45d5ff;stroke-width:11;stroke-linecap:round;filter:drop-shadow(0 0 5px #45d5ff88);transition:stroke-dashoffset .12s,stroke .2s}.gauge-tick{stroke:#ffffff54;stroke-width:1.5}.gauge-needle{stroke:#f8fafc;stroke-width:2.5;stroke-linecap:round;filter:drop-shadow(0 0 4px #ffffffaa)}.gauge-hub{fill:#fff;stroke:#0b1522;stroke-width:3}.dash-speed{position:absolute;left:0;right:0;bottom:0;text-align:center;font-size:43px;line-height:.95;font-weight:800;letter-spacing:-.06em;font-variant-numeric:tabular-nums;text-shadow:0 2px 16px #000}.dash-unit{font-size:10px;color:#97a9bb;letter-spacing:.2em;text-transform:uppercase;margin-top:6px}.dash-readouts{display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;margin-top:11px}.dash-readout{padding:8px 7px;border-radius:11px;background:#ffffff09;border:1px solid #ffffff0d}.dash-label{color:#8193a6;text-transform:uppercase;font-size:9px;letter-spacing:.1em}.dash-value{font-size:16px;font-weight:750;margin-top:3px;font-variant-numeric:tabular-nums}.dash-gear{color:#facc15}.dash-rpm{height:4px;margin-top:10px;border-radius:8px;background:#ffffff14;overflow:hidden}.dash-rpm>i{display:block;width:0;height:100%;border-radius:8px;background:linear-gradient(90deg,#35d399 0 65%,#facc15 65% 85%,#fb7185 85%);transition:width .12s}.dash-drift{display:flex;justify-content:space-between;align-items:center;margin-top:9px;color:#8193a6;font-size:10px;text-transform:uppercase;letter-spacing:.1em}.dash-drift b{color:#a5f3fc;font-size:12px;font-variant-numeric:tabular-nums}.dash-handbrake{display:none;position:fixed;right:22px;bottom:26px;z-index:8;width:72px;height:72px;border:2px solid #ffffff8a;border-radius:50%;background:#881f35d9;color:white;font:800 12px/1 system-ui;letter-spacing:.08em;box-shadow:0 5px 22px #0008;touch-action:none;user-select:none}.dash-handbrake.pressed{background:#e11d48;transform:scale(.94);box-shadow:0 0 24px #fb456c88}@media(max-width:680px){#driving-dash{top:10px;right:10px;width:210px;padding:10px 11px;border-radius:16px}.dash-gauge{width:178px;height:96px}.dash-speed{font-size:35px}.dash-readouts{gap:5px;margin-top:8px}.dash-readout{padding:6px}.dash-value{font-size:14px}.dash-rpm{margin-top:7px}.dash-handbrake{display:block;right:16px;bottom:100px;width:64px;height:64px}}
`;
document.head.append(style);

let dash;
let speedNumber;
let rpmFill;
let gearNumber;
let driftNumber;
let driftStatus;
let gaugeProgress;
let needle;
let handbrakeButton;
const gaugeLength = 243;
function ensureHud() {
  if (dash) return;
  dash = document.createElement('aside');
  dash.id = 'driving-dash';
  dash.setAttribute('aria-label', 'Спидометр и приборы автомобиля');
  dash.innerHTML = `
    <div class="dash-head"><span>DRIVE SYSTEMS</span><span class="dash-status"><i class="dash-dot"></i><span id="dash-mode">READY</span></span></div>
    <div class="dash-gauge"><svg viewBox="0 0 220 124" aria-hidden="true">
      <path class="gauge-track" d="M22 105 A88 88 0 0 1 198 105" />
      <path class="gauge-progress" id="gauge-progress" d="M22 105 A88 88 0 0 1 198 105" />
      <g id="gauge-ticks"></g><line class="gauge-needle" id="gauge-needle" x1="110" y1="105" x2="110" y2="35"/><circle class="gauge-hub" cx="110" cy="105" r="6" />
    </svg><div class="dash-speed"><span id="dash-speed">0</span><div class="dash-unit">km / h</div></div></div>
    <div class="dash-readouts"><div class="dash-readout"><div class="dash-label">Обороты</div><div class="dash-value"><span id="dash-rpm">850</span> <small style="font-size:9px;color:#93a4b7">RPM</small></div></div><div class="dash-readout"><div class="dash-label">Передача</div><div class="dash-value dash-gear" id="dash-gear">N</div></div><div class="dash-readout"><div class="dash-label">Занос</div><div class="dash-value" id="dash-angle">0°</div></div></div>
    <div class="dash-rpm"><i id="dash-rpm-fill"></i></div>
    <div class="dash-drift"><span id="dash-drift-mode">Сцепление</span><b id="dash-drift">0 очков</b></div>`;
  document.body.append(dash);
  speedNumber = dash.querySelector('#dash-speed');
  rpmFill = dash.querySelector('#dash-rpm-fill');
  gearNumber = dash.querySelector('#dash-gear');
  driftNumber = dash.querySelector('#dash-drift');
  driftStatus = dash.querySelector('#dash-drift-mode');
  gaugeProgress = dash.querySelector('#gauge-progress');
  needle = dash.querySelector('#gauge-needle');
  const ticks = dash.querySelector('#gauge-ticks');
  for (let i = 0; i <= 8; i++) {
    const angle = (-180 + i * 22.5) * Math.PI / 180;
    const x1 = 110 + Math.cos(angle) * 76;
    const y1 = 105 + Math.sin(angle) * 76;
    const x2 = 110 + Math.cos(angle) * 84;
    const y2 = 105 + Math.sin(angle) * 84;
    const tick = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    tick.setAttribute('x1', x1); tick.setAttribute('y1', y1); tick.setAttribute('x2', x2); tick.setAttribute('y2', y2); tick.setAttribute('class', 'gauge-tick');
    ticks.append(tick);
  }
  handbrakeButton = document.createElement('button');
  handbrakeButton.type = 'button';
  handbrakeButton.className = 'dash-handbrake';
  handbrakeButton.textContent = 'HANDBRAKE';
  handbrakeButton.setAttribute('aria-label', 'Ручной тормоз для дрифта');
  document.body.append(handbrakeButton);
  const release = event => { event.preventDefault(); state.keys.Space = false; handbrakeButton.classList.remove('pressed'); };
  handbrakeButton.addEventListener('pointerdown', event => { event.preventDefault(); state.keys.Space = true; handbrakeButton.classList.add('pressed'); handbrakeButton.setPointerCapture?.(event.pointerId); });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) handbrakeButton.addEventListener(name, release);
}

function isHandbrake() { return !!(state.keys.Space || state.keys.ShiftLeft || state.keys.ShiftRight); }
function getSteer() {
  return (state.keys.KeyA || state.keys.ArrowLeft ? 1 : 0) - (state.keys.KeyD || state.keys.ArrowRight ? 1 : 0);
}
function collidesAt(position, car) {
  if (Math.abs(position.x) > 195 || Math.abs(position.z) > 195) return true;
  const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(position.x, 0.75, position.z), new THREE.Vector3(2.2, 1.5, 4.3));
  const scene = car.parent;
  if (!scene) return false;
  const raycaster = new THREE.Raycaster();
  const from = car.position.clone().add(new THREE.Vector3(0, 0.8, 0));
  const delta = new THREE.Vector3(position.x - car.position.x, 0, position.z - car.position.z);
  const distance = delta.length();
  if (distance > 0.001) {
    raycaster.set(from, delta.normalize());
    raycaster.far = distance + 1.4;
    const hit = raycaster.intersectObjects(scene.children, true).some(intersection => {
      let object = intersection.object;
      while (object) { if (object === car) return false; object = object.parent; }
      return intersection.distance < raycaster.far;
    });
    if (hit) return true;
  }
  // Use world-space obstacle boxes when the scene supplies colliders on the renderer scene.
  return !!scene.userData?.colliders?.some(collider => box.intersectsBox(collider));
}

function spawnSmoke(car, now, intensity) {
  if (now - state.lastSmoke < 65) return;
  state.lastSmoke = now;
  const scene = car.parent;
  if (!scene) return;
  const material = new THREE.MeshBasicMaterial({ color: 0xcbd5d8, transparent: true, opacity: 0.22 + intensity * 0.035, depthWrite: false, roughness: 1 });
  for (const side of [-1, 1]) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22 + Math.random() * 0.16, 7, 6), material.clone());
    const local = new THREE.Vector3(side * 0.72, 0.34, -1.65);
    puff.position.copy(car.localToWorld(local));
    puff.userData.life = 0;
    puff.userData.duration = 0.65 + Math.random() * 0.45;
    puff.userData.velocity = new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.35 + Math.random() * 0.45, -1.2 - Math.random() * 1.5);
    scene.add(puff);
    state.particles.push(puff);
  }
}

function updateDrift(dt, now) {
  const car = state.car;
  if (!car || !car.parent) {
    dash?.classList.remove('active');
    return;
  }
  dash?.classList.add('active');
  const position = car.position;
  if (!state.previous) state.previous = position.clone();
  const frameSpeed = position.distanceTo(state.previous) / Math.max(dt, 0.001);
  state.speed += (frameSpeed - state.speed) * Math.min(1, dt * 5);
  state.previous.copy(position);

  const steer = getSteer();
  const handbrake = isHandbrake();
  const forwardSpeed = Math.max(state.speed, 0.5);
  const angle = car.rotation.y;
  const right = new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle));
  // Lateral momentum builds naturally through a turn; handbrake sharply reduces rear grip.
  const turnGrip = handbrake ? 1 : 0.24;
  state.lateralSpeed += steer * forwardSpeed * turnGrip * dt;
  if (handbrake && Math.abs(steer) > 0 && forwardSpeed > 4) state.lateralSpeed += steer * forwardSpeed * 0.48 * dt;
  const grip = handbrake ? 1.05 : 5.2;
  state.lateralSpeed *= Math.exp(-grip * dt);
  state.lateralSpeed = clamp(state.lateralSpeed, -13, 13);

  const lateralStep = right.multiplyScalar(state.lateralSpeed * dt);
  const proposed = position.clone().add(lateralStep);
  if (lateralStep.lengthSq() > 0.000002 && collidesAt(proposed, car)) {
    state.lateralSpeed *= -0.12;
  } else {
    position.x = clamp(proposed.x, -195, 195);
    position.z = clamp(proposed.z, -195, 195);
  }

  const driftAngle = Math.atan2(Math.abs(state.lateralSpeed), Math.max(forwardSpeed, 1)) * 180 / Math.PI;
  const isDrifting = forwardSpeed > 7 && (driftAngle > 8 || (handbrake && Math.abs(steer) > 0));
  const visual = car.userData.visualRoot;
  if (visual) {
    const yawSlip = clamp(state.lateralSpeed / Math.max(forwardSpeed, 4), -0.42, 0.42);
    visual.rotation.y += (yawSlip - visual.rotation.y) * Math.min(1, dt * 7);
  }
  const wheels = car.userData.wheels || [];
  const wheelSteer = steer * (handbrake ? 0.34 : 0.24);
  for (let i = 0; i < wheels.length; i++) {
    if (i < 2) wheels[i].rotation.y = wheelSteer;
    wheels[i].rotation.x += forwardSpeed * dt / 0.39;
  }

  if (isDrifting) {
    state.driftScore += Math.max(1, Math.round((forwardSpeed * 0.16 + driftAngle * 0.42) * dt * 10));
    state.peakDrift = Math.max(state.peakDrift, driftAngle);
    if (handbrake || driftAngle > 15) spawnSmoke(car, now, driftAngle);
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const puff = state.particles[i];
    puff.userData.life += dt;
    puff.position.addScaledVector(puff.userData.velocity, dt);
    puff.userData.velocity.multiplyScalar(Math.exp(-1.3 * dt));
    const life = puff.userData.life / puff.userData.duration;
    puff.scale.setScalar(1 + life * 2.2);
    puff.material.opacity = Math.max(0, (1 - life) * 0.28);
    if (life >= 1) {
      puff.parent?.remove(puff);
      puff.geometry.dispose();
      puff.material.dispose();
      state.particles.splice(i, 1);
    }
  }

  if (now - state.lastHud > 75) {
    state.lastHud = now;
    renderHud(forwardSpeed, driftAngle, handbrake, isDrifting);
  }
}

function renderHud(speed, angle, handbrake, drifting) {
  if (!dash) return;
  const kmh = Math.round(speed * 3.6);
  const normalized = clamp(kmh / 240, 0, 1);
  speedNumber.textContent = String(kmh);
  const offset = gaugeLength * (1 - normalized);
  gaugeProgress.style.strokeDasharray = `${gaugeLength}`;
  gaugeProgress.style.strokeDashoffset = `${offset}`;
  gaugeProgress.style.stroke = kmh > 190 ? '#fb7185' : kmh > 130 ? '#facc15' : '#45d5ff';
  needle.setAttribute('transform', `rotate(${-90 + normalized * 180} 110 105)`);
  const gear = kmh < 2 ? 'N' : String(Math.min(6, Math.max(1, Math.ceil(kmh / 34))));
  gearNumber.textContent = gear;
  const rpm = kmh < 2 ? 850 + Math.round(Math.abs(state.lateralSpeed) * 10) : Math.min(7600, 1050 + (kmh % 34) / 34 * 3100 + Number(gear) * 280);
  dash.querySelector('#dash-rpm').textContent = String(rpm);
  rpmFill.style.width = `${clamp((rpm - 800) / 6800 * 100, 0, 100)}%`;
  dash.querySelector('#dash-angle').textContent = `${Math.round(angle)}°`;
  driftNumber.textContent = `${state.driftScore.toLocaleString('ru-RU')} очков`;
  driftStatus.textContent = handbrake ? 'Ручник' : drifting ? 'ЗАНОС' : 'Сцепление';
  driftStatus.style.color = handbrake ? '#fb7185' : drifting ? '#67e8f9' : '';
  dash.querySelector('#dash-mode').textContent = drifting ? 'DRIFT' : 'SPORT';
  dash.querySelector('.dash-dot').style.background = drifting ? '#67e8f9' : '#34d399';
  dash.querySelector('.dash-dot').style.boxShadow = drifting ? '0 0 10px #67e8f9' : '0 0 10px #34d399';
}

let lastFrame = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - lastFrame) / 1000, 0.04);
  lastFrame = now;
  updateDrift(dt, now);
}
requestAnimationFrame(frame);
