import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { modelPlacer } from '../web/models.js';
import { meshSurface } from './surfaces.js';
import { TORSO_HEIGHT } from './motion.js';

const commercial = 'city-kit-commercial/';
const southRoof = { model: commercial + 'building-skyscraper-a.glb', pos: [51, 0, 8], scale: 0.8 };
const northTower = { model: commercial + 'building-skyscraper-c.glb', pos: [51, 0, -8], scale: 0.9 };

export async function loadCity(scene, renderer) {
  const response = await fetch('../scene.json');
  if (!response.ok) throw new Error('스타터팩의 scene.json을 불러올 수 없습니다.');
  const data = await response.json();
  const sky = new THREE.Color('#afc9df');
  scene.background = sky;
  scene.fog = new THREE.FogExp2(sky, 0.007);

  const hdr = await new RGBELoader().loadAsync('../assets/hdri/venice_sunset_1k.hdr');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.65;
  hdr.dispose();
  pmrem.dispose();

  const sun = new THREE.DirectionalLight(new THREE.Color('#fff0d8'), 2.5);
  sun.position.set(-42, 65, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.025;
  Object.assign(sun.shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 1, far: 185 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(data.ground.size, data.ground.size),
    new THREE.MeshStandardMaterial({ color: data.ground.color, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  const props = data.props.map((desc) => {
    if (!desc.model.startsWith(commercial) || desc.pos[0] !== 36 || Math.abs(desc.pos[2]) !== 8) return desc;
    const variant = desc.pos[2] < 0 ? 'b' : 'a';
    return { ...desc, model: commercial + `building-skyscraper-${variant}.glb`, scale: 0.78 };
  });
  props.push(southRoof, northTower);
  const place = modelPlacer(scene, data.kitScale);
  const loaded = await Promise.all(props.map(async (desc) => {
    const { obj } = await place(desc);
    const surface = meshSurface(obj, obj.name);
    return { desc, surface, solid: /\/building-/.test(desc.model) };
  }));
  const roof = loaded.find(({ desc }) => desc === southRoof).surface.bounds;
  const spawn = roof.getCenter(new THREE.Vector3());
  spawn.y = roof.max.y + TORSO_HEIGHT;
  spawn.z = roof.min.z + 0.75;
  const character = await place({ ...data.player, pos: [0, 0, 0], rotY: 0 });
  const buildings = loaded.filter(({ solid }) => solid).map(({ surface }) => surface);
  const surfaces = [...loaded.map(({ surface }) => surface), meshSurface(ground, 'ground')];
  return { character, spawn, buildings, surfaces,
    playRadius: data.ground.size / 2 - 0.5 };
}
