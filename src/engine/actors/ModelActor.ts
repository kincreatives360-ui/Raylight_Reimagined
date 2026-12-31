import * as THREE from 'three';
import { notifyMediaReady } from '@/engine/media/VideoTexturePool';
import type { LayerNode, MediaAsset } from '@/model/project-document';

const modelCache = new Map<string, Promise<THREE.Group | null>>();

type GltfLoaderInstance = import('three/examples/jsm/loaders/GLTFLoader.js').GLTFLoader;
type ObjLoaderInstance = import('three/examples/jsm/loaders/OBJLoader.js').OBJLoader;

let gltfLoaderPromise: Promise<GltfLoaderInstance> | null = null;
let objLoaderPromise: Promise<ObjLoaderInstance> | null = null;

async function getGltfLoader(): Promise<GltfLoaderInstance> {
  if (!gltfLoaderPromise) {
    gltfLoaderPromise = (async () => {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();
      try {
        const [{ DRACOLoader }, { MeshoptDecoder }] = await Promise.all([
          import('three/examples/jsm/loaders/DRACOLoader.js'),
          import('three/examples/jsm/libs/meshopt_decoder.module.js'),
        ]);
        const draco = new DRACOLoader();
        draco.setDecoderPath('/draco/');
        loader.setDRACOLoader(draco);
        loader.setMeshoptDecoder(MeshoptDecoder);
      } catch {
        // Optional decoders unavailable in headless/SSR environments
      }
      return loader;
    })();
  }
  return gltfLoaderPromise;
}

async function getObjLoader(): Promise<ObjLoaderInstance> {
  if (!objLoaderPromise) {
    objLoaderPromise = import('three/examples/jsm/loaders/OBJLoader.js').then(
      ({ OBJLoader }) => new OBJLoader(),
    );
  }
  return objLoaderPromise;
}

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
    obj.userData.sharedAsset = true;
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
  const promise = (async () => {
    try {
      if (isObj) {
        const loader = await getObjLoader();
        return await new Promise<THREE.Group | null>((resolve) => {
          loader.load(
            url,
            (obj) => resolve(normalizeModelRoot(obj)),
            undefined,
            () => resolve(null),
          );
        });
      }
      const loader = await getGltfLoader();
      return await new Promise<THREE.Group | null>((resolve) => {
        loader.load(
          url,
          (gltf) => resolve(normalizeModelRoot(gltf.scene)),
          undefined,
          () => resolve(null),
        );
      });
    } catch {
      return null;
    }
  })();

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
      if (!tpl || group.userData.disposed) return;
      const clone = tpl.clone(true);
      clone.traverse((obj) => {
        obj.userData.layerId = layer.id;
        obj.userData.sharedAsset = true;
      });
      group.add(clone);
      notifyMediaReady();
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
