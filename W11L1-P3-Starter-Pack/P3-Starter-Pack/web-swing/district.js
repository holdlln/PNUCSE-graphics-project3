const COMMERCIAL = 'city-kit-commercial/';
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

function tower(profile, pos, rotY = 0) {
  const { variant, height, scale } = profile;
  return { model: COMMERCIAL + `building-skyscraper-${variant}.glb`, pos, rotY,
    height: Math.round(height * TOWER_HEIGHT_SCALE), scale };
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
      blocks.push({ x: centerX, z: centerZ, width: right - left - TILE, depth: south - north - TILE });
      if (flightPlazas.has(`${Math.abs(centerX)},${Math.abs(centerZ)}`)) continue;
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
      props.push(tower(placement, [x, 0, z], 90 * ((column + row) % 4)));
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
    const scale = prop.model.startsWith(COMMERCIAL) ? 0.64 : 0.69;
    return [tower({ ...profile, height: profile.height - 12, scale }, prop.pos, prop.rotY)];
  });

  const blocks = [];
  for (const streets of streetRings) {
    placeBlocks(props, blocks, streets, { outerOnly: true });
  }
  placeBlocks(props, blocks, { x: STREET_X, z: STREET_Z }, { startRow: INNER_STREET_Z.length - 1 });
  props.push(tower(towerProfiles[4], [AVENUE_X - AVENUE_TOWER_OFFSET, 0, 51]),
    tower(towerProfiles[3], [AVENUE_X + AVENUE_TOWER_OFFSET, 0, 51], 90));
  return { props, streets: createStreets(starterProps), blocks, avenueSidewalks: createAvenueSidewalks(),
    landmarkPosition: LANDMARK_POSITION };
}
