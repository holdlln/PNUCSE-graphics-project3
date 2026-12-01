import * as THREE from 'three';

// Shared rooftop clutter: water towers, condenser units and antennas with warning lights.
const wood = new THREE.MeshStandardMaterial({ color: '#7b4b34', roughness: 0.9 });
const darkMetal = new THREE.MeshStandardMaterial({ color: '#3d3639', roughness: 0.6, metalness: 0.5 });
const unitMetal = new THREE.MeshStandardMaterial({ color: '#a7a4a6', roughness: 0.55, metalness: 0.4 });
const beacon = new THREE.MeshStandardMaterial({ color: '#ff3b3b', emissive: '#ff2020', emissiveIntensity: 3 });

const TANK_RADIUS = 1.9;
const TANK_HEIGHT = 3.2;
const LEG_HEIGHT = 2.4;
const tank = new THREE.CylinderGeometry(TANK_RADIUS, TANK_RADIUS, TANK_HEIGHT, 14)
  .translate(0, LEG_HEIGHT + TANK_HEIGHT / 2, 0);
const tankRoof = new THREE.ConeGeometry(TANK_RADIUS * 1.12, 1.5, 14)
  .translate(0, LEG_HEIGHT + TANK_HEIGHT + 0.75, 0);
const leg = new THREE.CylinderGeometry(0.12, 0.12, LEG_HEIGHT, 5).translate(0, LEG_HEIGHT / 2, 0);
const unit = new THREE.BoxGeometry(2.2, 1.2, 1.6).translate(0, 0.6, 0);
const fan = new THREE.CylinderGeometry(0.5, 0.5, 0.08, 10).translate(0, 1.24, 0);
const mast = new THREE.CylinderGeometry(0.1, 0.18, 9, 6).translate(0, 4.5, 0);
const light = new THREE.SphereGeometry(0.28, 8, 6).translate(0, 9.1, 0);

function random(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507) ^ Math.imul(state ^ (state >>> 13), 3266489909);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
}

function waterTower() {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(tank, wood), new THREE.Mesh(tankRoof, darkMetal));
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const post = new THREE.Mesh(leg, darkMetal);
    post.position.set(x * TANK_RADIUS * 0.65, 0, z * TANK_RADIUS * 0.65);
    group.add(post);
  }
  return group;
}

function condenser() {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(unit, unitMetal), new THREE.Mesh(fan, darkMetal));
  return group;
}

function antenna() {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(mast, darkMetal), new THREE.Mesh(light, beacon));
  return group;
}

/**
 * Decorate the highest roof of a building.
 * Returns the props to place and the boxes the player should collide with.
 */
export function decorateRoof(roof, tall, seed) {
  const rand = random(seed);
  const size = roof.getSize(new THREE.Vector3());
  const center = roof.getCenter(new THREE.Vector3());
  const objects = [];
  const solids = [];
  const spot = (inset) => new THREE.Vector3(
    center.x + (rand() - 0.5) * Math.max(0, size.x - inset),
    roof.max.y,
    center.z + (rand() - 0.5) * Math.max(0, size.z - inset));

  if (size.x > 7 && size.z > 7 && rand() < (tall ? 0.25 : 0.6)) {
    const tower = waterTower();
    tower.position.copy(spot(TANK_RADIUS * 2 + 2));
    tower.rotation.y = rand() * Math.PI;
    objects.push(tower);
    // Only the tank is solid so the player can land on its roof.
    const base = tower.position;
    solids.push(new THREE.Box3(
      new THREE.Vector3(base.x - TANK_RADIUS, base.y + LEG_HEIGHT, base.z - TANK_RADIUS),
      new THREE.Vector3(base.x + TANK_RADIUS, base.y + LEG_HEIGHT + TANK_HEIGHT, base.z + TANK_RADIUS)));
  }
  const units = Math.floor(rand() * 4);
  for (let i = 0; i < units && size.x > 5 && size.z > 5; i++) {
    const box = condenser();
    box.position.copy(spot(3));
    box.rotation.y = Math.round(rand() * 2) * Math.PI / 2;
    objects.push(box);
  }
  if (tall && rand() < 0.55) {
    const mast = antenna();
    mast.position.copy(spot(2));
    objects.push(mast);
  }
  return { objects, solids };
}
