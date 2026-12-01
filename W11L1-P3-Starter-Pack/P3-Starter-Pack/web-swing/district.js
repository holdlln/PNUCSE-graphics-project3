const COMMERCIAL = 'city-kit-commercial/';
const SUBURBAN = 'city-kit-suburban/';
const ROADS = 'city-kit-roads/';
const TILE = 8;
const CITY_MARGIN = 3 * TILE;
const LANDMARK_POSITION = [0, 0, -49];
const AVENUE_X = 24;
const AVENUE_TOWER_OFFSET = 20;
const OUTER_BLOCK_SPANS = [40, 40, 40, 40, 40, 40, 40, 24];
const AVENUE_BLOCK_SPAN = 48;
const AVENUE_EXTENSION_ROWS = 0;
const streetRings = [{
  x: [-104, -64, -24, 24, 64, 104],
  z: [-104, -64, -16, 16, 64, 104],
}];
const extendStreets = (streets, span) => [streets[0] - span, ...streets, streets.at(-1) + span];
for (const span of OUTER_BLOCK_SPANS) {
  const { x, z } = streetRings.at(-1);
  streetRings.push({ x: extendStreets(x, span), z: extendStreets(z, span) });
}
const { x: STREET_X, z: INNER_STREET_Z } = streetRings.at(-1);
const STREET_Z = [...INNER_STREET_Z, ...Array.from({ length: AVENUE_EXTENSION_ROWS },
  (_, i) => INNER_STREET_Z.at(-1) + (i + 1) * AVENUE_BLOCK_SPAN)];
export const CITY_BOUNDS = {
  min: { x: STREET_X[0] - CITY_MARGIN, z: STREET_Z[0] - CITY_MARGIN },
  max: { x: STREET_X.at(-1) + CITY_MARGIN, z: STREET_Z.at(-1) + CITY_MARGIN },
};
const TOWER_HEIGHT_SCALE = 1.08;
const towerProfiles = [
  { variant: 'a', height: 47, scale: 0.85 },
  { variant: 'b', height: 64, scale: 0.92 },
  { variant: 'c', height: 56, scale: 0.82 },
  { variant: 'd', height: 89, scale: 0.94 },
  { variant: 'e', height: 73, scale: 0.89 },
];
const facadePalettes = [
  ['#ffddc6', '#edb6ba', '#f7c9ad', '#d9b6c4', '#ffebd6'],
  ['#e0d8f8', '#b8cde9', '#d8bbdb', '#d9e8ee', '#e6c2e9'],
  ['#ffe1c4', '#c8e4da', '#ffeac9', '#eed0c3', '#c4d8e5'],
];
const shopVariants = ['a', 'b', 'd', 'e', 'f', 'g', 'i', 'j', 'l', 'n'];
const homeVariants = ['a', 'b', 'e', 'g', 'i', 'k', 'm', 'o', 'q', 's', 'u'];

function tower(profile, pos, rotY = 0, paint) {
  const { variant, height, scale } = profile;
  return { model: COMMERCIAL + `building-skyscraper-${variant}.glb`, pos, rotY,
    height: Math.round(height * TOWER_HEIGHT_SCALE), scale, paint };
}

function styleAt(x, z) {
  const seed = (Math.imul(x + 613, 73856093) ^ Math.imul(z + 331, 19349663)) >>> 0;
  const palette = facadePalettes[x < -72 ? 0 : z < -40 ? 1 : 2];
  return { seed, paint: palette[(seed >>> 12) % palette.length] };
}

function neighborhoodBuilding(pos, rotY, profile, paint, seed, tall) {
  const [, , z] = pos;
  const rank = seed % 10;
  if (tall || rank >= 6) {
    const building = tower(profile, pos, rotY, paint);
    if (!tall && (seed >>> 4) % 3 === 0) building.form = (seed >>> 16) % 2 ? 'terrace' : 'exchange';
    return building;
  }
  const house = rank < (z > 35 ? 4 : 3);
  const variants = house ? homeVariants : shopVariants;
  const variant = variants[(seed >>> 6) % variants.length];
  return {
    model: (house ? SUBURBAN + 'building-type-' : COMMERCIAL + 'building-') + variant + '.glb',
    pos, rotY, paint,
    height: house ? 8 + ((seed >>> 10) % 6) : 17 + ((seed >>> 10) % 18),
    scale: house ? 1.08 + ((seed >>> 16) % 4) * 0.08 : 1.10 + ((seed >>> 16) % 4) * 0.1,
  };
}

function addGarden(props, x, z, width, depth, seed, plaza) {
  const count = plaza ? 3 : 2;
  for (let i = 0; i < count; i++) {
    const angle = ((seed % 628) / 100) + i * (Math.PI * 2 / count);
    const model = i % 2 === 0 ? 'tree_tall.glb' : 'tree_default.glb';
    props.push({
      model: 'nature-kit/' + model,
      pos: [x + Math.cos(angle) * width * 0.34, 0, z + Math.sin(angle) * depth * 0.34],
      scale: 1.13 + ((seed >>> (i + 8)) % 4) * 0.12,
      paint: ((seed + i) % 3 === 0 ? '#e8b4c8' : '#b3cfb0'),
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
// Repeat six plazas in each quadrant to leave open turning space away from the avenue.
const flightPlazas = new Set(['124,84', '164,164', '244,124', '284,244', '324,324', '396,396']);

function createStreets(props) {
  const oldCrosswalks = new Map(props.filter(({ model }) => model === crosswalk)
    .map((prop) => [`${prop.pos[0]},${prop.pos[2]}`, prop]));
  const minX = STREET_X[0], maxX = STREET_X.at(-1);
  const minZ = STREET_Z[0], maxZ = STREET_Z.at(-1);
  const streets = [];

  for (let x = minX; x <= maxX; x += TILE) {
    for (let z = minZ; z <= maxZ; z += TILE) {
      const vertical = STREET_X.includes(x);
      const horizontal = STREET_Z.includes(z);
      if (!vertical && !horizontal) continue;

      let model = 'road-straight';
      let rotY = vertical ? 90 : 0;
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
      } else if (oldCrosswalks.has(`${x},${z}`)) {
        streets.push(oldCrosswalks.get(`${x},${z}`));
        continue;
      }
      streets.push({ model: ROADS + model + '.glb', pos: [x, -0.08, z], rotY });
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
      const block = { x: centerX, z: centerZ, width: right - left - TILE, depth: south - north - TILE };
      blocks.push(block);
      const { seed, paint } = styleAt(centerX, centerZ);
      if (flightPlazas.has(`${Math.abs(centerX)},${Math.abs(centerZ)}`)) {
        block.garden = true;
        addGarden(props, centerX, centerZ, block.width, block.depth, seed, true);
        continue;
      }
      // Keep the sides of each block open. Stagger the two rows of avenue anchors along Z.
      let side = 0;
      if (south > -64) {
        if (left === AVENUE_X) side = 1;
        else if (right === AVENUE_X) side = -1;
      }
      const profile = towerProfiles[(column + 3 * row) % towerProfiles.length];
      const placement = side ? { ...profile, height: Math.max(profile.height, 73) } : profile;
      const x = side ? AVENUE_X + side * AVENUE_TOWER_OFFSET : centerX;
      const stagger = Math.min(11, (south - north) / 2 - 12);
      const z = centerZ + side * stagger;
      const heading = side ? (column + row) % 4 : (seed >>> 18) % 4;
      const building = neighborhoodBuilding([x, 0, z], 90 * heading, placement, paint, seed, side !== 0);
      props.push(building);
      if (building.model.startsWith(SUBURBAN)) {
        block.garden = true;
        addGarden(props, centerX, centerZ, block.width, block.depth, seed, false);
      }
    }
  }
}

function createAvenueSidewalks() {
  const walks = [];
  for (let row = STREET_Z.indexOf(-64); row < STREET_Z.length - 1; row++) {
    const north = STREET_Z[row], south = STREET_Z[row + 1];
    for (const side of [-1, 1]) {
      walks.push({ x: AVENUE_X + side * 6, z: (north + south) / 2, width: 4, depth: south - north - TILE });
    }
  }
  return walks;
}

export function createDistrict(starterProps) {
  let buildingIndex = 0;
  const props = starterProps.flatMap((prop) => {
    if (starterRoads.has(prop.model)) return [];
    if (!prop.model.includes('/building-')) return [prop];
    const profile = towerProfiles[buildingIndex++ % towerProfiles.length];
    const [x, , z] = prop.pos;
    if (openStarterLots.has(`${x},${z}`)) return [];
    // The old commercial row has an 8 m spacing; keep its footprints within their lots.
    const { seed, paint } = styleAt(x, z);
    if (prop.model.startsWith(SUBURBAN)) {
      return [{ ...prop, height: 8 + ((seed >>> 12) % 4), paint }];
    }
    return [tower({ ...profile, height: profile.height - 12, scale: 0.64 }, prop.pos, prop.rotY, paint)];
  });

  const blocks = [];
  for (const streets of streetRings) {
    placeBlocks(props, blocks, streets, { outerOnly: true });
  }
  placeBlocks(props, blocks, { x: STREET_X, z: STREET_Z }, { startRow: INNER_STREET_Z.length - 1 });
  props.push(tower(towerProfiles[4], [AVENUE_X - AVENUE_TOWER_OFFSET, 0, 51], 0, '#ffd4ba'),
    tower(towerProfiles[3], [AVENUE_X + AVENUE_TOWER_OFFSET, 0, 51], 90, '#e2cbec'));
  return { props, streets: createStreets(starterProps), blocks, avenueSidewalks: createAvenueSidewalks(),
    landmarkPosition: LANDMARK_POSITION };
}
