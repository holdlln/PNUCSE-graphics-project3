import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ATLAS_WIDTH = 512;
const ATLAS_HEIGHT = 1024;
const FACADE_TOP = 32;
const FACADE_HEIGHT = 964;
const SCALE = ATLAS_WIDTH / 256;

const designs = {
  terrace: {
    tiers: [[0, 0.23, 1, 1], [0.23, 0.77, 0.86, 0.82], [0.77, 0.94, 0.68, 0.72, 0.05],
      [0.94, 0.97, 0.72, 0.76, 0.05], [0.97, 1, 0.34, 0.44, 0.1, -0.06]],
    wall: '#aaa194', trim: '#ddd0b9', glass: '#4e6573', reflection: '#b6b1ad',
    roof: '#8d8173', floors: 22, bays: 9, window: [0.83, 0.76], roughness: 0.46,
  },
  exchange: {
    tiers: [[0, 0.17, 1, 1], [0.17, 0.93, 0.84, 0.82, -0.045], [0.93, 0.96, 0.88, 0.86, -0.045],
      [0.96, 1, 0.48, 0.42, -0.1, 0.09]],
    wall: '#d4be9f', trim: '#f1dfc3', glass: '#4c5864', reflection: '#9f9f9b',
    roof: '#a08d76', floors: 21, bays: 8, window: [0.56, 0.88, 0], roughness: 0.67,
  },
  glass: {
    tiers: [[0, 0.13, 1, 1], [0.13, 0.96, 0.92, 0.84, 0.025, 0.04],
      [0.96, 1, 0.94, 0.86, 0.025, 0.04]],
    wall: '#788893', trim: '#b6bfc1', glass: '#364f63', reflection: '#92adb7',
    roof: '#7b8991', floors: 23, bays: 12, window: [0.97, 0.95, 0], roughness: 0.32,
  },
  twin: {
    tiers: [[0, 0.17, 1, 1], [0.17, 0.76, 0.32, 0.76, -0.28, 0.07],
      [0.17, 0.97, 0.40, 0.72, 0.25, -0.08], [0.76, 0.79, 0.34, 0.78, -0.28, 0.07],
      [0.97, 1, 0.42, 0.74, 0.25, -0.08]],
    wall: '#798688', trim: '#b8b9a9', glass: '#3d5358', reflection: '#a3b4af',
    roof: '#6f7c79', floors: 24, bays: 6, window: [0.95, 0.9, 0], roughness: 0.36,
  },
  stepped: {
    tiers: [[0, 0.15, 1, 1], [0.15, 0.67, 0.85, 0.83, -0.065, 0.03],
      [0.67, 0.83, 0.66, 0.67, -0.11, 0.02], [0.83, 0.94, 0.48, 0.55, -0.15, 0.02],
      [0.94, 1, 0.19, 0.44, -0.24, 0.02]],
    wall: '#b99a74', trim: '#e2caa4', glass: '#515150', reflection: '#a19684',
    roof: '#876c55', floors: 25, bays: 10, window: [0.48, 0.86, 0], roughness: 0.72,
  },
  cornice: {
    tiers: [[0, 0.79, 0.97, 0.97], [0.79, 0.84, 1, 1], [0.84, 1, 0.65, 0.57, -0.1, 0.08]],
    wall: '#c4aa8c', trim: '#e4cfb3', glass: '#4e5b62', reflection: '#aaaca3',
    roof: '#9b8770', floors: 14, bays: 7, window: [0.96, 0.53, 0], roughness: 0.63,
  },
  masonry: {
    tiers: [[0, 0.16, 1, 1], [0.16, 0.86, 0.92, 0.92], [0.86, 0.93, 0.98, 0.98],
      [0.93, 1, 0.6, 0.46, 0.1, -0.1]],
    wall: '#a77565', trim: '#c9a48d', glass: '#48535b', reflection: '#9a9a8e',
    roof: '#876d63', floors: 16, bays: 9, window: [0.60, 0.71, 0], roughness: 0.76,
    brickwork: true,
  },
  loft: {
    tiers: [[0, 0.57, 1, 1], [0.57, 0.9, 0.74, 0.82, -0.09, 0], [0.9, 1, 0.37, 0.44, -0.09, 0]],
    wall: '#a69d90', trim: '#cec0aa', glass: '#485f6b', reflection: '#a3a9aa',
    roof: '#797971', floors: 13, bays: 6, window: [0.86, 0.78, 1.2], roughness: 0.53,
  },
  gallery: {
    tiers: [[0, 0.19, 1, 1], [0.19, 0.93, 0.60, 0.62, -0.18, -0.12],
      [0.19, 0.62, 0.36, 0.93, 0.30, 0.025], [0.62, 0.67, 0.40, 0.96, 0.30, 0.02],
      [0.93, 1, 0.63, 0.65, -0.18, -0.12]],
    wall: '#b0a79b', trim: '#ded5c4', glass: '#4a5b61', reflection: '#a7afaa',
    roof: '#788277', floors: 14, bays: 6, window: [0.96, 0.58, 0], roughness: 0.56,
  },
};

function createFacadeLayer() {
  const image = document.createElement('canvas');
  image.width = ATLAS_WIDTH;
  image.height = ATLAS_HEIGHT;
  return image.getContext('2d');
}

function random(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507) ^ Math.imul(state ^ (state >>> 13), 3266489909);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
}

// Window light colours: mostly warm tungsten, some cool office panels and a few neon-ish signs.
const lampColors = ['#ffd393', '#ffc477', '#ffe4b8', '#ffd393', '#cfe1ff', '#ffb38a'];
const awningColors = ['#b8324a', '#2c6e78', '#3a5d3a', '#7a3d6e', '#c4782d', '#284a8a'];

function paintFacades({ wall, trim, glass, reflection, roof, floors, bays, window, brickwork, roughness }, seed) {
  const paint = createFacadeLayer();
  const glow = createFacadeLayer();
  // Green = roughness and blue = metalness, so glass reflects the sunset environment.
  const surface = createFacadeLayer();
  const rand = random(seed * 7919 + 17);
  const gradient = paint.createLinearGradient(0, 0, 0, ATLAS_HEIGHT);
  gradient.addColorStop(0, trim);
  gradient.addColorStop(0.4, wall);
  gradient.addColorStop(1, wall);
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, ATLAS_WIDTH, ATLAS_HEIGHT);
  // Weathering streaks and a darker base.
  for (let i = 0; i < 70; i++) {
    paint.fillStyle = `rgba(40, 28, 32, ${0.03 + rand() * 0.05})`;
    paint.fillRect(rand() * ATLAS_WIDTH, FACADE_TOP, 1 + rand() * 4 * SCALE, rand() * FACADE_HEIGHT);
  }
  const grime = paint.createLinearGradient(0, ATLAS_HEIGHT * 0.7, 0, ATLAS_HEIGHT);
  grime.addColorStop(0, 'rgba(30, 20, 28, 0)');
  grime.addColorStop(1, 'rgba(30, 20, 28, 0.28)');
  paint.fillStyle = grime;
  paint.fillRect(0, 0, ATLAS_WIDTH, ATLAS_HEIGHT);
  if (brickwork) {
    paint.fillStyle = 'rgba(88, 54, 42, 0.24)';
    for (let row = 0; row < 160; row++) {
      const y = FACADE_TOP + row * 6;
      paint.fillRect(0, y, ATLAS_WIDTH, 0.8);
      for (let x = (row % 2) * 8; x < ATLAS_WIDTH; x += 16) paint.fillRect(x, y, 0.8, 6);
    }
  }
  // Corner pilasters frame each face.
  const pilaster = 6 * SCALE;
  paint.fillStyle = trim;
  paint.globalAlpha = 0.55;
  paint.fillRect(0, FACADE_TOP, pilaster, FACADE_HEIGHT);
  paint.fillRect(ATLAS_WIDTH - pilaster, FACADE_TOP, pilaster, FACADE_HEIGHT);
  paint.globalAlpha = 1;
  // Roof membrane with a lighter parapet edge.
  paint.fillStyle = roof;
  paint.fillRect(0, 0, ATLAS_WIDTH, FACADE_TOP);
  paint.fillStyle = 'rgba(20, 14, 20, 0.35)';
  for (let i = 0; i < 40; i++) paint.fillRect(rand() * ATLAS_WIDTH, rand() * FACADE_TOP, 6 + rand() * 30, 1 + rand() * 3);
  glow.fillStyle = '#000000';
  glow.fillRect(0, 0, ATLAS_WIDTH, ATLAS_HEIGHT);
  surface.fillStyle = `rgb(0, ${Math.round(150 + roughness * 105)}, 0)`;
  surface.fillRect(0, 0, ATLAS_WIDTH, ATLAS_HEIGHT);

  const storey = FACADE_HEIGHT / floors;
  const margin = 10 * SCALE;
  const bayWidth = (ATLAS_WIDTH - 2 * margin) / bays;
  const [windowWidth, windowHeight, mullionWidth = 0.8] = window;
  const awning = awningColors[seed % awningColors.length];
  for (let floor = 0; floor < floors; floor++) {
    const y = FACADE_TOP + floor * storey;
    const street = floor === floors - 1;
    const width = bayWidth * (street ? 0.92 : windowWidth);
    const height = storey * (street ? 0.8 : windowHeight);
    const top = y + (storey - height) / 2 + (street ? storey * 0.08 : 0);
    // Floor band between storeys.
    paint.fillStyle = 'rgba(30, 22, 30, 0.1)';
    paint.fillRect(0, y, ATLAS_WIDTH, Math.max(1.5, storey * 0.05));
    const skyReflection = paint.createLinearGradient(0, top, 0, top + height);
    skyReflection.addColorStop(0, '#f0b08a');
    skyReflection.addColorStop(0.25, reflection);
    skyReflection.addColorStop(0.6, glass);
    skyReflection.addColorStop(1, glass);
    for (let bay = 0; bay < bays; bay++) {
      const x = margin + (bay + 0.5) * bayWidth - width / 2;
      const lit = street ? rand() < 0.75 : rand() < 0.13;
      const lamp = lampColors[Math.floor(rand() * lampColors.length)];
      paint.fillStyle = 'rgba(40, 32, 40, 0.55)';
      paint.fillRect(x - SCALE, top - SCALE, width + 2 * SCALE, height + 2 * SCALE);
      paint.fillStyle = lit ? lamp : skyReflection;
      paint.fillRect(x, top, width, height);
      surface.fillStyle = lit ? 'rgb(0, 140, 40)' : 'rgb(0, 45, 95)';
      surface.fillRect(x, top, width, height);
      if (lit) {
        glow.fillStyle = lamp;
        // Some lit rooms have blinds half drawn.
        const blinds = !street && rand() < 0.35 ? height * (0.3 + rand() * 0.4) : 0;
        glow.fillRect(x, top + blinds, width, height - blinds);
        if (blinds) {
          paint.fillStyle = 'rgba(70, 50, 40, 0.75)';
          paint.fillRect(x, top, width, blinds);
        }
      }
      paint.fillStyle = trim;
      paint.fillRect(x + (width - mullionWidth * SCALE) / 2, top, mullionWidth * SCALE, height);
      // Sill
      paint.fillStyle = 'rgba(255, 245, 230, 0.35)';
      paint.fillRect(x - SCALE, top + height + SCALE, width + 2 * SCALE, 1.5 * SCALE);
    }
    if (street) {
      paint.fillStyle = awning;
      paint.fillRect(0, y + storey * 0.02, ATLAS_WIDTH, storey * 0.1);
      glow.fillStyle = '#3a1a10';
      glow.fillRect(0, y + storey * 0.02, ATLAS_WIDTH, storey * 0.1);
    }
  }

  const map = new CanvasTexture(paint.canvas);
  const emissiveMap = new CanvasTexture(glow.canvas);
  const surfaceMap = new CanvasTexture(surface.canvas);
  map.colorSpace = emissiveMap.colorSpace = SRGBColorSpace;
  map.anisotropy = emissiveMap.anisotropy = 8;
  return { map, emissiveMap, roughnessMap: surfaceMap, metalnessMap: surfaceMap };
}

export function createArchitecture() {
  const models = new Map();
  for (const [index, [name, design]] of Object.entries(designs).entries()) {
    const tiers = design.tiers.map(([bottom, top, width, depth, x = 0, z = 0]) => {
      const geometry = new BoxGeometry(width, top - bottom, depth).translate(x, (bottom + top) / 2, z);
      const uv = geometry.getAttribute('uv');
      const firstFloor = Math.round(bottom * design.floors);
      const floors = Math.round(top * design.floors) - firstFloor;
      const storey = FACADE_HEIGHT / design.floors;
      const facadeY = ATLAS_HEIGHT - FACADE_TOP - FACADE_HEIGHT + firstFloor * storey;
      for (let i = 0; i < uv.count; i++) {
        // Close each setback between whole rows of windows. Roof caps use solid cladding.
        const cladding = (i >= 8 && i < 16) || floors <= 1;
        uv.setY(i, cladding ? 0.99 : (facadeY + uv.getY(i) * floors * storey) / ATLAS_HEIGHT);
      }
      geometry.computeBoundingBox();
      return geometry;
    });
    const facade = new MeshStandardMaterial({
      ...paintFacades(design, index * 3),
      emissive: '#ffffff', emissiveIntensity: 0.85, roughness: 1, metalness: 1, envMapIntensity: 1.3,
    });
    models.set(name, {
      mesh: new Mesh(mergeGeometries(tiers), facade),
      sections: tiers.map(geometry => geometry.boundingBox),
    });
    tiers.forEach(geometry => geometry.dispose());
  }
  return models;
}
