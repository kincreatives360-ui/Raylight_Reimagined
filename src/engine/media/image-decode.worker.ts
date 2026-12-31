/// <reference lib="webworker" />

interface DecodeRequest {
  id: number;
  url: string;
}

interface DecodeResponse {
  id: number;
  bitmap?: ImageBitmap;
  error?: string;
}

/**
 * Off-main-thread image decoding worker (matches raylight.app's image-decode.worker).
 * Uses `createImageBitmap` with `imageOrientation: 'flipY'` and transfers the decoded
 * GPU-ready ImageBitmap back to the main thread with zero copy.
 */
self.onmessage = async (event: MessageEvent<DecodeRequest>) => {
  const { id, url } = event.data;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob, {
      imageOrientation: 'flipY',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
      resizeQuality: 'high',
    });
    const msg: DecodeResponse = { id, bitmap };
    self.postMessage(msg, [bitmap]);
  } catch (err) {
    const msg: DecodeResponse = {
      id,
      error: err instanceof Error ? err.message : 'Decode failed',
    };
    self.postMessage(msg);
  }
};
