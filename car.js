import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function createCar(color, isCop = false) {
  const car = new THREE.Group();
  const visual = new THREE.Group();
  car.add(visual);
  car.userData.visualRoot = visual;
  car.userData.isCop = isCop;
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.68, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.16 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x111820, metalness: 0.35, roughness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc6d0d8, metalness: 0.95, roughness: 0.18 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x142a3b, metalness: 0.28, roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.94 });
  const tire = new THREE.MeshStandardMaterial({ color: 0x101215, roughness: 0.92 });
  const headlight = new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffd879, emissiveIntensity: 1.6, roughness: 0.2 });
  const taillight = new THREE.MeshStandardMaterial({ color: 0xd20c22, emissive: 0x9e0015, emissiveIntensity: 1.8, roughness: 0.25 });

  function add(geometry, material, position, parent = visual, castShadow = true) {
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

  add(rounded(1.98, 0.42, 4.16, 0.13), trim, [0, 0.48, 0]);
  add(rounded(1.94, 0.52, 3.92, 0.16), paint, [0, 0.72, 0]);
  add(rounded(1.84, 0.2, 1.24, 0.1), paint, [0, 0.99, 1.28]);
  add(rounded(1.83, 0.2, 0.82, 0.09), paint, [0, 0.99, -1.52]);
  add(rounded(2.02, 0.18, 0.18, 0.06), trim, [0, 0.5, 2.08]);
  add(rounded(2.02, 0.18, 0.18, 0.06), trim, [0, 0.5, -2.08]);

  add(rounded(1.57, 0.68, 1.96, 0.13), glass, [0, 1.28, -0.12], visual, false);
  add(rounded(1.49, 0.12, 1.68, 0.08), paint, [0, 1.66, -0.13]);
  for (const x of [-0.78, 0.78]) {
    add(rounded(0.09, 0.7, 0.1, 0.035), paint, [x, 1.28, 0.76]);
    add(rounded(0.09, 0.68, 0.1, 0.035), paint, [x, 1.28, -0.95]);
    add(rounded(0.2, 0.12, 0.24, 0.05), paint, [x * 1.12, 1.24, 0.69]);
  }

  const wheels = [];
  const wheelPositions = [[-0.98, 0.4, 1.34], [0.98, 0.4, 1.34], [-0.98, 0.4, -1.34], [0.98, 0.4, -1.34]];
  const tireGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.34, 28);
  const rimGeo = new THREE.CylinderGeometry(0.255, 0.255, 0.355, 24);
  for (const [x, y, z] of wheelPositions) {
    const wheel = new THREE.Group();
    wheel.position.set(x, y, z);
    visual.add(wheel);
    const rubber = add(tireGeo, tire, [0, 0, 0], wheel);
    rubber.rotation.z = Math.PI / 2;
    const rim = add(rimGeo, chrome, [Math.sign(x) * 0.018, 0, 0], wheel);
    rim.rotation.z = Math.PI / 2;
    wheels.push(wheel);
  }
  car.userData.wheels = wheels;

  for (const x of [-0.7, 0.7]) {
    add(rounded(0.42, 0.13, 0.07, 0.045), headlight, [x, 0.78, 2.02], visual, false);
    add(rounded(0.42, 0.15, 0.07, 0.045), taillight, [x, 0.78, -2.02], visual, false);
  }

  if (isCop) {
    add(rounded(1.22, 0.08, 0.35, 0.06), trim, [0, 1.78, -0.12]);
    const bar = add(rounded(1.08, 0.14, 0.28, 0.06), new THREE.MeshStandardMaterial({
      color: 0xff2538, emissive: 0xff142b, emissiveIntensity: 2.4, metalness: 0.1, roughness: 0.2,
    }), [0, 1.88, -0.12]);
    add(rounded(0.42, 0.12, 0.24, 0.045), new THREE.MeshPhysicalMaterial({ color: 0x8ddcff, emissive: 0x168cff, emissiveIntensity: 1.8 }), [-0.29, 1.89, -0.12]);
    add(rounded(0.42, 0.12, 0.24, 0.045), new THREE.MeshPhysicalMaterial({ color: 0xffa3a3, emissive: 0xff142b, emissiveIntensity: 1.8 }), [0.29, 1.89, -0.12]);
    car.userData.bar = bar;
  }
  return car;
}
