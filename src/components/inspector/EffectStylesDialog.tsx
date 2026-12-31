import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { createId } from '@/model/factories';
import type { PerLayerEffectInstance } from '@/model/project-document';

export interface EffectStylePreset {
  id: string;
  name: string;
  description: string;
  build: () => PerLayerEffectInstance[];
}

export const EFFECT_STYLE_PRESETS: readonly EffectStylePreset[] = [
  {
    id: 'liquid-glass',
    name: 'Liquid Glass',
    description: 'Frost 27 · Refract 50% · Disperse 40% · Shine 100%',
    build: () => [
      {
        id: createId('lfx'),
        effectId: 'Liquid glass',
        visible: true,
        params: { frost: 27, refract: 50, disperse: 40, shine: 100 },
      },
    ],
  },
  {
    id: 'soft-shadow',
    name: 'Soft Elevation Shadow',
    description: 'Y 16 · Blur 32 · Opacity 45%',
    build: () => [
      {
        id: createId('lfx'),
        effectId: 'Shadow',
        visible: true,
        params: { x: 0, y: 16, blur: 32, spread: 4, color: '000000', opacity: 45 },
      },
    ],
  },
  {
    id: 'neon-glow',
    name: 'Raylight Blue Glow',
    description: 'Radius 28 · Intensity 1.4 · #3B82F6',
    build: () => [
      {
        id: createId('lfx'),
        effectId: 'Glow',
        visible: true,
        params: { radius: 28, intensity: 1.4, color: '3B82F6' },
      },
    ],
  },
  {
    id: 'agent-aura',
    name: 'Iris Agent Aura',
    description: 'Agent glow 85% · Soft shadow',
    build: (): PerLayerEffectInstance[] => [
      {
        id: createId('lfx'),
        effectId: 'Agent glow',
        visible: true,
        params: { intensity: 85, speed: 1, color: '6366F1' } as Record<string, number | string | boolean>,
      },
      {
        id: createId('lfx'),
        effectId: 'Shadow',
        visible: true,
        params: { x: 0, y: 12, blur: 24, spread: 0, color: '000000', opacity: 40 } as Record<string, number | string | boolean>,
      },
    ],
  },
];

export function EffectStylesDialog({
  open,
  onOpenChange,
  onApplyStyle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplyStyle: (effects: PerLayerEffectInstance[], styleName: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm space-y-3 text-xs">
        <DialogHeader>
          <DialogTitle>Effect styles</DialogTitle>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Close effect styles"
            onClick={() => onOpenChange(false)}
          >
            <Icon name="x" size={12} />
          </Button>
        </DialogHeader>
        <div className="space-y-1.5">
          {EFFECT_STYLE_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className="flex items-center justify-between gap-2 rounded-md border border-border bg-secondary/40 px-2.5 py-2"
            >
              <div className="min-w-0">
                <div className="font-medium text-foreground">{preset.name}</div>
                <div className="truncate text-[10px] text-muted-foreground">{preset.description}</div>
              </div>
              <Button
                size="xs"
                variant="primary"
                onClick={() => {
                  onApplyStyle(preset.build(), preset.name);
                  onOpenChange(false);
                }}
              >
                Apply
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
