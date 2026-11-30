import { Box3, Ray, Sphere, Vector3 } from 'three';
import { rayAABB } from '../web/physics.js';

const EPSILON = 1e-8;
const END_MARGIN = 0.04;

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
  for (const surface of surfaces) {
    if (!surface.bounds.containsPoint(ray.origin)) {
      const entry = rayAABB(ray, surface.bounds);
      if (entry === null || entry >= nearest) continue;
    }
    for (const triangle of surface.triangles) {
      const distance = triangleDistance(ray, triangle);
      if (distance <= near || distance >= nearest) continue;
      nearest = distance;
      hit = surface;
    }
  }
  return hit ? { surface: hit, distance: nearest, point: ray.at(nearest, new Vector3()) } : null;
}

const segment = new Ray();
export function firstOnSegment(from, to, buildings) {
  const length = segment.direction.subVectors(to, from).length();
  if (length <= 2 * END_MARGIN) return null;
  segment.origin.copy(from);
  segment.direction.multiplyScalar(1 / length);
  return firstSurface(segment, buildings, END_MARGIN, length - END_MARGIN);
}

const rangeSphere = new Sphere();
const rangePoint = new Vector3();
const AIR_WEB_LENGTH = 24;

export function findWebTarget(ray, player, surfaces, occluders, range) {
  rangeSphere.set(player, range);
  if (!ray.intersectSphere(rangeSphere, rangePoint)) return null;
  const hit = firstSurface(ray, surfaces, EPSILON, ray.origin.distanceTo(rangePoint) + EPSILON);
  rangeSphere.radius = Math.min(AIR_WEB_LENGTH, range);
  const point = hit?.point ?? ray.intersectSphere(rangeSphere, new Vector3()) ?? rangePoint.clone();
  const front = firstOnSegment(player, point, occluders);
  if (front) return { ...front, kind: 'front' };
  return hit ? { ...hit, kind: 'surface' } : { point, kind: 'air' };
}
