import * as THREE from 'three';

const OBSERVATION_HEIGHT = 148;
const SPIRE_HEIGHT = 215;
const TIERS = [
  { top: 17, width: 32, depth: 17.8, bays: [11, 7] },
  { top: 34, width: 27, depth: 17.5, bays: [9, 7] },
  { top: 112, width: 22.4, depth: 17, bays: [9, 7] },
  { top: 135, width: 19.6, depth: 15.4, bays: [7, 5] },
  { top: 147, width: 17.6, depth: 13.6, bays: [7, 5] },
];

export function createLandmark(position) {
  const model = new THREE.Group();
  model.name = 'crown-tower';
  model.position.set(...position);
  const stone = new THREE.MeshStandardMaterial({ color: '#baaf9c', roughness: 0.83 });
  const trim = new THREE.MeshStandardMaterial({ color: '#d6c6a8', roughness: 0.68 });
  const deck = new THREE.MeshStandardMaterial({ color: '#617785', roughness: 0.8 });
  const bronze = new THREE.MeshStandardMaterial({ color: '#b68d54', roughness: 0.45, metalness: 0.34 });
  const metal = new THREE.MeshStandardMaterial({ color: '#859bac', roughness: 0.42, metalness: 0.42 });
  const recess = new THREE.MeshStandardMaterial({ color: '#344655', roughness: 0.76 });
  const glass = new THREE.MeshStandardMaterial({ color: '#6d95a9', roughness: 0.29, metalness: 0.24 });
  const litGlass = new THREE.MeshStandardMaterial({
    color: '#e3ba79', emissive: '#b76b28', emissiveIntensity: 0.5, roughness: 0.58,
  });
  const beacon = new THREE.MeshStandardMaterial({
    color: '#ff895b', emissive: '#f56335', emissiveIntensity: 1.8,
  });

  const box = new THREE.BoxGeometry(1, 1, 1);
  const solids = [];
  const details = new Map();
  function solid(geometry, material, bottom, top) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = (bottom + top) / 2;
    mesh.castShadow = mesh.receiveShadow = true;
    solids.push(mesh);
    model.add(mesh);
    return mesh;
  }

  function wall(material, bottom, top, width, depth) {
    solid(box, material, bottom, top).scale.set(width, top - bottom, depth);
  }

  function mast(material, bottom, top, baseRadius, tipRadius) {
    solid(new THREE.CylinderGeometry(tipRadius, baseRadius, top - bottom, 8), material, bottom, top);
  }

  function detail(material, x, y, z, width, height, depth) {
    if (!details.has(material)) details.set(material, []);
    details.get(material).push([x, y, z, width, height, depth]);
  }

  function facade(bottom, top, { width, depth, bays }, crown = false) {
    const height = top - bottom;
    const middle = (top + bottom) / 2;
    const storeys = Math.floor(height / (crown ? 3.5 : 3));
    for (const [axis, span] of [width, depth].entries()) {
      const extent = (axis === 0 ? depth : width) / 2;
      const spacing = (span - 1.9) / bays[axis];
      for (const side of [-1, 1]) {
        // Thin inlays sit just above the structural face and share its silhouette.
        const panel = (material, offset, y, across, tall, layer) => {
          const outward = side * (extent + layer);
          if (axis === 0) detail(material, offset, y, outward, across, tall, 0.016);
          else detail(material, outward, y, offset, 0.016, tall, across);
        };
        for (let bay = 0; bay < bays[axis]; bay++) {
          const offset = (bay - (bays[axis] - 1) / 2) * spacing;
          panel(recess, offset, middle, spacing * 0.7, height - 1, 0.014);
          panel(crown ? bronze : trim, offset + spacing * 0.43, middle, spacing * 0.12, height - 0.55, 0.025);
          for (let floor = 0; floor < storeys; floor++) {
            const y = bottom + (floor + 0.5) * height / storeys;
            const lit = crown || (bay * 7 + floor * 3 + axis + side + top) % 13 < 3;
            panel(lit ? litGlass : glass, offset, y, spacing * 0.52, crown ? 1.95 : 1.48, 0.032);
          }
        }
        panel(bronze, 0, top - 0.42, span - 0.5, 0.25, 0.034);
      }
    }
  }

  let bottom = 0;
  for (const tier of TIERS) {
    wall(stone, bottom, tier.top, tier.width, tier.depth);
    facade(bottom, tier.top, tier);
    bottom = tier.top;
  }
  wall(deck, bottom, OBSERVATION_HEIGHT, 19.8, 16.8);
  const rim = OBSERVATION_HEIGHT + 0.012;
  for (const side of [-1, 1]) {
    detail(bronze, side * 9.56, rim, 0, 0.16, 0.016, 15.95);
    detail(bronze, 0, rim, side * 8.04, 19.12, 0.016, 0.16);
  }

  const crown = { width: 10.8, depth: 8.4, bays: [5, 3] };
  wall(trim, OBSERVATION_HEIGHT, 163, crown.width, crown.depth);
  facade(OBSERVATION_HEIGHT, 163, crown, true);
  const lantern = { width: 7.8, depth: 6.5, bays: [3, 3] };
  wall(metal, 163, 177, lantern.width, lantern.depth);
  facade(163, 177, lantern, true);
  mast(metal, 177, 183, 3.1, 2.2);
  mast(bronze, 183, 187, 2.2, 1.3);
  mast(metal, 187, 213, 1.3, 0.27);
  mast(beacon, 213, 214.65, 0.27, 0.22);
  mast(bronze, 214.65, SPIRE_HEIGHT, 0.9, 0.9);

  const transform = new THREE.Matrix4();
  for (const [material, panels] of details) {
    const instances = new THREE.InstancedMesh(box, material, panels.length);
    for (const [index, [x, y, z, width, height, depth]] of panels.entries()) {
      transform.makeScale(width, height, depth).setPosition(x, y, z);
      instances.setMatrixAt(index, transform);
    }
    instances.receiveShadow = true;
    model.add(instances);
  }
  const spawnFeet = new THREE.Vector3(0, SPIRE_HEIGHT, 0).add(model.position);
  return { model, solids, spawnFeet };
}
