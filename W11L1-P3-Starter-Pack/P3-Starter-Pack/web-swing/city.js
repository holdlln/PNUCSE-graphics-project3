import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { modelPlacer } from '../web/models.js';
import { AVENUE_X, CITY_BOUNDS, createDistrict } from './district.js';
import { createLandmark } from './landmark.js';
import { createArchitecture } from './architecture.js';
import { createSunsetSky, DUSK_HAZE, SUNSET_DIRECTION } from './sunset.js';
import { createWaterfront } from './waterfront.js';
import { meshSurface } from './surfaces.js';
import { decorateRoof } from './rooftop.js';
import { BODY_RADIUS, TORSO_HEIGHT } from './motion.js';

const BATCH_SIZE = 96;

function queueInstances(batches, obj, castShadow = false, paint) {
  // Keep distant groups eligible for frustum culling while sharing draw calls within each area.
  const area = `${Math.floor(obj.position.x / BATCH_SIZE)},${Math.floor(obj.position.z / BATCH_SIZE)}`;
  obj.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const { geometry, material } = mesh;
    const key = `${area}:${geometry.uuid}:${material.uuid}:${castShadow}`;
    if (!batches.has(key)) batches.set(key, { geometry, material, castShadow, instances: [] });
    batches.get(key).instances.push({ matrix: mesh.matrixWorld, paint });
  });
  obj.removeFromParent();
}

function addInstances(scene, batches) {
  const tint = new THREE.Color();
  for (const { geometry, material, castShadow, instances } of batches.values()) {
    const batch = new THREE.InstancedMesh(geometry, material, instances.length);
    batch.castShadow = castShadow;
    batch.receiveShadow = true;
    instances.forEach(({ matrix, paint }, i) => {
      batch.setMatrixAt(i, matrix);
      if (paint) batch.setColorAt(i, tint.set(paint));
    });
    batch.instanceMatrix.needsUpdate = true;
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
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
  scene.background = new THREE.Color(DUSK_HAZE);
  scene.fog = new THREE.FogExp2('#b9735f', 1 / (citySpan * 0.82));
  scene.add(createSunsetSky());

  const hdr = await new RGBELoader().loadAsync('../assets/hdri/venice_sunset_1k.hdr');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.48;
  hdr.dispose();
  pmrem.dispose();

  const sun = new THREE.DirectionalLight('#ffb36e', 2.9);
  const twilight = new THREE.HemisphereLight('#e2b2c0', '#5a4d68', 1.15);
  sun.target.position.set(centerX, 0, centerZ);
  sun.position.copy(sun.target.position).addScaledVector(SUNSET_DIRECTION, citySpan);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.025;
  const shadowExtent = citySpan * 0.75;
  Object.assign(sun.shadow.camera, {
    left: -shadowExtent, right: shadowExtent, top: shadowExtent, bottom: -shadowExtent,
    near: 1, far: sun.position.distanceTo(sun.target.position) + citySpan,
  });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target, twilight);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ color: '#6f6b70', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(centerX, -0.02, centerZ);
  ground.receiveShadow = true;
  scene.add(ground);

  const { props, streets, blocks, avenueSidewalks, landmarkPosition } = createDistrict(data.props);
  const waterfront = createWaterfront(scene, CITY_BOUNDS, AVENUE_X);
  const pavement = new THREE.MeshStandardMaterial({
    color: '#a29d9f', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const batches = new Map();
  const pavementGeometry = new THREE.PlaneGeometry(1, 1);
  const gardenPavement = pavement.clone();
  gardenPavement.color.set('#8f9b7b');
  const avenuePavement = pavement.clone();
  avenuePavement.color.set('#c4beb1');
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
  const blockSurfaces = blocks.map((block) =>
    placePavement(block, block.garden ? gardenPavement : pavement, -0.012, block.garden ? 'garden' : 'pavement'));
  const avenueSurfaces = avenueSidewalks.map((walk) => placePavement(walk, avenuePavement, -0.004, 'avenue-sidewalk'));

  const place = modelPlacer(scene, data.kitScale);
  const architecture = createArchitecture();
  const loadedProps = Promise.all([...props, ...waterfront.props].map(async (desc) => {
    const design = architecture.get(desc.form);
    const obj = design ? design.mesh.clone() : (await place(desc)).obj;
    if (design) {
      obj.name = `building-${desc.form}`;
      obj.position.set(...desc.pos);
      const rotation = desc.rotY ?? 0;
      const [width, depth] = desc.footprint;
      const quarterTurn = Math.abs(rotation % 180) === 90;
      obj.rotation.y = THREE.MathUtils.degToRad(rotation);
      obj.scale.set(quarterTurn ? depth : width, desc.height, quarterTurn ? width : depth);
    }
    const surface = meshSurface(obj, obj.name);
    if (design) {
      surface.collisionBounds = design.sections.map(box => box.clone().applyMatrix4(obj.matrixWorld));
      // The web wraps these tiers; rooftop props below only add collision.
      surface.sections = [...surface.collisionBounds];
      const roof = surface.collisionBounds.reduce((top, box) => (box.max.y > top.max.y ? box : top));
      const seed = (Math.imul(Math.round(desc.pos[0]) + 911, 73856093) ^ Math.imul(Math.round(desc.pos[2]) + 157, 19349663)) >>> 0;
      const { objects, solids } = decorateRoof(roof, desc.height > 60, seed);
      for (const prop of objects) {
        prop.updateMatrixWorld(true);
        queueInstances(batches, prop, true);
      }
      surface.collisionBounds.push(...solids);
    }
    if (desc.height || desc.scenery) queueInstances(batches, obj, true, desc.paint);
    return { desc, surface };
  }));
  const loadedStreets = Promise.all(streets.map(async (desc) => {
    const { obj } = await place(desc);
    const [lengthScale, widthScale] = desc.stretch;
    obj.scale.x *= lengthScale;
    obj.scale.z *= widthScale;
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
  const bridgeSolids = waterfront.solids.map(mesh => {
    const surface = meshSurface(mesh, mesh.name);
    if (mesh === waterfront.bridgeDeck) {
      // Join the ramps at the slab's edge instead of expanding its box into the slope.
      surface.collisionBounds = [surface.bounds.clone().expandByVector(new THREE.Vector3(0, 0, -BODY_RADIUS))];
    }
    return surface;
  });
  const shoreline = waterfront.surfaces.map(mesh => meshSurface(mesh, mesh.name));
  const buildings = [...loaded.filter(({ desc }) => desc.height).map(({ surface }) => surface),
    ...landmarkSurfaces, ...bridgeSolids];
  const surfaces = [...loaded.map(({ surface }) => surface), ...landmarkSurfaces, ...bridgeSolids,
    ...shoreline, ...streetSurfaces, ...blockSurfaces, ...avenueSurfaces, meshSurface(ground, 'ground')];
  const { river } = waterfront;
  const playBounds = { min: { x: min.x + 0.5, z: min.z + 0.5 },
    max: { x: max.x - 0.5, z: river.end - 0.5 }, river, ramps: waterfront.ramps };
  return { character, spawn, buildings, surfaces, playBounds, updateWater: waterfront.update,
    viewDistance: Math.hypot(width, river.end - min.z) + Math.max(...buildings.map(({ bounds }) => bounds.max.y)) + 30 };
}
