import * as THREE from 'three';

const imageTextures = new Map<string, THREE.Texture>();
const videoTextures = new Map<string, { video: HTMLVideoElement; texture: THREE.VideoTexture }>();
const loader = new THREE.TextureLoader();
const readyListeners = new Set<() => void>();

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

export function getCachedImageTexture(url: string): THREE.Texture {
  const existing = imageTextures.get(url);
  if (existing) return existing;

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
  for (const tex of imageTextures.values()) {
    tex.dispose();
  }
  imageTextures.clear();
  for (const { video, texture } of videoTextures.values()) {
    video.pause();
    video.removeAttribute('src');
    video.load();
    texture.dispose();
  }
  videoTextures.clear();
}
