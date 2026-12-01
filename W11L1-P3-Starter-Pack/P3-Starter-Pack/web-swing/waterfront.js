import * as THREE from 'three';
import { SUNSET_DIRECTION } from './sunset.js';

const RIVER_WIDTH = 192;
const SHORE_DEPTH = 128;
const WATER_LEVEL = -7.5;
const DECK_HEIGHT = 8;
const DECK_WIDTH = 18;
const DECK_THICKNESS = 1.7;
// Tall towers keep the crossbeams above a full-power slingshot arc.
const TOWER_HEIGHT = 46;
// Launch arrows sit close to each pier so a full pull-back stays on the flat deck.
const LAUNCH_MARK = 15;

function createWater(width, centerX, nearZ, tint, fogDensity) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      sun: { value: SUNSET_DIRECTION },
      fogTint: { value: tint },
      fogDensity: { value: fogDensity },
    },
    vertexShader: /* glsl */`
      varying vec3 world;
      void main() {
        vec4 point = modelMatrix * vec4(position, 1.0);
        world = point.xyz;
        gl_Position = projectionMatrix * viewMatrix * point;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 world;
      uniform float time;
      uniform vec3 sun;
      uniform vec3 fogTint;
      uniform float fogDensity;

      void main() {
        vec2 p = world.xz;
        float swell = sin(p.x * 0.24 + p.y * 0.31 - time * 0.72);
        float current = sin(p.x * 0.41 - p.y * 0.17 + time * 0.53);
        float a = sin(p.x * 1.47 + p.y * 2.16 + swell * 1.25 + current * 0.83 - time * 1.9);
        float b = sin(p.x * 3.73 - p.y * 3.8 + a * 0.9 + swell * 1.6 + time * 2.6);
        float c = sin(p.x * 0.66 - p.y * 1.24 + current * 1.35 + time * 1.18);
        float pixel = max(length(dFdx(p)), length(dFdy(p)));
        float detail = 1.0 - smoothstep(0.24, 1.4, pixel);
        vec3 normal = normalize(vec3(a * 0.072 + b * detail * 0.047, 1.0, c * 0.11 + b * detail * 0.063));
        vec3 toEye = cameraPosition - world;
        float distanceToEye = length(toEye);
        vec3 eye = normalize(toEye);
        float grazing = pow(1.0 - max(0.0, dot(normal, eye)), 3.0);
        vec3 color = mix(vec3(0.035, 0.061, 0.070), vec3(0.27, 0.123, 0.063), grazing);
        color *= 0.93 + 0.06 * c + 0.05 * a;
        vec3 halfVector = normalize(sun + eye);
        float glint = pow(max(0.0, dot(normal, halfVector)), 108.0);
        float facing = dot(-eye.xz / max(length(eye.xz), 0.0001), normalize(sun.xz));
        float glow = pow(max(0.0, facing), 74.0) * grazing;
        color += vec3(0.76, 0.38, 0.16) * glow * (0.29 + glint * 0.42);
        color += vec3(0.84, 0.42, 0.14) * glint * 0.53;
        float fog = 1.0 - exp(-pow(distanceToEye * fogDensity, 2.0));
        gl_FragColor = vec4(mix(color, fogTint, fog * 0.85), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(width, RIVER_WIDTH), material);
  water.rotation.x = -Math.PI / 2;
  water.position.set(centerX, WATER_LEVEL, nearZ + RIVER_WIDTH / 2);
  water.name = 'river-water';
  return water;
}

export function createWaterfront(scene, { min, max }, avenueX) {
  const near = max.z;
  const far = near + RIVER_WIDTH;
  const end = far + SHORE_DEPTH;
  const width = max.x - min.x;
  const centerX = (min.x + max.x) / 2;
  const water = createWater(width, centerX, near, scene.fog.color, scene.fog.density);
  scene.add(water);
  const solids = [];
  const surfaces = [];
  const block = new THREE.BoxGeometry(1, 1, 1);
  const material = color => new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const stone = material('#97806b');
  const steel = material('#594b44');
  const deck = material('#4d5359');
  const paving = material('#c5aa88');
  const park = material('#636c54');
  const anchorPaint = new THREE.MeshStandardMaterial({
    color: '#ffcf83', emissive: '#c4782d', emissiveIntensity: 0.48, roughness: 0.7,
  });

  function box(label, finish, x, y, z, w, h, d) {
    const mesh = new THREE.Mesh(block, finish);
    mesh.name = label;
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  solids.push(
    box('riverfront-quay', stone, centerX, -4.012, near - 1, width, 8, 2),
    box('far-shore', park, centerX, -4.024, far + SHORE_DEPTH / 2, width, 8, SHORE_DEPTH),
  );
  surfaces.push(box('riverside-promenade', paving, centerX, -0.11, far + 5, width, 0.24, 10));
  const approachStart = near - 17;
  const approachEnd = far + 26;
  const deckStart = near + 24;
  const deckEnd = far - 24;
  const deckCenter = (deckStart + deckEnd) / 2;
  const ramps = [
    { startZ: approachStart, endZ: deckStart, startY: 0, slope: DECK_HEIGHT / (deckStart - approachStart) },
    { startZ: deckEnd, endZ: approachEnd, startY: DECK_HEIGHT, slope: -DECK_HEIGHT / (approachEnd - deckEnd) },
  ].map(ramp => ({ ...ramp, minX: avenueX - DECK_WIDTH / 2, maxX: avenueX + DECK_WIDTH / 2 }));
  const deckY = z => DECK_HEIGHT * Math.max(0,
    Math.min(1, (z - approachStart) / (deckStart - approachStart), (approachEnd - z) / (approachEnd - deckEnd)));
  const bridgeDeck = box('bridge-deck', deck, avenueX, DECK_HEIGHT - DECK_THICKNESS / 2,
    deckCenter, DECK_WIDTH, DECK_THICKNESS, deckEnd - deckStart);
  solids.push(bridgeDeck);

  function rampSegment(label, finish, ramp, x, w, h, topOffset) {
    const length = ramp.endZ - ramp.startZ;
    const geometry = new THREE.BoxGeometry(w, h, length);
    const vertices = geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      vertices.setY(i, vertices.getY(i) + (vertices.getZ(i) + length / 2) * ramp.slope);
    }
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.name = label;
    mesh.position.set(x, ramp.startY + topOffset - h / 2, ramp.startZ + length / 2);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  for (const ramp of ramps) {
    surfaces.push(rampSegment('bridge-ramp', deck, ramp, avenueX, DECK_WIDTH, DECK_THICKNESS, 0));
  }

  const transform = new THREE.Matrix4();
  const laneMarks = new THREE.InstancedMesh(block, paving, Math.floor((approachEnd - approachStart) / 7));
  const rotation = new THREE.Quaternion();
  const markPosition = new THREE.Vector3();
  const markScale = new THREE.Vector3(0.15, 0.014, 2.7);
  const xAxis = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < laneMarks.count; i++) {
    const z = approachStart + (i + 0.5) * 7;
    const ramp = ramps.find(ramp => ramp.startZ <= z && z <= ramp.endZ);
    rotation.setFromAxisAngle(xAxis, -Math.atan(ramp?.slope ?? 0));
    laneMarks.setMatrixAt(i, transform.compose(markPosition.set(avenueX, deckY(z) + 0.012, z), rotation, markScale));
  }
  scene.add(laneMarks);
  for (const side of [-1, 1]) {
    const x = avenueX + side * 8.2;
    solids.push(box('bridge-rail', steel, x, DECK_HEIGHT + 0.48, deckCenter, 0.46, 0.96, deckEnd - deckStart));
    box('bridge-edge-marking', paving, avenueX + side * 6.4, DECK_HEIGHT + 0.012, deckCenter, 0.18, 0.024, deckEnd - deckStart);
    for (const ramp of ramps) {
      surfaces.push(rampSegment('bridge-approach-rail', steel, ramp, x, 0.46, 0.96, 0.96));
      rampSegment('bridge-edge-marking', paving, ramp, avenueX + side * 6.4, 0.18, 0.024, 0.024);
    }
  }
  const piers = [near + 68, far - 68];
  for (const [index, z] of piers.entries()) {
    const face = index === 0 ? -1 : 1;
    for (const side of [-1, 1]) {
      const x = avenueX + side * 10.3;
      solids.push(box('bridge-pier-base', stone, x, -4.2 + DECK_HEIGHT / 2, z, 5.8, 12 + DECK_HEIGHT, 7.1));
      solids.push(box('bridge-tower', steel, x, DECK_HEIGHT + TOWER_HEIGHT / 2 - 1, z, 3.1, TOWER_HEIGHT, 4.6));
      box('bridge-tower-cap', paving, x, DECK_HEIGHT + TOWER_HEIGHT - 0.85, z, 3.4, 0.3, 4.8);
      surfaces.push(box('bridge-anchor', anchorPaint, x, DECK_HEIGHT + 10, z + face * 2.47, 2.8, 3.6, 0.3));
      for (const offset of [LAUNCH_MARK, LAUNCH_MARK + 3]) {
        const stripe = box('bridge-launch-mark', anchorPaint, avenueX + side * 0.78, DECK_HEIGHT + 0.025,
          z + face * offset, 0.2, 0.025, 2.4);
        stripe.rotation.y = face * side * Math.PI / 3;
      }
    }
    solids.push(box('bridge-crossbeam', steel, avenueX, DECK_HEIGHT + TOWER_HEIGHT - 8.6, z, 20.6, 2.2, 4.1));
    solids.push(box('bridge-crossbeam', steel, avenueX, DECK_HEIGHT + TOWER_HEIGHT - 3.7, z, 20.6, 1.3, 3.5));
  }

  const spans = [[approachStart, 2.1], [piers[0], DECK_HEIGHT + TOWER_HEIGHT - 2], [piers[1], DECK_HEIGHT + TOWER_HEIGHT - 2], [approachEnd, 2.1]];
  const posts = [];
  for (const side of [-1, 1]) {
    const x = avenueX + side * 7.5;
    for (let i = 0; i < spans.length - 1; i++) {
      const [[z0, y0], [z1, y1]] = spans.slice(i, i + 2);
      const sag = i === 1 ? 28 : 5;
      const cable = t => new THREE.Vector3(x, THREE.MathUtils.lerp(y0, y1, t) - sag * 4 * t * (1 - t),
        THREE.MathUtils.lerp(z0, z1, t));
      const points = Array.from({ length: 17 }, (_, j) => cable(j / 16));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, 0.16, 6, false), steel);
      mesh.name = 'bridge-cable';
      scene.add(mesh);
      surfaces.push(mesh);
      const count = Math.floor((z1 - z0) / 6);
      for (let j = 1; j <= count; j++) posts.push(cable(j / (count + 1)));
    }
  }
  const hangers = new THREE.InstancedMesh(block, steel, posts.length);
  posts.forEach(({ x, y, z }, i) => {
    const bottom = deckY(z) + 0.8;
    hangers.setMatrixAt(i, transform.makeScale(0.12, y - bottom, 0.12).setPosition(x, (y + bottom) / 2, z));
  });
  scene.add(hangers);

  const props = [];
  for (let i = -7; i <= 7; i++) {
    const x = avenueX + i * 58;
    if (i !== 0) {
      props.push({ form: ['masonry', 'loft', 'gallery'][Math.abs(i) % 3],
        pos: [x, 0, far + 37 + (i % 3) * 2], rotY: (i % 2) * 180,
        height: 17 + Math.abs(i * 13 % 19), footprint: [34 + Math.abs(i % 3) * 5, 25], paint: '#f5dfc5' });
      props.push({ form: 'exchange', pos: [x + 19, 0, far + 83], rotY: 0,
        height: 30 + Math.abs(i * 17 % 33), footprint: [23, 26], paint: '#ece5d7' });
      props.push({ model: 'nature-kit/tree_tall.glb', pos: [x - 18, 0, far + 13], rotY: i * 55,
        scale: 1.4, paint: '#a9aa7a', scenery: true });
    }
  }
  return { river: { near, far, end, level: WATER_LEVEL }, props, solids, surfaces, ramps, bridgeDeck,
    update: elapsed => { water.material.uniforms.time.value += elapsed; } };
}
