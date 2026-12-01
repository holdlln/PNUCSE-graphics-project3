import { Vector3 } from 'three';
import { firstOnSegment, SurfaceIndex } from './surfaces.js';

export const MAX_WEB_BENDS = 8;
const EDGE_CLEARANCE = 0.1;
const UNWRAP_DELAY = 0.04;
const SLIDE_RESPONSE = 36;
const AXES = ['x', 'y', 'z'];

function projectOnEdge(bend, from, to, result) {
  const { point, axis, cross, depth, min, max } = bend;
  // Unfold both legs onto a plane through the edge to find their shortest path.
  const near = Math.hypot(point[cross] - from[cross], point[depth] - from[depth]);
  const far = Math.hypot(point[cross] - to[cross], point[depth] - to[depth]);
  const t = near + far > 0 ? near / (near + far) : 0.5;
  result.copy(point);
  result[axis] = Math.max(min, Math.min(max, from[axis] + (to[axis] - from[axis]) * t));
  return result;
}

function edgePoints(box, from, to) {
  const points = [];
  for (const [i, axis] of AXES.entries()) {
    const cross = AXES[(i + 1) % 3];
    const depth = AXES[(i + 2) % 3];
    for (const a of [box.min[cross], box.max[cross]]) {
      for (const b of [box.min[depth], box.max[depth]]) {
        const point = new Vector3();
        point[cross] = a;
        point[depth] = b;
        const bend = { point, axis, cross, depth, min: box.min[axis], max: box.max[axis] };
        projectOnEdge(bend, from, to, point);
        points.push(bend);
      }
    }
  }
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) points.push({ point: new Vector3(x, y, z) });
    }
  }
  return points;
}

// The real solid blocks of a surface: the tiers of a stepped tower rather than its
// overall bounding box, so the web wraps the actual floor edges instead of empty air.
function solidSections(surface) {
  return surface.sections ?? [surface.bounds];
}

function shortestDetour(from, to, obstacle, buildings) {
  const region = obstacle.bounds.clone().expandByPoint(from).expandByPoint(to);
  const nearby = buildings.filter(({ bounds }) => bounds.intersectsBox(region));
  const solids = nearby.flatMap(solidSections);
  const candidates = solidSections(obstacle)
    .flatMap((section) => {
      const box = section.clone().expandByScalar(EDGE_CLEARANCE);
      box.min.y = Math.max(box.min.y, EDGE_CLEARANCE);
      return edgePoints(box, from, to);
    })
    .filter(({ point }) => !solids.some((section) => section.containsPoint(point)));
  // A visibility graph around this building. Edge weights are physical lengths.
  const points = [from, to, ...candidates.map(({ point }) => point)];
  const lengths = points.map(() => Infinity);
  const previous = points.map(() => -1);
  const visited = points.map(() => false);
  lengths[0] = 0;
  while (true) {
    let current = -1;
    for (let i = 0; i < points.length; i++) {
      if (!visited[i] && lengths[i] < (current < 0 ? Infinity : lengths[current])) current = i;
    }
    if (current < 0) return [];
    if (current === 1) break;
    visited[current] = true;
    for (let next = 1; next < points.length; next++) {
      if (visited[next]) continue;
      const distance = lengths[current] + points[current].distanceTo(points[next]);
      if (distance >= lengths[next] || (current === 0 && next === 1)) continue;
      if (firstOnSegment(points[current], points[next], nearby)) continue;
      lengths[next] = distance;
      previous[next] = current;
    }
  }
  const bends = [];
  for (let i = previous[1]; i > 0; i = previous[i]) bends.push(candidates[i - 2]);
  return bends;
}

export class WebRoute {
  constructor(buildings, index = new SurfaceIndex(buildings)) {
    this.buildings = buildings;
    this.index = index;
    this.bends = []; // Ordered from the original anchor toward the character.
    this.fixedLength = 0;
    this.clearTime = 0;
    this.slidePoint = new Vector3();
  }

  clear() {
    this.bends.length = 0;
    this.fixedLength = 0;
    this.clearTime = 0;
  }

  update(anchor, position, dt) {
    if (this.bends.length) {
      const previous = this.bends.at(-2)?.point ?? anchor;
      this.clearTime = firstOnSegment(position, previous, this.index) ? 0 : this.clearTime + dt;
      if (this.clearTime >= UNWRAP_DELAY) {
        do {
          this.bends.pop();
        } while (this.bends.length && !firstOnSegment(position, this.bends.at(-2)?.point ?? anchor, this.index));
        this.clearTime = 0;
      }
    }

    const pivot = this.bends.at(-1)?.point ?? anchor;
    const hit = firstOnSegment(position, pivot, this.index);
    if (hit && this.bends.length < MAX_WEB_BENDS) {
      const detour = shortestDetour(position, pivot, hit.surface, this.buildings);
      if (detour.length && this.bends.length + detour.length <= MAX_WEB_BENDS) {
        this.bends.push(...detour);
        this.clearTime = 0;
      }
    }

    const follow = 1 - Math.exp(-SLIDE_RESPONSE * dt);
    let previous = anchor;
    this.fixedLength = 0;
    for (const [index, bend] of this.bends.entries()) {
      if (bend.axis) {
        const next = this.bends[index + 1]?.point ?? position;
        const candidate = projectOnEdge(bend, previous, next, this.slidePoint).lerp(bend.point, 1 - follow);
        if (candidate.distanceToSquared(bend.point) > 1e-8 &&
            !firstOnSegment(previous, candidate, this.index) &&
            !firstOnSegment(candidate, next, this.index)) bend.point.copy(candidate);
      }
      this.fixedLength += previous.distanceTo(bend.point);
      previous = bend.point;
    }
  }
}
