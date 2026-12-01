import * as THREE from 'three';
import { Animator, headingOf, turnToward } from '../web/actors.js';
import { Sound } from '../web/sound.js';
import { loadCity } from './city.js';
import { STEP, TORSO_HEIGHT, WebMotion } from './motion.js';
import { findWebTarget, firstOnSegment, SurfaceIndex } from './surfaces.js';
import { MAX_WEB_BENDS } from './web-route.js';
import { addThwip } from './thwip.js';

const viewport = document.getElementById('viewport');
const status = document.getElementById('status');
const statusValue = document.getElementById('status-value');
const aimLabel = document.getElementById('aim');
const cursor = document.getElementById('cursor');
const speedLabel = document.getElementById('speed');
const speedometer = document.getElementById('speedometer');
const GAUGE_MAX_KMH = 160;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
const basePixelRatio = Math.min(devicePixelRatio, 1.5);
renderer.setPixelRatio(basePixelRatio);
const canvas = renderer.domElement;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', '웹 스윙 조작 화면');
viewport.append(canvas);
const keys = new Set();
let ready = false;

// Webs fire with the left mouse button, and only while the pointer is locked to the
// game: the first click only locks the mouse, so it never launches a web by accident.
let webHeld = false;
const isLocked = () => document.pointerLockElement === canvas;
function letGoOfWeb() {
  if (!webHeld) return;
  webHeld = false;
  if (ready) releaseWeb();
}

canvas.addEventListener('mousedown', (event) => {
  canvas.focus({ preventScroll: true });
  if (event.button === 2) event.preventDefault();
  if (event.button !== 0 || !ready || !isLocked() || webHeld) return;
  webHeld = true;
  sound.resume();
  fireWeb();
});
addEventListener('mouseup', (event) => {
  if (event.button === 0) letGoOfWeb();
});
canvas.addEventListener('click', async () => {
  if (!ready || document.pointerLockElement === canvas) return;
  try {
    if (typeof canvas.requestPointerLock === 'function') await canvas.requestPointerLock();
    else showNotice('우클릭 드래그로 시점 회전');
  } catch {
    showNotice('우클릭 드래그로 시점 회전');
  }
});
document.addEventListener('pointerlockchange', () => {
  canvas.dataset.mouseLook = String(isLocked());
  if (!isLocked()) letGoOfWeb();
});
addEventListener('mousemove', (event) => {
  if (!ready || (document.pointerLockElement !== canvas && !(event.buttons & 2))) return;
  if (event.movementX || event.movementY) mouseIdle = 0;
  orbit.yaw -= event.movementX * 0.004;
  orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + event.movementY * 0.004, -0.55, 1.3);
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
addEventListener('keydown', (event) => {
  if (!ready) return;
  sound.resume();
  keys.add(event.code);
  if (event.code === 'Space') event.preventDefault();
  if (!event.repeat) handleAction(event.code);
});
addEventListener('keyup', (event) => {
  keys.delete(event.code);
});
addEventListener('blur', () => {
  keys.clear();
  letGoOfWeb();
});

const scene = new THREE.Scene();
const BASE_FOV = 62;
const SLING_CAMERA_TIME = 0.65;
const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.12);
function resize() {
  camera.aspect = viewport.clientWidth / viewport.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
}
resize();
addEventListener('resize', resize);

const { character, spawn, buildings, surfaces, playBounds, updateWater, viewDistance } = await loadCity(scene, renderer);
const buildingIndex = new SurfaceIndex(buildings);
const targetIndex = new SurfaceIndex(surfaces);
camera.far = viewDistance;
camera.updateProjectionMatrix();
const motion = new WebMotion(spawn, buildings, playBounds, buildingIndex, targetIndex);
const renderPosition = new THREE.Vector3();
const avatar = new THREE.Group();
avatar.rotation.order = 'YXZ';
avatar.add(character.obj);
scene.add(avatar);
character.obj.position.y = -TORSO_HEIGHT;
character.obj.traverse((node) => { if (node.isMesh) node.castShadow = false; });
const animation = new Animator(character.obj, character.clips);
const rightArm = character.obj.getObjectByName('arm-right');
const leftArm = character.obj.getObjectByName('arm-left');
const hand = new THREE.Vector3();
const wristOffset = new THREE.Vector3(0, -0.13, 0);
const armDown = new THREE.Vector3(0, -1, 0);
const armDirection = new THREE.Vector3();
const armAim = new THREE.Quaternion();
const tetherDirection = new THREE.Vector3();
const heading = new THREE.Vector3();

const sound = new Sound(scene);
addThwip(sound);
sound.load().catch((error) => console.warn('효과음 로드 실패', error));

const segmentCount = 10;
const ropeCapacity = segmentCount + MAX_WEB_BENDS;
const rope = new THREE.Group();
const webRadius = 0.036;
const segmentGeometry = new THREE.CylinderGeometry(webRadius, webRadius, 1, 6);
const segmentMaterial = new THREE.MeshBasicMaterial({ color: '#e8fff7' });
for (let i = 0; i < ropeCapacity; i++) rope.add(new THREE.Mesh(segmentGeometry, segmentMaterial));
// Draw only the portions behind the depth buffer as a faint, dashed guide.
const guideGeometry = new THREE.BufferGeometry();
const guidePoints = new THREE.BufferAttribute(new Float32Array((ropeCapacity + 1) * 3), 3);
const guideDistances = new THREE.BufferAttribute(new Float32Array(ropeCapacity + 1), 1);
guideGeometry.setAttribute('position', guidePoints);
guideGeometry.setAttribute('lineDistance', guideDistances);
const guide = new THREE.Line(guideGeometry, new THREE.LineDashedMaterial({
  color: '#a9ffe1', transparent: true, opacity: 0.45, depthWrite: false,
  depthFunc: THREE.GreaterDepth, dashSize: 0.35, gapSize: 0.25,
}));
guide.frustumCulled = false;
rope.add(guide);
scene.add(rope);
const endpoint = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8),
  new THREE.MeshBasicMaterial({ color: '#dcfff5' }));
scene.add(endpoint);
const secondMaterial = new THREE.MeshBasicMaterial({ color: '#ffe6bc' });
const secondRope = new THREE.Mesh(segmentGeometry, secondMaterial);
const secondEndpoint = new THREE.Mesh(endpoint.geometry, secondMaterial);
scene.add(secondRope, secondEndpoint);
const secondWebBase = new THREE.Color('#ffe6bc');
const secondWebCharged = new THREE.Color('#ffc05e');
const up = new THREE.Vector3(0, 1, 0);
const lastRopePoint = new THREE.Vector3();
const nextRopePoint = new THREE.Vector3();
const ropeDelta = new THREE.Vector3();
const RELEASE_FLASH = 0.28;
let flashTime = 0;
let webAge = 0;

function drawSegment(piece, from, to) {
  ropeDelta.subVectors(to, from);
  piece.position.copy(from).addScaledVector(ropeDelta, 0.5);
  piece.scale.y = ropeDelta.length();
  piece.quaternion.setFromUnitVectors(up, ropeDelta.normalize());
}

function drawSecondWeb() {
  const sling = motion.slingshot;
  secondRope.visible = secondEndpoint.visible = Boolean(sling);
  if (!sling) return;
  hand.copy(wristOffset);
  if (leftArm) leftArm.localToWorld(hand);
  else hand.copy(renderPosition);
  drawSegment(secondRope, hand, sling.anchor);
  secondEndpoint.position.copy(sling.anchor);
  secondMaterial.color.copy(secondWebBase).lerp(secondWebCharged, sling.charge);
}

function drawWeb(dt, reeling) {
  drawSecondWeb();
  rope.visible = motion.anchor !== null;
  if (!motion.anchor) {
    flashTime -= dt;
    endpoint.visible = flashTime > 0;
    if (endpoint.visible) endpoint.scale.setScalar(1 + 1.2 * (flashTime / RELEASE_FLASH));
    return;
  }
  webAge += dt;
  endpoint.position.copy(motion.anchor);
  endpoint.visible = webAge >= 0.09;
  endpoint.scale.setScalar(1);
  segmentMaterial.color.set(reeling ? '#a9ffe1' : '#e8fff7');
  hand.copy(wristOffset);
  if (rightArm) rightArm.localToWorld(hand);
  else hand.copy(motion.position);
  const { bends } = motion.webRoute;
  const pivot = motion.webPivot;
  const canSag = !motion.slingshot && (!bends.length || bends.at(-1).axis === 'y');
  const slack = canSag ? Math.min(2, hand.distanceTo(pivot) * 0.24,
    Math.max(0, motion.length - motion.webDistance(renderPosition)) * 0.25) : 0;
  const fired = 1 - (1 - Math.min(webAge / 0.09, 1)) ** 2;
  const drawnCount = segmentCount + (webAge >= 0.09 ? bends.length : 0);
  lastRopePoint.copy(hand);
  guidePoints.setXYZ(0, hand.x, hand.y, hand.z);
  let guideDistance = 0;
  for (let i = 0; i < ropeCapacity; i++) {
    const piece = rope.children[i];
    piece.visible = i < drawnCount;
    if (!piece.visible) continue;
    if (i < segmentCount) {
      const t = (i + 1) * fired / segmentCount;
      nextRopePoint.lerpVectors(hand, pivot, t).y -= slack * 4 * t * (1 - t);
    } else {
      const index = bends.length - 2 - (i - segmentCount);
      nextRopePoint.copy(bends[index]?.point ?? motion.anchor);
    }
    drawSegment(piece, lastRopePoint, nextRopePoint);
    guideDistance += piece.scale.y;
    guidePoints.setXYZ(i + 1, nextRopePoint.x, nextRopePoint.y, nextRopePoint.z);
    guideDistances.setX(i + 1, guideDistance);
    lastRopePoint.copy(nextRopePoint);
  }
  guideGeometry.setDrawRange(0, drawnCount + 1);
  guidePoints.needsUpdate = guideDistances.needsUpdate = true;
}

const defaults = { yaw: Math.PI, pitch: 0.509, distance: 11.5 };
const orbit = { ...defaults };
const AIM_HEIGHT_ABOVE_TORSO = 0.72;
const CAMERA_MIN_HEIGHT = 0.30;
const aimRay = new THREE.Ray();
const cameraPivot = new THREE.Vector3();
const cameraGoal = new THREE.Vector3();
const cameraLookAt = new THREE.Vector3();
const lookDirection = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const move = new THREE.Vector3();
let cameraDistance = 0;

// Action view (V): a closer, lower over-the-shoulder camera that leans into swings,
// drifts behind the direction of travel while the mouse rests, and shakes on impacts.
const ACTION_VIEW = { distance: 6.6, shoulder: 0.9, lift: 0.25, pitch: 0.2, fov: 6 };
let actionView = false;
let mouseIdle = 0;
let cameraRoll = 0;
let shakeTime = 0;
let shakeStrength = 0;
const cameraShoulder = new THREE.Vector3();
function shakeCamera(strength, duration = 0.32) {
  if (!actionView) return;
  shakeStrength = Math.max(shakeStrength * (shakeTime > 0 ? 1 : 0), strength);
  shakeTime = Math.max(shakeTime, duration);
}
function toggleActionView() {
  actionView = !actionView;
  orbit.pitch = actionView ? ACTION_VIEW.pitch : defaults.pitch;
  shakeTime = 0;
  showNotice(actionView ? '액션뷰' : '기본 시점');
}

function setLookDirection(direction) {
  const cosine = Math.cos(orbit.pitch);
  return direction.set(-Math.sin(orbit.yaw) * cosine, -Math.sin(orbit.pitch), -Math.cos(orbit.yaw) * cosine);
}

function updateCamera(dt, snap = false) {
  const speed = Math.hypot(motion.velocity.x, motion.velocity.z);
  const blend = snap ? 1 : 1 - Math.exp(-10 * dt);
  mouseIdle += dt;
  if (actionView && !motion.grounded && speed > 6 && mouseIdle > 0.8 && !motion.slingshot) {
    // Ease the view round behind the direction of travel.
    const travelYaw = Math.atan2(-motion.velocity.x, -motion.velocity.z);
    const turn = Math.atan2(Math.sin(travelYaw - orbit.yaw), Math.cos(travelYaw - orbit.yaw));
    orbit.yaw += turn * (1 - Math.exp(-1.4 * dt));
  }
  cameraPivot.copy(renderPosition).y += AIM_HEIGHT_ABOVE_TORSO;
  setLookDirection(lookDirection);
  if (actionView) {
    cameraShoulder.set(-lookDirection.z, 0, lookDirection.x).normalize().multiplyScalar(ACTION_VIEW.shoulder);
    cameraPivot.add(cameraShoulder).y += ACTION_VIEW.lift;
  }
  const baseDistance = actionView ? ACTION_VIEW.distance * orbit.distance / defaults.distance : orbit.distance;
  const desiredDistance = baseDistance + Math.min(speed * (actionView ? 0.06 : 0.085), 2);
  cameraGoal.copy(cameraPivot).addScaledVector(lookDirection, -desiredDistance);
  const wall = firstOnSegment(cameraPivot, cameraGoal, buildingIndex);
  let room = wall ? Math.max(0, wall.distance - 0.45) : desiredDistance;
  if (cameraGoal.y < CAMERA_MIN_HEIGHT) {
    // Shorten the boom along the aim direction as it approaches the ground.
    room = Math.min(room, (cameraPivot.y - CAMERA_MIN_HEIGHT) / lookDirection.y);
  }
  cameraDistance = snap ? room : Math.min(room,
    THREE.MathUtils.lerp(cameraDistance, room, 1 - Math.exp(-6 * dt)));
  camera.position.copy(cameraPivot).addScaledVector(lookDirection, -cameraDistance);
  camera.lookAt(cameraLookAt.copy(camera.position).add(lookDirection));
  // Lean with the swing (follows the avatar's bank) and add a short impact shake.
  const rollGoal = actionView ? -avatar.rotation.z * 0.45 : 0;
  cameraRoll = snap ? rollGoal : THREE.MathUtils.lerp(cameraRoll, rollGoal, 1 - Math.exp(-4 * dt));
  if (cameraRoll) camera.rotateZ(cameraRoll);
  if (shakeTime > 0) {
    shakeTime -= dt;
    const amount = shakeStrength * Math.max(0, shakeTime) / 0.32;
    camera.position.x += (Math.random() - 0.5) * amount;
    camera.position.y += (Math.random() - 0.5) * amount;
    camera.rotateZ((Math.random() - 0.5) * amount * 0.04);
  }
  const launchFov = 10 * slingCameraTime / SLING_CAMERA_TIME;
  const lookFov = BASE_FOV + (actionView ? ACTION_VIEW.fov : 0) + Math.min(speed * (actionView ? 0.42 : 0.3), actionView ? 14 : 9) +
    (motion.diving ? 11 : launchFov);
  const fov = THREE.MathUtils.lerp(camera.fov, lookFov, blend);
  if (fov !== camera.fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  avatar.visible = cameraDistance * cameraDistance > 1.25;
}

let shotNotice = '';
let noticeTime = 0;
let wallKickTime = 0;
let slingCameraTime = 0;
function aimAtCenter() {
  // In action view the camera sits off the shoulder, so aim along its own centre ray.
  if (actionView && cameraDistance > 0) aimRay.origin.copy(camera.position);
  else aimRay.origin.copy(renderPosition).y += AIM_HEIGHT_ABOVE_TORSO;
  setLookDirection(aimRay.direction);
  return findWebTarget(aimRay, motion.position, targetIndex);
}

const stateLabels = {
  grounded: '이동',
  flight: '비행',
  dive: '급강하',
  swing: '스윙',
  reeling: '줄 감기',
  slingshot: '슬링샷',
};
const aimMessages = { surface: '클릭 · 줄 걸기', blocked: '표면이 가려짐', miss: '표면을 조준하세요' };
const nextAimMessages = { surface: '놓고 다시 클릭 · Q 두 번째 줄', blocked: '다음 표면이 가려짐', miss: '다음 표면을 조준하세요' };
function showNotice(message, duration = 0.95) {
  shotNotice = message;
  noticeTime = duration;
}

function fireWeb() {
  if (motion.anchor) return;
  const aim = aimAtCenter();
  if (!aim) {
    showNotice('표면을 조준하세요');
    return;
  }
  if (aim.kind === 'blocked') {
    noticeTime = 0;
    return;
  }
  if (motion.attach(aim.point)) {
    webAge = 0;
    flashTime = 0;
    noticeTime = 0;
    sound.play('thwip');
  } else {
    showNotice('다른 표면을 조준하세요');
  }
}

function toggleSecondWeb() {
  if (motion.slingshot) {
    motion.clearSecond();
    showNotice('두 번째 줄 해제');
    return;
  }
  if (!motion.anchor) {
    showNotice('클릭으로 먼저 줄을 거세요');
    return;
  }
  const aim = aimAtCenter();
  if (aim?.kind !== 'surface') {
    showNotice(aim?.kind === 'blocked' ? '두 번째 표면이 가려짐' : '다른 표면을 조준하세요');
    return;
  }
  const result = motion.attachSecond(aim.point);
  if (result !== 'attached') {
    showNotice(result === 'blocked' ? '두 줄의 경로가 가려짐' : '더 먼 표면을 조준하세요');
    return;
  }
  noticeTime = 0;
  sound.play('thwip');
}

function releaseWeb() {
  if (!motion.anchor) return;
  if (webAge < 0.18) {
    endpoint.position.copy(motion.anchor);
    flashTime = RELEASE_FLASH;
  }
  const launched = motion.launchSlingshot();
  motion.release();
  if (launched) {
    slingCameraTime = SLING_CAMERA_TIME;
    shakeCamera(0.45);
  }
  showNotice(launched ? '슬링샷 발사 · 클릭으로 연결' : '줄 해제 · 클릭으로 다시 연결', 1.4);
}

canvas.addEventListener('wheel', (event) => {
  orbit.distance = THREE.MathUtils.clamp(orbit.distance * 0.9 ** (-Math.sign(event.deltaY)), 4, 28);
});
function handleAction(key) {
  if (key === 'Escape' && document.pointerLockElement === canvas) document.exitPointerLock();
  if (key === 'Space' && motion.jump() === 'wall-kick') {
    wallKickTime = 0.28;
    shakeCamera(0.25);
  }
  if (key === 'KeyV') toggleActionView();
  if (key === 'KeyQ') toggleSecondWeb();
  if (key === 'KeyF') motion.startDive();
  if (key === 'KeyM') {
    sound.toggleMute();
    showNotice(sound.muted ? '음소거 켜짐' : '음소거 꺼짐');
  }
  if (key === 'KeyC') {
    Object.assign(orbit, defaults);
    if (actionView) orbit.pitch = ACTION_VIEW.pitch;
    orbit.yaw = Math.atan2(-Math.sin(avatar.rotation.y), -Math.cos(avatar.rotation.y));
    updateCamera(0, true);
  }
  if (key === 'KeyR') {
    if (motion.anchor) showNotice('클릭을 놓고 R로 복귀');
    else reset();
  }
}

function updateInput() {
  forward.set(-Math.sin(orbit.yaw), 0, -Math.cos(orbit.yaw));
  right.set(-forward.z, 0, forward.x);
  move.copy(forward).multiplyScalar(Number(keys.has('KeyW')) - Number(keys.has('KeyS')))
    .addScaledVector(right, Number(keys.has('KeyD')) - Number(keys.has('KeyA'))).normalize();
}

function aimArm(arm, target) {
  if (!arm) return;
  armDirection.copy(target);
  arm.parent.worldToLocal(armDirection).sub(arm.position).normalize();
  armAim.setFromUnitVectors(armDown, armDirection);
  arm.quaternion.slerp(armAim, 0.9);
}

function updateAvatar(dt) {
  avatar.position.copy(renderPosition);
  heading.copy(motion.velocity).setY(0);
  const speed = heading.length();
  if (motion.anchor) {
    tetherDirection.subVectors(motion.webPivot, renderPosition).normalize();
    heading.addScaledVector(tetherDirection, Math.max(0, 2 - speed)).setY(0);
  }
  if (motion.slingshot) heading.copy(motion.slingshot.direction);
  if (heading.lengthSq() > 0.2) avatar.rotation.y = turnToward(avatar.rotation.y, headingOf(heading), 8, dt);
  const blend = 1 - Math.exp(-(motion.diving ? 16 : 9) * dt);
  const fallLean = THREE.MathUtils.clamp(-motion.velocity.y * 0.021, -0.34, 0.55);
  const lean = motion.diving ? Math.PI : (motion.grounded ? 0 : fallLean);
  const side = tetherDirection.x * Math.cos(avatar.rotation.y) - tetherDirection.z * Math.sin(avatar.rotation.y);
  const bank = motion.anchor && motion.taut && !motion.grounded ? side * 0.42 : 0;
  avatar.rotation.x = THREE.MathUtils.lerp(avatar.rotation.x, lean, blend);
  avatar.rotation.z = THREE.MathUtils.lerp(avatar.rotation.z, bank, blend);
  let clip = 'idle';
  if (!motion.grounded) clip = wallKickTime > 0 || (!motion.anchor && motion.velocity.y > 0) ? 'jump' : 'fall';
  else if (speed > 0.8) clip = speed > 4.5 ? 'sprint' : 'walk';
  else if (motion.anchor) clip = 'holding-right-shoot';
  animation.play(clip);
  animation.update(dt);
  if (motion.anchor) aimArm(rightArm, motion.webPivot);
  if (motion.slingshot) aimArm(leftArm, motion.slingshot.anchor);
}

function showHUD(reeling) {
  const aimKind = aimAtCenter()?.kind ?? 'miss';
  cursor.dataset.aim = aimKind;
  aimLabel.dataset.aim = aimKind;
  let active = motion.grounded ? 'grounded' : 'flight';
  let value = '';
  if (motion.slingshot) {
    active = 'slingshot';
    value = `${Math.round(motion.slingshot.charge * 100)}%`;
  } else if (motion.diving) {
    active = 'dive';
  } else if (motion.anchor) {
    active = reeling ? 'reeling' : 'swing';
    const ropeStatus = motion.webRoute.bends.length ? '모서리' : (motion.taut ? '팽팽함' : '느슨함');
    value = `${ropeStatus} · ${motion.length.toFixed(1)} m`;
  }
  if (viewport.dataset.state !== active) {
    viewport.dataset.state = active;
    status.dataset.state = active;
  }
  const message = wallKickTime > 0 && !motion.slingshot ? '벽 킥' : stateLabels[active];
  if (status.textContent !== message) status.textContent = message;
  if (statusValue.textContent !== value) {
    statusValue.textContent = value;
    statusValue.hidden = !value;
  }
  let hint = (motion.anchor ? nextAimMessages : aimMessages)[aimKind];
  if (motion.diving && aimKind === 'surface') hint = '클릭 · 스윙 전환';
  if (motion.canWallKick) hint = 'Space · 벽 킥';
  if (motion.slingshot) hint = 'S 당기기 · 클릭 놓아 발사 · Q 취소';
  if (noticeTime > 0) hint = shotNotice;
  if (!isLocked()) hint = '화면을 클릭해 마우스를 잠그세요';
  if (aimLabel.textContent !== hint) aimLabel.textContent = hint;
  const speed = String(Math.round(motion.velocity.length() * 3.6));
  if (speedLabel.textContent !== speed) {
    speedLabel.textContent = speed;
    const ratio = Math.min(1, Number(speed) / GAUGE_MAX_KMH);
    speedometer.style.setProperty('--speed-ratio', ratio.toFixed(3));
    speedometer.dataset.hot = String(ratio > 0.6);
  }
}

let accumulator = 0;
function reset() {
  motion.reset();
  renderPosition.copy(motion.position);
  Object.assign(orbit, defaults);
  if (actionView) orbit.pitch = ACTION_VIEW.pitch;
  avatar.rotation.set(0, Math.PI + defaults.yaw, 0);
  noticeTime = 0;
  wallKickTime = 0;
  slingCameraTime = 0;
  flashTime = 0;
  accumulator = 0;
  updateCamera(0, true);
}

reset();
ready = true;
cursor.hidden = false;

const MIN_RENDER_SCALE = 0.65;
const RENDER_SAMPLE_TIME = 0.7;
let renderScale = 1;
let renderSampleTime = 0;
let renderSampleFrames = 0;
let fastRenderSamples = 0;
function adjustRenderScale(elapsed) {
  if (document.hidden || elapsed > 0.5) {
    renderSampleTime = 0;
    renderSampleFrames = 0;
    fastRenderSamples = 0;
    return;
  }
  if (elapsed <= 0) return;
  renderSampleTime += elapsed;
  renderSampleFrames++;
  if (renderSampleTime < RENDER_SAMPLE_TIME) return;

  const average = renderSampleTime / renderSampleFrames;
  renderSampleTime = 0;
  renderSampleFrames = 0;
  fastRenderSamples = average < 1 / 57 ? fastRenderSamples + 1 : 0;
  let nextScale = renderScale;
  if (average > 1 / 48) nextScale = Math.max(MIN_RENDER_SCALE, renderScale - 0.125);
  else if (fastRenderSamples >= 3) {
    nextScale = Math.min(1, renderScale + 0.125);
    fastRenderSamples = 0;
  }
  if (nextScale !== renderScale) {
    renderScale = nextScale;
    renderer.setPixelRatio(basePixelRatio * renderScale);
  }
}

let previous = null;
renderer.setAnimationLoop((time) => {
  const elapsed = previous === null ? 0 : (time - previous) / 1000;
  const dt = Math.min(elapsed, 0.2);
  previous = time;
  adjustRenderScale(elapsed);
  accumulator += dt;
  noticeTime -= dt;
  wallKickTime -= dt;
  slingCameraTime = Math.max(0, slingCameraTime - dt);
  updateInput();
  const reeling = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const abilities = { charge: keys.has('KeyS') };
  const wasGrounded = motion.grounded;
  const landingSpeed = -motion.velocity.y;
  updateWater(dt);
  while (accumulator + 1e-10 >= STEP) {
    motion.step(STEP, move, reeling, abilities);
    accumulator -= STEP;
    if (motion.position.y - TORSO_HEIGHT <= playBounds.river.level) {
      reset();
      showNotice('첨탑으로 복귀');
      break;
    }
  }
  renderPosition.lerpVectors(motion.previousPosition, motion.position, Math.max(0, accumulator / STEP));
  if (!wasGrounded && motion.grounded) {
    sound.play('step_hard');
    shakeCamera(Math.min(0.5, landingSpeed * 0.018));
  }
  updateAvatar(dt);
  updateCamera(dt);
  drawWeb(dt, reeling);
  showHUD(reeling);
  renderer.render(scene, camera);
});
