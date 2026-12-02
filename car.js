import * as THREE from 'three';

export function createCar(color, isCop = false) {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.72, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x10151c, metalness: 0.25, roughness: 0.72 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x132b40, metalness: 0.55, roughness: 0.12, clearcoat: 0.8, transparent: true, opacity: 0.88 });
  function add(geometry, material, position, castShadow = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position); mesh.castShadow = castShadow; mesh.receiveShadow = true; group.add(mesh); return mesh;
  }
  add(new THREE.BoxGeometry(2, .62, 4.2), paint, [0,.62,0]);
  add(new THREE.BoxGeometry(1.88,.18,1.15), paint, [0,.98,1.42]);
  add(new THREE.BoxGeometry(1.88,.18,1), paint, [0,.98,-1.55]);
  add(new THREE.BoxGeometry(1.56,.68,1.9), glass, [0,1.25,-.08]);
  add(new THREE.BoxGeometry(1.62,.12,2), paint, [0,1.63,-.08]);
  add(new THREE.BoxGeometry(2.06,.2,4.24), dark, [0,.28,0]);
  const headlightMat = new THREE.MeshStandardMaterial({ color:0xfff2c5, emissive:0xffdf8a, emissiveIntensity:2.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color:0xff2038, emissive:0xd50020, emissiveIntensity:1.6 });
  for (const x of [-.7,.7]) { add(new THREE.BoxGeometry(.32,.14,.08), headlightMat,[x,.72,2.13]); add(new THREE.BoxGeometry(.32,.14,.08),tailMat,[x,.72,-2.13]); }
  const wheels=[];
  const wheelGeo=new THREE.CylinderGeometry(.4,.4,.36,20);
  for(const [x,z] of [[-1,1.35],[1,1.35],[-1,-1.35],[1,-1.35]]){
    const wheel=add(wheelGeo,dark,[x,.4,z]); wheel.rotation.z=Math.PI/2; wheels.push(wheel);
    const rim=add(new THREE.CylinderGeometry(.22,.22,.38,12),new THREE.MeshStandardMaterial({color:0xb8c5d3,metalness:.95,roughness:.18}),[x,.4,z]);rim.rotation.z=Math.PI/2;
  }
  group.userData.wheels=wheels;
  if(isCop){const bar=add(new THREE.BoxGeometry(1.2,.15,.34),new THREE.MeshStandardMaterial({color:0xff2538,emissive:0xff142b,emissiveIntensity:2.4}),[0,1.84,-.08]);group.userData.bar=bar;const glow=new THREE.PointLight(0xff263c,1.5,12);glow.position.set(0,2,-.08);group.add(glow);group.userData.glow=glow;}
  return group;
}
