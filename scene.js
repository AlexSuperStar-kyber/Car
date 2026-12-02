import * as THREE from 'three';

export function createScene(canvas) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x9bb7ce);scene.fog=new THREE.Fog(0x9bb7ce,150,480);
  const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.1,1000);
  const colliders=[];
  scene.add(new THREE.HemisphereLight(0xdcecff,0x414b43,1.25));
  const sun=new THREE.DirectionalLight(0xffedcf,2.35);sun.position.set(-90,150,70);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-150;sun.shadow.camera.right=150;sun.shadow.camera.top=150;sun.shadow.camera.bottom=-150;scene.add(sun);

  const half=200;
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(500,500),new THREE.MeshStandardMaterial({color:0x51694a,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.24;ground.receiveShadow=true;scene.add(ground);

  const roadMat=new THREE.MeshStandardMaterial({color:0x34383b,roughness:.92});
  for(const [w,d] of [[400,17],[17,400]]){const road=new THREE.Mesh(new THREE.PlaneGeometry(w,d),roadMat);road.rotation.x=-Math.PI/2;road.position.y=.015;road.receiveShadow=true;scene.add(road);}
  const sidewalkMat=new THREE.MeshStandardMaterial({color:0xaaa89f,roughness:.94});
  for(const axis of ['x','z'])for(const side of [-1,1]){
    const curb=new THREE.Mesh(new THREE.BoxGeometry(axis==='x'?400:.55,.22,axis==='x'?.55:400),new THREE.MeshStandardMaterial({color:0x9a9c98,roughness:.88}));curb.position.set(axis==='x'?0:side*10.4,.11,axis==='x'?side*10.4:0);scene.add(curb);
    const walk=new THREE.Mesh(new THREE.PlaneGeometry(axis==='x'?400:3.4,axis==='x'?3.4:400),sidewalkMat);walk.rotation.x=-Math.PI/2;walk.position.set(axis==='x'?0:side*12.35,.055,axis==='x'?side*12.35:0);walk.receiveShadow=true;scene.add(walk);
  }

  const poleMat=new THREE.MeshStandardMaterial({color:0x343b42,metalness:.72,roughness:.32});
  const lampMat=new THREE.MeshStandardMaterial({color:0xffe6a8,emissive:0xffc65a,emissiveIntensity:.32});
  for(let z=-175;z<=175;z+=50)for(const side of [-1,1]){
    const x=side*14.5;
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.09,.14,5.2,8),poleMat);pole.position.set(x,2.65,z);pole.castShadow=true;scene.add(pole);
    colliders.push(new THREE.Box3(new THREE.Vector3(x-.25,0,z-.25),new THREE.Vector3(x+.25,5.2,z+.25)));
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.48,.13,.25),lampMat);lamp.position.set(side*13.05,5.08,z);scene.add(lamp);
  }

  const trunkMat=new THREE.MeshStandardMaterial({color:0x594638,roughness:.96});
  const leafMaterials=[0x385b43,0x466849,0x58764f].map(color=>new THREE.MeshStandardMaterial({color,roughness:1}));
  for(let z=-165;z<=165;z+=42)for(const side of [-1,1]){
    const x=side*17.2,tz=z+(side<0?8:-8);
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.26,2.6,7),trunkMat);trunk.position.set(x,1.35,tz);trunk.castShadow=true;scene.add(trunk);
    colliders.push(new THREE.Box3(new THREE.Vector3(x-.55,0,tz-.55),new THREE.Vector3(x+.55,3.4,tz+.55)));
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(1.45,1),leafMaterials[Math.floor(Math.random()*leafMaterials.length)]);crown.position.set(x,3.35,tz);crown.scale.set(1,1.16,1);crown.castShadow=true;scene.add(crown);
  }

  const wallMat=new THREE.MeshStandardMaterial({color:0x9ba0a2,roughness:.95});
  function wall(x,z,w,d){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,6,d),wallMat);mesh.position.set(x,3,z);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);colliders.push(new THREE.Box3().setFromObject(mesh));}
  wall(0,-200,404,2);wall(0,200,404,2);wall(-200,0,2,404);wall(200,0,2,404);

  const colors=[0x65717c,0x716b68,0x596b78,0x77736b,0x58636a,0x716778];
  function building(x,z,w,d,h,seed,collide=true){
    const body=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:colors[seed%colors.length],roughness:.72,metalness:.16}));body.position.set(x,h/2,z);body.castShadow=true;body.receiveShadow=true;scene.add(body);
    if(collide)colliders.push(new THREE.Box3().setFromObject(body));
    const roof=new THREE.Mesh(new THREE.BoxGeometry(w+.8,.65,d+.8),new THREE.MeshStandardMaterial({color:0x41474c,roughness:.82}));roof.position.set(x,h+.32,z);roof.castShadow=true;scene.add(roof);
  }
  for(let i=0;i<18;i++){const angle=i/18*Math.PI*2,r=235+Math.random()*45,x=Math.cos(angle)*r,z=Math.sin(angle)*r;building(x,z,22+Math.random()*18,20+Math.random()*16,36+Math.random()*58,i,true);}
  const towerSpots=[[-120,-120],[120,-120],[-120,120],[120,120]];
  for(let i=0;i<towerSpots.length;i++){const [x,z]=towerSpots[i];building(x,z,12,12,25+Math.random()*20,i+4,true);}

  return {renderer,scene,camera,colliders,updateChunks(){},processPendingChunks(){}};
}
