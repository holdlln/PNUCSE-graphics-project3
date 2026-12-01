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
    wall: '#afb8bf', trim: '#e0e3e1', glass: '#4e6a7b', reflection: '#a6bac5',
    roof: '#8c989d', floors: 22, bays: 9, window: [0.86, 0.82], roughness: 0.46,
  },
  exchange: {
    tiers: [[0, 0.17, 1, 1], [0.17, 0.93, 0.84, 0.82, -0.045], [0.93, 0.96, 0.88, 0.86, -0.045],
      [0.96, 1, 0.48, 0.42, -0.1, 0.09]],
    wall: '#d4cec1', trim: '#ece8dd', glass: '#536474', reflection: '#95a5ac',
    roof: '#a49f96', floors: 21, bays: 8, window: [0.59, 0.87], roughness: 0.67,
  },
  glass: {
    tiers: [[0, 0.13, 1, 1], [0.13, 0.94, 0.92, 0.84, 0.025, 0.04],
      [0.94, 0.97, 0.82, 0.76, 0.025, 0.04], [0.97, 1, 0.46, 0.46, 0.12, -0.03]],
    wall: '#718998', trim: '#b8c9cf', glass: '#3e6075', reflection: '#91b2c3',
    roof: '#80959f', floors: 23, bays: 12, window: [0.97, 0.95], roughness: 0.32,
  },
  cornice: {
    tiers: [[0, 0.79, 0.97, 0.97], [0.79, 0.84, 1, 1], [0.84, 1, 0.65, 0.57, -0.1, 0.08]],
    wall: '#b7aca0', trim: '#d7cec1', glass: '#576b77', reflection: '#9daeb5',
    roof: '#938c82', floors: 14, bays: 8, window: [0.91, 0.58], roughness: 0.63,
  },
  masonry: {
    tiers: [[0, 0.16, 1, 1], [0.16, 0.86, 0.92, 0.92], [0.86, 0.93, 0.98, 0.98],
      [0.93, 1, 0.6, 0.46, 0.1, -0.1]],
    wall: '#c7c9c4', trim: '#e2e1d9', glass: '#596d7a', reflection: '#a1acaf',
    roof: '#8e938f', floors: 16, bays: 9, window: [0.66, 0.72], roughness: 0.74,
  },
  loft: {
    tiers: [[0, 0.57, 1, 1], [0.57, 0.9, 0.74, 0.82, -0.09, 0], [0.9, 1, 0.37, 0.44, -0.09, 0]],
    wall: '#a9a6a0', trim: '#d1cbc4', glass: '#4c697a', reflection: '#91a8b5',
    roof: '#818988', floors: 13, bays: 7, window: [0.88, 0.76], roughness: 0.53,
  },
};

function createFacadeLayer() {
  const image = document.createElement('canvas');
  image.width = ATLAS_WIDTH;
  image.height = ATLAS_HEIGHT;
  return image.getContext('2d');
}

function paintFacades({ wall, trim, glass, reflection, roof, floors, bays, window }, seed) {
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
  glow.fillStyle = '#000000';
  glow.fillRect(0, 0, ATLAS_WIDTH, ATLAS_HEIGHT);

  const storey = FACADE_HEIGHT / floors;
  const bayWidth = (ATLAS_WIDTH - 20) / bays;
  const width = bayWidth * window[0];
  const height = storey * window[1];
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
      paint.fillRect(x + width / 2, top + 1, 0.8, height - 2);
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
