import type { VideoCodecId } from '@/engine/export/video-exporter';

export interface CloudRenderJobRequest {
  projectId: string;
  compId: string;
  codec: VideoCodecId;
  fps: number;
  resolution: '720p' | '1080p' | '4K';
}

export interface CloudRenderJobResponse {
  jobId: string;
  status: 'queued' | 'rendering' | 'completed' | 'failed';
  downloadUrl?: string;
  error?: string;
}

export function isCloudProCodec(codec: VideoCodecId, resolution: '720p' | '1080p' | '4K'): boolean {
  return (
    resolution === '4K' ||
    codec === 'prores-422-hq' ||
    codec === 'prores-4444' ||
    codec === 'dnxhr-hqx' ||
    codec === 'hevc-10bit' ||
    codec === 'h264-10bit'
  );
}

export function isBrowserSupportedCodec(codec: VideoCodecId): boolean {
  return codec === 'standard-mp4' || codec === 'vp9-10bit';
}

export function getCloudRenderEndpoint(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return env?.VITE_CLOUD_RENDER_URL?.trim() ?? '';
}

/**
 * Cloud render dispatch adapter for Paid Pro Codecs (ProRes, DNxHR, HEVC 10-bit, 4K).
 * Dispatches to `VITE_CLOUD_RENDER_URL` when configured, and fails honestly when offline.
 */
export async function submitCloudRenderJob(req: CloudRenderJobRequest): Promise<CloudRenderJobResponse> {
  const endpoint = getCloudRenderEndpoint();
  if (!endpoint) {
    return {
      jobId: '',
      status: 'failed',
      error: 'Cloud render server is not configured. Use Standard MP4 or VP9 to render locally.',
    };
  }

  const res = await fetch(`${endpoint.replace(/\/$/, '')}/render`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    return {
      jobId: '',
      status: 'failed',
      error: `Cloud render server returned HTTP ${res.status}`,
    };
  }
  return (await res.json()) as CloudRenderJobResponse;
}
