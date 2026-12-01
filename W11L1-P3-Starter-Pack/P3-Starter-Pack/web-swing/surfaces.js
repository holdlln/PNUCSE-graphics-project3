import { Box3, Ray, Vector3 } from 'three';

const EPSILON = 1e-8;
const END_MARGIN = 0.04;
const LEAF_SIZE = 8;

function buildBranch(items) {
  const bounds = new Box3();
  for (const { surface } of items) bounds.union(surface.bounds);
  if (items.length <= LEAF_SIZE) return { bounds, items };

  const axis = bounds.max.x - bounds.min.x >= bounds.max.z - bounds.min.z ? 'x' : 'z';
  items.sort((a, b) => a.center[axis] - b.center[axis]);
  const mid = Math.floor(items.length / 2);
  return { bounds, left: buildBranch(items.slice(0, mid)), right: buildBranch(items.slice(mid)) };
}

export class SurfaceIndex {
  constructor(surfaces) {
    this.root = surfaces.length ? buildBranch(surfaces.map((surface, order) => ({
      surface, order, center: surface.bounds.getCenter(new Vector3()),
    }))) : null;
  }
}

export function meshSurface(meshRoot, label) {
  meshRoot.updateWorldMatrix(true, true);
  const bounds = new Box3();
  const triangles = [];
  meshRoot.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const positions = mesh.geometry.getAttribute('position');
    if (!positions) return;
    const vertices = [];
    for (let i = 0; i < positions.count; i++) {
      const point = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      vertices.push(point);
      bounds.expandByPoint(point);
    }
    const index = mesh.geometry.index;
    const vertex = (i) => vertices[index ? index.getX(i) : i];
    const count = index?.count ?? vertices.length;
    for (let i = 0; i + 2 < count; i += 3) {
      const a = vertex(i);
      const ab = new Vector3().subVectors(vertex(i + 1), a);
      const ac = new Vector3().subVectors(vertex(i + 2), a);
      triangles.push({ a, ab, ac });
    }
  });
  return { label, bounds, triangles };
}

const p = new Vector3();
const offset = new Vector3();
const q = new Vector3();
const boxHit = new Vector3();

function boxDistance(ray, bounds) {
  if (bounds.containsPoint(ray.origin)) return 0;
  return ray.intersectBox(bounds, boxHit) ? boxHit.distanceTo(ray.origin) : Infinity;
}

// Solve origin + t*direction = a + u*ab + v*ac. Both faces count.
function triangleDistance(ray, { a, ab, ac }) {
  p.crossVectors(ray.direction, ac);
  const det = ab.dot(p);
  if (Math.abs(det) < EPSILON) return Infinity;
  const inv = 1 / det;
  offset.subVectors(ray.origin, a);
  const u = offset.dot(p) * inv;
  if (u < -EPSILON || u > 1 + EPSILON) return Infinity;
  q.crossVectors(offset, ab);
  const v = ray.direction.dot(q) * inv;
  if (v < -EPSILON || u + v > 1 + EPSILON) return Infinity;
  return ac.dot(q) * inv;
}

export function firstSurface(ray, surfaces, near = EPSILON, far = Infinity) {
  let nearest = far;
  let hit = null;
  let hitOrder = Infinity;
  function test(surface, order) {
    const entry = boxDistance(ray, surface.bounds);
    if (entry > nearest || entry >= far) return;
    for (const triangle of surface.triangles) {
      const distance = triangleDistance(ray, triangle);
      if (distance <= near || distance >= far || distance > nearest ||
          (distance === nearest && order >= hitOrder)) continue;
      nearest = distance;
      hit = surface;
      hitOrder = order;
    }
  }

  function visit(node, entry) {
    if (entry > nearest || entry >= far) return;
    if (node.items) {
      for (const { surface, order } of node.items) test(surface, order);
      return;
    }
    const left = boxDistance(ray, node.left.bounds);
    const right = boxDistance(ray, node.right.bounds);
    if (left <= right) {
      visit(node.left, left);
      visit(node.right, right);
    } else {
      visit(node.right, right);
      visit(node.left, left);
    }
  }

  if (surfaces instanceof SurfaceIndex) {
    if (surfaces.root) visit(surfaces.root, boxDistance(ray, surfaces.root.bounds));
  } else {
    surfaces.forEach(test);
  }
  return hit ? { surface: hit, distance: nearest, point: ray.at(nearest, new Vector3()) } : null;
}

const segment = new Ray();
export function firstOnSegment(from, to, surfaces) {
  const length = segment.direction.subVectors(to, from).length();
  if (length <= 2 * END_MARGIN) return null;
  segment.origin.copy(from);
  segment.direction.multiplyScalar(1 / length);
  return firstSurface(segment, surfaces, END_MARGIN, length - END_MARGIN);
}

export function findWebTarget(ray, player, surfaces) {
  const hit = firstSurface(ray, surfaces);
  if (!hit) return null;
  const blocked = firstOnSegment(player, hit.point, surfaces) !== null;
  return { ...hit, kind: blocked ? 'blocked' : 'surface' };
}
