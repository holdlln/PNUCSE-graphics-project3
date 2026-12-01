import { Vector3 } from 'three';
import { firstOnSegment } from './surfaces.js';
import { WebRoute } from './web-route.js';

export const STEP = 1 / 120;
export const TORSO_HEIGHT = 0.92;
export const BODY_RADIUS = 0.33;
export const MIN_WEB_LENGTH = 1.45;
const GRAVITY = 21;
const MAX_SPEED = 36;
const DIVE_GRAVITY = 48;
const DIVE_SPEED = 56;
const SLING_STRETCH = 16;
const SLING_PULL_SPEED = 15;
const MAX_REEL_SPEED = 30;
const REEL_ACCELERATION = 110;
const MIN_FREE_WEB_LENGTH = 0.32;
const WALL_CONTACT_WINDOW = 0.14;
const WALL_KICK_OUT = 11.5;
const WALL_KICK_UP = 10;
const AXES = ['x', 'y', 'z'];
const SKIN = 0.001;

// Sweep the character's torso point against a box expanded by its body dimensions.
function sweepBox(start, delta, box) {
  let enter = -Infinity;
  let exit = Infinity;
  let axis = null;
  for (const key of AXES) {
    if (Math.abs(delta[key]) < 1e-8) {
      if (start[key] <= box.min[key] || start[key] >= box.max[key]) return null;
      continue;
    }
    const a = (box.min[key] - start[key]) / delta[key];
    const b = (box.max[key] - start[key]) / delta[key];
    const near = Math.min(a, b);
    if (near > enter) {
      enter = near;
      axis = key;
    }
    exit = Math.min(exit, Math.max(a, b));
    if (enter > exit) return null;
  }
  if (!axis || enter < 0 || enter > 1) return null;
  return { time: enter, axis, sign: -Math.sign(delta[axis]), wall: axis !== 'y' };
}

function rampHeight(ramp, z) {
  return TORSO_HEIGHT + ramp.startY + (z - ramp.startZ) * ramp.slope;
}

function rampContains(ramp, x, z) {
  return x >= ramp.minX && x <= ramp.maxX && z >= ramp.startZ && z <= ramp.endZ;
}

function sweepRamp(start, delta, ramp) {
  const approach = delta.y - delta.z * ramp.slope;
  const height = start.y - rampHeight(ramp, start.z);
  if (approach >= 0 || height < -SKIN) return null;
  const time = Math.max(0, -height / approach);
  if (time > 1 || !rampContains(ramp, start.x + delta.x * time, start.z + delta.z * time)) return null;
  return { time, axis: 'y', sign: 1, ramp };
}

export class WebMotion {
  constructor(spawn, buildings, playBounds, buildingIndex, visibilityIndex) {
    this.spawn = spawn.clone();
    this.webRoute = new WebRoute(buildings, buildingIndex);
    this.visibilityIndex = visibilityIndex ?? this.webRoute.index;
    const clearance = new Vector3(BODY_RADIUS, 0, BODY_RADIUS);
    this.colliders = buildings.flatMap(({ bounds, collisionBounds = [bounds] }) =>
      collisionBounds.map((section) => {
        const box = section.clone().expandByVector(clearance);
        box.min.y -= 0.65;
        box.max.y += TORSO_HEIGHT;
        return box;
      }));
    this.playBounds = playBounds;
    this.ramps = playBounds.ramps ?? [];
    this.position = new Vector3();
    this.previousPosition = new Vector3();
    this.velocity = new Vector3();
    this.delta = new Vector3();
    this.radial = new Vector3();
    this.steering = new Vector3();
    this.target = new Vector3();
    this.wallNormal = new Vector3();
    this.reset();
  }

  reset() {
    this.position.copy(this.spawn).y += SKIN;
    this.previousPosition.copy(this.position);
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.wallContactTime = 0;
    this.diving = false;
    this.speedBonus = 0;
    this.release();
  }

  attach(point) {
    const length = this.position.distanceTo(point);
    if (this.anchor || !Number.isFinite(length)) return false;
    this.anchor = point.clone();
    this.diving = false;
    this.length = Math.max(MIN_WEB_LENGTH, length);
    this.taut = false;
    return true;
  }

  release() {
    this.anchor = null;
    this.slingshot = null;
    this.webRoute.clear();
    this.length = 0;
    this.reelSpeed = 0;
    this.taut = false;
  }

  startDive() {
    if (this.grounded || this.anchor) return;
    this.diving = true;
  }

  attachSecond(point) {
    if (!this.anchor || this.slingshot ||
        Math.hypot(point.x - this.anchor.x, point.z - this.anchor.z) < 8) return 'separation';
    if (firstOnSegment(this.position, this.anchor, this.visibilityIndex) ||
        firstOnSegment(this.position, point, this.visibilityIndex)) return 'blocked';
    const toMiddle = this.anchor.clone().lerp(point, 0.5).sub(this.position).setY(0);
    if (toMiddle.lengthSq() < 4) return 'separation';
    toMiddle.normalize();
    // Fire square to the band between the two anchors, like a real slingshot, so standing a
    // little off-centre still launches straight through the gap. Fall back to the midpoint
    // when the player stands far to one side.
    const direction = new Vector3(point.z - this.anchor.z, 0, this.anchor.x - point.x).normalize();
    if (direction.dot(toMiddle) < 0) direction.negate();
    if (direction.dot(toMiddle) < 0.6) direction.copy(toMiddle);
    this.slingshot = {
      anchor: point.clone(),
      origin: this.position.clone(),
      direction: direction.normalize(),
      charge: 0,
    };
    this.webRoute.clear();
    return 'attached';
  }

  clearSecond() {
    this.slingshot = null;
    this.length = Math.max(MIN_WEB_LENGTH, this.position.distanceTo(this.anchor));
    this.taut = false;
  }

  launchSlingshot() {
    const sling = this.slingshot;
    if (!sling || sling.charge * SLING_STRETCH < 1) return false;
    const power = sling.charge * (2 - sling.charge);
    const launchSpeed = 28 + power * 72;
    const lift = 12 + power * 20;
    this.velocity.multiplyScalar(0.2).addScaledVector(sling.direction, launchSpeed);
    this.velocity.y = Math.max(lift, this.velocity.y + lift);
    this.speedBonus = Math.max(0, this.velocity.length() - MAX_SPEED);
    this.grounded = false;
    return true;
  }

  jump() {
    if (this.grounded) {
      this.velocity.y = 8.7;
      this.grounded = false;
      return 'jump';
    }
    if (!this.canWallKick) return null;
    const outward = this.velocity.dot(this.wallNormal);
    this.velocity.addScaledVector(this.wallNormal, Math.max(0, WALL_KICK_OUT - outward));
    this.velocity.y = Math.max(this.velocity.y, WALL_KICK_UP);
    this.wallContactTime = 0;
    this.diving = false;
    return 'wall-kick';
  }

  get canWallKick() {
    return !this.grounded && this.wallContactTime > 0;
  }

  get webPivot() {
    return this.webRoute.bends.at(-1)?.point ?? this.anchor;
  }

  webDistance(position) {
    return this.webRoute.fixedLength + position.distanceTo(this.webPivot);
  }

  constrainWeb(pivot, length, shorteningSpeed) {
    this.radial.subVectors(this.target, pivot);
    const distance = this.radial.length();
    if (distance < length || distance === 0) return false;
    this.radial.divideScalar(distance);
    this.target.copy(pivot).addScaledVector(this.radial, length);
    const excess = Math.max(0, this.velocity.dot(this.radial) + shorteningSpeed);
    this.velocity.addScaledVector(this.radial, -excess);
    return true;
  }

  step(dt, move, reel, { charge = false } = {}) {
    this.previousPosition.copy(this.position);
    this.wallContactTime -= dt;
    const sling = this.slingshot;
    this.speedBonus = this.diving ? Math.max(this.speedBonus, DIVE_SPEED - MAX_SPEED) :
      Math.max(0, this.speedBonus - 12 * dt);
    if (sling && charge) {
      const pull = -SLING_PULL_SPEED * Math.min(1, (1 - sling.charge) * 10);
      const response = 1 - Math.exp(-9 * dt);
      this.velocity.x += (sling.direction.x * pull - this.velocity.x) * response;
      this.velocity.z += (sling.direction.z * pull - this.velocity.z) * response;
    } else if (this.grounded) {
      const response = 1 - Math.exp(-(move.lengthSq() ? 7 : 10) * dt);
      this.velocity.x += (move.x * 7 - this.velocity.x) * response;
      this.velocity.z += (move.z * 7 - this.velocity.z) * response;
    } else {
      this.steering.copy(move);
      if (this.anchor && this.taut && !sling) {
        this.radial.subVectors(this.position, this.webPivot).normalize();
        this.steering.addScaledVector(this.radial, -this.steering.dot(this.radial));
      }
      this.velocity.addScaledVector(this.steering, (this.anchor ? 14 : 7.5) * dt);
    }
    this.velocity.y -= (this.diving ? DIVE_GRAVITY : GRAVITY) * dt;
    this.velocity.clampLength(0, MAX_SPEED + this.speedBonus);
    this.target.copy(this.position).addScaledVector(this.velocity, dt);

    if (sling) {
      this.reelSpeed = 0;
      // Extend both webs along the pull axis so extra travel does not become free fall.
      const stretch = this.delta.subVectors(sling.origin, this.target).dot(sling.direction);
      const pullback = Math.max(0, Math.min(SLING_STRETCH, stretch));
      this.delta.copy(sling.origin).addScaledVector(sling.direction, -pullback);
      this.constrainWeb(this.anchor, this.delta.distanceTo(this.anchor), 0);
      this.constrainWeb(sling.anchor, this.delta.distanceTo(sling.anchor), 0);
    } else if (this.anchor) {
      // Ramp the shortening rate so that reeling feeds inward speed smoothly.
      this.reelSpeed = reel ? Math.min(this.reelSpeed + REEL_ACCELERATION * dt, MAX_REEL_SPEED) : 0;
      const previousLength = this.length;
      const fixed = this.webRoute.fixedLength;
      this.length = Math.max(MIN_WEB_LENGTH, fixed + MIN_FREE_WEB_LENGTH, this.length - this.reelSpeed * dt);
      this.taut = this.constrainWeb(this.webPivot, this.length - fixed, (previousLength - this.length) / dt);
    }

    this.sweep(this.delta.subVectors(this.target, this.position));
    if (this.grounded) {
      this.diving = false;
      this.speedBonus = 0;
    }
    if (sling) {
      const stretch = this.delta.subVectors(sling.origin, this.position).dot(sling.direction);
      sling.charge = Math.max(0, Math.min(1, stretch / SLING_STRETCH));
      if (firstOnSegment(this.position, this.anchor, this.visibilityIndex) ||
          firstOnSegment(this.position, sling.anchor, this.visibilityIndex)) this.clearSecond();
    }
    if (this.anchor && !this.slingshot) {
      // Resolve building contact first, then route around any newly crossed edges.
      this.webRoute.update(this.anchor, this.position, dt);
      const distance = this.webDistance(this.position);
      this.length = Math.max(this.length, distance);
      this.taut = distance >= this.length - SKIN;
    }
  }

  sweep(remaining) {
    // Walk down from the deck onto a slope without briefly losing floor contact.
    if (this.grounded && remaining.y <= 0) {
      const endX = this.position.x + remaining.x;
      const endZ = this.position.z + remaining.z;
      for (const ramp of this.ramps) {
        if (remaining.z * ramp.slope >= 0 || !rampContains(ramp, endX, endZ)) continue;
        const entryZ = Math.max(ramp.startZ, Math.min(ramp.endZ, this.position.z));
        if (!rampContains(ramp, this.position.x, entryZ) ||
            Math.abs(this.position.y - rampHeight(ramp, entryZ) - SKIN) > 2 * SKIN) continue;
        remaining.y = Math.min(remaining.y, rampHeight(ramp, endZ) - this.position.y - SKIN);
      }
    }
    this.grounded = false;
    for (let pass = 0; pass < 3 && remaining.lengthSq() > 1e-12; pass++) {
      let contact = null;
      if (remaining.y < 0) {
        const groundTime = (TORSO_HEIGHT - this.position.y) / remaining.y;
        const time = Math.max(0, groundTime);
        const landZ = this.position.z + remaining.z * time;
        const river = this.playBounds.river;
        if (time <= 1 && (!river || landZ <= river.near || landZ >= river.far)) {
          contact = { time, axis: 'y', sign: 1 };
        }
      }
      for (const ramp of this.ramps) {
        const hit = sweepRamp(this.position, remaining, ramp);
        if (hit && (!contact || hit.time < contact.time)) contact = hit;
      }
      for (const axis of ['x', 'z']) {
        if (!remaining[axis]) continue;
        const side = Math.sign(remaining[axis]);
        const limit = this.playBounds[side > 0 ? 'max' : 'min'][axis];
        const time = (limit - this.position[axis]) / remaining[axis];
        if (time >= 0 && time <= 1 && (!contact || time < contact.time)) {
          contact = { time, axis, sign: -side };
        }
      }
      for (const box of this.colliders) {
        const hit = sweepBox(this.position, remaining, box);
        if (hit && (!contact || hit.time < contact.time)) contact = hit;
      }
      if (!contact) {
        this.position.add(remaining);
        break;
      }
      const { time, axis, sign } = contact;
      this.position.addScaledVector(remaining, time);
      this.position[axis] += sign * SKIN;
      if (this.velocity[axis] * sign < 0) this.velocity[axis] = 0;
      if (axis === 'y' && sign > 0) this.grounded = true;
      if (contact.wall) {
        this.wallNormal.set(0, 0, 0);
        this.wallNormal[axis] = sign;
        this.wallContactTime = WALL_CONTACT_WINDOW;
      }
      remaining.multiplyScalar(1 - time);
      remaining[axis] = contact.ramp ? remaining.z * contact.ramp.slope : 0;
    }
    if (this.grounded) this.wallContactTime = 0;
  }
}
