import { EasingCurveDialog } from '@/components/inspector/EasingCurveDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/cn';
import type {
  CameraEndpoint,
  CameraMoveBlock,
  CameraMoveMode,
  EasingPresetName,
  ShotNode,
} from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';

export interface CameraMoveInspectorProps {
  compId: string;
  compWidth: number;
  compHeight: number;
  shot: ShotNode;
  move: CameraMoveBlock;
}

const CAMERA_EASINGS: readonly EasingPresetName[] = [
  'Hold', 'Linear', 'Ease in', 'Ease out', 'Ease in and out', 'Ease in expo', 'Ease out expo',
  'Ease in back', 'Ease out back', 'Ease in and out back', 'Cut through', 'Custom bezier',
  'Gentle', 'Quick', 'Bouncy', 'Slow', 'Custom spring',
];

const ALIGN_ACTIONS: ReadonlyArray<{
  icon: 'align-left' | 'align-center-h' | 'align-right' | 'align-top' | 'align-center-v' | 'align-bottom';
  label: string;
  resolvePatch: (compW: number, compH: number) => Partial<CameraEndpoint>;
}> = [
  { icon: 'align-left', label: 'Align left', resolvePatch: (w) => ({ anchorX: -Math.round(w / 4) }) },
  { icon: 'align-center-h', label: 'Align centers', resolvePatch: () => ({ anchorX: 0 }) },
  { icon: 'align-right', label: 'Align right', resolvePatch: (w) => ({ anchorX: Math.round(w / 4) }) },
  { icon: 'align-top', label: 'Align top', resolvePatch: (_w, h) => ({ anchorY: -Math.round(h / 4) }) },
  { icon: 'align-center-v', label: 'Align middles', resolvePatch: () => ({ anchorY: 0 }) },
  { icon: 'align-bottom', label: 'Align bottom', resolvePatch: (_w, h) => ({ anchorY: Math.round(h / 4) }) },
];

function EndpointSection({
  title,
  compWidth,
  compHeight,
  endpoint,
  onPatch,
}: {
  title: 'Start' | 'End';
  compWidth: number;
  compHeight: number;
  endpoint: CameraEndpoint;
  onPatch: (patch: Partial<CameraEndpoint>) => void;
}) {
  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="text-[11px] font-semibold text-foreground">{title}</div>

      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] text-muted-foreground">Alignment</span>
        <div className="flex items-center gap-0.5">
          {ALIGN_ACTIONS.map((a) => (
            <Button
              key={a.label}
              size="icon-sm"
              variant="ghost"
              aria-label={a.label}
              title={a.label}
              onClick={() => onPatch(a.resolvePatch(compWidth, compHeight))}
              className="size-6"
            >
              <Icon name={a.icon} size={13} />
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <NumberField prefix="X" value={endpoint.anchorX} step={10} onChange={(anchorX) => onPatch({ anchorX })} />
        <NumberField prefix="Y" value={endpoint.anchorY} step={10} onChange={(anchorY) => onPatch({ anchorY })} />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <NumberField prefix="Zoom" unit="x" value={endpoint.zoom} min={0.1} max={10} step={0.05} onChange={(zoom) => onPatch({ zoom })} />
        <NumberField prefix="Roll" unit="°" value={endpoint.roll} min={-180} max={180} step={1} onChange={(roll) => onPatch({ roll })} />
      </div>

      <div className="space-y-1">
        <span className="text-[10px] text-muted-foreground">Orbit</span>
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField unit="°" value={endpoint.orbitX} min={-180} max={180} step={1} onChange={(orbitX) => onPatch({ orbitX })} />
          <NumberField unit="°" value={endpoint.orbitY} min={-80} max={80} step={1} onChange={(orbitY) => onPatch({ orbitY })} />
        </div>
      </div>

      <div className="space-y-1">
        <span className="text-[10px] text-muted-foreground">Pan &amp; tilt</span>
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField unit="°" value={endpoint.pan} min={-90} max={90} step={1} onChange={(pan) => onPatch({ pan })} />
          <NumberField unit="°" value={endpoint.tilt} min={-90} max={90} step={1} onChange={(tilt) => onPatch({ tilt })} />
        </div>
      </div>
    </div>
  );
}

/**
 * 1-to-1 Raylight Camera Move Right Inspector (`Start`, `End`, `Move: Dolly|Zoom|Warp`,
 * `Shake: Amount From/To`, `Timing: Start & length ms` + 17-option `Easing`).
 */
export function CameraMoveInspector({ compId, compWidth, compHeight, shot, move }: CameraMoveInspectorProps) {
  const mutate = useDocumentStore((s) => s.mutate);

  const updateMove = (label: string, fn: (m: CameraMoveBlock) => void) => {
    mutate(label, (draft) => {
      const target = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id)
        ?.camera.moves?.find((m) => m.id === move.id);
      if (target) fn(target);
    });
  };

  const currentEasingName =
    move.easing.kind === 'preset'
      ? move.easing.name
      : move.easing.kind === 'bezier'
        ? 'Custom bezier'
        : 'Custom spring';

  return (
    <div data-ui="sidebar.camera-move" className="space-y-3 text-xs">
      <div className="font-semibold text-foreground">Camera move</div>

      <EndpointSection
        title="Start"
        compWidth={compWidth}
        compHeight={compHeight}
        endpoint={move.start}
        onPatch={(patch) => updateMove('Camera start', (m) => Object.assign(m.start, patch))}
      />

      <EndpointSection
        title="End"
        compWidth={compWidth}
        compHeight={compHeight}
        endpoint={move.end}
        onPatch={(patch) => updateMove('Camera end', (m) => Object.assign(m.end, patch))}
      />

      {/* Move Mode: Dolly | Zoom | Warp */}
      <div className="space-y-1.5 border-b border-border pb-3">
        <span className="text-[11px] font-semibold text-foreground">Move</span>
        <div className="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
          {(['Dolly', 'Zoom', 'Warp'] as const satisfies readonly CameraMoveMode[]).map((mode) => (
            <Button
              key={mode}
              size="xs"
              variant="ghost"
              aria-pressed={move.moveMode === mode}
              onClick={() => updateMove(`Camera mode ${mode}`, (m) => { m.moveMode = mode; })}
              className={cn(
                'h-6 text-[11px]',
                move.moveMode === mode ? 'bg-popover text-foreground shadow-xs' : 'text-muted-foreground',
              )}
            >
              {mode}
            </Button>
          ))}
        </div>
      </div>

      {/* Shake */}
      <div className="space-y-1.5 border-b border-border pb-3">
        <span className="text-[11px] font-semibold text-foreground">Shake</span>
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField
            prefix="From"
            unit="%"
            value={move.shakeFrom}
            min={0}
            max={100}
            onChange={(shakeFrom) => updateMove('Shake from', (m) => { m.shakeFrom = shakeFrom; })}
          />
          <NumberField
            prefix="To"
            unit="%"
            value={move.shakeTo}
            min={0}
            max={100}
            onChange={(shakeTo) => updateMove('Shake to', (m) => { m.shakeTo = shakeTo; })}
          />
        </div>
      </div>

      {/* Timing */}
      <div className="space-y-2">
        <span className="text-[11px] font-semibold text-foreground">Timing</span>
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField
            prefix="Start"
            unit="ms"
            value={Math.round(move.startTime * 1000)}
            min={0}
            max={60000}
            step={25}
            onChange={(ms) => updateMove('Camera start ms', (m) => { m.startTime = Math.max(0, ms / 1000); })}
          />
          <NumberField
            prefix="Len"
            unit="ms"
            value={Math.round(move.duration * 1000)}
            min={100}
            max={60000}
            step={25}
            onChange={(ms) => updateMove('Camera length ms', (m) => { m.duration = Math.max(0.1, ms / 1000); })}
          />
        </div>

        <div className="flex items-center gap-1.5">
          <Select
            ariaLabel="Camera easing"
            value={currentEasingName}
            options={CAMERA_EASINGS}
            onValueChange={(val) =>
              updateMove('Camera easing', (m) => {
                m.easing = { kind: 'preset', name: val as EasingPresetName };
              })
            }
            className="h-6 flex-1"
          />
          <EasingCurveDialog
            easing={move.easing}
            onChange={(next) => updateMove('Camera easing curve', (m) => { m.easing = next; })}
          />
        </div>
      </div>
    </div>
  );
}
