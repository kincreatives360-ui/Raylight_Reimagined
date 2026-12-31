import * as THREE from 'three';

const imageTextures = new Map<string, THREE.Texture>();
const videoTextures = new Map<string, { video: HTMLVideoElement; texture: THREE.VideoTexture }>();
const loader = new THREE.TextureLoader();
const readyListeners = new Set<() => void>();

let decodeWorker: Worker | null = null;
let decodeWorkerFailed = false;
let nextDecodeId = 1;
const pendingDecodes = new Map<
  number,
  { url: string; tex: THREE.Texture }
>();

export function notifyMediaReady(): void {
  for (const fn of readyListeners) {
    fn();
  }
}

export function subscribeMediaTextureReady(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

function fallbackMainThreadLoad(url: string, tex: THREE.Texture): void {
  loader.load(url, (loaded) => {
    tex.image = loaded.image;
    tex.flipY = true;
    tex.needsUpdate = true;
    loaded.dispose();
    notifyMediaReady();
  });
}

function getDecodeWorker(): Worker | null {
  if (decodeWorkerFailed || typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') {
    return null;
  }
  if (decodeWorker) return decodeWorker;

  try {
    const worker = new Worker(new URL('./image-decode.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (
      event: MessageEvent<{ id: number; bitmap?: ImageBitmap; error?: string }>,
    ) => {
      const { id, bitmap } = event.data;
      const entry = pendingDecodes.get(id);
      if (!entry) {
        bitmap?.close();
        return;
      }
      pendingDecodes.delete(id);

      if (bitmap) {
        // Only apply if texture is still cached (not disposed while decoding)
        if (imageTextures.get(entry.url) !== entry.tex) {
          bitmap.close();
          return;
        }
        entry.tex.image = bitmap;
        entry.tex.flipY = false; // Already flipped off-thread via imageOrientation: 'flipY'
        entry.tex.needsUpdate = true;
        notifyMediaReady();
      } else {
        fallbackMainThreadLoad(entry.url, entry.tex);
      }
    };
    worker.onerror = () => {
      decodeWorkerFailed = true;
      for (const entry of pendingDecodes.values()) {
        fallbackMainThreadLoad(entry.url, entry.tex);
      }
      pendingDecodes.clear();
      worker.terminate();
      decodeWorker = null;
    };
    decodeWorker = worker;
    return decodeWorker;
  } catch {
    decodeWorkerFailed = true;
    return null;
  }
}

/**
 * Returns a cached `THREE.Texture` decoded off the main thread via `image-decode.worker.ts`
 * (`createImageBitmap` + zero-copy transfer), falling back cleanly to `TextureLoader`.
 */
export function getCachedImageTexture(url: string): THREE.Texture {
  const existing = imageTextures.get(url);
  if (existing) return existing;

  const worker = getDecodeWorker();
  if (worker) {
    const tex = new THREE.Texture();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    imageTextures.set(url, tex);

    const id = nextDecodeId++;
    pendingDecodes.set(id, { url, tex });
    worker.postMessage({ id, url });
    return tex;
  }

  const tex = loader.load(url, () => notifyMediaReady());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  imageTextures.set(url, tex);
  return tex;
}

/**
 * Returns a cached frame-seekable THREE.VideoTexture for `video` media actors.
 */
export function getCachedVideoTexture(url: string, timeSec = 0): THREE.VideoTexture | null {
  if (typeof document === 'undefined') return null;
  let entry = videoTextures.get(url);
  if (!entry) {
    const video = document.createElement('video');
    video.src = url;
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.addEventListener('loadeddata', notifyMediaReady);
    video.addEventListener('seeked', notifyMediaReady);
    const texture = new THREE.VideoTexture(video);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    entry = { video, texture };
    videoTextures.set(url, entry);
  }
  if (Number.isFinite(timeSec) && entry.video.readyState >= 1) {
    const target = entry.video.duration > 0 ? timeSec % entry.video.duration : Math.max(0, timeSec);
    if (Math.abs(entry.video.currentTime - target) > 0.04) {
      entry.video.currentTime = target;
    }
  }
  return entry.texture;
}

export function disposeMediaTexturePool(): void {
  pendingDecodes.clear();
  if (decodeWorker) {
    decodeWorker.terminate();
    decodeWorker = null;
  }
  for (const tex of imageTextures.values()) {
    const img = tex.image as { close?: () => void } | null;
    if (img && typeof img.close === 'function') {
      img.close();
    }
    tex.dispose();
  }
  imageTextures.clear();
  for (const { video, texture } of videoTextures.values()) {
    video.removeEventListener('loadeddata', notifyMediaReady);
    video.removeEventListener('seeked', notifyMediaReady);
    video.pause();
    video.removeAttribute('src');
    video.load();
    texture.dispose();
  }
  videoTextures.clear();
}
