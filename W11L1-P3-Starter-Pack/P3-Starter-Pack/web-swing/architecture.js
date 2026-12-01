import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const designs = {
  terrace: {
    tiers: [[0, 0.23, 1, 1], [0.23, 0.62, 0.86, 0.82], [0.62, 0.86, 0.69, 0.7],
      [0.86, 0.96, 0.53, 0.52], [0.96, 1, 0.31, 0.36]],
    wall: '#99877d', trim: '#b6a79a', glass: '#555659', reflection: '#797b7d',
    roof: '#665f5d', floors: 22, bays: 9,
  },
  exchange: {
    tiers: [[0, 0.22, 1, 1], [0.22, 0.82, 0.87, 0.78], [0.82, 0.96, 0.7, 0.68],
      [0.96, 1, 0.46, 0.38]],
    wall: '#b0a69a', trim: '#ccc2b5', glass: '#4f5459', reflection: '#8e9090',
    roof: '#6c6865', floors: 21, bays: 8,
  },
  glass: {
    tiers: [[0, 0.15, 1, 1], [0.15, 0.91, 0.88, 0.76, 0.035, 0.04],
      [0.91, 0.98, 0.74, 0.67, 0.035, 0.04], [0.98, 1, 0.38, 0.3, 0.035, 0.04]],
    wall: '#818a8f', trim: '#aab0b1', glass: '#46545e', reflection: '#818e98',
    roof: '#5c6368', floors: 23, bays: 10,
  },
  cornice: {
    tiers: [[0, 0.82, 0.97, 0.97], [0.82, 0.9, 1, 1], [0.9, 1, 0.62, 0.56, -0.1, 0.08]],
    wall: '#9c897e', trim: '#b7a396', glass: '#514d4b', reflection: '#827a75',
    roof: '#655d58', floors: 14, bays: 8,
  },
  masonry: {
    tiers: [[0, 0.16, 1, 1], [0.16, 0.86, 0.92, 0.92], [0.86, 0.93, 0.98, 0.98],
      [0.93, 1, 0.6, 0.46, 0.1, -0.1]],
    wall: '#a9a59f', trim: '#c1bcb5', glass: '#57595e', reflection: '#818489',
    roof: '#666564', floors: 16, bays: 9,
  },
  loft: {
    tiers: [[0, 0.57, 1, 1], [0.57, 0.9, 0.74, 0.82, -0.09, 0], [0.9, 1, 0.37, 0.44, -0.09, 0]],
    wall: '#8e817a', trim: '#a99c92', glass: '#4f4d4d', reflection: '#777476',
    roof: '#5b5755', floors: 13, bays: 7,
  },
};

function createFacadeLayer() {
  const image = document.createElement('canvas');
  image.width = 256;
  image.height = 512;
  return image.getContext('2d');
}

function paintFacades({ wall, trim, glass, reflection, roof, floors, bays }, seed) {
  const paint = createFacadeLayer();
  const glow = createFacadeLayer();
  const gradient = paint.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, trim);
  gradient.addColorStop(0.56, wall);
  gradient.addColorStop(1, roof);
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, 256, 512);
  paint.fillStyle = roof;
  paint.fillRect(0, 0, 256, 12);
  glow.fillStyle = '#000000';
  glow.fillRect(0, 0, 256, 512);

  const storey = 482 / floors;
  const bayWidth = 236 / bays;
  for (let floor = 0; floor < floors; floor++) {
    const y = 16 + floor * storey;
    paint.fillStyle = trim;
    paint.fillRect(0, y + storey - 3, 256, 2);
    for (let bay = 0; bay < bays; bay++) {
      const x = 10 + bay * bayWidth;
      const w = bayWidth * 0.69;
      const h = storey * 0.66;
      const lit = (floor * 13 + bay * 7 + seed) % 23 < 3;
      paint.fillStyle = glass;
      paint.fillRect(x, y + 1, w, h);
      paint.fillStyle = lit ? '#d9be9d' : reflection;
      paint.fillRect(x + 2, y + 3, w - 4, h * 0.64);
      paint.fillStyle = lit ? '#efd4ad' : glass;
      paint.fillRect(x + 2, y + 3 + h * 0.37, w - 4, h * 0.36);
      paint.fillStyle = trim;
      paint.fillRect(x + w * 0.48, y + 2, 1, h - 2);
      if (lit) {
        glow.fillStyle = '#e6ad78';
        glow.fillRect(x + 2, y + 3, w - 4, h - 3);
      }
    }
  }

  const map = new CanvasTexture(paint.canvas);
  const emissiveMap = new CanvasTexture(glow.canvas);
  map.colorSpace = emissiveMap.colorSpace = SRGBColorSpace;
  return { map, emissiveMap };
}

export function createArchitecture() {
  const models = new Map();
  for (const [index, [name, design]] of Object.entries(designs).entries()) {
    const tiers = design.tiers.map(([bottom, top, width, depth, x = 0, z = 0]) => {
      const geometry = new BoxGeometry(width, top - bottom, depth).translate(x, (bottom + top) / 2, z);
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        // Sample the roof swatch for top/bottom and align the facade stories.
        const roof = i >= 8 && i < 16;
        uv.setY(i, roof ? 0.99 : 0.025 + (bottom + uv.getY(i) * (top - bottom)) * 0.947);
      }
      geometry.computeBoundingBox();
      return geometry;
    });
    const facade = new MeshStandardMaterial({
      ...paintFacades(design, index * 3),
      emissive: '#ffe2bd', emissiveIntensity: 0.15, roughness: 0.82,
    });
    models.set(name, {
      mesh: new Mesh(mergeGeometries(tiers), facade),
      sections: tiers.map(geometry => geometry.boundingBox),
    });
    tiers.forEach(geometry => geometry.dispose());
  }
  return models;
}
