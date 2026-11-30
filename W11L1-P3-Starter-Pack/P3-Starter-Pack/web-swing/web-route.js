import { Vector3 } from 'three';
import { firstOnSegment } from './surfaces.js';

export const MAX_WEB_BENDS = 8;
const EDGE_CLEARANCE = 0.1;
const AXES = ['x', 'y', 'z'];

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
        // Unfold the two distances onto a plane through this edge to place the bend.
        const near = Math.hypot(a - from[cross], b - from[depth]);
        const far = Math.hypot(a - to[cross], b - to[depth]);
        const t = near + far > 0 ? near / (near + far) : 0.5;
        point[axis] = Math.max(box.min[axis], Math.min(box.max[axis], from[axis] + (to[axis] - from[axis]) * t));
        points.push(point);
      }
    }
  }
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) points.push(new Vector3(x, y, z));
    }
  }
  return points;
}

function shortestDetour(from, to, obstacle, buildings) {
  const box = obstacle.bounds.clone().expandByScalar(EDGE_CLEARANCE);
  box.min.y = Math.max(box.min.y, EDGE_CLEARANCE);
  const region = box.clone().expandByPoint(from).expandByPoint(to);
  const nearby = buildings.filter(({ bounds }) => bounds.intersectsBox(region));
  const candidates = edgePoints(box, from, to)
    .filter((point) => !nearby.some(({ bounds }) => bounds.containsPoint(point)));
  // A visibility graph around this building. Edge weights are physical lengths.
  const points = [from, to, ...candidates];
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
  for (let i = previous[1]; i > 0; i = previous[i]) bends.push(points[i]);
  return bends;
}

export class WebRoute {
  constructor(buildings) {
    this.buildings = buildings;
    this.bends = []; // Ordered from the original anchor toward the character.
    this.fixedLength = 0;
  }

  clear() {
    this.bends.length = 0;
    this.fixedLength = 0;
  }

  update(anchor, position) {
    while (this.bends.length > 0) {
      const previous = this.bends.at(-2) ?? anchor;
      if (firstOnSegment(position, previous, this.buildings)) break;
      const bend = this.bends.pop();
      this.fixedLength = Math.max(0, this.fixedLength - previous.distanceTo(bend));
    }

    let pivot = this.bends.at(-1) ?? anchor;
    const hit = firstOnSegment(position, pivot, this.buildings);
    if (!hit || this.bends.length >= MAX_WEB_BENDS) return;
    const detour = shortestDetour(position, pivot, hit.surface, this.buildings);
    if (this.bends.length + detour.length > MAX_WEB_BENDS) return;
    for (const bend of detour) {
      this.fixedLength += pivot.distanceTo(bend);
      this.bends.push(bend);
      pivot = bend;
    }
  }
}
