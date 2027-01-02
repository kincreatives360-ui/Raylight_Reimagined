import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { applyFrameResizeConstraints } from '@/engine/layout/auto-layout';
import { isArrangeActive } from '@/lib/layer-tree-ops';
import { createDefaultLayoutSizing } from '@/model/factories';
import type {
  AnimatableProperty,
  LayerNode,
  LayoutSizingMode,
  Transform3D,
} from '@/model/project-document';

export interface LayoutSectionProps {
  layer: LayerNode;
  parentLayer?: LayerNode | null;
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onPatchTransform: (patch: Partial<Transform3D>, label?: string) => void;
  onUpdateLayer?: (label: string, fn: (l: LayerNode) => void) => void;
  onAnimateProperty?: (prop: AnimatableProperty) => void;
}

function sizingShortLabel(mode: LayoutSizingMode): string {
  if (mode === 'hug') return 'Hug';
  if (mode === 'fill') return 'Fill';
  if (mode === 'relative') return 'Rel';
  return '';
}

export function LayoutSection({
  layer,
  parentLayer = null,
  showKeyframes,
  onBeginTx,
  onEndTx,
  onPatchTransform,
  onUpdateLayer,
  onAnimateProperty,
}: LayoutSectionProps) {
  const t = layer.transform;
  const isScaledAnim = layer.animations.some((a) => a.property === 'scale');
  const isSizeAnim = layer.animations.some((a) => a.property === 'size');
  const isLineOrArrow = layer.type === 'line' || layer.type === 'arrow';
  const hasDepth =
    layer.type === 'rectangle' ||
    layer.type === 'ellipse' ||
    layer.type === 'polygon' ||
    layer.type === 'text';

  if (layer.type === 'group') {
    return (
      <div className="space-y-2 border-b border-border pb-3">
        <span className="text-[11px] font-semibold text-foreground">Scale</span>
        <NumberField
          prefix="Scale"
          unit="%"
          value={t.scale}
          min={1}
          max={1000}
          showKeyframe={showKeyframes}
          keyframed={isScaledAnim}
          onToggleKeyframe={() => onAnimateProperty?.('scale')}
          onScrubStart={() => onBeginTx('Scale group')}
          onScrubEnd={onEndTx}
          onChange={(scale) => onPatchTransform({ scale }, 'Scale group')}
        />
      </div>
    );
  }

  const isFrame = layer.type === 'frame';
  const isSelfAutoLayout = isFrame && Boolean(layer.autoLayout?.enabled);
  const arrangeActive = isArrangeActive(layer);
  const isParentFrame = parentLayer?.type === 'frame';
  const isParentAutoLayout = Boolean(isParentFrame && parentLayer?.autoLayout?.enabled);
  const showResizingMenus = isFrame || isParentFrame;

  const sizing = layer.layoutSizing ?? createDefaultLayoutSizing();

  const setSizingMode = (axis: 'widthMode' | 'heightMode', mode: LayoutSizingMode) => {
    onUpdateLayer?.(`Set ${axis === 'widthMode' ? 'width' : 'height'} resizing`, (l) => {
      if (!l.layoutSizing) l.layoutSizing = createDefaultLayoutSizing();
      l.layoutSizing[axis] = mode;
    });
  };

  const setBound = (
    key: 'minWidth' | 'maxWidth' | 'minHeight' | 'maxHeight',
    val: number | null,
  ) => {
    onUpdateLayer?.(`Set ${key}`, (l) => {
      if (!l.layoutSizing) l.layoutSizing = createDefaultLayoutSizing();
      l.layoutSizing[key] = val;
    });
  };

  const renderResizingMenu = (axis: 'width' | 'height') => {
    const modeKey = axis === 'width' ? 'widthMode' : 'heightMode';
    const minKey = axis === 'width' ? 'minWidth' : 'minHeight';
    const maxKey = axis === 'width' ? 'maxWidth' : 'maxHeight';
    const currentMode = sizing[modeKey];
    const currentPx = Math.round(axis === 'width' ? t.width : t.height);
    const shortTag = sizingShortLabel(currentMode);

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="xs"
            variant="ghost"
            aria-label={`${axis === 'width' ? 'Width' : 'Height'} resizing`}
            className="h-6 shrink-0 gap-0.5 px-1 text-[10px] text-muted-foreground hover:text-foreground"
          >
            {shortTag ? <span>{shortTag}</span> : null}
            <Icon name="chevron-down" size={9} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onSelect={() => setSizingMode(modeKey, 'fixed')}>
            <span>Fixed {axis} ({currentPx})</span>
            {currentMode === 'fixed' ? <Icon name="check" size={11} /> : null}
          </DropdownMenuItem>
          {isSelfAutoLayout ? (
            <DropdownMenuItem onSelect={() => setSizingMode(modeKey, 'hug')}>
              <span>Hug contents</span>
              {currentMode === 'hug' ? <Icon name="check" size={11} /> : null}
            </DropdownMenuItem>
          ) : null}
          {isParentAutoLayout ? (
            <DropdownMenuItem onSelect={() => setSizingMode(modeKey, 'fill')}>
              <span>Fill container</span>
              {currentMode === 'fill' ? <Icon name="check" size={11} /> : null}
            </DropdownMenuItem>
          ) : null}
          {isParentFrame && !isArrangeActive(parentLayer!) ? (
            <DropdownMenuItem onSelect={() => setSizingMode(modeKey, 'relative')}>
              <span>Relative</span>
              {currentMode === 'relative' ? <Icon name="check" size={11} /> : null}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => setBound(minKey, typeof sizing[minKey] === 'number' ? null : Math.max(16, Math.round(currentPx * 0.5)))}
          >
            <span>{typeof sizing[minKey] === 'number' ? `Remove min ${axis}` : `Add min ${axis}…`}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => setBound(maxKey, typeof sizing[maxKey] === 'number' ? null : Math.round(currentPx * 1.5))}
          >
            <span>{typeof sizing[maxKey] === 'number' ? `Remove max ${axis}` : `Add max ${axis}…`}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Layout</span>
        {!isLineOrArrow ? (
          <Button
            size="icon-sm"
            variant={t.aspectLocked ? 'primary' : 'ghost'}
            aria-label="Lock aspect ratio"
            aria-pressed={t.aspectLocked}
            disabled={arrangeActive}
            onClick={() => onPatchTransform({ aspectLocked: !t.aspectLocked }, 'Toggle aspect lock')}
          >
            <Icon name="link" size={12} />
          </Button>
        ) : null}
      </div>

      <div className="space-y-1">
        <span className="text-[10px] text-muted-foreground">Size</span>
        <div className="grid grid-cols-2 gap-1.5">
          <div className="flex items-center gap-0.5">
            <div className="min-w-0 flex-1">
              <NumberField
                prefix="W"
                value={t.width}
                min={4}
                max={8000}
                disabled={arrangeActive}
                showKeyframe={showKeyframes && !arrangeActive}
                keyframed={isSizeAnim}
                onToggleKeyframe={() => onAnimateProperty?.('size')}
                onScrubStart={() => onBeginTx('Resize W')}
                onScrubEnd={onEndTx}
                onChange={(width) => {
                  const nextH =
                    t.aspectLocked && t.width > 0
                      ? Math.max(4, Math.round(width * (t.height / t.width)))
                      : t.height;
                  if (isFrame && onUpdateLayer) {
                    onUpdateLayer('Resize W', (l) => {
                      const prevW = l.transform.width;
                      const prevH = l.transform.height;
                      l.transform.width = width;
                      l.transform.height = nextH;
                      if (l.autoLayout?.enabled) {
                        if (!l.layoutSizing) l.layoutSizing = createDefaultLayoutSizing();
                        if (l.layoutSizing.widthMode === 'hug') l.layoutSizing.widthMode = 'fixed';
                      } else {
                        applyFrameResizeConstraints(l, prevW, prevH, width, nextH);
                      }
                    });
                  } else if (t.aspectLocked && t.width > 0) {
                    onPatchTransform({ width, height: nextH }, 'Resize W');
                  } else {
                    onPatchTransform({ width }, 'Resize W');
                  }
                }}
              />
            </div>
            {showResizingMenus ? renderResizingMenu('width') : null}
          </div>

          <div className="flex items-center gap-0.5">
            <div className="min-w-0 flex-1">
              <NumberField
                prefix="H"
                value={t.height}
                min={4}
                max={8000}
                disabled={arrangeActive}
                onScrubStart={() => onBeginTx('Resize H')}
                onScrubEnd={onEndTx}
                onChange={(height) => {
                  const nextW =
                    t.aspectLocked && t.height > 0
                      ? Math.max(4, Math.round(height * (t.width / t.height)))
                      : t.width;
                  if (isFrame && onUpdateLayer) {
                    onUpdateLayer('Resize H', (l) => {
                      const prevW = l.transform.width;
                      const prevH = l.transform.height;
                      l.transform.width = nextW;
                      l.transform.height = height;
                      if (l.autoLayout?.enabled) {
                        if (!l.layoutSizing) l.layoutSizing = createDefaultLayoutSizing();
                        if (l.layoutSizing.heightMode === 'hug') l.layoutSizing.heightMode = 'fixed';
                      } else {
                        applyFrameResizeConstraints(l, prevW, prevH, nextW, height);
                      }
                    });
                  } else if (t.aspectLocked && t.height > 0) {
                    onPatchTransform({ height, width: nextW }, 'Resize H');
                  } else {
                    onPatchTransform({ height }, 'Resize H');
                  }
                }}
              />
            </div>
            {showResizingMenus ? renderResizingMenu('height') : null}
          </div>
        </div>
      </div>

      {/* Optional Min / Max width & height bounds when added */}
      {(typeof sizing.minWidth === 'number' ||
        typeof sizing.maxWidth === 'number' ||
        typeof sizing.minHeight === 'number' ||
        typeof sizing.maxHeight === 'number') ? (
        <div className="grid grid-cols-2 gap-1.5">
          {typeof sizing.minWidth === 'number' ? (
            <NumberField
              prefix="Min W"
              value={sizing.minWidth}
              min={1}
              max={8000}
              onChange={(v) => setBound('minWidth', Math.max(1, v))}
            />
          ) : null}
          {typeof sizing.maxWidth === 'number' ? (
            <NumberField
              prefix="Max W"
              value={sizing.maxWidth}
              min={1}
              max={8000}
              onChange={(v) => setBound('maxWidth', Math.max(1, v))}
            />
          ) : null}
          {typeof sizing.minHeight === 'number' ? (
            <NumberField
              prefix="Min H"
              value={sizing.minHeight}
              min={1}
              max={8000}
              onChange={(v) => setBound('minHeight', Math.max(1, v))}
            />
          ) : null}
          {typeof sizing.maxHeight === 'number' ? (
            <NumberField
              prefix="Max H"
              value={sizing.maxHeight}
              min={1}
              max={8000}
              onChange={(v) => setBound('maxHeight', Math.max(1, v))}
            />
          ) : null}
        </div>
      ) : null}

      {hasDepth ? (
        <NumberField
          prefix="D"
          value={t.depth}
          min={0}
          max={500}
          onScrubStart={() => onBeginTx('Extrude depth')}
          onScrubEnd={onEndTx}
          onChange={(depth) => onPatchTransform({ depth }, 'Extrude depth')}
        />
      ) : null}

      {/* Frame-specific Clip content & Members follow animation checkboxes (matches raylight.app) */}
      {isFrame && onUpdateLayer ? (
        <div className="space-y-1.5 pt-1">
          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-foreground/90 select-none">
            <input
              type="checkbox"
              data-ui="inspector.frame.clip-content"
              checked={Boolean(layer.clipContent)}
              onChange={(e) =>
                onUpdateLayer('Toggle clip content', (l) => {
                  l.clipContent = e.target.checked;
                })
              }
              className="size-3.5 rounded-xs accent-primary"
            />
            <span>Clip content</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-foreground/90 select-none">
            <input
              type="checkbox"
              data-ui="inspector.frame.members-follow"
              checked={layer.membersFollowAnimation !== false}
              onChange={(e) =>
                onUpdateLayer('Toggle members follow animation', (l) => {
                  l.membersFollowAnimation = e.target.checked;
                  if (l.cloner) l.cloner.membersFollowAnimation = e.target.checked;
                })
              }
              className="size-3.5 rounded-xs accent-primary"
            />
            <span>Members follow animation</span>
          </label>
        </div>
      ) : null}
    </div>
  );
}
