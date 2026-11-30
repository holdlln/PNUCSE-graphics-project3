export const CITY_SIZE = 384;

const COMMERCIAL = 'city-kit-commercial/';
const ROADS = 'city-kit-roads/';
const TILE = 8;
const CORE_STREET_X = [-120, -72, -24, 24, 72, 120];
const CORE_STREET_Z = [-112, -64, -16, 16, 64, 112];
const OUTER_BLOCK_SPAN = 56;
const addOuterStreets = (streets) => [streets[0] - OUTER_BLOCK_SPAN, ...streets, streets.at(-1) + OUTER_BLOCK_SPAN];
const STREET_X = addOuterStreets(CORE_STREET_X);
const STREET_Z = addOuterStreets(CORE_STREET_Z);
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
  const spawnTower = tower({ variant: 'a', height: 53, scale: 0.8 }, [51, 0, 8]);
  props.push(spawnTower, tower({ variant: 'c', height: 68, scale: 0.9 }, [51, 0, -8]));

  const blocks = [];
  placeBlockRing(props, blocks, CORE_STREET_X, CORE_STREET_Z);
  placeBlockRing(props, blocks, STREET_X, STREET_Z, true);
  return { props, streets: createStreets(starterProps), blocks, spawnTower };
}
