import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { exportGifInBrowser } from '@/engine/export/gif-encoder';
import { exportCompImage, type ImageExportDestination, type ImageExportFormat } from '@/engine/export/ImageExportCapture';
import {
  exportVideoInBrowser,
  resolveExportDimensions,
  type VideoCodecId,
  type VideoExportOptions,
} from '@/engine/export/video-exporter';
import type { CompNode, FrameRate } from '@/model/project-document';
import {
  getCloudRenderEndpoint,
  isBrowserSupportedCodec,
  isCloudProCodec,
  submitCloudRenderJob,
} from '@/services/cloud-render';
import { useDashboardStore } from '@/stores/dashboard-store';
import { useDocumentStore } from '@/stores/document-store';

export interface ExportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  comp: CompNode;
  currentTime: number;
  initialFormat?: 'mp4' | 'gif' | 'image';
}

const PRO_CODECS: ReadonlyArray<{ id: VideoCodecId; label: string; tag?: string; desc: string }> = [
  { id: 'standard-mp4', label: 'Standard MP4', desc: 'Plays everywhere. The default.' },
  { id: 'prores-422-hq', label: 'ProRes 422 HQ', tag: 'Paid', desc: '10-bit 4:2:2 master for Final Cut, Premiere and Resolve.' },
  { id: 'prores-4444', label: 'ProRes 4444', tag: 'Paid', desc: '10-bit 4:4:4 master for grading and finishing.' },
  { id: 'dnxhr-hqx', label: 'DNxHR HQX', tag: 'Paid', desc: '10-bit 4:2:2 master for Avid and broadcast.' },
  { id: 'hevc-10bit', label: 'HEVC 10-bit', tag: 'Paid', desc: 'Small 10-bit delivery file for QuickTime and Safari.' },
  { id: 'h264-10bit', label: 'H.264 10-bit', tag: 'Paid', desc: '10-bit H.264 for editing apps.' },
  { id: 'vp9-10bit', label: 'VP9 10-bit', tag: 'In browser', desc: '10-bit WebM made right here in your browser.' },
];

export function ExportModal({
  open,
  onOpenChange,
  comp,
  currentTime,
  initialFormat = 'mp4',
}: ExportModalProps) {
  const [format, setFormat] = useState<'mp4' | 'gif' | 'image'>(initialFormat);
  const [showPro, setShowPro] = useState(false);
  const [codec, setCodec] = useState<VideoCodecId>('standard-mp4');
  const [fps, setFps] = useState<FrameRate>(comp.fps);
  const [resolution, setResolution] = useState<'720p' | '1080p' | '4K'>('1080p');
  const [compression, setCompression] = useState<VideoExportOptions['compression']>('studio');
  const [gifFps, setGifFps] = useState<15 | 30>(15);
  const [gifRes, setGifRes] = useState<'480p' | '720p' | '1080p'>('720p');
  const [gifHighQuality, setGifHighQuality] = useState(true);
  const [gifDisableLoop, setGifDisableLoop] = useState(false);
  const [imgScale, setImgScale] = useState<1 | 2 | 3>(1);
  const [imgFormat, setImgFormat] = useState<ImageExportFormat>('png');
  const [imgDest, setImgDest] = useState<ImageExportDestination>('file');
  const [removeBadge, setRemoveBadge] = useState(false);
  const [linkVisibility, setLinkVisibility] = useState<'anyone' | 'only-me'>('anyone');
  const [linkMode, setLinkMode] = useState<'new' | 'none'>('new');
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (open) {
      setFormat(initialFormat);
      setFps(comp.fps);
    }
  }, [open, initialFormat, comp.fps]);

  const dims =
    format === 'image'
      ? { width: comp.width * imgScale, height: comp.height * imgScale }
      : resolveExportDimensions(comp, format === 'gif' ? gifRes : resolution);

  const handleExport = async () => {
    setExporting(true);
    setProgress(0);
    try {
      if (format === 'image') {
        await exportCompImage({ comp, timeSec: currentTime, scale: imgScale, format: imgFormat, destination: imgDest });
        toast.success(imgDest === 'clipboard' ? 'Copied frame to clipboard' : `Exported ${imgFormat.toUpperCase()} (${dims.width}×${dims.height})`);
        onOpenChange(false);
      } else if (
        format === 'mp4' &&
        isCloudProCodec(codec, resolution) &&
        (Boolean(getCloudRenderEndpoint()) || !isBrowserSupportedCodec(codec))
      ) {
        const job = await submitCloudRenderJob({
          projectId: useDocumentStore.getState().document.id,
          compId: comp.id,
          codec,
          fps,
          resolution,
        });
        if (job.status === 'failed' || !job.jobId) {
          toast.error(
            job.error ??
              'This Pro codec requires a configured cloud render server. Switch to Standard MP4 or VP9 to render locally.',
          );
          return;
        }
        useDashboardStore.getState().addExportedVideo({
          title: `${comp.name} (${PRO_CODECS.find((c) => c.id === codec)?.label ?? codec})`,
          projectId: useDocumentStore.getState().document.id,
          codec: PRO_CODECS.find((c) => c.id === codec)?.label ?? codec,
          resolution: `${dims.width}×${dims.height}`,
          fps,
          durationSec: comp.shots.reduce((acc, s) => Math.max(acc, s.startTime + s.duration), 4.5),
          blobUrl: job.downloadUrl ?? null,
        });
        toast.success(`Cloud Pro render queued (${job.jobId})`);
        onOpenChange(false);
      } else if (format === 'gif') {
        const gifBlobUrl = await exportGifInBrowser({
          comp,
          fps: gifFps,
          resolution: gifRes,
          highQuality: gifHighQuality,
          disableLoop: gifDisableLoop,
          onProgress: setProgress,
        });
        useDashboardStore.getState().addExportedVideo({
          title: `${comp.name}.gif`,
          projectId: useDocumentStore.getState().document.id,
          codec: 'GIF',
          resolution: `${dims.width}×${dims.height}`,
          fps: gifFps,
          durationSec: comp.shots.reduce((acc, s) => Math.max(acc, s.startTime + s.duration), 4.5),
          blobUrl: gifBlobUrl,
        });
        toast.success(`Exported GIF (${dims.width}×${dims.height})`);
        onOpenChange(false);
      } else {
        const videoBlobUrl = await exportVideoInBrowser({ comp, codec, fps, resolution, compression, onProgress: setProgress });
        useDashboardStore.getState().addExportedVideo({
          title: `${comp.name} (${resolution})`,
          projectId: useDocumentStore.getState().document.id,
          codec: PRO_CODECS.find((c) => c.id === codec)?.label ?? codec,
          resolution: `${dims.width}×${dims.height}`,
          fps,
          durationSec: comp.shots.reduce((acc, s) => Math.max(acc, s.startTime + s.duration), 4.5),
          blobUrl: videoBlobUrl,
        });
        toast.success(`Exported ${comp.name} (${dims.width}×${dims.height})`);
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md space-y-4 text-xs">
        <DialogHeader>
          <DialogTitle>Export {comp.name}</DialogTitle>
          <span className="font-mono text-[11px] text-muted-foreground">
            {dims.width}px × {dims.height}px
          </span>
        </DialogHeader>

        {/* Format Radio Selector */}
        <div role="radiogroup" aria-label="Export format" className="grid grid-cols-3 gap-1 rounded-md bg-secondary/70 p-0.5">
          {(['mp4', 'gif', 'image'] as const).map((f) => (
            <Button
              key={f}
              role="radio"
              aria-checked={format === f}
              data-ui={`export.format.${f}`}
              size="xs"
              variant={format === f ? 'primary' : 'ghost'}
              onClick={() => setFormat(f)}
              className="uppercase"
            >
              {f}
            </Button>
          ))}
        </div>

        {format === 'mp4' ? (
          <div className="space-y-3">
            {/* Pro Formats Toggle & 7 Codecs */}
            <div>
              <Button
                data-ui="export.pro-format.toggle"
                size="xs"
                variant="secondary"
                onClick={() => setShowPro((v) => !v)}
                className="w-full justify-between"
              >
                <span>Pro formats ({PRO_CODECS.find((c) => c.id === codec)?.label})</span>
                <span>{showPro ? '▲' : '▼'}</span>
              </Button>
              {showPro ? (
                <div className="mt-1.5 max-h-40 space-y-1 overflow-y-auto rounded-md border border-border p-1.5">
                  {PRO_CODECS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCodec(c.id)}
                      className={`flex w-full flex-col rounded-sm p-1.5 text-left ${
                        codec === c.id ? 'bg-primary/20 text-foreground' : 'hover:bg-accent'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{c.label}</span>
                        {c.tag ? <Badge variant="muted">{c.tag}</Badge> : null}
                      </div>
                      <span className="text-[10px] text-muted-foreground">{c.desc}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Frame rate */}
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Frame rate</label>
              <div className="grid grid-cols-5 gap-1">
                {([24, 25, 30, 50, 60] as const).map((r) => (
                  <Button
                    key={r}
                    data-ui={`export.fps.${r}`}
                    size="xs"
                    aria-pressed={fps === r}
                    variant={fps === r ? 'primary' : 'secondary'}
                    onClick={() => setFps(r)}
                  >
                    {r}
                  </Button>
                ))}
              </div>
            </div>

            {/* Resolution */}
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Resolution</label>
              <div className="grid grid-cols-3 gap-1">
                {(['720p', '1080p', '4K'] as const).map((res) => (
                  <Button
                    key={res}
                    data-ui={`export.resolution.${res}`}
                    size="xs"
                    aria-pressed={resolution === res}
                    variant={resolution === res ? 'primary' : 'secondary'}
                    onClick={() => setResolution(res)}
                  >
                    {res}
                  </Button>
                ))}
              </div>
            </div>

            {/* Compression */}
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Compression</label>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['studio', 'Studio'],
                    ['social', 'Social'],
                    ['web', 'Web'],
                    ['web-low', 'Low'],
                  ] as const
                ).map(([id, lbl]) => (
                  <Button
                    key={id}
                    data-ui={`export.compression.${id}`}
                    size="xs"
                    aria-pressed={compression === id}
                    variant={compression === id ? 'primary' : 'secondary'}
                    onClick={() => setCompression(id)}
                  >
                    {lbl}
                  </Button>
                ))}
              </div>
            </div>

            {/* Shareable Export Link Controls */}
            <div className="grid grid-cols-2 gap-1.5">
              <Select
                dataUi="export.link-visibility.menu"
                ariaLabel="Link visibility"
                value={linkVisibility}
                options={[
                  { value: 'anyone', label: 'Anyone with the link' },
                  { value: 'only-me', label: 'Only me' },
                ]}
                onValueChange={(val) => setLinkVisibility(val as 'anyone' | 'only-me')}
                className="h-6 text-[11px]"
              />
              <Select
                dataUi="export.link-mode.menu"
                ariaLabel="Link mode"
                value={linkMode}
                options={[
                  { value: 'new', label: 'New link' },
                  { value: 'none', label: 'No link' },
                ]}
                onValueChange={(val) => setLinkMode(val as 'new' | 'none')}
                className="h-6 text-[11px]"
              />
            </div>
          </div>
        ) : format === 'gif' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5">
              <Button size="xs" aria-pressed={gifFps === 15} variant={gifFps === 15 ? 'primary' : 'secondary'} onClick={() => setGifFps(15)}>15 fps</Button>
              <Button size="xs" aria-pressed={gifFps === 30} variant={gifFps === 30 ? 'primary' : 'secondary'} onClick={() => setGifFps(30)}>30 fps</Button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['480p', '720p', '1080p'] as const).map((r) => (
                <Button key={r} size="xs" aria-pressed={gifRes === r} variant={gifRes === r ? 'primary' : 'secondary'} onClick={() => setGifRes(r)}>{r}</Button>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <span>High quality (256-color palette)</span>
              <Switch checked={gifHighQuality} onCheckedChange={setGifHighQuality} />
            </div>
            <div className="flex items-center justify-between">
              <span>Disable loop</span>
              <Switch checked={gifDisableLoop} onCheckedChange={setGifDisableLoop} />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-[11px] text-muted-foreground">Exports the frame at the playhead.</p>
            <div className="grid grid-cols-3 gap-1">
              {([1, 2, 3] as const).map((s) => (
                <Button key={s} size="xs" aria-pressed={imgScale === s} variant={imgScale === s ? 'primary' : 'secondary'} onClick={() => setImgScale(s)}>
                  {s}x
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['png', 'jpg', 'webp'] as const).map((f) => (
                <Button key={f} size="xs" aria-pressed={imgFormat === f} variant={imgFormat === f ? 'primary' : 'secondary'} onClick={() => setImgFormat(f)} className="uppercase">
                  {f}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1">
              <Button size="xs" aria-pressed={imgDest === 'file'} variant={imgDest === 'file' ? 'primary' : 'secondary'} onClick={() => setImgDest('file')}>File</Button>
              <Button size="xs" aria-pressed={imgDest === 'clipboard'} variant={imgDest === 'clipboard' ? 'primary' : 'secondary'} onClick={() => setImgDest('clipboard')}>Clipboard</Button>
            </div>
          </div>
        )}

        {/* Made in Raylight Badge Option */}
        <div className="grid grid-cols-2 gap-1 border-t border-border pt-2">
          <Button data-ui="export.badge.badge" size="xs" aria-pressed={!removeBadge} variant={!removeBadge ? 'primary' : 'secondary'} onClick={() => setRemoveBadge(false)}>
            Keep badge (free)
          </Button>
          <Button data-ui="export.badge.clean" size="xs" aria-pressed={removeBadge} variant={removeBadge ? 'primary' : 'secondary'} onClick={() => setRemoveBadge(true)}>
            Remove · {format === 'image' ? '100' : '500'} cr
          </Button>
        </div>

        {format === 'mp4' && !isBrowserSupportedCodec(codec) && !getCloudRenderEndpoint() ? (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
            This Pro codec requires a configured cloud render server. Choose Standard MP4 or VP9 to render locally (including 4K).
          </div>
        ) : null}

        {exporting ? (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-1">
          <Button data-ui="export.cancel" size="sm" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button data-ui="export.start" size="sm" variant="primary" disabled={exporting} onClick={handleExport}>
            {exporting ? `Exporting ${progress}%` : 'Export'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
