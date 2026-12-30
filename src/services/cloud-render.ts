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

/**
 * Clean-room cloud render dispatch adapter for Paid Pro Codecs (ProRes, DNxHR, HEVC 10-bit, 4K).
 */
export async function submitCloudRenderJob(req: CloudRenderJobRequest): Promise<CloudRenderJobResponse> {
  return {
    jobId: `cloud_${req.compId}_${Date.now().toString(36)}`,
    status: 'queued',
  };
}
