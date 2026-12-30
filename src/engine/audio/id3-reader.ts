export interface AudioMetadata {
  title: string;
  artist: string;
  durationSec?: number;
}

/**
 * Lightweight ID3v2 header / filename metadata reader for uploaded audio files (Stage S12 F-089).
 */
export async function readAudioMetadata(file: File): Promise<AudioMetadata> {
  const fallbackTitle = file.name.replace(/\.[^.]+$/, '');
  try {
    const header = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    const hasId3 = header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33; // "ID3"
    if (!hasId3) {
      return { title: fallbackTitle, artist: 'Project Audio' };
    }
    const size =
      ((header[6] & 0x7f) << 21) |
      ((header[7] & 0x7f) << 14) |
      ((header[8] & 0x7f) << 7) |
      (header[9] & 0x7f);
    const bytes = new Uint8Array(await file.slice(10, Math.min(file.size, 10 + Math.min(size, 4096))).arrayBuffer());
    const decoded = new TextDecoder('latin1').decode(bytes);
    const extractFrame = (frameId: string): string | null => {
      const idx = decoded.indexOf(frameId);
      if (idx === -1) return null;
      const slice = decoded.slice(idx + 11, idx + 75).replace(/\0/g, '').trim();
      return slice.length > 0 ? slice : null;
    };
    return {
      title: extractFrame('TIT2') ?? fallbackTitle,
      artist: extractFrame('TPE1') ?? 'Project Audio',
    };
  } catch {
    return { title: fallbackTitle, artist: 'Project Audio' };
  }
}
