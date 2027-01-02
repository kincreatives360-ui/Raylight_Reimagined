import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { toast } from 'sonner';
import { ArtboardCard } from '@/components/canvas/ArtboardCard';
import { ViewportOverlays } from '@/components/canvas/ViewportOverlays';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import {
  fitBoundsToViewport,
  screenToWorld,
  snapValue,
  zoomAtPoint,
  type CanvasCamera,
} from '@/lib/canvas-camera';
import { createEmptyComp, createId } from '@/model/factories';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useWebGLStore } from '@/stores/webgl-store';

export interface InfiniteCanvasProps {
  selectedCompId: string | null;
  onSelectComp: (compId: string | null) => void;
  onOpenComp: (compId: string) => void;
}

export function InfiniteCanvas({
  selectedCompId,
  onSelectComp,
  onOpenComp,
}: InfiniteCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const document = useDocumentStore((s) => s.document);
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);

  const activeTool = useEditorUIStore((s) => s.activeTool);
  const setActiveTool = useEditorUIStore((s) => s.setActiveTool);
  const canvasZoom = useEditorUIStore((s) => s.canvasZoom);
  const canvasPan = useEditorUIStore((s) => s.canvasPan);
  const setCanvasCamera = useEditorUIStore((s) => s.setCanvasCamera);

  const showPixelGrid = useWebGLStore((s) => s.showPixelGrid);
  const snapToPixelGrid = useWebGLStore((s) => s.snapToPixelGrid);
  const showLayoutGuides = useWebGLStore((s) => s.showLayoutGuides);
  const layoutGridSize = useWebGLStore((s) => s.layoutGridSize);
  const toggleFlag = useWebGLStore((s) => s.toggleFlag);

  const camera: CanvasCamera = { zoom: canvasZoom, pan: canvasPan };
  const [spacePressed, setSpacePressed] = useState(false);
  const [zPressed, setZPressed] = useState(false);
  const [drawDraft, setDrawDraft] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const panRef = useRef<{ lastX: number; lastY: number } | null>(null);
  const hasAutoFitRef = useRef(false);
  const zPressedRef = useRef(false);

  // Camera updates are purely viewport state (sync bidirectionally with Inspector zoom pill, never pollute Undo)
  const updateCamera = (next: CanvasCamera) => {
    setCanvasCamera(next);
  };

  // Auto-fit all comps on first mount
  useEffect(() => {
    if (hasAutoFitRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    hasAutoFitRef.current = true;
    const rects = document.canvas.comps.map((c) => ({
      x: c.canvasPosition.x,
      y: c.canvasPosition.y,
      width: c.width,
      height: c.height,
    }));
    setCanvasCamera(fitBoundsToViewport(rects, rect.width, rect.height, 96));
  }, [document.canvas.comps, setCanvasCamera]);

  // Canvas navigation hotkeys: Space (pan), Hold Z (zoom), Shift+1 (fit), Shift+2 (selection), Cmd+0 (100%), Enter (open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') setSpacePressed(true);
      if (e.key.toLowerCase() === 'z' && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        zPressedRef.current = true;
        setZPressed(true);
      }

      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;

      if (e.shiftKey && e.key === '!') {
        e.preventDefault();
        const rects = document.canvas.comps.map((c) => ({
          x: c.canvasPosition.x,
          y: c.canvasPosition.y,
          width: c.width,
          height: c.height,
        }));
        updateCamera(fitBoundsToViewport(rects, rect.width, rect.height, 96));
      } else if (e.shiftKey && e.key === '@' && selectedCompId) {
        e.preventDefault();
        const comp = document.canvas.comps.find((c) => c.id === selectedCompId);
        if (comp) {
          updateCamera(
            fitBoundsToViewport(
              [{ x: comp.canvasPosition.x, y: comp.canvasPosition.y, width: comp.width, height: comp.height }],
              rect.width,
              rect.height,
              96,
            ),
          );
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key === '0') {
        e.preventDefault();
        updateCamera(zoomAtPoint(camera, 1, rect.width / 2, rect.height / 2));
      } else if ((e.metaKey || e.ctrlKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        updateCamera(zoomAtPoint(camera, camera.zoom * 1.25, rect.width / 2, rect.height / 2));
      } else if ((e.metaKey || e.ctrlKey) && e.key === '-') {
        e.preventDefault();
        updateCamera(zoomAtPoint(camera, camera.zoom / 1.25, rect.width / 2, rect.height / 2));
      } else if (e.key === 'Enter' && selectedCompId) {
        e.preventDefault();
        onOpenComp(selectedCompId);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key.toLowerCase() === 'z') {
        zPressedRef.current = false;
        setZPressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [camera, document.canvas.comps, selectedCompId, onOpenComp]);

  // Non-passive wheel listener for smooth zoom & pan without passive-event warnings
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const anchorX = e.clientX - rect.left;
      const anchorY = e.clientY - rect.top;

      const current = useEditorUIStore.getState();
      const prevCam: CanvasCamera = { zoom: current.canvasZoom, pan: current.canvasPan };
      if (e.ctrlKey || e.metaKey || zPressedRef.current) {
        const factor = Math.exp(-e.deltaY * 0.0025);
        current.setCanvasCamera(zoomAtPoint(prevCam, prevCam.zoom * factor, anchorX, anchorY));
      } else {
        current.setCanvasCamera({
          zoom: prevCam.zoom,
          pan: { x: prevCam.pan.x - e.deltaX, y: prevCam.pan.y - e.deltaY },
        });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const isPanMode = activeTool === 'hand' || spacePressed;
  const isBoxDrawTool = activeTool === 'comp' || activeTool === 'screen' || activeTool === 'frame';

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (zPressed && e.button === 0) {
      const factor = e.altKey ? 0.75 : 1.35;
      updateCamera(zoomAtPoint(camera, camera.zoom * factor, e.clientX - rect.left, e.clientY - rect.top));
      return;
    }

    if (isPanMode || e.button === 1) {
      e.currentTarget.setPointerCapture(e.pointerId);
      panRef.current = { lastX: e.clientX, lastY: e.clientY };
      return;
    }

    if (isBoxDrawTool && e.button === 0) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, camera);
      setDrawDraft({ startX: world.x, startY: world.y, curX: world.x, curY: world.y });
      return;
    }

    if (e.button === 0) {
      onSelectComp(null);
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (panRef.current) {
      const dx = e.clientX - panRef.current.lastX;
      const dy = e.clientY - panRef.current.lastY;
      panRef.current = { lastX: e.clientX, lastY: e.clientY };
      const current = useEditorUIStore.getState();
      current.setCanvasCamera({
        zoom: current.canvasZoom,
        pan: { x: current.canvasPan.x + dx, y: current.canvasPan.y + dy },
      });
      return;
    }
    if (drawDraft && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, camera);
      setDrawDraft((prev) => (prev ? { ...prev, curX: world.x, curY: world.y } : null));
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    panRef.current = null;

    if (drawDraft) {
      const x = Math.round(Math.min(drawDraft.startX, drawDraft.curX));
      const y = Math.round(Math.min(drawDraft.startY, drawDraft.curY));
      const w = Math.max(320, Math.round(Math.abs(drawDraft.curX - drawDraft.startX)));
      const h = Math.max(180, Math.round(Math.abs(drawDraft.curY - drawDraft.startY)));
      const kind = activeTool === 'screen' ? 'screen' : activeTool === 'frame' ? 'frame' : 'comp';
      const labelPrefix = kind === 'screen' ? 'Screen' : kind === 'frame' ? 'Frame' : 'Comp';
      const nextIndex = document.canvas.comps.length + 1;
      const newComp = createEmptyComp(`${labelPrefix} ${nextIndex}`);
      newComp.kind = kind;
      newComp.canvasPosition = { x, y };
      newComp.width = w > 340 ? w : 1920;
      newComp.height = h > 200 ? h : 1080;

      mutate(`Create ${newComp.name}`, (d) => {
        d.canvas.comps.push(newComp);
      });
      onSelectComp(newComp.id);
      setActiveTool('select');
      setDrawDraft(null);
    }
  };

  const handleDropLooseLayer = (compId: string, layerId: string) => {
    mutate('Move canvas layer into comp', (d) => {
      const idx = d.canvas.looseLayers.findIndex((l) => l.id === layerId);
      const comp = d.canvas.comps.find((c) => c.id === compId);
      if (idx === -1 || !comp || comp.shots.length === 0) return;
      const [layer] = d.canvas.looseLayers.splice(idx, 1);
      comp.shots[0].layers.push(layer);
    });
    toast.success('Moved layer into comp');
  };

  const gridSpacingPx = Math.max(8, document.canvas.layoutGridSize * camera.zoom);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={containerRef}
          data-ui="canvas.infinite-viewport"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative h-full w-full overflow-hidden bg-canvas select-none"
      style={{
        '--canvas': '#1e1e1e',
        cursor: zPressed ? 'zoom-in' : isPanMode ? 'grab' : isBoxDrawTool ? 'crosshair' : 'default',
        backgroundImage:
          showLayoutGuides || (showPixelGrid && camera.zoom >= 4)
            ? `radial-gradient(circle, rgba(255,255,255,0.14) 1px, transparent 1px)`
            : undefined,
        backgroundSize: `${gridSpacingPx}px ${gridSpacingPx}px`,
        backgroundPosition: `${camera.pan.x}px ${camera.pan.y}px`,
      } as React.CSSProperties}
    >
      {/* Transformed World Space */}
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{
          transform: `translate(${camera.pan.x}px, ${camera.pan.y}px) scale(${camera.zoom})`,
        }}
      >
        {document.canvas.comps.map((comp) => (
          <ArtboardCard
            key={comp.id}
            comp={comp}
            zoom={camera.zoom}
            selected={selectedCompId === comp.id}
            isDropTarget={false}
            onSelect={() => onSelectComp(comp.id)}
            onOpen={() => onOpenComp(comp.id)}
            onAskSidekick={() => {
              onSelectComp(comp.id);
              useEditorUIStore.getState().setSidebarTab('agent');
            }}
            onRename={() => {
              const next = window.prompt('Rename comp', comp.name)?.trim();
              if (!next) return;
              mutate('Rename comp', (d) => {
                const target = d.canvas.comps.find((c) => c.id === comp.id);
                if (target) target.name = next;
              });
            }}
            onDuplicate={() => {
              const copy = structuredClone(comp);
              copy.id = createId('comp');
              copy.name = `${comp.name} copy`;
              copy.canvasPosition = { x: comp.canvasPosition.x + comp.width + 120, y: comp.canvasPosition.y };
              mutate('Duplicate comp', (d) => {
                d.canvas.comps.push(copy);
              });
              onSelectComp(copy.id);
              toast.success(`Duplicated "${comp.name}"`);
            }}
            onZoomToSelection={() => {
              const rect = containerRef.current?.getBoundingClientRect();
              if (!rect) return;
              updateCamera(
                fitBoundsToViewport(
                  [{ x: comp.canvasPosition.x, y: comp.canvasPosition.y, width: comp.width, height: comp.height }],
                  rect.width,
                  rect.height,
                  96,
                ),
              );
            }}
            onDelete={() => {
              if (document.canvas.comps.length <= 1) {
                toast.info('Cannot delete the only comp');
                return;
              }
              mutate('Delete comp', (d) => {
                d.canvas.comps = d.canvas.comps.filter((c) => c.id !== comp.id);
              });
              onSelectComp(null);
            }}
            onDragStart={() => beginTransaction(`Move ${comp.name}`)}
            onDragDelta={(dx, dy) => {
              mutate(`Move ${comp.name}`, (d) => {
                const target = d.canvas.comps.find((c) => c.id === comp.id);
                if (!target) return;
                target.canvasPosition.x = snapValue(
                  target.canvasPosition.x + dx,
                  snapToPixelGrid,
                  layoutGridSize,
                );
                target.canvasPosition.y = snapValue(
                  target.canvasPosition.y + dy,
                  snapToPixelGrid,
                  layoutGridSize,
                );
              });
            }}
            onDragEnd={() => commitTransaction()}
            onDropLooseLayer={(layerId) => handleDropLooseLayer(comp.id, layerId)}
          />
        ))}

        {/* Loose Canvas Layers (draggable into any Comp artboard) */}
        {document.canvas.looseLayers.map((layer) => (
          <div
            key={layer.id}
            draggable
            data-ui="canvas.loose-layer"
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-raylight-layer', layer.id);
            }}
            style={{
              left: layer.transform.x,
              top: layer.transform.y,
              width: Math.max(80, layer.transform.width),
              height: Math.max(48, layer.transform.height),
            }}
            className="absolute flex cursor-grab items-center justify-center rounded-xs border border-dashed border-primary/60 bg-card/80 px-2 text-xs text-foreground shadow-md"
          >
            <span className="truncate">{layer.name}</span>
          </div>
        ))}

        {/* Live Draw-a-Comp / Screen / Frame Ghost */}
        {drawDraft ? (
          <div
            className="pointer-events-none absolute border-2 border-primary bg-primary/10"
            style={{
              left: Math.min(drawDraft.startX, drawDraft.curX),
              top: Math.min(drawDraft.startY, drawDraft.curY),
              width: Math.abs(drawDraft.curX - drawDraft.startX),
              height: Math.abs(drawDraft.curY - drawDraft.startY),
            }}
          />
        ) : null}
      </div>

      <ViewportOverlays
        camera={camera}
        showRulers={useWebGLStore.getState().showRulers}
        showSafeZones={false}
        showPixelGrid={showPixelGrid}
        showLayoutGuides={showLayoutGuides}
        layoutGridSize={layoutGridSize}
        zoomPercent={Math.round(camera.zoom * 100)}
      />
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="w-52">
        <ContextMenuItem
          onSelect={() => {
            const next = createEmptyComp(`Comp ${document.canvas.comps.length + 1}`);
            next.canvasPosition = { x: document.canvas.comps.length * 2200, y: 0 };
            mutate('New comp', (d) => {
              d.canvas.comps.push(next);
            });
            onSelectComp(next.id);
          }}
        >
          New comp
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={() => {
            const rect = containerRef.current?.getBoundingClientRect();
            if (!rect) return;
            const rects = document.canvas.comps.map((c) => ({
              x: c.canvasPosition.x,
              y: c.canvasPosition.y,
              width: c.width,
              height: c.height,
            }));
            updateCamera(fitBoundsToViewport(rects, rect.width, rect.height, 96));
          }}
        >
          <span>Zoom to fit</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧1</span>
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() => {
            const rect = containerRef.current?.getBoundingClientRect();
            if (!rect) return;
            updateCamera(zoomAtPoint(camera, 1, rect.width / 2, rect.height / 2));
          }}
        >
          <span>Zoom to 100%</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘0</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => toggleFlag('showPixelGrid')}>
          <span>{showPixelGrid ? '✓ ' : ''}Pixel grid</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧&apos;</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => toggleFlag('showLayoutGuides')}>
          <span>{showLayoutGuides ? '✓ ' : ''}Layout guides</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧G</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
