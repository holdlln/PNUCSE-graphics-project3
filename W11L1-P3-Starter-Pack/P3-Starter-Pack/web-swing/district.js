const COMMERCIAL = 'city-kit-commercial/';
const ROADS = 'city-kit-roads/';
const TILE = 8;
const LANDMARK_POSITION = [0, 0, -49];
const OUTER_BLOCK_SPANS = [56, 48, 48, 48, 48];
const streetRings = [{
  x: [-120, -72, -24, 24, 72, 120],
  z: [-112, -64, -16, 16, 64, 112],
}];
const extendStreets = (streets, span) => [streets[0] - span, ...streets, streets.at(-1) + span];
for (const span of OUTER_BLOCK_SPANS) {
  const { x, z } = streetRings.at(-1);
  streetRings.push({ x: extendStreets(x, span), z: extendStreets(z, span) });
}
const { x: STREET_X, z: STREET_Z } = streetRings.at(-1);
export const CITY_SIZE = 2 * (Math.max(STREET_X.at(-1), STREET_Z.at(-1)) + 2 * TILE);
const towerProfiles = [
  { variant: 'a', height: 47, scale: 0.85 },
  { variant: 'b', height: 64, scale: 0.92 },
  { variant: 'c', height: 56, scale: 0.82 },
  { variant: 'd', height: 89, scale: 0.94 },
  { variant: 'e', height: 73, scale: 0.89 },
];

function tower(profile, pos, rotY = 0) {
  const { variant, height, scale } = profile;
  return { model: COMMERCIAL + `building-skyscraper-${variant}.glb`, pos, rotY, height, scale };
}

const crosswalk = ROADS + 'road-crossing.glb';
const starterRoads = new Set([crosswalk, ROADS + 'road-straight.glb', ROADS + 'road-crossroad-path.glb']);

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

function placeBlockRing(props, blocks, streetsX, streetsZ, staggeredLots = false) {
  const lastColumn = streetsX.length - 2;
  const lastRow = streetsZ.length - 2;
  for (let column = 0; column <= lastColumn; column++) {
    for (let row = 0; row <= lastRow; row++) {
      if (column > 0 && column < lastColumn && row > 0 && row < lastRow) continue;
      const left = streetsX[column], right = streetsX[column + 1];
      const north = streetsZ[row], south = streetsZ[row + 1];
      const width = right - left, depth = south - north;
      blocks.push({ x: (left + right) / 2, z: (north + south) / 2, width: width - TILE, depth: depth - TILE });
      const lotsZ = depth < 40 ? [(north + south) / 2] : [north + 13, south - 13];
      for (const [side, x] of [left + 13, right - 13].entries()) {
        // Stagger the outer towers across each block to leave a clear flight path.
        const lots = staggeredLots && lotsZ.length === 2 ? [(column + row + side) % 2] : lotsZ.keys();
        for (const lot of lots) {
          const profile = towerProfiles[(column + 2 * row + side + 3 * lot) % towerProfiles.length];
          props.push(tower(profile, [x, 0, lotsZ[lot]], 90 * ((column + row + side + lot) % 4)));
        }
      }
    }
  }
}

export function createDistrict(starterProps) {
  let buildingIndex = 0;
  const props = starterProps.filter(({ model }) => !starterRoads.has(model)).map((prop) => {
    if (!prop.model.includes('/building-')) return prop;
    const profile = towerProfiles[buildingIndex++ % towerProfiles.length];
    // The old commercial row has an 8 m spacing; keep its footprints within their lots.
    const scale = prop.model.startsWith(COMMERCIAL) ? 0.64 : 0.69;
    return tower({ ...profile, height: profile.height - 12, scale }, prop.pos, prop.rotY);
  });
  props.push(tower({ variant: 'a', height: 53, scale: 0.8 }, [51, 0, 8]),
    tower({ variant: 'c', height: 68, scale: 0.9 }, [51, 0, -8]));

  const blocks = [];
  for (const [ring, streets] of streetRings.entries()) {
    placeBlockRing(props, blocks, streets.x, streets.z, ring > 0);
  }
  return { props, streets: createStreets(starterProps), blocks, landmarkPosition: LANDMARK_POSITION };
}
