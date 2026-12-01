import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ATLAS_WIDTH = 256;
const ATLAS_HEIGHT = 512;
const FACADE_TOP = 16;
const FACADE_HEIGHT = 482;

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

function paintFacades({ wall, trim, glass, reflection, roof, floors, bays, window, brickwork }, seed) {
  const paint = createFacadeLayer();
  const glow = createFacadeLayer();
  const gradient = paint.createLinearGradient(0, 0, 0, ATLAS_HEIGHT);
  gradient.addColorStop(0, trim);
  gradient.addColorStop(0.56, wall);
  gradient.addColorStop(1, wall);
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, ATLAS_WIDTH, ATLAS_HEIGHT);
  paint.fillStyle = roof;
  paint.fillRect(0, 0, ATLAS_WIDTH, 12);
  if (brickwork) {
    paint.fillStyle = 'rgba(88, 54, 42, 0.24)';
    for (let row = 0; row < 80; row++) {
      const y = FACADE_TOP + row * 6;
      paint.fillRect(0, y, ATLAS_WIDTH, 0.65);
      for (let x = (row % 2) * 8; x < ATLAS_WIDTH; x += 16) paint.fillRect(x, y, 0.65, 6);
    }
  }
  glow.fillStyle = '#000000';
  glow.fillRect(0, 0, ATLAS_WIDTH, ATLAS_HEIGHT);

  const storey = FACADE_HEIGHT / floors;
  const bayWidth = (ATLAS_WIDTH - 20) / bays;
  const [windowWidth, windowHeight, mullionWidth = 0.8] = window;
  const width = bayWidth * windowWidth;
  const height = storey * windowHeight;
  for (let floor = 0; floor < floors; floor++) {
    const y = FACADE_TOP + floor * storey;
    const top = y + (storey - height) / 2;
    const skyReflection = paint.createLinearGradient(0, top, 0, top + height);
    skyReflection.addColorStop(0, reflection);
    skyReflection.addColorStop(0.42, glass);
    skyReflection.addColorStop(1, glass);
    for (let bay = 0; bay < bays; bay++) {
      const x = 10 + (bay + 0.5) * bayWidth - width / 2;
      const lit = (floor * 13 + bay * 7 + seed) % 23 < 3;
      paint.fillStyle = glass;
      paint.fillRect(x, top, width, height);
      paint.fillStyle = lit ? '#d1baa0' : skyReflection;
      paint.fillRect(x + 1, top + 1, width - 2, height - 2);
      paint.fillStyle = trim;
      paint.fillRect(x + (width - mullionWidth) / 2, top + 1, mullionWidth, height - 2);
      if (lit) {
        glow.fillStyle = '#e6bd90';
        glow.fillRect(x + 1, top + 1, width - 2, height - 2);
      }
    }
  }

  const map = new CanvasTexture(paint.canvas);
  const emissiveMap = new CanvasTexture(glow.canvas);
  map.colorSpace = emissiveMap.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return { map, emissiveMap };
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
      emissive: '#ffe2bd', emissiveIntensity: 0.16, roughness: design.roughness,
    });
    models.set(name, {
      mesh: new Mesh(mergeGeometries(tiers), facade),
      sections: tiers.map(geometry => geometry.boundingBox),
    });
    tiers.forEach(geometry => geometry.dispose());
  }
  return models;
}
