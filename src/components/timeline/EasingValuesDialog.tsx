import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { NumberField } from '@/components/ui/NumberField';
import {
  PRESET_BEZIERS,
  PRESET_SPRINGS,
  RAYLIGHT_CURVE_PRESETS,
  evaluateEasing,
} from '@/engine/animation/easing';
import {
  DEFAULT_PHYSICS_SPRING,
  DEFAULT_SIMPLE_SPRING,
  evaluatePhysicsSpring,
  evaluateSimpleSpring,
  physicsToSimpleSpring,
  simpleSpringToPhysics,
} from '@/engine/animation/spring';
import { cn } from '@/lib/cn';
import type { EasingConfig, EasingPresetName } from '@/model/project-document';

export interface EasingValuesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  easing: EasingConfig;
  durationSec?: number;
  onChangeEasing: (next: EasingConfig) => void;
  valuesSlot?: ReactNode;
}

const SPRING_GRID: ReadonlyArray<{
  label: string;
  kind: 'physics' | 'bezier';
  presetName?: EasingPresetName;
  bezier?: [number, number, number, number];
}> = [
  { label: 'Gentle', kind: 'physics', presetName: 'Gentle' },
  { label: 'Quick', kind: 'physics', presetName: 'Quick' },
  { label: 'Bouncy', kind: 'physics', presetName: 'Bouncy' },
  { label: 'Slow', kind: 'physics', presetName: 'Slow' },
  { label: 'Spring', kind: 'bezier', bezier: [0.34, 1.5, 0.64, 1] },
  { label: 'Bounce', kind: 'bezier', bezier: [0.34, 1.5, 0.74, 1] },
];

const SAVED_EASINGS_STORAGE_KEY = 'raylight:saved-easings';
type SavedCurve = { id: string; label: string; easing: EasingConfig };

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isEasingConfig(value: unknown): value is EasingConfig {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  if (item.kind === 'preset') return typeof item.name === 'string';
  if (item.kind === 'bezier') {
    return isFiniteNumber(item.x1) && isFiniteNumber(item.y1) && isFiniteNumber(item.x2) &&
      isFiniteNumber(item.y2) && isFiniteNumber(item.cut);
  }
  if (item.kind === 'spring-simple') {
    return isFiniteNumber(item.bounce) && isFiniteNumber(item.bounces) && isFiniteNumber(item.travel) &&
      isFiniteNumber(item.takeoff) && (item.where === 'start' || item.where === 'end' || item.where === 'both');
  }
  return item.kind === 'spring-physics' && isFiniteNumber(item.stiffness) && isFiniteNumber(item.damping) &&
    isFiniteNumber(item.mass) && isFiniteNumber(item.velocity);
}

function loadSavedCurves(): SavedCurve[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(SAVED_EASINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is SavedCurve => {
      if (typeof value !== 'object' || value === null) return false;
      const item = value as Record<string, unknown>;
      return typeof item.id === 'string' && typeof item.label === 'string' && isEasingConfig(item.easing);
    });
  } catch {
    return [];
  }
}

function MiniCurvePreview({
  easing,
  scope,
}: {
  easing: EasingConfig;
  scope: 'whole' | 'start' | 'end';
}) {
  const pts = Array.from({ length: 17 }, (_, i) => {
    const u = i / 16;
    const y = evaluateEasing(easing, u, 1);
    return { x: u * 28 + 2, y: 22 - Math.min(1.25, Math.max(-0.25, y)) * 18 };
  });
  const firstHalf = pts
    .slice(0, 9)
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const secondHalf = pts
    .slice(8)
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox="0 0 32 24" className="h-5 w-7">
      <path
        d={firstHalf}
        fill="none"
        stroke="currentColor"
        strokeOpacity={scope === 'end' ? 0.25 : 1}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d={secondHalf}
        fill="none"
        stroke="currentColor"
        strokeOpacity={scope === 'start' ? 0.25 : 1}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Full 490px Raylight `Easing | Values` Editor Dialog (`Whole | Start | End`, 11 `Curves`,
 * 6 `Springs` with `Simple | Physics + Where`, `Saved` custom curves, interactive Bezier with red `Cut` line).
 */
export function EasingValuesDialog({
  open,
  onOpenChange,
  title,
  easing,
  durationSec = 1,
  onChangeEasing,
  valuesSlot,
}: EasingValuesDialogProps) {
  const [tab, setTab] = useState<'easing' | 'values'>('easing');
  const [scope, setScope] = useState<'whole' | 'start' | 'end'>('whole');
  const [savedCurves, setSavedCurves] = useState<SavedCurve[]>(loadSavedCurves);
  const [savingName, setSavingName] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const draggingRef = useRef<'p1' | 'p2' | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_EASINGS_STORAGE_KEY, JSON.stringify(savedCurves));
    } catch {
      // Ignore unavailable storage and quota errors; saved easings remain available in this dialog session.
    }
  }, [savedCurves]);

  const isSpringMode =
    easing.kind === 'spring-simple' ||
    easing.kind === 'spring-physics' ||
    (easing.kind === 'preset' && Boolean(PRESET_SPRINGS[easing.name]));

  const presetBez = easing.kind === 'preset' ? PRESET_BEZIERS[easing.name] : undefined;
  const curBezier: [number, number, number, number] =
    easing.kind === 'bezier'
      ? [easing.x1, easing.y1, easing.x2, easing.y2]
      : presetBez ?? [0.33, 1, 0.68, 1];
  const curCut =
    easing.kind === 'bezier' ? (easing.cut <= 0 ? 1 : Math.min(1, Math.max(0.05, easing.cut))) : 1;

  const simple =
    easing.kind === 'spring-simple'
      ? easing
      : easing.kind === 'spring-physics'
        ? { kind: 'spring-simple' as const, ...physicsToSimpleSpring(easing) }
        : easing.kind === 'preset' && PRESET_SPRINGS[easing.name]
          ? { kind: 'spring-simple' as const, ...physicsToSimpleSpring(PRESET_SPRINGS[easing.name]!) }
          : { kind: 'spring-simple' as const, ...DEFAULT_SIMPLE_SPRING };

  const physics =
    easing.kind === 'spring-physics'
      ? easing
      : easing.kind === 'preset' && PRESET_SPRINGS[easing.name]
        ? { kind: 'spring-physics' as const, ...PRESET_SPRINGS[easing.name]! }
        : easing.kind === 'spring-simple'
          ? { kind: 'spring-physics' as const, ...simpleSpringToPhysics(easing) }
          : { kind: 'spring-physics' as const, ...DEFAULT_PHYSICS_SPRING };

  const setBezier = (x1: number, y1: number, x2: number, y2: number, cut = curCut) => {
    onChangeEasing({
      kind: 'bezier',
      x1: Math.round(Math.min(1, Math.max(0, x1)) * 100) / 100,
      y1: Math.round(Math.min(2, Math.max(-1, y1)) * 100) / 100,
      x2: Math.round(Math.min(1, Math.max(0, x2)) * 100) / 100,
      y2: Math.round(Math.min(2, Math.max(-1, y2)) * 100) / 100,
      cut: Math.round(Math.min(1, Math.max(0.05, cut)) * 100) / 100,
    });
  };

  const applyCurvePreset = (name: EasingPresetName, bez: [number, number, number, number]) => {
    if (scope === 'start') {
      setBezier(bez[0], bez[1], curBezier[2], curBezier[3], curCut);
    } else if (scope === 'end') {
      setBezier(curBezier[0], curBezier[1], bez[2], bez[3], curCut);
    } else {
      onChangeEasing({ kind: 'preset', name });
    }
  };

  const onGraphMove = (e: PointerEvent<SVGSVGElement>) => {
    const which = draggingRef.current;
    const svg = svgRef.current;
    if (!which || !svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 200;
    const svgY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 200;
    const nx = (svgX - 16) / 168;
    const ny = (176 - svgY) / 120;
    if (which === 'p1') setBezier(nx, ny, curBezier[2], curBezier[3]);
    else setBezier(curBezier[0], curBezier[1], nx, ny);
  };

  const saveCurrentCurve = () => {
    const label = savingName?.trim();
    if (!label) return;
    setSavedCurves((prev) => [...prev, { id: `saved_${Date.now()}`, label, easing: structuredClone(easing) }]);
    setSavingName(null);
  };

  const graphPath = Array.from({ length: 33 }, (_, i) => {
    const u = i / 32;
    const yVal = isSpringMode
      ? easing.kind === 'spring-physics' || (easing.kind === 'preset' && PRESET_SPRINGS[easing.name])
        ? evaluatePhysicsSpring(u, physics, durationSec)
        : evaluateSimpleSpring(u, simple, durationSec)
      : evaluateEasing(easing, u, durationSec);
    const gx = 16 + u * 168;
    const gy = 176 - yVal * 120;
    return `${i === 0 ? 'M' : 'L'}${gx.toFixed(1)} ${gy.toFixed(1)}`;
  }).join(' ');

  const p1x = 16 + curBezier[0] * 168;
  const p1y = 176 - curBezier[1] * 120;
  const p2x = 16 + curBezier[2] * 168;
  const p2y = 176 - curBezier[3] * 120;
  const cutGraphX = 16 + curCut * 168;

  const activeTitle =
    easing.kind === 'preset'
      ? easing.name
      : isSpringMode
        ? 'Custom spring'
        : 'Custom bezier';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-ui="timeline.easing-dialog"
        className="w-[490px] max-w-[95vw] rounded-xl border border-border bg-sidebar p-4 text-xs shadow-2xl"
      >
        <DialogHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-2.5">
          <DialogTitle className="capitalize text-xs font-semibold">{title}</DialogTitle>
          {valuesSlot ? (
            <div className="flex items-center gap-0.5 rounded-md bg-muted p-0.5">
              {(['easing', 'values'] as const).map((t) => (
                <Button
                  key={t}
                  size="xs"
                  variant="ghost"
                  onClick={() => setTab(t)}
                  className={cn(
                    'h-6 px-2.5 capitalize text-[11px]',
                    tab === t ? 'bg-popover text-foreground shadow-xs' : 'text-muted-foreground',
                  )}
                >
                  {t}
                </Button>
              ))}
            </div>
          ) : null}
        </DialogHeader>

        {tab === 'easing' || !valuesSlot ? (
          <div className="grid grid-cols-[196px_1fr] gap-4 pt-2">
            {/* Left Presets Column */}
            <div className="space-y-3 overflow-y-auto pr-1">
              <div className="grid grid-cols-3 gap-0.5 rounded-md bg-muted p-0.5">
                {(['whole', 'start', 'end'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setScope(sc)}
                    className={cn(
                      'h-5 cursor-pointer rounded-xs capitalize text-[10px]',
                      scope === sc ? 'bg-popover text-foreground shadow-xs' : 'text-muted-foreground',
                    )}
                  >
                    {sc}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Curves
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {RAYLIGHT_CURVE_PRESETS.map((preset) => {
                    const isActive =
                      !isSpringMode &&
                      ((easing.kind === 'preset' && easing.name === preset.name) ||
                        (easing.kind === 'bezier' &&
                          Math.abs(easing.x1 - preset.bezier[0]) < 0.02 &&
                          Math.abs(easing.x2 - preset.bezier[2]) < 0.02));
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        title={preset.name}
                        onClick={() => applyCurvePreset(preset.name, preset.bezier)}
                        className={cn(
                          'flex h-8 cursor-pointer items-center justify-center rounded-sm border transition-colors',
                          isActive
                            ? 'border-primary bg-primary/20 text-primary'
                            : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <MiniCurvePreview
                          scope={scope}
                          easing={{
                            kind: 'bezier',
                            x1: preset.bezier[0],
                            y1: preset.bezier[1],
                            x2: preset.bezier[2],
                            y2: preset.bezier[3],
                            cut: 1,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={cn('space-y-1.5', scope !== 'whole' && 'pointer-events-none opacity-40')}>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Springs
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {SPRING_GRID.map((sp) => {
                    const isActive =
                      sp.kind === 'physics'
                        ? easing.kind === 'preset' && easing.name === sp.presetName
                        : easing.kind === 'bezier' &&
                          sp.bezier &&
                          Math.abs(easing.x1 - sp.bezier[0]) < 0.02 &&
                          Math.abs(easing.x2 - sp.bezier[2]) < 0.02;
                    return (
                      <button
                        key={sp.label}
                        type="button"
                        disabled={scope !== 'whole'}
                        onClick={() => {
                          if (sp.kind === 'physics' && sp.presetName) {
                            onChangeEasing({ kind: 'preset', name: sp.presetName });
                          } else if (sp.bezier) {
                            setBezier(...sp.bezier, 1);
                          }
                        }}
                        className={cn(
                          'h-6 cursor-pointer rounded-sm border px-1.5 text-[10px] transition-colors',
                          isActive
                            ? 'border-primary bg-primary/20 text-primary'
                            : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {sp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Saved
                  </span>
                  <button
                    type="button"
                    data-ui="timeline.easing.save"
                    title="Save this easing"
                    onClick={() => setSavingName('My easing')}
                    className="flex h-5 cursor-pointer items-center rounded-xs px-1.5 text-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    + Save
                  </button>
                </div>

                {savingName !== null ? (
                  <div className="flex items-center gap-1">
                    <Input
                      autoFocus
                      value={savingName}
                      onChange={(e) => setSavingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && savingName.trim()) {
                          saveCurrentCurve();
                        } else if (e.key === 'Escape') {
                          setSavingName(null);
                        }
                      }}
                      className="h-6 text-[11px]"
                    />
                    <Button
                      size="xs"
                      variant="primary"
                      onClick={saveCurrentCurve}
                    >
                      Save
                    </Button>
                  </div>
                ) : null}

                {savedCurves.length > 0 ? (
                  <div className="grid grid-cols-4 gap-1">
                    {savedCurves.map((item) => (
                      <ContextMenu key={item.id}>
                        <ContextMenuTrigger asChild>
                          <button
                            type="button"
                            data-ui="timeline.easing.saved"
                            title={item.label}
                            onClick={() => onChangeEasing(structuredClone(item.easing))}
                            className="flex h-8 cursor-pointer items-center justify-center rounded-sm border border-border bg-secondary/40 text-muted-foreground hover:border-primary hover:text-foreground"
                          >
                            <MiniCurvePreview easing={item.easing} scope="whole" />
                          </button>
                        </ContextMenuTrigger>
                        <ContextMenuContent className="w-32">
                          <ContextMenuItem
                            className="text-destructive"
                            onSelect={() => {
                              setSavedCurves((prev) => prev.filter((c) => c.id !== item.id));
                              toast.info(`Deleted "${item.label}"`);
                            }}
                          >
                            Delete
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Right Interactive Graph + Bezier OR Simple/Physics Spring Controls */}
            <div className="flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-medium text-foreground">{activeTitle}</span>
                {easing.kind !== 'preset' ? (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => onChangeEasing({ kind: 'preset', name: 'Ease in and out' })}
                    className="h-5 px-1.5 text-[10px]"
                  >
                    Reset
                  </Button>
                ) : null}
              </div>

              <svg
                ref={svgRef}
                viewBox="0 0 200 200"
                onPointerMove={onGraphMove}
                onPointerUp={() => { draggingRef.current = null; }}
                onPointerCancel={() => { draggingRef.current = null; }}
                className="h-48 w-full rounded-lg border border-border bg-background select-none"
              >
                <rect x="16" y="24" width="168" height="152" fill="none" stroke="currentColor" className="text-border" strokeDasharray="2 2" />
                <line x1="16" y1="56" x2="184" y2="56" stroke="currentColor" className="text-border/60" strokeDasharray="2 2" />

                {!isSpringMode && curCut < 0.99 ? (
                  <>
                    <rect x={cutGraphX} y="24" width={184 - cutGraphX} height="152" fill="rgba(0,0,0,0.45)" />
                    <line x1={cutGraphX} y1="24" x2={cutGraphX} y2="176" stroke="#ef4444" strokeWidth="1.25" />
                  </>
                ) : null}

                {!isSpringMode ? (
                  <>
                    <line x1="16" y1="176" x2={p1x} y2={p1y} stroke="var(--primary)" strokeWidth="1" strokeOpacity="0.6" />
                    <line x1="184" y1="56" x2={p2x} y2={p2y} stroke="var(--primary)" strokeWidth="1" strokeOpacity="0.6" />
                  </>
                ) : null}

                <path d={graphPath} fill="none" stroke="var(--color-animation)" strokeWidth="2" strokeLinecap="round" />

                {!isSpringMode ? (
                  <>
                    <circle
                      cx={p1x}
                      cy={p1y}
                      r="5"
                      fill="var(--primary)"
                      stroke="#fff"
                      strokeWidth="1.5"
                      className="cursor-grab"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        svgRef.current?.setPointerCapture(e.pointerId);
                        draggingRef.current = 'p1';
                      }}
                    />
                    <circle
                      cx={p2x}
                      cy={p2y}
                      r="5"
                      fill="var(--primary)"
                      stroke="#fff"
                      strokeWidth="1.5"
                      className="cursor-grab"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        svgRef.current?.setPointerCapture(e.pointerId);
                        draggingRef.current = 'p2';
                      }}
                    />
                  </>
                ) : null}
              </svg>

              {isSpringMode ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeEasing(simple)}
                      className={cn(
                        'h-5 cursor-pointer rounded-xs text-[10px]',
                        easing.kind !== 'spring-physics' ? 'bg-popover text-foreground shadow-xs' : 'text-muted-foreground',
                      )}
                    >
                      Simple
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeEasing(physics)}
                      className={cn(
                        'h-5 cursor-pointer rounded-xs text-[10px]',
                        easing.kind === 'spring-physics' ? 'bg-popover text-foreground shadow-xs' : 'text-muted-foreground',
                      )}
                    >
                      Physics
                    </button>
                  </div>

                  {easing.kind === 'spring-physics' ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <NumberField prefix="Stiff" value={physics.stiffness} min={10} max={1000} onChange={(stiffness) => onChangeEasing({ ...physics, stiffness })} />
                      <NumberField prefix="Damp" value={physics.damping} min={1} max={100} step={0.5} onChange={(damping) => onChangeEasing({ ...physics, damping })} />
                      <NumberField prefix="Mass" value={physics.mass} min={0.1} max={20} step={0.1} onChange={(mass) => onChangeEasing({ ...physics, mass })} />
                      <NumberField prefix="Vel" value={physics.velocity} min={-50} max={50} step={0.5} onChange={(velocity) => onChangeEasing({ ...physics, velocity })} />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      <NumberField prefix="Bounce" unit="%" value={simple.bounce} min={0} max={100} onChange={(bounce) => onChangeEasing({ ...simple, bounce })} />
                      <NumberField prefix="Bounces" value={simple.bounces} min={1} max={8} step={0.2} onChange={(bounces) => onChangeEasing({ ...simple, bounces })} />
                      <NumberField prefix="Travel" unit="%" value={simple.travel} min={0} max={200} onChange={(travel) => onChangeEasing({ ...simple, travel })} />
                      <NumberField prefix="Takeoff" unit="%" value={simple.takeoff} min={0} max={100} onChange={(takeoff) => onChangeEasing({ ...simple, takeoff })} />
                    </div>
                  )}

                  {easing.kind !== 'spring-physics' ? (
                    <div className="grid grid-cols-3 gap-1">
                      {(['start', 'end', 'both'] as const).map((where) => (
                        <Button
                          key={where}
                          size="xs"
                          variant={simple.where === where ? 'primary' : 'secondary'}
                          onClick={() => onChangeEasing({ ...simple, where })}
                          className="capitalize"
                        >
                          {where}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField prefix="X1" value={curBezier[0]} min={0} max={1} step={0.02} onChange={(v) => setBezier(v, curBezier[1], curBezier[2], curBezier[3])} />
                    <NumberField prefix="Y1" value={curBezier[1]} min={-1} max={2} step={0.02} onChange={(v) => setBezier(curBezier[0], v, curBezier[2], curBezier[3])} />
                    <NumberField prefix="X2" value={curBezier[2]} min={0} max={1} step={0.02} onChange={(v) => setBezier(curBezier[0], curBezier[1], v, curBezier[3])} />
                    <NumberField prefix="Y2" value={curBezier[3]} min={-1} max={2} step={0.02} onChange={(v) => setBezier(curBezier[0], curBezier[1], curBezier[2], v)} />
                  </div>
                  <NumberField
                    prefix="Cut"
                    value={curCut}
                    min={0.05}
                    max={1}
                    step={0.05}
                    onChange={(v) => setBezier(curBezier[0], curBezier[1], curBezier[2], curBezier[3], v)}
                  />
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="pt-2">{valuesSlot}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
