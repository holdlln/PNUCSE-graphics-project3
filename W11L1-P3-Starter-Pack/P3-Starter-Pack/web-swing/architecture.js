import { BoxGeometry, CanvasTexture, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const designs = {
  terrace: {
    tiers: [[0, 0.27, 14, 12], [0.27, 0.66, 11.2, 9], [0.66, 0.94, 8.8, 7.8], [0.94, 1, 4.4, 4]],
    wall: '#b48783', trim: '#e0b1a0', glass: '#4b506f', reflection: '#817a9b',
  },
  exchange: {
    tiers: [[0, 0.18, 15, 10.6], [0.18, 0.91, 12.2, 9.2], [0.91, 0.97, 9.8, 7.4], [0.97, 1, 6.4, 4.4]],
    wall: '#b8a9c5', trim: '#ede2dd', glass: '#3b516e', reflection: '#6b8e9b',
  },
};

function paintFacade({ wall, trim, glass, reflection }, seed) {
  const image = document.createElement('canvas');
  image.width = 128;
  image.height = 256;
  const paint = image.getContext('2d');
  paint.fillStyle = wall;
  paint.fillRect(0, 0, 128, 256);
  paint.fillStyle = '#605369';
  paint.fillRect(0, 0, 128, 6);
  for (let floor = 0; floor < 13; floor++) {
    const y = 10 + floor * 18;
    paint.fillStyle = trim;
    paint.fillRect(0, y + 14, 128, 2);
    for (let bay = 0; bay < 6; bay++) {
      const x = 7 + bay * 20;
      const lit = (floor * 13 + bay * 7 + seed) % 23 < 4;
      paint.fillStyle = glass;
      paint.fillRect(x - 1, y - 1, 15, 14);
      paint.fillStyle = lit ? '#f7bd89' : reflection;
      paint.fillRect(x, y, 13, 11);
      paint.fillStyle = lit ? '#ffdab4' : glass;
      paint.fillRect(x, y + 5, 13, 5);
      paint.fillRect(x + 6, y, 1, 11);
    }
  }
  const texture = new CanvasTexture(image);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createArchitecture() {
  const models = new Map();
  for (const [index, [name, design]] of Object.entries(designs).entries()) {
    const tiers = design.tiers.map(([bottom, top, width, depth]) => {
      const geometry = new BoxGeometry(width, top - bottom, depth).translate(0, (bottom + top) / 2, 0);
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        // Sample the dark roof swatch for top/bottom, and align the facade stories.
        const roof = i >= 8 && i < 16;
        uv.setY(i, roof ? 0.99 : 0.025 + (bottom + uv.getY(i) * (top - bottom)) * 0.947);
      }
      return geometry;
    });
    const facade = new MeshStandardMaterial({ map: paintFacade(design, index * 3), roughness: 0.86 });
    models.set(name, new Mesh(mergeGeometries(tiers), facade));
    tiers.forEach(geometry => geometry.dispose());
  }
  return models;
}
