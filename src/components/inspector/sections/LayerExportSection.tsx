import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Select } from '@/components/ui/Select';
import type { LayerNode } from '@/model/project-document';

export interface LayerExportSectionProps {
  layer: LayerNode;
  defaultExpanded?: boolean;
  onOpenExport?: () => void;
}

/**
 * Per-layer Export section (`Export +` / `-`, `Size 1x/2x/3x`, `Format PNG/JPG/WebP`, `Preview`)
 * matching Raylight's collapsible bottom Export section on Group, Frame, and Layer inspectors.
 */
export function LayerExportSection({
  layer,
  defaultExpanded = false,
  onOpenExport,
}: LayerExportSectionProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [scale, setScale] = useState<'1x' | '2x' | '3x'>('1x');
  const [format, setFormat] = useState<'PNG' | 'JPG' | 'WebP'>('PNG');
  const [showPreview, setShowPreview] = useState(false);

  const mult = scale === '3x' ? 3 : scale === '2x' ? 2 : 1;
  const outW = Math.round(layer.transform.width * mult);
  const outH = Math.round(layer.transform.height * mult);

  return (
    <div data-ui="inspector.layer-export" className="space-y-2 border-t border-border pt-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Export</span>
        <div className="flex items-center gap-1">
          {expanded ? (
            <Button
              size="xs"
              variant="ghost"
              aria-pressed={showPreview}
              onClick={() => setShowPreview((v) => !v)}
              className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
            >
              Preview
            </Button>
          ) : null}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={expanded ? 'Remove export' : 'Add export'}
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            <Icon name={expanded ? 'minus' : 'plus'} size={12} />
          </Button>
        </div>
      </div>

      {expanded ? (
        <>
          <div className="grid grid-cols-2 gap-1.5">
            <Select
              ariaLabel="Export size"
              value={scale}
              options={['1x', '2x', '3x']}
              onValueChange={(v) => setScale(v as '1x' | '2x' | '3x')}
              className="h-6"
            />
            <Select
              ariaLabel="Export format"
              value={format}
              options={['PNG', 'JPG', 'WebP']}
              onValueChange={(v) => setFormat(v as 'PNG' | 'JPG' | 'WebP')}
              className="h-6"
            />
          </div>

          {showPreview ? (
            <div className="flex items-center justify-between rounded-sm border border-border bg-secondary/40 px-2 py-1.5 text-[10px] text-muted-foreground">
              <span className="truncate">{layer.name}.{format.toLowerCase()}</span>
              <span className="font-mono tabular-nums">{outW} × {outH}</span>
            </div>
          ) : null}

          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => onOpenExport?.()}
            className="w-full justify-between text-xs"
          >
            <span className="truncate">Export {layer.name}</span>
            <span className="font-mono text-[10px] text-muted-foreground">{scale} {format}</span>
          </Button>
        </>
      ) : null}
    </div>
  );
}
