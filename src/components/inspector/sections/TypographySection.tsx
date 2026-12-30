import type { IconName } from '@/assets/icons/registry';
import { TypeSettingsDialog } from '@/components/inspector/TypeSettingsDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import type { LayerNode, TypographyConfig } from '@/model/project-document';

const ALIGN_H_ICONS: ReadonlyArray<{ id: 'left' | 'center' | 'right'; label: string; icon: IconName }> = [
  { id: 'left', label: 'Align text left', icon: 'align-left' },
  { id: 'center', label: 'Align text center', icon: 'align-center-h' },
  { id: 'right', label: 'Align text right', icon: 'align-right' },
];

const ALIGN_V_ICONS: ReadonlyArray<{ id: 'top' | 'middle' | 'bottom'; label: string; icon: IconName }> = [
  { id: 'top', label: 'Align text top', icon: 'align-top' },
  { id: 'middle', label: 'Align text middle', icon: 'align-center-v' },
  { id: 'bottom', label: 'Align text bottom', icon: 'align-bottom' },
];

export interface TypographySectionProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

const FONT_FAMILIES = ['Poppins', 'Manrope Variable', 'Montserrat Variable', 'Inter', 'Space Grotesk'];
const WEIGHTS = ['Light', 'Regular', 'Medium', 'SemiBold', 'Bold', 'Black'];

export function TypographySection({
  layer,
  showKeyframes,
  onUpdateLayer,
}: TypographySectionProps) {
  const typo = layer.typography;
  if (!typo) return null;

  const patch = (next: Partial<TypographyConfig>) => {
    onUpdateLayer('Edit typography', (l) => {
      if (l.typography) Object.assign(l.typography, next);
    });
  };

  return (
    <div className="space-y-2.5 border-b border-border pb-3">
      {/* Content Textarea */}
      <div className="space-y-1">
        <span className="text-[11px] font-semibold text-foreground">Content</span>
        <textarea
          data-ui="sidebar.content-text"
          rows={2}
          placeholder="Type here…"
          value={typo.text}
          onChange={(e) => patch({ text: e.target.value })}
          className="w-full resize-none rounded-sm border border-transparent bg-secondary/80 p-1.5 text-xs text-foreground outline-none focus:border-ring"
        />
      </div>

      {/* Typography Header + Type Settings */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Typography</span>
        <TypeSettingsDialog typography={typo} onPatchTypography={patch} />
      </div>

      <select
        data-ui="sidebar.text.font"
        aria-label="Font family"
        value={typo.fontFamily}
        onChange={(e) => patch({ fontFamily: e.target.value })}
        className="h-6 w-full rounded-sm bg-secondary px-1.5 text-xs text-foreground outline-none"
      >
        {FONT_FAMILIES.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </select>

      <div className="grid grid-cols-2 gap-1.5">
        <select
          aria-label="Font weight"
          value={typo.weight}
          onChange={(e) => patch({ weight: e.target.value })}
          className="h-6 rounded-sm bg-secondary px-1.5 text-xs text-foreground outline-none"
        >
          {WEIGHTS.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
        <NumberField
          value={typo.fontSize}
          min={6}
          max={400}
          step={1}
          unit="px"
          onChange={(fontSize) => patch({ fontSize })}
        />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <NumberField
          prefix="LS"
          value={typo.letterSpacing}
          min={-20}
          max={100}
          step={0.5}
          showKeyframe={showKeyframes}
          onChange={(letterSpacing) => patch({ letterSpacing })}
        />
        <NumberField
          prefix="LH"
          value={typo.lineHeight}
          min={0.5}
          max={4}
          step={0.05}
          showKeyframe={showKeyframes}
          onChange={(lineHeight) => patch({ lineHeight })}
        />
      </div>

      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <div className="grid grid-cols-3 gap-0.5 rounded-md bg-secondary/70 p-0.5">
            {ALIGN_H_ICONS.map((h) => (
              <Tooltip key={h.id}>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={h.label}
                    aria-pressed={typo.alignH === h.id}
                    onClick={() => patch({ alignH: h.id })}
                    className="h-5 w-5 px-0"
                  >
                    <Icon name={h.icon} size={12} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{h.label}</TooltipContent>
              </Tooltip>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-0.5 rounded-md bg-secondary/70 p-0.5">
            {ALIGN_V_ICONS.map((v) => (
              <Tooltip key={v.id}>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={v.label}
                    aria-pressed={typo.alignV === v.id}
                    onClick={() => patch({ alignV: v.id })}
                    className="h-5 w-5 px-0"
                  >
                    <Icon name={v.icon} size={12} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{v.label}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>
        <select
          aria-label="Text resize"
          value={typo.resize}
          onChange={(e) => patch({ resize: e.target.value as TypographyConfig['resize'] })}
          className="h-6 rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none"
        >
          <option value="Auto">Auto</option>
          <option value="Auto height">Auto height</option>
          <option value="Fixed">Fixed</option>
        </select>
      </div>
    </div>
  );
}
