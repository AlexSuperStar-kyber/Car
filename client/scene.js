import * as THREE from 'three';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 50, 200);

  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 500);

  // свет
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(30, 60, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -100;
  sun.shadow.camera.right = 100;
  sun.shadow.camera.top = 100;
  sun.shadow.camera.bottom = -100;
  scene.add(sun);

  // земля
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshStandardMaterial({ color: 0x3a6b35 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // дорога (просто полоса)
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 400),
    new THREE.MeshStandardMaterial({ color: 0x333333 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.01;
  road.receiveShadow = true;
  scene.add(road);

  // разметка
  for (let z = -190; z < 200; z += 8) {
    const dash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 3),
      new THREE.MeshBasicMaterial({ color: 0xffff00 })
    );
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.02, z);
    scene.add(dash);
  }

  // немного зданий по краям
  for (let i = 0; i < 40; i++) {
    const h = 4 + Math.random() * 12;
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(4 + Math.random() * 6, h, 4 + Math.random() * 6),
      new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.1, 0.1, 0.4 + Math.random() * 0.3) })
    );
    const side = Math.random() > 0.5 ? 1 : -1;
    b.position.set(side * (12 + Math.random() * 30), h / 2, -200 + Math.random() * 400);
    b.castShadow = true;
    b.receiveShadow = true;
    scene.add(b);
  }

  return { renderer, scene, camera };
}