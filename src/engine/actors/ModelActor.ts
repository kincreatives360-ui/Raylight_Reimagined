import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import type { LayerNode, MediaAsset } from '@/model/project-document';

const gltfLoader = new GLTFLoader();
const objLoader = new OBJLoader();
const modelCache = new Map<string, Promise<THREE.Group | null>>();

function normalizeModelRoot(root: THREE.Group): THREE.Group {
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const normScale = 400 / maxDim;
  root.scale.setScalar(normScale);
  root.position.copy(center.multiplyScalar(-normScale));
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  return root;
}

export function loadModelTemplate(url: string): Promise<THREE.Group | null> {
  const existing = modelCache.get(url);
  if (existing) return existing;

  const isObj = /\.obj($|\?)/i.test(url);
  const promise = new Promise<THREE.Group | null>((resolve) => {
    if (isObj) {
      objLoader.load(
        url,
        (obj) => resolve(normalizeModelRoot(obj)),
        undefined,
        () => resolve(null),
      );
      return;
    }
    gltfLoader.load(
      url,
      (gltf) => resolve(normalizeModelRoot(gltf.scene)),
      undefined,
      () => resolve(null),
    );
  });

  modelCache.set(url, promise);
  return promise;
}

export function createModelActor(
  layer: LayerNode,
  assets: Record<string, MediaAsset>,
): THREE.Group {
  const group = new THREE.Group();
  group.name = layer.id;
  group.userData.layerId = layer.id;

  const asset = layer.assetId ? assets[layer.assetId] : undefined;
  if (asset?.url) {
    loadModelTemplate(asset.url).then((tpl) => {
      if (tpl) {
        const clone = tpl.clone(true);
        clone.traverse((obj) => {
          obj.userData.layerId = layer.id;
        });
        group.add(clone);
      }
    });
  } else {
    // Fallback geometric preview until user assigns a .glb/.gltf/.obj file
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(120, 1),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.65 }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.layerId = layer.id;
    group.add(mesh);
  }
  return group;
}
