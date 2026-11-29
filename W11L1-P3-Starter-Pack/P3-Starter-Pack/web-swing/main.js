import * as THREE from 'three';
import { Animator, headingOf, turnToward } from '../web/actors.js';
import { mouseRay } from '../web/physics.js';
import { Sound } from '../web/sound.js';
import { loadCity } from './city.js';
import { MIN_WEB_LENGTH, STEP, TORSO_HEIGHT, WEB_RANGE, WebMotion } from './motion.js';
import { firstOnSegment, firstSurface } from './surfaces.js';

const viewport = document.getElementById('viewport');
const status = document.getElementById('status');
const aimLabel = document.getElementById('aim');
const cursor = document.getElementById('cursor');
const speedLabel = document.getElementById('speed');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const canvas = renderer.domElement;
viewport.append(canvas);
const scene = new THREE.Scene();
const BASE_FOV = 62;
const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.12, 250);
function resize() {
  camera.aspect = viewport.clientWidth / viewport.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
}
resize();
addEventListener('resize', resize);

const { character, spawn, buildings, playRadius } = await loadCity(scene, renderer);
const motion = new WebMotion(spawn, buildings, playRadius);
const avatar = new THREE.Group();
avatar.rotation.order = 'YXZ';
avatar.add(character.obj);
scene.add(avatar);
character.obj.position.y = -TORSO_HEIGHT;
character.obj.traverse((node) => { if (node.isMesh) node.castShadow = false; });
const animation = new Animator(character.obj, character.clips);
const rightArm = character.obj.getObjectByName('arm-right');
const hand = new THREE.Vector3();
const wristOffset = new THREE.Vector3(0, -0.13, 0);

const sound = new Sound(scene);
sound.load().catch((error) => console.warn('효과음 로드 실패', error));
addEventListener('keydown', () => sound.resume());

const segmentCount = 10;
const rope = new THREE.Group();
const segmentGeometry = new THREE.CylinderGeometry(0.024, 0.024, 1, 6);
const segmentMaterial = new THREE.MeshBasicMaterial({ color: '#e8fff7' });
for (let i = 0; i < segmentCount; i++) rope.add(new THREE.Mesh(segmentGeometry, segmentMaterial));
scene.add(rope);
const endpoint = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8),
  new THREE.MeshBasicMaterial({ color: '#dcfff5' }));
scene.add(endpoint);
const up = new THREE.Vector3(0, 1, 0);
const lastRopePoint = new THREE.Vector3();
const nextRopePoint = new THREE.Vector3();
const ropeDelta = new THREE.Vector3();
let webAge = 0;
function drawWeb(dt, reeling) {
  rope.visible = endpoint.visible = motion.anchor !== null;
  if (!motion.anchor) return;
  webAge += dt;
  endpoint.position.copy(motion.anchor);
  endpoint.visible = webAge >= 0.09;
  segmentMaterial.color.set(reeling ? '#a9ffe1' : '#e8fff7');
  hand.copy(wristOffset);
  if (rightArm) rightArm.localToWorld(hand);
  else hand.copy(motion.position);
  const slack = Math.min(2, Math.max(0, motion.length - motion.position.distanceTo(motion.anchor)) * 0.25);
  const fired = 1 - (1 - Math.min(webAge / 0.09, 1)) ** 2;
  lastRopePoint.copy(hand);
  for (let i = 0; i < segmentCount; i++) {
    const t = (i + 1) * fired / segmentCount;
    nextRopePoint.lerpVectors(hand, motion.anchor, t).y -= slack * 4 * t * (1 - t);
    ropeDelta.subVectors(nextRopePoint, lastRopePoint);
    const piece = rope.children[i];
    piece.position.copy(lastRopePoint).addScaledVector(ropeDelta, 0.5);
    piece.scale.y = ropeDelta.length();
    piece.quaternion.setFromUnitVectors(up, ropeDelta.normalize());
    lastRopePoint.copy(nextRopePoint);
  }
}

const defaults = { yaw: 0.38, pitch: 0.22, distance: 9.5 };
const orbit = { ...defaults };
const focus = new THREE.Vector3();
const subject = new THREE.Vector3();
const lookGoal = new THREE.Vector3();
const cameraOffset = new THREE.Vector3();
const cameraGoal = new THREE.Vector3();
const forward = new THREE.Vector3();
const right = new THREE.Vector3();
const move = new THREE.Vector3();
function updateCamera(dt, snap = false) {
  const speed = Math.hypot(motion.velocity.x, motion.velocity.z);
  const blend = snap ? 1 : 1 - Math.exp(-10 * dt);
  subject.copy(motion.position).y += 0.75;
  lookGoal.copy(subject).addScaledVector(motion.velocity, 0.095);
  lookGoal.y = subject.y + THREE.MathUtils.clamp(motion.velocity.y * 0.06, -1.15, 1.15);
  focus.lerp(lookGoal, blend);
  const cosine = Math.cos(orbit.pitch);
  cameraOffset.set(Math.sin(orbit.yaw) * cosine, Math.sin(orbit.pitch), Math.cos(orbit.yaw) * cosine)
    .multiplyScalar(orbit.distance + Math.min(speed * 0.085, 2));
  cameraGoal.copy(focus).add(cameraOffset);
  const wall = firstOnSegment(subject, cameraGoal, buildings);
  if (wall) {
    cameraGoal.sub(subject).normalize().multiplyScalar(Math.max(0.12, wall.distance - 0.45)).add(subject);
  }
  camera.position.copy(cameraGoal);
  camera.lookAt(focus);
  const fov = THREE.MathUtils.lerp(camera.fov, BASE_FOV + Math.min(speed * 0.3, 9), blend);
  if (fov !== camera.fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  avatar.visible = camera.position.distanceToSquared(subject) > 1.25;
}

const keys = new Set();
const pointer = new THREE.Vector2(-1, -1);
let turning = false;
let shotNotice = '';
let noticeTime = 0;
function setPointer(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.set(event.clientX - rect.left, event.clientY - rect.top);
}

function aimAtCursor() {
  if (pointer.x < 0 || pointer.y < 0 || pointer.x >= viewport.clientWidth || pointer.y >= viewport.clientHeight) return null;
  const ray = mouseRay(pointer.x, pointer.y, viewport.clientWidth, viewport.clientHeight, camera);
  const hit = firstSurface(ray, buildings);
  if (!hit) return { status: 'sky' };
  const distance = motion.position.distanceTo(hit.point);
  if (distance > WEB_RANGE) return { ...hit, status: 'far' };
  if (distance < MIN_WEB_LENGTH) return { ...hit, status: 'close' };
  if (firstOnSegment(motion.position, hit.point, buildings)) return { ...hit, status: 'blocked' };
  return { ...hit, status: 'available' };
}

const aimMessages = {
  sky: '건물의 벽이나 옥상을 조준하세요.',
  far: '사거리 밖',
  close: '건물에서 조금 떨어지세요.',
  blocked: '캐릭터와 부착점 사이가 가려졌습니다.',
  available: '연결 가능',
};
function showNotice(message) {
  shotNotice = message;
  noticeTime = 0.95;
}

canvas.addEventListener('mousedown', (event) => {
  event.preventDefault();
  setPointer(event);
  sound.resume();
  if (event.button === 2) turning = true;
  if (event.button !== 0 || motion.anchor) return;
  const aim = aimAtCursor();
  if (aim?.status === 'available' && motion.attach(aim.point)) {
    webAge = 0;
    noticeTime = 0;
    sound.play('throw');
  } else if (aim) {
    showNotice(aimMessages[aim.status]);
  }
});
addEventListener('mousemove', (event) => {
  setPointer(event);
  if (!turning) return;
  orbit.yaw -= event.movementX * 0.004;
  orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + event.movementY * 0.004, -0.55, 1.3);
});
canvas.addEventListener('mouseleave', () => pointer.set(-1, -1));
addEventListener('mouseup', (event) => {
  if (event.button === 2) turning = false;
  if (event.button === 0) motion.release();
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('wheel', (event) => {
  orbit.distance = THREE.MathUtils.clamp(orbit.distance * 0.9 ** (-Math.sign(event.deltaY)), 4, 20);
});
addEventListener('keydown', (event) => {
  keys.add(event.code);
  if (event.code === 'Space') event.preventDefault();
  if (event.repeat) return;
  if (event.code === 'Space') motion.jump();
  if (event.code === 'KeyM') {
    sound.toggleMute();
    showNotice(sound.muted ? '음소거 켜짐' : '음소거 꺼짐');
  }
  if (event.code === 'KeyC') {
    Object.assign(orbit, defaults);
    orbit.yaw = Math.atan2(-Math.sin(avatar.rotation.y), -Math.cos(avatar.rotation.y));
    updateCamera(0, true);
  }
  if (event.code === 'KeyR') reset();
});
addEventListener('keyup', (event) => keys.delete(event.code));
addEventListener('blur', () => {
  keys.clear();
  turning = false;
  motion.release();
  pointer.set(-1, -1);
});

function updateInput() {
  forward.set(-Math.sin(orbit.yaw), 0, -Math.cos(orbit.yaw));
  right.set(-forward.z, 0, forward.x);
  move.copy(forward).multiplyScalar(Number(keys.has('KeyW')) - Number(keys.has('KeyS')))
    .addScaledVector(right, Number(keys.has('KeyD')) - Number(keys.has('KeyA'))).normalize();
}

function updateAvatar(dt) {
  avatar.position.copy(motion.position);
  const speed = Math.hypot(motion.velocity.x, motion.velocity.z);
  if (speed > 0.45) avatar.rotation.y = turnToward(avatar.rotation.y, headingOf(motion.velocity), 9, dt);
  const lean = motion.grounded ? 0 : THREE.MathUtils.clamp(-motion.velocity.y * 0.022, -0.32, 0.62);
  avatar.rotation.x = THREE.MathUtils.lerp(avatar.rotation.x, lean, 1 - Math.exp(-11 * dt));
  let clip = 'idle';
  if (motion.anchor) clip = 'holding-right-shoot';
  else if (!motion.grounded) clip = motion.velocity.y > 0 ? 'jump' : 'fall';
  else if (speed > 0.8) clip = speed > 4.5 ? 'sprint' : 'walk';
  animation.play(clip);
  animation.update(dt);
}

function showHUD(reeling) {
  const aim = aimAtCursor();
  cursor.hidden = !aim || turning;
  if (aim) {
    cursor.style.left = `${pointer.x}px`;
    cursor.style.top = `${pointer.y}px`;
    cursor.dataset.aim = aim.status;
  }
  let active = motion.grounded ? 'grounded' : 'flight';
  let message = motion.grounded ? '이동 · Space로 점프' : '자유 비행';
  if (motion.anchor) {
    active = reeling ? 'reeling' : 'swing';
    if (reeling) message = '줄 감는 중';
    else message = motion.taut ? '스윙 · 줄이 팽팽함' : '스윙 · 줄이 느슨함';
  }
  viewport.dataset.state = active;
  if (status.textContent !== message) status.textContent = message;
  let hint = aimMessages[aim?.status ?? 'sky'];
  if (motion.anchor) hint = `줄 ${motion.length.toFixed(1)} m · Shift를 누르면 감기`;
  if (noticeTime > 0) hint = shotNotice;
  if (aimLabel.textContent !== hint) aimLabel.textContent = hint;
  const speed = String(Math.round(motion.velocity.length() * 3.6));
  if (speedLabel.textContent !== speed) speedLabel.textContent = speed;
}

let accumulator = 0;
let steps = 0;
function reset() {
  motion.reset();
  Object.assign(orbit, defaults);
  avatar.rotation.set(0, Math.PI + defaults.yaw, 0);
  noticeTime = 0;
  accumulator = 0;
  updateCamera(0, true);
}

reset();
let previous = null;
renderer.setAnimationLoop((time) => {
  const dt = previous === null ? 0 : Math.min((time - previous) / 1000, 0.2);
  previous = time;
  accumulator += dt;
  noticeTime -= dt;
  updateInput();
  const reeling = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const wasGrounded = motion.grounded;
  while (accumulator + 1e-10 >= STEP) {
    motion.step(STEP, move, reeling);
    if (++steps % 4 === 0 && motion.anchor && firstOnSegment(motion.position, motion.anchor, buildings)) {
      motion.release();
      showNotice('건물이 줄을 가려 연결을 풀었습니다.');
    }
    accumulator -= STEP;
  }
  if (!wasGrounded && motion.grounded) sound.play('step_hard');
  updateAvatar(dt);
  updateCamera(dt);
  drawWeb(dt, reeling);
  showHUD(reeling);
  renderer.render(scene, camera);
});
