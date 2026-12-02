import * as THREE from 'three';

function makeAsphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#292d31';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 10000; i++) {
    const shade = Math.floor(35 + Math.random() * 45);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${Math.random() * 0.38})`;
    const size = Math.random() * 2 + 0.4;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 10);
  texture.anisotropy = 4;
  return texture;
}

function makeConcreteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#777b7e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2800; i++) {
    const shade = Math.floor(90 + Math.random() * 90);
    ctx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, Math.random() * 2 + 1, Math.random() * 2 + 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function makeBuildingTexture(baseColor, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let x = 0; x < canvas.width; x += 32) {
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.fillRect(x, 0, 3, canvas.height);
  }
  let value = seed || 1;
  const random = () => { value = (value * 1664525 + 1013904223) >>> 0; return value / 4294967296; };
  for (let y = 16; y < 500; y += 24) {
    for (let x = 10; x < 250; x += 32) {
      ctx.fillStyle = '#17222e';
      ctx.fillRect(x, y, 22, 15);
      const lit = random() > 0.42;
      ctx.fillStyle = lit ? (random() > 0.55 ? '#f5cb79' : '#c9d8e6') : '#26394b';
      ctx.fillRect(x + 2, y + 2, 18, 11);
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillRect(x + 3, y + 3, 4, 8);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bb7ce);
  scene.fog = new THREE.Fog(0x9bb7ce, 150, 480);
  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 1000);
  const colliders = [];

  scene.add(new THREE.HemisphereLight(0xdcecff, 0x414b43, 1.25));
  const sun = new THREE.DirectionalLight(0xffedcf, 2.35);
  sun.position.set(-90, 150, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -150;
  sun.shadow.camera.right = 150;
  sun.shadow.camera.top = 150;
  sun.shadow.camera.bottom = -150;
  sun.shadow.camera.far = 400;
  sun.shadow.bias = -0.00045;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);

  const arenaSize = 400;
  const half = arenaSize / 2;
  const asphalt = makeAsphaltTexture();
  const concrete = makeConcreteTexture();
  const grass = new THREE.MeshStandardMaterial({ color: 0x51694a, roughness: 1 });
  const roadMat = new THREE.MeshStandardMaterial({ map: asphalt, color: 0xb9bec1, roughness: 0.92, metalness: 0.02 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: concrete, color: 0xc6c5bd, roughness: 0.94 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x9a9c98, roughness: 0.88 });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(arenaSize + 100, arenaSize + 100), grass);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.24;
  ground.receiveShadow = true;
  scene.add(ground);

  // Broad cross streets with raised sidewalks and separate curbs.
  for (const [width, depth] of [[arenaSize, 17], [17, arenaSize]]) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.015;
    road.receiveShadow = true;
    scene.add(road);
  }
  for (const axis of ['x', 'z']) {
    for (const side of [-1, 1]) {
      const x = axis === 'x' ? 0 : side * 10.4;
      const z = axis === 'x' ? side * 10.4 : 0;
      const curb = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? arenaSize : 0.55, 0.22, axis === 'x' ? 0.55 : arenaSize), curbMat);
      curb.position.set(x, 0.11, z);
      curb.castShadow = true;
      curb.receiveShadow = true;
      scene.add(curb);
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(axis === 'x' ? arenaSize : 3.4, axis === 'x' ? 3.4 : arenaSize), sidewalkMat);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(axis === 'x' ? 0 : side * 12.35, 0.055, axis === 'x' ? side * 12.35 : 0);
      walk.receiveShadow = true;
      scene.add(walk);
    }
  }

  const lineMat = new THREE.MeshStandardMaterial({ color: 0xe8dfc7, roughness: 0.85, emissive: 0x16140f });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe8b84e, roughness: 0.8, emissive: 0x211505 });
  function roadMark(w, d, x, z, material) {
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(x, 0.04, z);
    mark.renderOrder = 2;
    scene.add(mark);
  }
  // Double center line and lane dividers.
  for (let p = -half + 12; p < half - 12; p += 16) {
    roadMark(0.16, 7, -0.22, p, yellowMat);
    roadMark(0.16, 7, 0.22, p, yellowMat);
    roadMark(7, 0.16, p, -0.22, yellowMat);
    roadMark(7, 0.16, p, 0.22, yellowMat);
    roadMark(0.10, 7, -4.5, p, lineMat);
    roadMark(0.10, 7, 4.5, p, lineMat);
    roadMark(7, 0.10, p, -4.5, lineMat);
    roadMark(7, 0.10, p, 4.5, lineMat);
  }
  // Crosswalks at both intersections.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const offset = -5.2 + i * 1.48;
      roadMark(0.72, 4.2, offset, sign * 11.6, lineMat);
      roadMark(4.2, 0.72, sign * 11.6, offset, lineMat);
    }
  }

  // Manhole covers and storm drains add small street-level details without gameplay collision changes.
  const iron = new THREE.MeshStandardMaterial({ color: 0x343a3e, metalness: 0.72, roughness: 0.63 });
  const manholeGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.035, 20);
  const manholeRingGeo = new THREE.TorusGeometry(0.38, 0.025, 5, 20);
  for (const [x, z] of [[-7, 35], [7, -39], [-38, -7], [42, 7], [0, 73], [0, -89]]) {
    const cover = new THREE.Mesh(manholeGeo, iron);
    cover.position.set(x, 0.07, z);
    cover.receiveShadow = true;
    scene.add(cover);
    const ring = new THREE.Mesh(manholeRingGeo, curbMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.092, z);
    scene.add(ring);
  }

  // Streetlights, trees and small urban furniture along the road.
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x343b42, metalness: 0.72, roughness: 0.32 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe6a8, emissive: 0xffc65a, emissiveIntensity: 0.32, roughness: 0.3 });
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 5.2, 8);
  const armGeo = new THREE.CylinderGeometry(0.065, 0.065, 1.55, 7);
  const lampGeo = new THREE.BoxGeometry(0.48, 0.13, 0.25);
  for (let z = -175; z <= 175; z += 50) {
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(side * 14.5, 2.65, z);
      pole.castShadow = true;
      scene.add(pole);
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(side * 13.8, 5.15, z);
      scene.add(arm);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(side * 13.05, 5.08, z);
      scene.add(lamp);
    }
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x594638, roughness: 0.96 });
  const leafMats = [0x385b43, 0x466849, 0x58764f].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.6, 7);
  const crownGeo = new THREE.IcosahedronGeometry(1.45, 1);
  for (let z = -165; z <= 165; z += 42) {
    for (const side of [-1, 1]) {
      const x = side * 17.2;
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(x, 1.35, z + (side < 0 ? 8 : -8));
      trunk.castShadow = true;
      scene.add(trunk);
      const crown = new THREE.Mesh(crownGeo, leafMats[Math.floor(Math.random() * leafMats.length)]);
      crown.position.set(x, 3.35, trunk.position.z);
      crown.scale.set(1, 1.16, 1);
      crown.castShadow = true;
      scene.add(crown);
    }
  }

  // Concrete perimeter walls and collision boxes are unchanged in footprint.
  const wallMat = new THREE.MeshStandardMaterial({ map: concrete, color: 0x9ba0a2, roughness: 0.95 });
  function createWall(x, z, width, depth) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 6, depth), wallMat);
    wall.position.set(x, 3, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
    colliders.push(new THREE.Box3().setFromObject(wall));
    const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.22, depth + 0.3), curbMat);
    cap.position.set(x, 6.1, z);
    cap.castShadow = true;
    scene.add(cap);
  }
  createWall(0, -half, arenaSize + 4, 2);
  createWall(0, half, arenaSize + 4, 2);
  createWall(-half, 0, 2, arenaSize);
  createWall(half, 0, 2, arenaSize);

  const buildingColors = ['#65717c', '#716b68', '#596b78', '#77736b', '#58636a', '#716778'];
  function createBuilding(x, z, w, d, h, seed) {
    const tex = makeBuildingTexture(buildingColors[seed % buildingColors.length], seed + 17);
    tex.repeat.set(Math.max(1, Math.round(w / 9)), Math.max(1, Math.round(h / 24)));
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.16 }));
    body.position.set(x, h / 2, z);
    body.castShadow = true;
    body.receiveShadow = true;
    scene.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.65, d + 0.8), new THREE.MeshStandardMaterial({ color: 0x41474c, roughness: 0.82 }));
    roof.position.set(x, h + 0.32, z);
    roof.castShadow = true;
    scene.add(roof);
    if (h > 48) {
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 7, 6), poleMat);
      antenna.position.set(x, h + 4, z);
      scene.add(antenna);
    }
  }
  // Background skyline outside the arena perimeter.
  for (let i = 0; i < 18; i++) {
    const angle = i / 18 * Math.PI * 2;
    const radius = half + 35 + Math.random() * 45;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    createBuilding(x, z, 22 + Math.random() * 18, 20 + Math.random() * 16, 36 + Math.random() * 58, i);
  }

  // Four visible high-rise obstacles retain their original collision footprint.
  const towerSpots = [[-120, -120], [120, -120], [-120, 120], [120, 120]];
  for (let i = 0; i < towerSpots.length; i++) {
    const [x, z] = towerSpots[i];
    const w = 12;
    const d = 12;
    const h = 25 + Math.random() * 20;
    createBuilding(x, z, w, d, h, i + 4);
    colliders.push(new THREE.Box3(
      new THREE.Vector3(x - w / 2, 0, z - d / 2),
      new THREE.Vector3(x + w / 2, h, z + d / 2),
    ));
  }

  // Keep the existing scene API for the game loop.
  function updateChunks() {}
  function processPendingChunks() {}
  return { renderer, scene, camera, colliders, updateChunks, processPendingChunks };
}
