import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createCar(color, isCop = false) {
  const car = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.68, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.16 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x111820, metalness: 0.35, roughness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc6d0d8, metalness: 0.95, roughness: 0.18 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x142a3b, metalness: 0.28, roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.94 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x101215, roughness: 0.92 });
  const headlight = new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffd879, emissiveIntensity: 1.6, roughness: 0.2 });
  const taillight = new THREE.MeshStandardMaterial({ color: 0xd20c22, emissive: 0x9e0015, emissiveIntensity: 1.8, roughness: 0.25 });

  function add(geometry, material, position, parent = car, castShadow = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function rounded(w, h, d, radius = 0.08) {
    return new RoundedBoxGeometry(w, h, d, 3, radius);
  }

  // Low, sculpted body with separate bonnet, boot and bumpers.
  add(rounded(1.98, 0.42, 4.16, 0.13), trim, [0, 0.48, 0]);
  add(rounded(1.94, 0.52, 3.92, 0.16), paint, [0, 0.72, 0]);
  add(rounded(1.84, 0.2, 1.24, 0.1), paint, [0, 0.99, 1.28]);
  add(rounded(1.83, 0.2, 0.82, 0.09), paint, [0, 0.99, -1.52]);
  add(rounded(2.02, 0.18, 0.18, 0.06), trim, [0, 0.5, 2.08]);
  add(rounded(2.02, 0.18, 0.18, 0.06), trim, [0, 0.5, -2.08]);
  add(rounded(0.94, 0.28, 0.035, 0.04), trim, [0, 0.71, 2.19], car, false);
  for (let i = 0; i < 7; i++) add(rounded(0.07, 0.018, 0.04, 0.008), chrome, [-0.31 + i * 0.105, 0.72, 2.215], car, false);

  // Glasshouse, roof and individual pillars give the cabin a readable silhouette.
  add(rounded(1.57, 0.68, 1.96, 0.13), glass, [0, 1.28, -0.12], car, false);
  add(rounded(1.49, 0.12, 1.68, 0.08), paint, [0, 1.66, -0.13]);
  for (const x of [-0.78, 0.78]) {
    add(rounded(0.09, 0.7, 0.1, 0.035), paint, [x, 1.28, 0.76]);
    add(rounded(0.09, 0.68, 0.1, 0.035), paint, [x, 1.28, -0.95]);
    add(rounded(0.07, 0.52, 0.08, 0.025), trim, [x * 1.015, 1.28, -0.08], car, false);
    // Mirrors
    add(rounded(0.2, 0.12, 0.24, 0.05), paint, [x * 1.12, 1.24, 0.69]);
    add(rounded(0.045, 0.1, 0.08, 0.02), chrome, [x * 1.02, 1.12, 0.71], car, false);
    // Door handles and lower chrome sill
    add(rounded(0.035, 0.045, 0.22, 0.018), chrome, [x * 1.005, 0.91, -0.54], car, false);
    add(rounded(0.045, 0.07, 2.25, 0.02), chrome, [x * 0.96, 0.48, 0], car, false);
  }

  // Windscreen and rear glass highlights.
  const windshieldMat = new THREE.MeshStandardMaterial({ color: 0x8db5cb, metalness: 0.18, roughness: 0.15, transparent: true, opacity: 0.56 });
  add(new THREE.PlaneGeometry(1.34, 0.48), windshieldMat, [0, 1.34, 0.91], car, false).rotation.x = -0.24;
  add(new THREE.PlaneGeometry(1.3, 0.43), windshieldMat, [0, 1.34, -1.14], car, false).rotation.x = 0.25;

  // Wheel wells, rubber tires and detailed alloy rims. Forward is +Z.
  const wheels = [];
  const wheelPositions = [[-0.98, 0.4, 1.34], [0.98, 0.4, 1.34], [-0.98, 0.4, -1.34], [0.98, 0.4, -1.34]];
  const tireGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.34, 28);
  const rimGeo = new THREE.CylinderGeometry(0.255, 0.255, 0.355, 24);
  const hubGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.37, 16);
  for (const [x, y, z] of wheelPositions) {
    const wheel = new THREE.Group();
    wheel.position.set(x, y, z);
    car.add(wheel);
    const rubber = add(tireGeo, tire, [0, 0, 0], wheel);
    rubber.rotation.z = Math.PI / 2;
    const outer = Math.sign(x);
    const rim = add(rimGeo, chrome, [outer * 0.018, 0, 0], wheel);
    rim.rotation.z = Math.PI / 2;
    const hub = add(hubGeo, trim, [outer * 0.03, 0, 0], wheel);
    hub.rotation.z = Math.PI / 2;
    for (let spoke = 0; spoke < 5; spoke++) {
      const angle = spoke * Math.PI * 2 / 5;
      const spokeMesh = add(rounded(0.045, 0.24, 0.045, 0.018), chrome,
        [outer * 0.205, Math.sin(angle) * 0.105, Math.cos(angle) * 0.105], wheel, false);
      spokeMesh.rotation.x = angle;
    }
    wheels.push(wheel);
  }
  car.userData.wheels = wheels;

  // Light clusters, side markers and subtle shoulder line.
  for (const x of [-0.7, 0.7]) {
    add(rounded(0.42, 0.13, 0.07, 0.045), headlight, [x, 0.78, 2.02], car, false);
    add(rounded(0.42, 0.15, 0.07, 0.045), taillight, [x, 0.78, -2.02], car, false);
    add(rounded(0.045, 0.07, 0.12, 0.02), headlight, [x * 1.42, 0.74, 0.9], car, false);
    add(rounded(0.035, 0.035, 0.035, 0.015), chrome, [x, 1.01, 1.82], car, false);
  }
  for (const x of [-0.995, 0.995]) {
    add(rounded(0.025, 0.035, 2.65, 0.012), chrome, [x, 0.84, -0.02], car, false);
    // Door seams
    for (const z of [-0.82, 0.45]) {
      const seam = add(new THREE.BoxGeometry(0.012, 0.48, 0.012), trim, [x, 0.71, z], car, false);
      seam.rotation.x = 0.08;
    }
  }

  if (isCop) {
    const lightBase = add(rounded(1.22, 0.08, 0.35, 0.06), trim, [0, 1.78, -0.12]);
    const bar = add(rounded(1.08, 0.14, 0.28, 0.06), new THREE.MeshStandardMaterial({
      color: 0xff2538, emissive: 0xff142b, emissiveIntensity: 2.4, metalness: 0.1, roughness: 0.2,
    }), [0, 1.88, -0.12]);
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x8ddcff, emissive: 0x168cff, emissiveIntensity: 1.8, roughness: 0.15, clearcoat: 1 });
    add(rounded(0.42, 0.12, 0.24, 0.045), lensMat, [-0.29, 1.89, -0.12]);
    add(rounded(0.42, 0.12, 0.24, 0.045), new THREE.MeshPhysicalMaterial({ color: 0xffa3a3, emissive: 0xff142b, emissiveIntensity: 1.8, roughness: 0.15, clearcoat: 1 }), [0.29, 1.89, -0.12]);
    const glow = new THREE.PointLight(0xff2538, 2.5, 12, 2);
    glow.position.set(0, 2.05, -0.12);
    car.add(glow);
    car.userData.bar = bar;
    car.userData.glow = glow;
    car.userData.lightBase = lightBase;
    // Police door stripe and badge.
    for (const x of [-1.002, 1.002]) {
      add(rounded(0.035, 0.16, 1.55, 0.025), new THREE.MeshStandardMaterial({ color: 0xe7edf2, metalness: 0.25, roughness: 0.4 }), [x, 0.75, -0.12], car, false);
      const badge = add(new THREE.CircleGeometry(0.16, 20), chrome, [x * 1.015, 0.77, -0.12], car, false);
      badge.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
    }
  }

  return car;
}
