import { toast } from 'sonner';
import { ToolSplitMenu } from '@/components/canvas/ToolSplitMenu';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import { cn } from '@/lib/cn';
import type { LayerType } from '@/model/project-document';
import { useEditorUIStore, type ActiveTool } from '@/stores/editor-ui-store';
import { useWebGLStore } from '@/stores/webgl-store';

export interface FloatingToolbarProps {
  inComp: boolean;
  onAddLight?: (type: 'Room' | 'Spot' | 'Point' | 'Area' | 'Sun') => void;
  onAddEffectsLayer?: () => void;
  onAddLayer?: (type: LayerType) => void;
  onOpenCommandMenu?: () => void;
  onOpenShortcuts?: () => void;
}

export function FloatingToolbar({
  inComp,
  onAddLight,
  onAddEffectsLayer,
  onAddLayer,
  onOpenCommandMenu,
  onOpenShortcuts,
}: FloatingToolbarProps) {
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const setActiveTool = useEditorUIStore((s) => s.setActiveTool);
  const setSidebarTab = useEditorUIStore((s) => s.setSidebarTab);
  const canvasMode = useEditorUIStore((s) => s.canvasMode);
  const setCanvasMode = useEditorUIStore((s) => s.setCanvasMode);
  const toolbarPosition = useWebGLStore((s) => s.toolbarPosition);

  const isVertical = toolbarPosition === 'left';
  const pointerGroupTools: ActiveTool[] = ['select', 'scale', 'hand', 'orbit', 'tilt', 'move', 'cut', 'split'];
  const shapeGroupTools: ActiveTool[] = ['rectangle', 'ellipse', 'polygon', 'line', 'arrow'];
  const boxGroupTools: ActiveTool[] = ['comp', 'screen', 'frame'];

  const activePointerMeta =
    activeTool === 'scale'
      ? { icon: 'scale' as const, label: 'Scale tool', shortcut: 'K' }
      : activeTool === 'hand'
        ? { icon: 'hand' as const, label: 'Hand tool', shortcut: 'H' }
        : activeTool === 'orbit'
          ? { icon: 'orbit' as const, label: 'Orbit tool', shortcut: '⇧F' }
          : activeTool === 'tilt'
            ? { icon: 'tilt' as const, label: 'Tilt tool', shortcut: 'Y' }
            : activeTool === 'move'
              ? { icon: 'move-world' as const, label: 'Move tool', shortcut: 'G' }
              : activeTool === 'cut'
                ? { icon: 'scissors' as const, label: 'Scissors tool', shortcut: '⇧C' }
                : activeTool === 'split'
                  ? { icon: 'split-layers' as const, label: 'Split layers tool', shortcut: 'X' }
                  : { icon: 'pointer' as const, label: 'Select tool', shortcut: 'V' };

  const activeShapeIcon =
    activeTool === 'ellipse'
      ? 'ellipse'
      : activeTool === 'polygon'
        ? 'polygon'
        : activeTool === 'line'
          ? 'line'
          : activeTool === 'arrow'
            ? 'arrow'
            : 'rectangle';

  return (
    <>
      <div
        data-ui="toolbar.root"
        className={cn(
          'absolute z-30 flex items-center gap-0.5 rounded-xl border border-border bg-sidebar/95 p-1 shadow-xl backdrop-blur-md',
          isVertical
            ? 'left-3 top-1/2 -translate-y-1/2 flex-col'
            : 'bottom-3 left-1/2 -translate-x-1/2 flex-row',
        )}
      >
        {/* 1. Pointer Tools (8 items) */}
        <ToolSplitMenu
          primaryIcon={activePointerMeta.icon}
          primaryLabel={activePointerMeta.label}
          primaryShortcut={activePointerMeta.shortcut}
          primaryDataUi="toolbar.tool.pointer"
          menuLabel="Pointer tools"
          menuDataUi="toolbar.tool.pointer.menu"
          active={pointerGroupTools.includes(activeTool)}
          onPrimaryClick={() => setActiveTool('select')}
          items={[
            { id: 'select', label: 'Select', shortcut: 'V', icon: 'pointer', dataUi: 'toolbar.pointer.select', active: activeTool === 'select', onSelect: () => setActiveTool('select') },
            { id: 'scale', label: 'Scale', shortcut: 'K', icon: 'scale', dataUi: 'toolbar.pointer.scale', active: activeTool === 'scale', onSelect: () => setActiveTool('scale') },
            { id: 'hand', label: 'Hand', shortcut: 'H', icon: 'hand', dataUi: 'toolbar.pointer.hand', active: activeTool === 'hand', onSelect: () => setActiveTool('hand') },
            { id: 'orbit', label: 'Orbit', shortcut: '⇧F', icon: 'orbit', dataUi: 'toolbar.pointer.orbit', active: activeTool === 'orbit', onSelect: () => setActiveTool('orbit') },
            { id: 'tilt', label: 'Tilt', shortcut: 'Y', icon: 'tilt', dataUi: 'toolbar.pointer.tilt', active: activeTool === 'tilt', onSelect: () => setActiveTool('tilt') },
            { id: 'move', label: 'Move', shortcut: 'G', icon: 'move-world', dataUi: 'toolbar.pointer.world', active: activeTool === 'move', onSelect: () => setActiveTool('move') },
            { id: 'cut', label: 'Scissors', shortcut: '⇧C', icon: 'scissors', dataUi: 'toolbar.pointer.cut', active: activeTool === 'cut', onSelect: () => setActiveTool('cut') },
            { id: 'split', label: 'Split layers', shortcut: 'X', icon: 'split-layers', dataUi: 'toolbar.pointer.split', active: activeTool === 'split', onSelect: () => setActiveTool('split') },
          ]}
        />

        {/* 2. Canvas Overview: Comp / Screen / Frame Tool (3 items) */}
        {!inComp ? (
          <ToolSplitMenu
            primaryIcon="shot"
            primaryLabel="Comp tool"
            primaryShortcut="F"
            primaryDataUi="toolbar.tool.box"
            menuLabel="Comp, screen and frame tools"
            menuDataUi="toolbar.tool.box.menu"
            active={boxGroupTools.includes(activeTool)}
            onPrimaryClick={() => setActiveTool('comp')}
            items={[
              { id: 'comp', label: 'Comp', shortcut: 'F', icon: 'shot', dataUi: 'toolbar.box.comp', onSelect: () => setActiveTool('comp') },
              { id: 'screen', label: 'Screen', shortcut: '⌥F', icon: 'frame', dataUi: 'toolbar.box.screen', onSelect: () => setActiveTool('screen') },
              { id: 'frame', label: 'Frame', shortcut: '⇧F', icon: 'rectangle', dataUi: 'toolbar.box.frame', onSelect: () => setActiveTool('frame') },
            ]}
          />
        ) : null}

        {/* 3. Animate Tool (only inside Comp + Animate mode) */}
        {inComp && canvasMode === 'animate' ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                data-ui="toolbar.tool.animate"
                data-ui-mode="motion-design"
                variant={activeTool === 'animate' ? 'primary' : 'ghost'}
                size="icon"
                aria-label="Animate tool"
                aria-pressed={activeTool === 'animate'}
                onClick={() => setActiveTool('animate')}
                className="h-8 w-[38px]"
              >
                <Icon name="animate" size={15} />
              </Button>
            </TooltipTrigger>
            <TooltipContent shortcut="⇧A">Animate</TooltipContent>
          </Tooltip>
        ) : null}

        {/* 4. Shape & Media Tools (8 items) */}
        <ToolSplitMenu
          primaryIcon={activeShapeIcon}
          primaryLabel="Rectangle tool"
          primaryShortcut="R"
          primaryDataUi="toolbar.tool.shape"
          menuLabel="Shape tools"
          menuDataUi="toolbar.tool.shape.menu"
          active={shapeGroupTools.includes(activeTool)}
          onPrimaryClick={() => setActiveTool('rectangle')}
          items={[
            { id: 'rect', label: 'Rectangle', shortcut: 'R', icon: 'rectangle', dataUi: 'toolbar.shape.rectangle', active: activeTool === 'rectangle', onSelect: () => setActiveTool('rectangle') },
            { id: 'ellipse', label: 'Ellipse', shortcut: 'O', icon: 'ellipse', dataUi: 'toolbar.shape.ellipse', active: activeTool === 'ellipse', onSelect: () => setActiveTool('ellipse') },
            { id: 'polygon', label: 'Polygon', icon: 'polygon', dataUi: 'toolbar.shape.polygon', active: activeTool === 'polygon', onSelect: () => setActiveTool('polygon') },
            { id: 'line', label: 'Line', shortcut: 'L', icon: 'line', dataUi: 'toolbar.shape.line', active: activeTool === 'line', onSelect: () => setActiveTool('line') },
            { id: 'arrow', label: 'Arrow', shortcut: '⇧L', icon: 'arrow', dataUi: 'toolbar.shape.arrow', active: activeTool === 'arrow', onSelect: () => setActiveTool('arrow') },
            { id: 'media', label: 'Image or video', icon: 'image', dataUi: 'toolbar.add.media', onSelect: () => setSidebarTab('assets') },
            { id: 'model', label: '3D model', icon: 'layers', dataUi: 'toolbar.add.model', onSelect: () => onAddLayer?.('model') },
            { id: 'audio', label: 'Audio', shortcut: '⇧I', icon: 'play', dataUi: 'toolbar.add.audio', onSelect: () => setSidebarTab('assets') },
          ]}
        />

        {/* 5. Text, Pen, Comment */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              data-ui="toolbar.tool.text"
              variant={activeTool === 'text' ? 'primary' : 'ghost'}
              size="icon"
              aria-label="Text tool"
              aria-pressed={activeTool === 'text'}
              onClick={() => setActiveTool('text')}
              className="h-8 w-[38px]"
            >
              <Icon name="text" size={15} />
            </Button>
          </TooltipTrigger>
          <TooltipContent shortcut="T">Text</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              data-ui="toolbar.tool.pen"
              variant={activeTool === 'pen' ? 'primary' : 'ghost'}
              size="icon"
              aria-label="Pen tool"
              aria-pressed={activeTool === 'pen'}
              onClick={() => setActiveTool('pen')}
              className="h-8 w-[38px]"
            >
              <Icon name="pen" size={15} />
            </Button>
          </TooltipTrigger>
          <TooltipContent shortcut="P">Pen</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              data-ui="toolbar.tool.comment"
              variant={activeTool === 'comment' ? 'primary' : 'ghost'}
              size="icon"
              aria-label="Comment tool"
              aria-pressed={activeTool === 'comment'}
              onClick={() => setActiveTool('comment')}
              className="h-8 w-[38px]"
            >
              <Icon name="comment" size={15} />
            </Button>
          </TooltipTrigger>
          <TooltipContent shortcut="C">Comment</TooltipContent>
        </Tooltip>

        {/* 6. Frame & Effects/Lights (only inside Comp) */}
        {inComp ? (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  data-ui="toolbar.tool.frame"
                  variant={activeTool === 'frame' ? 'primary' : 'ghost'}
                  size="icon"
                  aria-label="Frame tool"
                  aria-pressed={activeTool === 'frame'}
                  onClick={() => setActiveTool('frame')}
                  className="h-8 w-[38px]"
                >
                  <Icon name="frame" size={15} />
                </Button>
              </TooltipTrigger>
              <TooltipContent shortcut="⇧F">Frame</TooltipContent>
            </Tooltip>

            <ToolSplitMenu
              primaryIcon="effects"
              primaryLabel="Effects layer (adjustment layer) tool"
              primaryShortcut="E"
              primaryDataUi="toolbar.add.effects-layer"
              menuLabel="Effects layer and light tools"
              menuDataUi="toolbar.add.effects-layer.menu"
              active={activeTool === 'effects-layer'}
              onPrimaryClick={() => onAddEffectsLayer?.()}
              items={[
                { id: 'fx', label: 'Effects layer', shortcut: 'E', icon: 'effects', dataUi: 'toolbar.add.effects-layer', onSelect: () => onAddEffectsLayer?.() },
                { id: 'room', label: 'Room', icon: 'room-lamp', dataUi: 'toolbar.light.room', onSelect: () => onAddLight?.('Room') },
                { id: 'spot', label: 'Spot', icon: 'light-spot', dataUi: 'toolbar.light.spot', onSelect: () => onAddLight?.('Spot') },
                { id: 'point', label: 'Point', icon: 'light-point', dataUi: 'toolbar.light.point', onSelect: () => onAddLight?.('Point') },
                { id: 'area', label: 'Area', icon: 'light-area', dataUi: 'toolbar.light.area', onSelect: () => onAddLight?.('Area') },
                { id: 'sun', label: 'Sun', icon: 'sun', dataUi: 'toolbar.light.directional', onSelect: () => onAddLight?.('Sun') },
              ]}
            />
          </>
        ) : null}

        {/* 7. Command Menu */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              data-ui="toolbar.command-menu"
              variant="ghost"
              size="icon"
              aria-label="Open command menu"
              onClick={() => onOpenCommandMenu?.()}
              className="h-8 w-[38px]"
            >
              <Icon name="command" size={15} />
            </Button>
          </TooltipTrigger>
          <TooltipContent shortcut="⌘K">Command menu</TooltipContent>
        </Tooltip>

        {/* 8. Design / Animate Mode Segmented Toggle (inside Comp only) */}
        {inComp ? (
          <>
            <div className={cn('bg-border', isVertical ? 'my-0.5 h-px w-6' : 'mx-1 h-5 w-px')} />
            <div
              role="group"
              aria-label="Canvas mode"
              className={cn('flex items-center gap-0.5 rounded-md bg-secondary/70 p-0.5', isVertical && 'flex-col')}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    data-ui="toolbar.mode.design"
                    variant="ghost"
                    size="icon"
                    aria-label="Design mode"
                    aria-pressed={canvasMode === 'design'}
                    onClick={() => setCanvasMode('design')}
                    className="size-8"
                  >
                    <Icon name="design" size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Design mode</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    data-ui="toolbar.mode.animate"
                    variant="ghost"
                    size="icon"
                    aria-label="Animate mode"
                    aria-pressed={canvasMode === 'animate'}
                    onClick={() => setCanvasMode('animate')}
                    className="size-8"
                  >
                    <Icon name="play" size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Animate mode</TooltipContent>
              </Tooltip>
            </div>
          </>
        ) : null}
      </div>

      {/* Floating Help Trigger (?) */}
      <div className="absolute bottom-3 right-3 z-30">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              data-ui="help.open"
              variant="secondary"
              size="icon-sm"
              aria-label="Help"
              className="size-6 rounded-full border border-border text-xs font-semibold"
            >
              ?
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" sideOffset={8}>
            <DropdownMenuItem data-ui="help.academy" onSelect={() => toast.info('Raylight Academy (/academy)')}>
              Raylight academy
            </DropdownMenuItem>
            <DropdownMenuItem
              data-ui="help.keyboard-shortcuts"
              onSelect={() => onOpenShortcuts?.()}
            >
              Keyboard shortcuts
            </DropdownMenuItem>
            <DropdownMenuItem data-ui="help.send-feedback" onSelect={() => toast.info('Send feedback')}>
              Send feedback
            </DropdownMenuItem>
            <DropdownMenuItem data-ui="help.discord" onSelect={() => toast.info('Join the Discord')}>
              Join the Discord
            </DropdownMenuItem>
            <DropdownMenuItem data-ui="help.contact" onSelect={() => toast.info('Contact us')}>
              Contact us
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
}
