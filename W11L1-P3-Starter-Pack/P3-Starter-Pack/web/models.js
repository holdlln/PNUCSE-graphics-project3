import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export function modelPlacer(scene, kitScale) {
  const loader = new GLTFLoader();
  const cache = new Map();
  return async function place(desc) {
    const kit = desc.model.split('/')[0];
    if (!cache.has(desc.model)) cache.set(desc.model, loader.loadAsync('../assets/models/' + desc.model));
    const gltf = await cache.get(desc.model);
    const obj = SkeletonUtils.clone(gltf.scene);
    obj.name = desc.model.split('/').pop().replace('.glb', '');
    obj.traverse((node) => {
      if (!node.isMesh) return;
      node.castShadow = node.receiveShadow = true;
      if (node.material.map) node.material.map.magFilter = THREE.NearestFilter;
    });
    obj.position.set(...(desc.pos ?? [0, 0, 0]));
    obj.rotation.y = THREE.MathUtils.degToRad(desc.rotY ?? 0);
    obj.scale.setScalar((desc.scale ?? 1) * (kitScale[kit] ?? 1));
    scene.add(obj);
    return { obj, clips: gltf.animations };
  };
}
