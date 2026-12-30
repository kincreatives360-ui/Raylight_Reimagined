import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { Switch } from '@/components/ui/Switch';
import { createId } from '@/model/factories';
import { usePlaybackStore } from '@/stores/playback-store';
import {
  CAMERA_COLOR_SPACES,
  LOOK_CATEGORIES,
  LOOK_PRESETS,
  useVideoGradeStore,
  type ColorGradeState,
} from '@/stores/video-grade-store';
import { ColorWheelsControl } from '@/workspaces/video/ColorWheelsControl';
import { LutAndFinishSection } from '@/workspaces/video/LutAndFinishSection';
import { ToneCurvesControl } from '@/workspaces/video/ToneCurvesControl';

export interface GradeInspectorProps {
  gradeKey: string;
  targetLabel: string;
  onMarkGraded?: (graded: boolean) => void;
}

/**
 * Right `complementary "Grade"` Inspector (`Layer | Shot`, `Looks`, `Denoise`, `Light`, `Color`,
 * `Color wheels`, `Curves`, `Mask`, `LUT`, `Finish`) (Stage S13 F-095).
 */
export function GradeInspector({ gradeKey, targetLabel, onMarkGraded }: GradeInspectorProps) {
  const targetScope = useVideoGradeStore((s) => s.targetScope);
  const setTargetScope = useVideoGradeStore((s) => s.setTargetScope);
  const grade = useVideoGradeStore((s) => s.gradesByKey[gradeKey]) ?? useVideoGradeStore.getState().getGrade(gradeKey);
  const patchGrade = useVideoGradeStore((s) => s.patchGrade);
  const resetGrade = useVideoGradeStore((s) => s.resetGrade);
  const copyGrade = useVideoGradeStore((s) => s.copyGrade);
  const pasteGrade = useVideoGradeStore((s) => s.pasteGrade);
  const toggleGradeKeyframe = useVideoGradeStore((s) => s.toggleGradeKeyframe);
  const keyframesMap = useVideoGradeStore((s) => s.keyframesByKey[gradeKey]);
  const hasClipboard = useVideoGradeStore((s) => s.clipboardGrade !== null);
  const currentTime = usePlaybackStore((s) => s.currentTime);

  const hasKf = (prop: string) =>
    (keyframesMap?.[prop] ?? []).some((t) => Math.abs(t - currentTime) < 0.04);

  const handleKf = (prop: string, label: string) => {
    const added = toggleGradeKeyframe(gradeKey, prop, currentTime);
    toast.success(added ? `Added ${label} keyframe at ${currentTime.toFixed(2)}s` : `Removed ${label} keyframe`);
  };

  const patch = (next: Partial<ColorGradeState>) => {
    patchGrade(gradeKey, next);
    onMarkGraded?.(true);
  };

  return (
    <aside
      aria-label="Grade"
      data-ui="footage.grade.inspector"
      className="flex w-[264px] shrink-0 flex-col border-l border-border bg-sidebar text-xs"
    >
      {/* Topbar: Layer | Shot tabs + Grade actions */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-2.5">
        <div className="flex items-center gap-0.5 rounded-md bg-secondary/70 p-0.5">
          {(['layer', 'shot'] as const).map((scope) => (
            <Button
              key={scope}
              size="xs"
              variant={targetScope === scope ? 'primary' : 'ghost'}
              onClick={() => setTargetScope(scope)}
              className="h-5 capitalize text-[11px]"
            >
              {scope}
            </Button>
          ))}
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-ui="footage.grade.actions" size="xs" variant="secondary">
              Actions
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem
              onSelect={() => {
                const idx = grade.adjustments.length + 1;
                const adj = {
                  id: createId('adj'),
                  name: `Adjustment ${idx}`,
                  enabled: true,
                  amount: 100,
                };
                patch({
                  adjustments: [...grade.adjustments, adj],
                  activeAdjustmentId: adj.id,
                });
              }}
            >
              Add adjustment
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                copyGrade(gradeKey);
                toast.success('Copied grade');
              }}
            >
              Copy grade
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!hasClipboard}
              onSelect={() => {
                pasteGrade(gradeKey);
                onMarkGraded?.(true);
                toast.success('Pasted grade');
              }}
            >
              Paste grade
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                resetGrade(gradeKey);
                onMarkGraded?.(false);
                toast.success('Reset grade');
              }}
            >
              Reset grade
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                useVideoGradeStore.getState().setBypassGrade(true);
                toast.info('Grade turned off (bypassed)');
              }}
            >
              Turn grade off
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ScrollArea className="flex-1 p-3">
        <div className="space-y-3.5">
          <div className="font-semibold text-foreground">Grade · {targetLabel}</div>

          {/* What shot this? (Layer tab only) */}
          {targetScope === 'layer' ? (
            <div className="space-y-1.5 border-b border-border pb-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-foreground">Camera</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button size="xs" variant="secondary" className="h-6 max-w-[160px] truncate text-[11px]">
                      {grade.cameraColorSpace}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-64 space-y-2.5 p-3 text-xs">
                    <div className="font-semibold text-foreground">What shot this?</div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-muted-foreground">The clip&apos;s color space</label>
                      <select
                        aria-label="The clip's color space"
                        value={grade.cameraColorSpace}
                        onChange={(e) => patch({ cameraColorSpace: e.target.value })}
                        className="h-7 w-full rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none"
                      >
                        {CAMERA_COLOR_SPACES.map((cs) => (
                          <option key={cs} value={cs}>
                            {cs}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-muted-foreground">Data levels</label>
                      <div className="grid grid-cols-3 gap-1">
                        {(['Auto', 'Video', 'Full'] as const).map((lvl) => (
                          <Button
                            key={lvl}
                            size="xs"
                            variant={grade.dataLevels === lvl ? 'primary' : 'secondary'}
                            onClick={() => patch({ dataLevels: lvl })}
                            className="h-6 text-[11px]"
                          >
                            {lvl}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          ) : null}

          {/* Looks (25 categorized presets) */}
          <div className="space-y-1 border-b border-border pb-3">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-foreground">Looks</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    data-ui="footage.grade.looks"
                    size="xs"
                    variant="secondary"
                    className="h-6 max-w-[160px] justify-between gap-1 px-2 text-[11px]"
                  >
                    <span className="truncate">{grade.look}</span>
                    <Icon name="chevron-down" size={11} className="shrink-0 opacity-70" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-60 p-2 text-xs">
                  <div className="mb-1.5 font-semibold text-foreground">Looks</div>
                  <ScrollArea className="max-h-72">
                    <div className="space-y-2 pr-2">
                      <button
                        type="button"
                        onClick={() => patch({ look: 'None' })}
                        className={`flex h-6 w-full cursor-pointer items-center rounded-sm px-2 text-left text-[11px] ${
                          grade.look === 'None' ? 'bg-primary/20 text-foreground' : 'hover:bg-secondary'
                        }`}
                      >
                        None
                      </button>
                      {LOOK_CATEGORIES.map((group) => (
                        <div key={group.category} className="space-y-0.5">
                          <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {group.category}
                          </div>
                          {group.looks.map((look) => (
                            <button
                              key={look}
                              type="button"
                              onClick={() => patch({ look, ...(LOOK_PRESETS[look] ?? {}) })}
                              className={`flex h-6 w-full cursor-pointer items-center rounded-sm px-2 text-left text-[11px] ${
                                grade.look === look ? 'bg-primary/20 text-foreground' : 'hover:bg-secondary'
                              }`}
                            >
                              {look}
                            </button>
                          ))}
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* Denoise */}
          <div className="space-y-1.5 border-b border-border pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-foreground">Denoise</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button size="xs" variant="secondary" className="h-6 px-2 text-[11px]">
                    {grade.denoiseLuma > 0 || grade.denoiseColor > 0
                      ? `L ${grade.denoiseLuma} · C ${grade.denoiseColor}`
                      : 'Off'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-56 space-y-2 p-3 text-xs">
                  <div className="font-semibold text-foreground">Denoise</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField
                      prefix="Luma"
                      value={grade.denoiseLuma}
                      min={0}
                      max={100}
                      onChange={(denoiseLuma) => patch({ denoiseLuma, denoise: denoiseLuma })}
                    />
                    <NumberField
                      prefix="Color"
                      value={grade.denoiseColor}
                      min={0}
                      max={100}
                      onChange={(denoiseColor) => patch({ denoiseColor })}
                    />
                  </div>
                  <NumberField
                    prefix="Detail"
                    value={grade.denoiseKeepDetail}
                    min={0}
                    max={100}
                    onChange={(denoiseKeepDetail) => patch({ denoiseKeepDetail })}
                  />
                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[11px] text-muted-foreground">Across frames</span>
                    <Switch
                      checked={grade.denoiseAcrossFrames}
                      onCheckedChange={(denoiseAcrossFrames) => patch({ denoiseAcrossFrames })}
                    />
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* Adjustments stack */}
          {grade.adjustments.length > 0 ? (
            <div className="space-y-1.5 border-b border-border pb-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-foreground">Adjustments</span>
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label="Add an adjustment"
                  onClick={() => {
                    const idx = grade.adjustments.length + 1;
                    const adj = {
                      id: createId('adj'),
                      name: `Adjustment ${idx}`,
                      enabled: true,
                      amount: 100,
                    };
                    patch({ adjustments: [...grade.adjustments, adj], activeAdjustmentId: adj.id });
                  }}
                  className="h-5 px-1.5 text-[10px]"
                >
                  + Add
                </Button>
              </div>
              <div className="space-y-1">
                {grade.adjustments.map((adj, i) => (
                  <div
                    key={adj.id}
                    onClick={() => patch({ activeAdjustmentId: adj.id })}
                    className={`flex h-6 cursor-pointer items-center justify-between rounded-sm border px-2 text-[11px] ${
                      grade.activeAdjustmentId === adj.id
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-background/60'
                    }`}
                  >
                    <span className={adj.enabled ? '' : 'opacity-45'}>
                      {i + 1} · {adj.name}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Bypass ${adj.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          patch({
                            adjustments: grade.adjustments.map((a) =>
                              a.id === adj.id ? { ...a, enabled: !a.enabled } : a,
                            ),
                          });
                        }}
                        className="cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        <Icon name={adj.enabled ? 'eye' : 'eye-off'} size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Light */}
          <div className="space-y-1.5 border-b border-border pb-3">
            <span className="text-[11px] font-semibold text-foreground">Light</span>
            <NumberField
              prefix="Mid"
              unit="%"
              value={grade.contrastMidpoint}
              min={0}
              max={100}
              showKeyframe
              keyframed={hasKf('contrastMidpoint')}
              onToggleKeyframe={() => handleKf('contrastMidpoint', 'Contrast midpoint')}
              onChange={(contrastMidpoint) => patch({ contrastMidpoint })}
            />
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="Exp"
                value={grade.exposure}
                min={-3}
                max={3}
                step={0.05}
                showKeyframe
                keyframed={hasKf('exposure')}
                onToggleKeyframe={() => handleKf('exposure', 'Exposure')}
                onChange={(exposure) => patch({ exposure })}
              />
              <NumberField
                prefix="Con"
                unit="%"
                value={grade.contrast}
                min={0}
                max={200}
                showKeyframe
                keyframed={hasKf('contrast')}
                onToggleKeyframe={() => handleKf('contrast', 'Contrast')}
                onChange={(contrast) => patch({ contrast })}
              />
            </div>
          </div>

          {/* Color */}
          <div className="space-y-1.5 border-b border-border pb-3">
            <span className="text-[11px] font-semibold text-foreground">Color</span>
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="Temp"
                value={grade.temp}
                min={-100}
                max={100}
                showKeyframe
                keyframed={hasKf('temp')}
                onToggleKeyframe={() => handleKf('temp', 'Temp')}
                onChange={(temp) => patch({ temp })}
              />
              <NumberField
                prefix="Tint"
                value={grade.tint}
                min={-100}
                max={100}
                showKeyframe
                keyframed={hasKf('tint')}
                onToggleKeyframe={() => handleKf('tint', 'Tint')}
                onChange={(tint) => patch({ tint })}
              />
              <NumberField
                prefix="Sat"
                unit="%"
                value={grade.saturation}
                min={0}
                max={200}
                showKeyframe
                keyframed={hasKf('saturation')}
                onToggleKeyframe={() => handleKf('saturation', 'Saturation')}
                onChange={(saturation) => patch({ saturation })}
              />
              <NumberField
                prefix="Vib"
                value={grade.vibrance}
                min={-100}
                max={100}
                showKeyframe
                keyframed={hasKf('vibrance')}
                onToggleKeyframe={() => handleKf('vibrance', 'Vibrance')}
                onChange={(vibrance) => patch({ vibrance })}
              />
            </div>
          </div>

          {/* Color Wheels */}
          <div className="space-y-2 border-b border-border pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-foreground">Color wheels</span>
              <Switch
                checked={grade.wheelsEnabled}
                onCheckedChange={(wheelsEnabled) => patch({ wheelsEnabled })}
              />
            </div>
            {grade.wheelsEnabled ? (
              <ColorWheelsControl
                lift={grade.lift}
                gamma={grade.gamma}
                gain={grade.gain}
                offset={grade.offset}
                onChange={(which, next) => patch({ [which]: next })}
              />
            ) : null}
          </div>

          {/* Curves */}
          <div className="space-y-2 border-b border-border pb-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-foreground">Curves</span>
              <Switch
                checked={grade.curvesEnabled}
                onCheckedChange={(curvesEnabled) => patch({ curvesEnabled })}
              />
            </div>
            {grade.curvesEnabled ? (
              <ToneCurvesControl
                curves={grade.curves}
                hueCurveMode={grade.hueCurveMode}
                hueCurvePoints={grade.hueCurvePoints}
                onChange={(ch, next) => patch({ curves: { ...grade.curves, [ch]: next } })}
                onChangeHueCurve={(hueCurveMode, hueCurvePoints) =>
                  patch({ hueCurveMode, hueCurvePoints })
                }
              />
            ) : null}
          </div>

          {/* Mask, LUT & Finish */}
          <LutAndFinishSection grade={grade} onPatch={patch} />
        </div>
      </ScrollArea>
    </aside>
  );
}
