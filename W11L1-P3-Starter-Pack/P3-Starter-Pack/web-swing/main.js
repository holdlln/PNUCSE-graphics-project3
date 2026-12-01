import * as THREE from 'three';
import { Animator, headingOf, turnToward } from '../web/actors.js';
import { Sound } from '../web/sound.js';
import { loadCity } from './city.js';
import { STEP, TORSO_HEIGHT, WebMotion } from './motion.js';
import { findWebTarget, firstOnSegment, SurfaceIndex } from './surfaces.js';
import { MAX_WEB_BENDS } from './web-route.js';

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
const basePixelRatio = Math.min(devicePixelRatio, 1.5);
renderer.setPixelRatio(basePixelRatio);
const canvas = renderer.domElement;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', '웹 스윙 조작 화면');
viewport.append(canvas);
const keys = new Set();
let ready = false;

function isWebKey(event) {
  if (event.code === 'KeyE') return true;
  return (!event.code || event.code === 'Unidentified') && ['e', 'E', 'ㄷ'].includes(event.key);
}

canvas.addEventListener('mousedown', (event) => {
  canvas.focus({ preventScroll: true });
  if (event.button === 2) event.preventDefault();
});
canvas.addEventListener('click', async () => {
  if (!ready || document.pointerLockElement === canvas) return;
  try {
    if (typeof canvas.requestPointerLock === 'function') await canvas.requestPointerLock();
    else showNotice('오른쪽 버튼을 누른 채 마우스로 시점을 돌리세요.');
  } catch {
    showNotice('오른쪽 버튼을 누른 채 마우스로 시점을 돌리세요.');
  }
});
document.addEventListener('pointerlockchange', () => {
  canvas.dataset.mouseLook = String(document.pointerLockElement === canvas);
});
addEventListener('mousemove', (event) => {
  if (!ready || (document.pointerLockElement !== canvas && !(event.buttons & 2))) return;
  orbit.yaw -= event.movementX * 0.004;
  orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + event.movementY * 0.004, -0.55, 1.3);
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
addEventListener('keydown', (event) => {
  if (event.target.closest?.('#music-controls')) return;
  if (isWebKey(event)) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (keys.has('KeyE')) return;
    keys.add('KeyE');
    if (ready) {
      sound.resume();
      fireWeb();
    } else {
      aimLabel.textContent = '도시가 열릴 때까지 E를 유지하세요.';
    }
    return;
  }
  if (!ready) return;
  sound.resume();
  keys.add(event.code);
  if (event.code === 'Space') event.preventDefault();
  if (!event.repeat) handleAction(event.code);
});
addEventListener('keyup', (event) => {
  if (isWebKey(event)) {
    keys.delete('KeyE');
    if (ready) releaseWeb();
  } else keys.delete(event.code);
});
addEventListener('blur', () => {
  keys.clear();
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
sound.load().catch((error) => console.warn('효과음 로드 실패', error));

const musicButton = document.getElementById('music-button');
const musicFile = document.getElementById('music-file');
const musicStatus = document.getElementById('music-status');
const music = new Audio();
music.loop = true;
music.volume = 0.22;
music.preload = 'none';
const defaultMusic = new URL('./local-media/sunflower.mp3', import.meta.url).href;
let musicUrl = defaultMusic;
let musicName = 'Sunflower · Post Malone & Swae Lee';
music.src = musicUrl;

function playMusic() {
  if (!musicUrl || !music.paused || music.error) return;
  const source = musicUrl;
  music.play().catch(error => {
    if (musicUrl === source && error.name === 'NotAllowedError') {
      musicStatus.hidden = false;
      musicStatus.textContent = '게임 화면을 클릭해 재생';
    }
  });
}

musicButton.addEventListener('click', () => musicFile.click());
musicFile.addEventListener('change', () => {
  const file = musicFile.files[0];
  if (!file) return;
  music.pause();
  if (musicUrl?.startsWith('blob:')) URL.revokeObjectURL(musicUrl);
  musicUrl = URL.createObjectURL(file);
  musicName = file.name;
  music.src = musicUrl;
  musicFile.value = '';
  musicStatus.hidden = false;
  musicStatus.textContent = musicName;
  playMusic();
  canvas.focus({ preventScroll: true });
});
music.addEventListener('playing', () => {
  musicStatus.hidden = false;
  musicStatus.textContent = musicName;
});
music.addEventListener('error', () => {
  if (musicUrl === defaultMusic) {
    musicUrl = null;
    musicStatus.hidden = true;
  } else {
    musicStatus.textContent = '재생할 수 없는 음원 파일';
  }
});
canvas.addEventListener('pointerdown', playMusic);
musicButton.disabled = false;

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

const defaults = { yaw: -2.975, pitch: 0.509, distance: 11.5 };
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

function setLookDirection(direction) {
  const cosine = Math.cos(orbit.pitch);
  return direction.set(-Math.sin(orbit.yaw) * cosine, -Math.sin(orbit.pitch), -Math.cos(orbit.yaw) * cosine);
}

function updateCamera(dt, snap = false) {
  const speed = Math.hypot(motion.velocity.x, motion.velocity.z);
  const blend = snap ? 1 : 1 - Math.exp(-10 * dt);
  cameraPivot.copy(renderPosition).y += AIM_HEIGHT_ABOVE_TORSO;
  setLookDirection(lookDirection);
  const desiredDistance = orbit.distance + Math.min(speed * 0.085, 2);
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
  const launchFov = 10 * slingCameraTime / SLING_CAMERA_TIME;
  const lookFov = BASE_FOV + Math.min(speed * 0.3, 9) + (motion.diving ? 11 : launchFov);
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
  aimRay.origin.copy(renderPosition).y += AIM_HEIGHT_ABOVE_TORSO;
  setLookDirection(aimRay.direction);
  return findWebTarget(aimRay, motion.position, targetIndex);
}

const aimMessages = {
  surface: 'E · 표면에 연결',
  blocked: '장애물에 가려 연결할 수 없습니다.',
};
const nextAimMessages = {
  surface: 'Q · 두 번째 줄 / E를 놓고 다시 눌러 이어 걸기',
  blocked: '다음 부착점이 가려져 있습니다.',
};
function showNotice(message, duration = 0.95) {
  shotNotice = message;
  noticeTime = duration;
}

function fireWeb() {
  if (motion.anchor) return;
  const aim = aimAtCenter();
  if (!aim) {
    showNotice('허공에는 줄을 걸 수 없습니다.');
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
    sound.play('throw');
  } else {
    showNotice('연결할 지점을 찾지 못했습니다. 조준을 옮겨 보세요.');
  }
}

function toggleSecondWeb() {
  if (motion.slingshot) {
    motion.clearSecond();
    showNotice('두 번째 줄 해제');
    return;
  }
  if (!motion.anchor) {
    showNotice('E를 유지한 채 Q로 두 번째 줄을 거세요.');
    return;
  }
  const aim = aimAtCenter();
  if (aim?.kind !== 'surface') {
    showNotice(aim?.kind === 'blocked' ? '두 번째 지점이 가려져 있습니다.' : '다른 표면을 조준하세요.');
    return;
  }
  const result = motion.attachSecond(aim.point);
  if (result !== 'attached') {
    showNotice(result === 'blocked' ? '두 줄의 경로가 열려 있어야 합니다.' : '더 떨어진 부착점을 조준하세요.');
    return;
  }
  noticeTime = 0;
  sound.play('throw');
}

function releaseWeb() {
  if (!motion.anchor) return;
  if (webAge < 0.18) {
    endpoint.position.copy(motion.anchor);
    flashTime = RELEASE_FLASH;
  }
  const launched = motion.launchSlingshot();
  motion.release();
  if (launched) slingCameraTime = SLING_CAMERA_TIME;
  showNotice(launched ? '슬링샷 발사 · E로 다시 연결' : 'E를 놓아 해제 · 다시 걸려면 E를 누른 채 유지', 1.4);
}

canvas.addEventListener('wheel', (event) => {
  orbit.distance = THREE.MathUtils.clamp(orbit.distance * 0.9 ** (-Math.sign(event.deltaY)), 4, 28);
});
function handleAction(key) {
  if (key === 'Escape' && document.pointerLockElement === canvas) document.exitPointerLock();
  if (key === 'Space' && motion.jump() === 'wall-kick') wallKickTime = 0.28;
  if (key === 'KeyQ') toggleSecondWeb();
  if (key === 'KeyF') motion.startDive();
  if (key === 'KeyM') {
    sound.toggleMute();
    music.muted = sound.muted;
    showNotice(sound.muted ? '음소거 켜짐' : '음소거 꺼짐');
  }
  if (key === 'KeyC') {
    Object.assign(orbit, defaults);
    orbit.yaw = Math.atan2(-Math.sin(avatar.rotation.y), -Math.cos(avatar.rotation.y));
    updateCamera(0, true);
  }
  if (key === 'KeyR') {
    if (motion.anchor) showNotice('E를 놓은 뒤 복귀할 수 있습니다.');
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
  const aim = aimAtCenter();
  const aimKind = aim?.kind ?? 'miss';
  cursor.dataset.aim = aimKind;
  aimLabel.dataset.aim = aimKind;
  let active = motion.grounded ? 'grounded' : 'flight';
  let message = motion.grounded ? '이동 · Space로 점프' : '자유 비행';
  if (motion.diving) {
    active = 'dive';
    message = '급강하 중';
  } else if (motion.anchor) {
    active = reeling ? 'reeling' : 'swing';
    if (reeling) message = '줄 감는 중';
    else message = motion.taut ? '스윙 · 줄이 팽팽함' : '스윙 · 줄이 느슨함';
  }
  if (wallKickTime > 0) message = '벽 킥';
  else if (motion.canWallKick) message = '벽 접촉 · Space 벽 킥';
  if (motion.slingshot) {
    active = 'slingshot';
    message = `슬링샷 · ${Math.round(motion.slingshot.charge * 100)}%`;
  } else if (motion.anchor) {
    message += ` · ${motion.length.toFixed(1)} m`;
    if (motion.webRoute.bends.length) message += ' · 모서리에 걸림';
  }
  viewport.dataset.state = active;
  if (status.textContent !== message) status.textContent = message;
  let hint = aimMessages[aim?.kind] ?? '줄을 걸 표면을 조준하세요.';
  if (motion.anchor) hint = nextAimMessages[aimKind] ?? '다음 줄을 걸 표면을 조준하세요.';
  if (motion.diving && aimKind === 'surface') hint = 'E · 급강하에서 스윙으로 전환';
  if (motion.slingshot) hint = 'S로 당기기 · E를 놓아 발사 · Q로 취소';
  if (noticeTime > 0) hint = shotNotice;
  if (!document.hasFocus()) hint = motion.anchor ? '연결 유지 · 화면을 클릭해 조작 계속' : '화면을 클릭한 뒤 E를 누른 채 유지';
  if (aimLabel.textContent !== hint) aimLabel.textContent = hint;
  const speed = String(Math.round(motion.velocity.length() * 3.6));
  if (speedLabel.textContent !== speed) speedLabel.textContent = speed;
}

let accumulator = 0;
function reset() {
  motion.reset();
  renderPosition.copy(motion.position);
  Object.assign(orbit, defaults);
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
if (keys.has('KeyE')) fireWeb();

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
  updateWater(dt);
  while (accumulator + 1e-10 >= STEP) {
    motion.step(STEP, move, reeling, abilities);
    accumulator -= STEP;
    if (motion.position.y - TORSO_HEIGHT <= playBounds.river.level) {
      reset();
      showNotice('강에 닿아 첨탑으로 복귀했어요.');
      break;
    }
  }
  renderPosition.lerpVectors(motion.previousPosition, motion.position, Math.max(0, accumulator / STEP));
  if (!wasGrounded && motion.grounded) sound.play('step_hard');
  updateAvatar(dt);
  updateCamera(dt);
  drawWeb(dt, reeling);
  showHUD(reeling);
  renderer.render(scene, camera);
});
