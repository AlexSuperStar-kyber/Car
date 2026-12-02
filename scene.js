import * as THREE from 'three';

// Текстура асфальта
function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#2e2e2e';
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 5000; i++) {
    const v = Math.random() * 50 + 20;
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }

  ctx.fillStyle = '#e5e5e5';
  ctx.fillRect(14, 0, 8, 512);
  ctx.fillRect(234, 0, 8, 512);

  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    let x = Math.random() * 256;
    let y = Math.random() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 30;
      y += (Math.random() - 0.5) * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 16;
  return tex;
}

// Текстура бетона (стены арены)
function makeWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 8000; i++) {
    const v = Math.random() * 60 + 80;
    ctx.fillStyle = `rgba(${v},${v},${v},0.4)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  ctx.strokeStyle = 'rgba(40,40,40,0.7)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 512; y += 128) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }
  for (let x = 0; x < 512; x += 128) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// Текстура высотки (окна с подсветкой)
function makeSkyscraperTexture(baseColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1024; // выше — больше окон
  const ctx = c.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 1024);

  // Вертикальные полосы для фактуры
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
    ctx.fillRect(Math.random() * 256, 0, 2, 1024);
  }

  // Окна 4 x 20
  const cols = 4, rows = 20, pad = 6;
  const w = (256 - pad * (cols + 1)) / cols;
  const h = (1024 - pad * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = pad + col * (w + pad);
      const y = pad + r * (h + pad);

      // Рама
      ctx.fillStyle = '#0a0a0a';
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);

      // Стекло с градиентом
      const lit = Math.random() > 0.35;
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      if (lit) {
        grad.addColorStop(0, '#fff0b0');
        grad.addColorStop(1, '#c99230');
      } else {
        grad.addColorStop(0, '#1a2a40');
        grad.addColorStop(1, '#0a0f1a');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Блик
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.3})`;
      ctx.fillRect(x, y, w * 0.3, h * 0.4);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();

  // Небо (градиент)
  const skyGeo = new THREE.SphereGeometry(600, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color(0x3a7bd5) },
      bottomColor: { value: new THREE.Color(0xc9e5ff) },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y;
        gl_FragColor = vec4(mix(bottomColor, topColor, max(h, 0.0)), 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
  scene.fog = new THREE.Fog(0xc9e5ff, 180, 500);

  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);

  // Свет
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.9));
  const sun = new THREE.DirectionalLight(0xfff2d0, 2.3);
  sun.position.set(80, 140, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -150;
  sun.shadow.camera.right = 150;
  sun.shadow.camera.top = 150;
  sun.shadow.camera.bottom = -150;
  sun.shadow.camera.far = 400;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  // ===== АРЕНА =====
  const ARENA_SIZE = 400;
  const HALF = ARENA_SIZE / 2;
  const colliders = [];

  // Земля
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_SIZE + 60, ARENA_SIZE + 60),
    new THREE.MeshStandardMaterial({ color: 0x3d6b46, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Дорога (крест)
  const roadTex = makeRoadTexture();
  roadTex.repeat.set(1, 1);

  const roadH = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_SIZE, 16),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.9 })
  );
  roadH.rotation.x = -Math.PI / 2;
  roadH.position.y = 0.05;
  roadH.receiveShadow = true;
  scene.add(roadH);

  const roadV = new THREE.Mesh(
    new THREE.PlaneGeometry(16, ARENA_SIZE),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.9 })
  );
  roadV.rotation.x = -Math.PI / 2;
  roadV.position.y = 0.05;
  roadV.receiveShadow = true;
  scene.add(roadV);

  // Разметка
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, depthWrite: false });
  const dashGeo = new THREE.PlaneGeometry(0.5, 4);
  for (let z = -HALF + 10; z < HALF - 10; z += 15) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.1, z);
    dash.renderOrder = 2;
    scene.add(dash);
  }
  const dashRotated = new THREE.PlaneGeometry(4, 0.5);
  for (let x = -HALF + 10; x < HALF - 10; x += 15) {
    const dash = new THREE.Mesh(dashRotated, dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, 0.1, 0);
    dash.renderOrder = 2;
    scene.add(dash);
  }

  // ===== СТЕНЫ АРЕНЫ =====
  const wallTex = makeWallTexture();
  const WALL_HEIGHT = 6;
  const WALL_THICKNESS = 2;

  function createWall(x, z, width, depth) {
    const tex = wallTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, Math.round(width / 8)), Math.max(1, Math.round(WALL_HEIGHT / 4)));

    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(width, WALL_HEIGHT, depth),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })
    );
    wall.position.set(x, WALL_HEIGHT / 2, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);

    const box = new THREE.Box3().setFromObject(wall);
    colliders.push(box);
  }

  createWall(0, -HALF, ARENA_SIZE + WALL_THICKNESS * 2, WALL_THICKNESS);
  createWall(0, HALF, ARENA_SIZE + WALL_THICKNESS * 2, WALL_THICKNESS);
  createWall(-HALF, 0, WALL_THICKNESS, ARENA_SIZE);
  createWall(HALF, 0, WALL_THICKNESS, ARENA_SIZE);

  // ===== ВЫСОТКИ ЗА СТЕНАМИ (декорации) =====
  const buildingColors = ['#7c7484', '#5b6b7c', '#8a7a6a', '#6a7a6a', '#7a6a7a', '#8a7a7a', '#4b5a6c'];

  function createSkyscraper(x, z, w, d, h) {
    const colorBase = buildingColors[Math.floor(Math.random() * buildingColors.length)];
    const tex = makeSkyscraperTexture(colorBase);
    tex.repeat.set(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 12)));

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.7,
      metalness: 0.2,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    body.position.set(x, h / 2, z);
    body.castShadow = true;
    body.receiveShadow = true;
    scene.add(body);

    // Крыша-карниз
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1, 1.5, d + 1),
      new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.7 })
    );
    roof.position.set(x, h + 0.75, z);
    roof.castShadow = true;
    scene.add(roof);

    // Антенна (для самых высоких)
    if (h > 40) {
      const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.8 })
      );
      antenna.position.set(x, h + 5, z);
      scene.add(antenna);
    }
  }

  // За стенами (по периметру, снаружи)
  const OUTSIDE_OFFSET = HALF + 30;
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const r = (HALF + 30) + Math.random() * 40;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const w = 20 + Math.random() * 15;
    const d = 20 + Math.random() * 15;
    const h = 40 + Math.random() * 60;
    createSkyscraper(x, z, w, d, h);
  }

  // Внутри арены — 4 башни-препятствия по углам
  const INNER_TOWER_POS = [
  { x: -HALF * 0.6, z: -HALF * 0.6 },
  { x: HALF * 0.6, z: -HALF * 0.6 },
  { x: -HALF * 0.6, z: HALF * 0.6 },
  { x: HALF * 0.6, z: HALF * 0.6 },
];

  for (const pos of INNER_TOWER_POS) {
    const w = 12;
    const d = 12;
    const h = 25 + Math.random() * 20;
    createSkyscraper(pos.x, pos.z, w, d, h);

    // Коллайдер для башни внутри арены
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ visible: false })
    );
    body.position.set(pos.x, h / 2, pos.z);
    const box = new THREE.Box3().setFromObject(body);
    colliders.push(box);
  }

  // Заглушки для совместимости
  function updateChunks() {}
  function processPendingChunks() {}

  return { renderer, scene, camera, colliders, updateChunks, processPendingChunks };
}