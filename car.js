import * as THREE from 'three';

export function createCar(color, isCop = false) {
  const group = new THREE.Group();

  // Кузов
  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    metalness: 0.7,
    roughness: 0.35,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.7, 4.2), bodyMat);
  body.position.y = 0.55;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Нижняя юбка
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.2, 4.25), skirtMat);
  skirt.position.y = 0.25;
  skirt.castShadow = true;
  group.add(skirt);

  // Капот
  const hoodMat = new THREE.MeshStandardMaterial({ color, metalness: 0.8, roughness: 0.3 });
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.15, 1.2), hoodMat);
  hood.position.set(0, 0.95, 1.4);
  hood.castShadow = true;
  group.add(hood);

  // Багажник
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.15, 1), hoodMat);
  trunk.position.set(0, 0.95, -1.6);
  trunk.castShadow = true;
  group.add(trunk);

  // Кабина (стёкла)
  const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x0a0a0a,
    metalness: 0.9,
    roughness: 0.15,
    transparent: true,
    opacity: 0.85,
  });
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.65, 1.9), cabinMat);
  cabin.position.set(0, 1.35, -0.1);
  cabin.castShadow = true;
  group.add(cabin);

  // Крыша
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.1, 1.95),
    new THREE.MeshStandardMaterial({ color, metalness: 0.8, roughness: 0.3 })
  );
  roof.position.set(0, 1.7, -0.1);
  roof.castShadow = true;
  group.add(roof);

  // Фары
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffee,
    emissive: 0xffffee,
    emissiveIntensity: 1.2,
  });
  for (const x of [-0.7, 0.7]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.1), headlightMat);
    light.position.set(x, 0.75, 2.1);
    group.add(light);
  }

  // Задние фонари
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff0000,
    emissive: 0xff0000,
    emissiveIntensity: 0.8,
  });
  for (const x of [-0.7, 0.7]) {
    const light = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.1), tailMat);
    light.position.set(x, 0.75, -2.1);
    group.add(light);
  }

  // Колёса
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.35, 16);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.9, roughness: 0.2 });
  const wheelPositions = [
    [-1, 0.4, 1.4], [1, 0.4, 1.4],
    [-1, 0.4, -1.4], [1, 0.4, -1.4],
  ];
  for (const [x, y, z] of wheelPositions) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, y, z);
    wheel.castShadow = true;
    group.add(wheel);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.37, 8),
      rimMat
    );
    rim.rotation.z = Math.PI / 2;
    rim.position.set(x, y, z);
    group.add(rim);
  }

  // Мигалка (если коп)
  if (isCop) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.15, 0.35),
      new THREE.MeshStandardMaterial({
        color: 0xff0000,
        emissive: 0xff0000,
        emissiveIntensity: 3,
      })
    );
    bar.position.set(0, 1.85, -0.1);
    group.add(bar);

    const glow = new THREE.PointLight(0xff0000, 2, 15);
    glow.position.set(0, 1.85, -0.1);
    group.add(glow);

    group.userData.bar = bar;
    group.userData.glow = glow;
  }

  return group;
}