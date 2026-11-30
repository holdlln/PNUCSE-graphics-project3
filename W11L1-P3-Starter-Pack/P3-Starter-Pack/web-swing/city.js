import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { modelPlacer } from '../web/models.js';
import { CITY_SIZE, createDistrict } from './district.js';
import { createLandmark } from './landmark.js';
import { meshSurface } from './surfaces.js';
import { TORSO_HEIGHT } from './motion.js';

const BATCH_SIZE = 96;

function queueInstances(batches, obj, castShadow = false) {
  // Keep distant groups eligible for frustum culling while sharing draw calls within each area.
  const area = `${Math.floor(obj.position.x / BATCH_SIZE)},${Math.floor(obj.position.z / BATCH_SIZE)}`;
  obj.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const { geometry, material } = mesh;
    const key = `${area}:${geometry.uuid}:${material.uuid}:${castShadow}`;
    if (!batches.has(key)) batches.set(key, { geometry, material, castShadow, matrices: [] });
    batches.get(key).matrices.push(mesh.matrixWorld);
  });
  obj.removeFromParent();
}

function addInstances(scene, batches) {
  for (const { geometry, material, castShadow, matrices } of batches.values()) {
    const batch = new THREE.InstancedMesh(geometry, material, matrices.length);
    batch.castShadow = castShadow;
    batch.receiveShadow = true;
    matrices.forEach((matrix, i) => batch.setMatrixAt(i, matrix));
    batch.instanceMatrix.needsUpdate = true;
    scene.add(batch);
  }
}

export async function loadCity(scene, renderer) {
  const response = await fetch('../scene.json');
  if (!response.ok) throw new Error('스타터팩의 scene.json을 불러올 수 없습니다.');
  const data = await response.json();
  const sky = new THREE.Color('#afc9df');
  scene.background = sky;
  scene.fog = new THREE.FogExp2(sky, 1 / (CITY_SIZE * 0.86));

  const hdr = await new RGBELoader().loadAsync('../assets/hdri/venice_sunset_1k.hdr');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.65;
  hdr.dispose();
  pmrem.dispose();

  const sun = new THREE.DirectionalLight(new THREE.Color('#fff0d8'), 2.5);
  sun.position.set(-CITY_SIZE * 0.5, CITY_SIZE * 0.8, CITY_SIZE * 0.45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.025;
  const shadowExtent = CITY_SIZE * 0.75;
  Object.assign(sun.shadow.camera, {
    left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent,
    near: 1, far: sun.position.length() + CITY_SIZE,
  });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(CITY_SIZE, CITY_SIZE),
    new THREE.MeshStandardMaterial({ color: data.ground.color, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  const { props, streets, blocks, landmarkPosition } = createDistrict(data.props);
  const pavement = new THREE.MeshStandardMaterial({
    color: '#989fa4', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const batches = new Map();
  const pavementGeometry = new THREE.PlaneGeometry(1, 1);
  const blockSurfaces = blocks.map(({ x, z, width, depth }) => {
    const plaza = new THREE.Mesh(pavementGeometry, pavement);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(x, -0.012, z);
    plaza.scale.set(width, depth, 1);
    const surface = meshSurface(plaza, 'pavement');
    queueInstances(batches, plaza);
    return surface;
  });

  const place = modelPlacer(scene, data.kitScale);
  const loadedProps = Promise.all(props.map(async (desc) => {
    const { obj } = await place(desc);
    if (desc.height) {
      const bounds = new THREE.Box3().setFromObject(obj);
      obj.scale.y *= desc.height / (bounds.max.y - bounds.min.y);
    }
    const surface = meshSurface(obj, obj.name);
    if (desc.height) queueInstances(batches, obj, true);
    return { desc, surface };
  }));
  const loadedStreets = Promise.all(streets.map(async (desc) => {
    const { obj } = await place(desc);
    const surface = meshSurface(obj, obj.name);
    queueInstances(batches, obj);
    return surface;
  }));
  const [loaded, streetSurfaces, character] = await Promise.all([
    loadedProps,
    loadedStreets,
    place({ ...data.player, pos: [0, 0, 0], rotY: 0 }),
  ]);
  addInstances(scene, batches);
  const { model, solids, spawnFeet } = createLandmark(landmarkPosition);
  scene.add(model);
  // Separate the setbacks so their roofs remain walkable around the narrower tiers.
  const landmarkSurfaces = solids.map((mesh) => meshSurface(mesh, model.name));
  const spawn = spawnFeet.clone().add(new THREE.Vector3(0, TORSO_HEIGHT, 0));
  const buildings = [...loaded.filter(({ desc }) => desc.height).map(({ surface }) => surface), ...landmarkSurfaces];
  const surfaces = [...loaded.map(({ surface }) => surface), ...landmarkSurfaces, ...streetSurfaces, ...blockSurfaces,
    meshSurface(ground, 'ground')];
  return { character, spawn, buildings, surfaces, playRadius: CITY_SIZE / 2 - 0.5,
    viewDistance: Math.hypot(CITY_SIZE, CITY_SIZE) + Math.max(...buildings.map(({ bounds }) => bounds.max.y)) + 30 };
}
