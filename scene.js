import * as THREE from 'three';

function makeRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#303438'; ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 7000; i++) {
    const v = 25 + Math.random() * 55;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * .35})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 512, Math.random() * 2 + .5, Math.random() * 2 + .5);
  }
  ctx.fillStyle = '#d8d8c8'; ctx.fillRect(14, 0, 7, 512); ctx.fillRect(235, 0, 7, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 16; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeConcreteTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#85898a'; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const v = 90 + Math.random() * 100;
    ctx.fillStyle = `rgba(${v},${v},${v},.28)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  ctx.strokeStyle = 'rgba(65,68,70,.55)'; ctx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 64) { ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3); tex.anisotropy = 8;
  return tex;
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => ((value = (value * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function makeBuildingTexture(baseColor, seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseColor; ctx.fillRect(0, 0, 256, 512);
  const random = seededRandom(seed + 9173);

  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fillRect(x, 0, 3, 512);
  }
  for (let y = 14; y < 498; y += 24) {
    for (let x = 8; x < 248; x += 32) {
      const lit = random() > .38;
      ctx.fillStyle = '#111923'; ctx.fillRect(x - 2, y - 2, 24, 17);
      const grad = ctx.createLinearGradient(x, y, x, y + 13);
      if (lit) {
        grad.addColorStop(0, random() > .5 ? '#f6d58a' : '#bcd2df');
        grad.addColorStop(1, random() > .5 ? '#a9823d' : '#66808e');
      } else {
        grad.addColorStop(0, '#1c3043'); grad.addColorStop(1, '#0a111a');
      }
      ctx.fillStyle = grad; ctx.fillRect(x, y, 20, 13);
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x + 2, y + 2, 4, 9);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9bb7ce); scene.fog = new THREE.Fog(0x9bb7ce, 150, 480);
  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .1, 1000);
  const colliders = [];

  scene.add(new THREE.HemisphereLight(0xdcecff, 0x414b43, 1.25));
  const sun = new THREE.DirectionalLight(0xffedcf, 2.35); sun.position.set(-90, 150, 70); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = sun.shadow.camera.bottom = -150;
  sun.shadow.camera.right = sun.shadow.camera.top = 150; sun.shadow.camera.far = 400;
  sun.shadow.bias = -.00045; sun.shadow.normalBias = .025; scene.add(sun);

  const half = 200;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500,500), new THREE.MeshStandardMaterial({ color:0x51694a, roughness:1 }));
  ground.rotation.x = -Math.PI/2; ground.position.y = -.24; ground.receiveShadow = true; scene.add(ground);

  const roadTexture = makeRoadTexture();
  const roadMat = new THREE.MeshStandardMaterial({ map:roadTexture, color:0xb9bec1, roughness:.92, metalness:.02 });
  for (const [w,d] of [[400,17],[17,400]]) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w,d), roadMat); road.rotation.x = -Math.PI/2;
    road.position.y = .015; road.receiveShadow = true; scene.add(road);
  }

  const concrete = makeConcreteTexture();
  const sidewalkMat = new THREE.MeshStandardMaterial({ map:concrete, color:0xc6c5bd, roughness:.94 });
  const curbMat = new THREE.MeshStandardMaterial({ color:0x9a9c98, roughness:.88 });
  for (const axis of ['x','z']) for (const side of [-1,1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(axis==='x'?400:.55,.22,axis==='x'?.55:400), curbMat);
    curb.position.set(axis==='x'?0:side*10.4,.11,axis==='x'?side*10.4:0); curb.receiveShadow=true; scene.add(curb);
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(axis==='x'?400:3.4,axis==='x'?3.4:400), sidewalkMat);
    walk.rotation.x=-Math.PI/2; walk.position.set(axis==='x'?0:side*12.35,.055,axis==='x'?side*12.35:0); walk.receiveShadow=true; scene.add(walk);
  }

  const poleMat = new THREE.MeshStandardMaterial({ color:0x343b42, metalness:.72, roughness:.32 });
  const lampMat = new THREE.MeshStandardMaterial({ color:0xffe6a8, emissive:0xffc65a, emissiveIntensity:.32 });
  for (let z=-175; z<=175; z+=50) for (const side of [-1,1]) {
    const x=side*14.5;
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.09,.14,5.2,10),poleMat);pole.position.set(x,2.65,z);pole.castShadow=true;scene.add(pole);
    colliders.push(new THREE.Box3(new THREE.Vector3(x-.14,0,z-.14),new THREE.Vector3(x+.14,5.2,z+.14)));

    const armSide=-side;
    const arm=new THREE.Mesh(new THREE.BoxGeometry(1.55,.10,.10),poleMat);
    arm.position.set(x+armSide*.775,5.15,z);arm.castShadow=true;scene.add(arm);
    colliders.push(new THREE.Box3().setFromObject(arm));

    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.48,.13,.25),lampMat);
    lamp.position.set(x+armSide*1.55,5.08,z);lamp.castShadow=true;scene.add(lamp);
    colliders.push(new THREE.Box3().setFromObject(lamp));
  }

  const trunkMat=new THREE.MeshStandardMaterial({color:0x594638,roughness:.96});
  const leafMaterials=[0x385b43,0x466849,0x58764f].map(color=>new THREE.MeshStandardMaterial({color,roughness:1}));
  for (let z=-165;z<=165;z+=42) for (const side of [-1,1]) {
    const x=side*17.2,tz=z+(side<0?8:-8);
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.26,2.6,10),trunkMat);trunk.position.set(x,1.35,tz);trunk.castShadow=true;scene.add(trunk);
    colliders.push(new THREE.Box3(new THREE.Vector3(x-.26,0,tz-.26),new THREE.Vector3(x+.26,2.6,tz+.26)));
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(1.45,2),leafMaterials[Math.floor(Math.random()*leafMaterials.length)]);
    crown.position.set(x,3.35,tz);crown.scale.set(1,1.16,1);crown.castShadow=true;scene.add(crown);
  }

  const wallMat=new THREE.MeshStandardMaterial({map:concrete,color:0x9ba0a2,roughness:.95});
  function wall(x,z,w,d){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,6,d),wallMat);mesh.position.set(x,3,z);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
    colliders.push(new THREE.Box3().setFromObject(mesh));
  }
  wall(0,-200,404,2);wall(0,200,404,2);wall(-200,0,2,404);wall(200,0,2,404);

  const buildingColors=['#65717c','#716b68','#596b78','#77736b','#58636a','#716778'];
  function building(x,z,w,d,h,seed,collide=true){
    const tex=makeBuildingTexture(buildingColors[seed%buildingColors.length],seed+119);
    tex.repeat.set(Math.max(1,Math.round(w/8)),Math.max(1,Math.round(h/12)));
    const body=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({map:tex,roughness:.72,metalness:.16}));
    body.position.set(x,h/2,z);body.castShadow=true;body.receiveShadow=true;scene.add(body);
    if(collide)colliders.push(new THREE.Box3().setFromObject(body));

    const roof=new THREE.Mesh(new THREE.BoxGeometry(w+.8,.65,d+.8),new THREE.MeshStandardMaterial({color:0x41474c,roughness:.82}));
    roof.position.set(x,h+.32,z);roof.castShadow=true;scene.add(roof);
  }

  for(let i=0;i<18;i++){
    const angle=i/18*Math.PI*2,r=235+Math.random()*45,x=Math.cos(angle)*r,z=Math.sin(angle)*r;
    building(x,z,22+Math.random()*18,20+Math.random()*16,36+Math.random()*58,i,true);
  }
  const towerSpots=[[-120,-120],[120,-120],[-120,120],[120,120]];
  for(let i=0;i<towerSpots.length;i++){const [x,z]=towerSpots[i];building(x,z,12,12,25+Math.random()*20,i+4,true);}

  return {renderer,scene,camera,colliders,updateChunks(){},processPendingChunks(){}};
}
