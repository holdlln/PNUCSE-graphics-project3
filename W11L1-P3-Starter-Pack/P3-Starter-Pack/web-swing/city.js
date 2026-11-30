import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { modelPlacer } from '../web/models.js';
import { CITY_BOUNDS, createDistrict } from './district.js';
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
  const { min, max } = CITY_BOUNDS;
  const width = max.x - min.x, depth = max.z - min.z;
  const centerX = (min.x + max.x) / 2, centerZ = (min.z + max.z) / 2;
  const citySpan = Math.max(width, depth);
  const sky = new THREE.Color('#afc9df');
  scene.background = sky;
  scene.fog = new THREE.FogExp2(sky, 1 / (citySpan * 0.86));

  const hdr = await new RGBELoader().loadAsync('../assets/hdri/venice_sunset_1k.hdr');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.65;
  hdr.dispose();
  pmrem.dispose();

  const sun = new THREE.DirectionalLight(new THREE.Color('#fff0d8'), 2.5);
  sun.target.position.set(centerX, 0, centerZ);
  sun.position.copy(sun.target.position).add(new THREE.Vector3(-citySpan * 0.5, citySpan * 0.8, citySpan * 0.45));
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.025;
  const shadowExtent = citySpan * 0.75;
  Object.assign(sun.shadow.camera, {
    left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent,
    near: 1, far: sun.position.distanceTo(sun.target.position) + citySpan,
  });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ color: data.ground.color, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(centerX, -0.02, centerZ);
  ground.receiveShadow = true;
  scene.add(ground);

  const { props, streets, blocks, avenueSidewalks, landmarkPosition } = createDistrict(data.props);
  const pavement = new THREE.MeshStandardMaterial({
    color: '#989fa4', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const batches = new Map();
  const pavementGeometry = new THREE.PlaneGeometry(1, 1);
  const avenuePavement = pavement.clone();
  avenuePavement.color.set('#c4ac86');
  avenuePavement.polygonOffsetFactor = -2;
  avenuePavement.polygonOffsetUnits = -2;
  function placePavement({ x, z, width, depth }, material, height, label) {
    const plaza = new THREE.Mesh(pavementGeometry, material);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(x, height, z);
    plaza.scale.set(width, depth, 1);
    const surface = meshSurface(plaza, label);
    queueInstances(batches, plaza);
    return surface;
  }
  const blockSurfaces = blocks.map((block) => placePavement(block, pavement, -0.012, 'pavement'));
  const avenueSurfaces = avenueSidewalks.map((walk) => placePavement(walk, avenuePavement, -0.004, 'avenue-sidewalk'));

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
  const surfaces = [...loaded.map(({ surface }) => surface), ...landmarkSurfaces, ...streetSurfaces, ...blockSurfaces, ...avenueSurfaces,
    meshSurface(ground, 'ground')];
  const playBounds = { min: { x: min.x + 0.5, z: min.z + 0.5 }, max: { x: max.x - 0.5, z: max.z - 0.5 } };
  return { character, spawn, buildings, surfaces, playBounds,
    viewDistance: Math.hypot(width, depth) + Math.max(...buildings.map(({ bounds }) => bounds.max.y)) + 30 };
}
