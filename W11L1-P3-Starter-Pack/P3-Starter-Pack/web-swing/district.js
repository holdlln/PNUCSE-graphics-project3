const COMMERCIAL = 'city-kit-commercial/';
const ROADS = 'city-kit-roads/';
const TILE = 8;
export const ROAD_WIDTH = 14;
const CITY_MARGIN = 3 * TILE;
export const AVENUE_X = 24;
const AVENUE_TOWER_OFFSET = 29;
const AVENUE_START_Z = -72;
const OUTER_BLOCK_SPANS = [56, 48, 56, 48, 56, 48, 56, 32];
const AVENUE_BLOCK_SPAN = 48;
const AVENUE_EXTENSION_ROWS = 0;
const streetRings = [{
  x: [-120, -72, -24, 24, 72, 120],
  z: [-120, AVENUE_START_Z, -16, 16, -AVENUE_START_Z, 120],
}];
const extendStreets = (streets, span) => [streets[0] - span, ...streets, streets.at(-1) + span];
for (const span of OUTER_BLOCK_SPANS) {
  const { x, z } = streetRings.at(-1);
  streetRings.push({ x: extendStreets(x, span), z: extendStreets(z, span) });
}
const { x: STREET_X, z: INNER_STREET_Z } = streetRings.at(-1);
const STREET_Z = [...INNER_STREET_Z, ...Array.from({ length: AVENUE_EXTENSION_ROWS },
  (_, i) => INNER_STREET_Z.at(-1) + (i + 1) * AVENUE_BLOCK_SPAN)];
// Stand the Crown Tower at the north end of the avenue street so the spawn looks
// straight down the road to the bridge with no blocks in between.
const LANDMARK_DEPTH = 17.8;
const LANDMARK_POSITION = [AVENUE_X, 0, STREET_Z[0] - ROAD_WIDTH / 2 - LANDMARK_DEPTH / 2 - 0.6];
export const CITY_BOUNDS = {
  // One extra tile north leaves ground behind the tower.
  min: { x: STREET_X[0] - CITY_MARGIN, z: STREET_Z[0] - CITY_MARGIN - TILE },
  max: { x: STREET_X.at(-1) + CITY_MARGIN, z: STREET_Z.at(-1) + CITY_MARGIN },
};
const towerHeights = [63, 81, 72, 104, 91];
const towerForms = ['terrace', 'exchange', 'glass', 'twin', 'stepped'];
const midriseForms = ['cornice', 'masonry', 'loft', 'gallery'];
const facadeShades = ['#ffffff', '#f2f0ed', '#ebeae8', '#e4e3e1', '#f7f6f4'];
function styleAt(x, z) {
  const seed = (Math.imul(x + 613, 73856093) ^ Math.imul(z + 331, 19349663)) >>> 0;
  return { seed, paint: facadeShades[(seed >>> 12) % facadeShades.length] };
}

function urbanBuilding(pos, rotY, towerHeight, paint, seed, block, avenue) {
  const [x, , z] = pos;
  const downtown = Math.abs(x - AVENUE_X) < 125 && z > -155 && z < 200;
  const tall = avenue || seed % 10 >= (downtown ? 2 : 4);
  const forms = tall ? towerForms : midriseForms;
  const width = Math.min(block.width - 2 - 2 * Math.abs(x - block.x), avenue ? 20 + (seed % 3) : 25 + (seed % 8));
  const depth = Math.min(block.depth - 2 - 2 * Math.abs(z - block.z), 22 + ((seed >>> 11) % 9));
  return {
    form: forms[(seed >>> 6) % forms.length],
    pos, rotY, paint, footprint: [width, depth],
    height: tall ? towerHeight : 38 + ((seed >>> 10) % 22),
  };
}

function addGarden(props, x, z, width, depth, seed) {
  const count = 3;
  for (let i = 0; i < count; i++) {
    const angle = ((seed % 628) / 100) + i * (Math.PI * 2 / count);
    const model = i % 2 === 0 ? 'tree_tall.glb' : 'tree_default.glb';
    props.push({
      model: 'nature-kit/' + model,
      pos: [x + Math.cos(angle) * width * 0.34, 0, z + Math.sin(angle) * depth * 0.34],
      scale: 1.13 + ((seed >>> (i + 8)) % 4) * 0.12,
      paint: ((seed + i) % 3 === 0 ? '#a2a88f' : '#acb59c'),
      scenery: true,
    });
  }
}

const crosswalk = ROADS + 'road-crossing.glb';
const starterRoads = new Set([crosswalk, ROADS + 'road-straight.glb', ROADS + 'road-crossroad-path.glb']);
const openStarterLots = new Set([
  '-48,-27', '-12,-27', '12,-27', '48,-27',
  '-48,27', '-12,27', '12,27', '48,27',
  '-36,0', '36,0',
]);
// Locate plazas by block so they move with the outer streets when spacing changes.
const plazaBlocks = [[1, 0], [2, 2], [4, 1], [5, 4], [6, 6], [8, 8]];
const outerStreets = [streetRings[0].x.at(-2), ...streetRings.map(({ x }) => x.at(-1))];
const outerBlockCenters = outerStreets.slice(0, -1).map((start, i) => (start + outerStreets[i + 1]) / 2);
const flightPlazas = new Set(plazaBlocks
  .map(([column, row]) => `${outerBlockCenters[column]},${outerBlockCenters[row]}`));

function createStreets(props) {
  const oldCrosswalks = new Set(props.filter(({ model }) => model === crosswalk)
    .map(({ pos }) => `${pos[0]},${pos[2]}`));
  const minX = STREET_X[0], maxX = STREET_X.at(-1);
  const minZ = STREET_Z[0], maxZ = STREET_Z.at(-1);
  const widthScale = ROAD_WIDTH / TILE;
  const junctionOverhang = (ROAD_WIDTH - TILE) / 2;
  const streets = [];

  for (let x = minX; x <= maxX; x += TILE) {
    for (let z = minZ; z <= maxZ; z += TILE) {
      const vertical = STREET_X.includes(x);
      const horizontal = STREET_Z.includes(z);
      if (!vertical && !horizontal) continue;

      let model = 'road-straight';
      let rotY = vertical ? 90 : 0;
      const pos = [x, -0.08, z];
      let lengthScale = widthScale;
      if (vertical && horizontal) {
        // The corner tile opens west/south and the T-junction west/east/south at 0°.
        const edgeX = x === minX || x === maxX;
        const edgeZ = z === minZ || z === maxZ;
        if (edgeX && edgeZ) {
          model = 'road-bend-square';
          rotY = z === minZ ? (x === minX ? 90 : 0) : (x === minX ? 180 : 270);
        } else if (edgeX || edgeZ) {
          model = 'road-intersection';
          rotY = edgeX ? (x === minX ? 90 : 270) : (z === minZ ? 0 : 180);
        } else {
          model = 'road-crossroad-path';
          rotY = 0;
        }
      } else {
        if (oldCrosswalks.has(`${x},${z}`)) model = 'road-crossing';
        // The wider junction takes space from each adjoining straight tile.
        const axis = vertical ? 2 : 0;
        const crossings = vertical ? STREET_Z : STREET_X;
        const before = crossings.includes(pos[axis] - TILE) ? junctionOverhang : 0;
        const after = crossings.includes(pos[axis] + TILE) ? junctionOverhang : 0;
        lengthScale = (TILE - before - after) / TILE;
        pos[axis] += (before - after) / 2;
      }
      streets.push({ model: ROADS + model + '.glb', pos, rotY, stretch: [lengthScale, widthScale] });
    }
  }
  return streets;
}

function placeBlocks(props, blocks, { x: streetsX, z: streetsZ }, { startRow = 0, outerOnly = false }) {
  const lastColumn = streetsX.length - 2;
  const lastRow = streetsZ.length - 2;
  for (let column = 0; column <= lastColumn; column++) {
    for (let row = startRow; row <= lastRow; row++) {
      if (outerOnly && column > 0 && column < lastColumn && row > 0 && row < lastRow) continue;
      const left = streetsX[column], right = streetsX[column + 1];
      const north = streetsZ[row], south = streetsZ[row + 1];
      const centerX = (left + right) / 2, centerZ = (north + south) / 2;
      const block = { x: centerX, z: centerZ, width: right - left - ROAD_WIDTH, depth: south - north - ROAD_WIDTH };
      blocks.push(block);
      const { seed, paint } = styleAt(centerX, centerZ);
      if (flightPlazas.has(`${Math.abs(centerX)},${Math.abs(centerZ)}`)) {
        block.garden = true;
        addGarden(props, centerX, centerZ, block.width, block.depth, seed);
        continue;
      }
      // Keep the sides of each block open. Stagger the two rows of avenue anchors along Z.
      let side = 0;
      if (south > AVENUE_START_Z) {
        if (left === AVENUE_X) side = 1;
        else if (right === AVENUE_X) side = -1;
      }
      const height = towerHeights[(column + 3 * row) % towerHeights.length];
      const x = side ? AVENUE_X + side * AVENUE_TOWER_OFFSET : centerX;
      const stagger = Math.min(8, Math.max(0, (block.depth - 18) / 2));
      const z = centerZ + side * stagger;
      const heading = side ? (column + row) % 4 : (seed >>> 18) % 4;
      props.push(urbanBuilding([x, 0, z], 90 * heading, side ? Math.max(height, 79) : height,
        paint, seed, block, side !== 0));
    }
  }
}

function createAvenueSidewalks() {
  const walks = [];
  const width = 4;
  for (let row = STREET_Z.indexOf(AVENUE_START_Z); row < STREET_Z.length - 1; row++) {
    const north = STREET_Z[row], south = STREET_Z[row + 1];
    for (const side of [-1, 1]) {
      walks.push({ x: AVENUE_X + side * (ROAD_WIDTH + width) / 2, z: (north + south) / 2,
        width, depth: south - north - ROAD_WIDTH });
    }
  }
  return walks;
}

export function createDistrict(starterProps) {
  const props = starterProps.flatMap((prop) => {
    if (starterRoads.has(prop.model)) return [];
    if (!prop.model.includes('/building-')) return [prop];
    const [x, y, z] = prop.pos;
    if (openStarterLots.has(`${x},${z}`)) return [];
    const { seed, paint } = styleAt(x, z);
    const compact = prop.model.startsWith(COMMERCIAL);
    // Keep the starter blocks close to the center while clearing the wider road edges.
    const pos = compact ? [Math.sign(x) * (48 + Math.sign(z) * 9.75), y, 0]
      : [x + Math.sign(x) * 3, y, z + Math.sign(z) * (x === 0 ? 1 : 3)];
    const footprint = compact ? [12.2, 12.8] : [14.4, x === 0 ? 9.6 : 12];
    return [{
      form: compact ? 'exchange' : midriseForms[seed % midriseForms.length],
      pos, rotY: prop.rotY, paint,
      height: (compact ? 56 : 38) + ((seed >>> 12) % 17),
      footprint,
    }];
  });

  const blocks = [];
  for (const streets of streetRings) {
    placeBlocks(props, blocks, streets, { outerOnly: true });
  }
  placeBlocks(props, blocks, { x: STREET_X, z: STREET_Z }, { startRow: INNER_STREET_Z.length - 1 });
  props.push(
    { form: 'terrace', pos: [AVENUE_X - AVENUE_TOWER_OFFSET, 0, 48], rotY: 0, height: 79,
      footprint: [21, 22], paint: '#f2f0ed' },
    { form: 'glass', pos: [AVENUE_X + AVENUE_TOWER_OFFSET, 0, 48], rotY: 90, height: 96,
      footprint: [21, 22], paint: '#f7f6f4' },
  );
  // Fill the former Crown Tower site in the starter blocks with a copy of the nearest outer-lot building.
  const outerLotBuilding = props.find(({ form, pos }) =>
    form && pos[0] === 0 && pos[2] === (STREET_Z[0] + STREET_Z[1]) / 2);
  if (outerLotBuilding) props.push({ ...outerLotBuilding, pos: [0, 0, -49] });
  return { props, streets: createStreets(starterProps), blocks, avenueSidewalks: createAvenueSidewalks(),
    landmarkPosition: LANDMARK_POSITION };
}
