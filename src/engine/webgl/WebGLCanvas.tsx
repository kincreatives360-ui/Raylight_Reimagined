import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { SelectionOverlay } from '@/components/canvas/SelectionOverlay';
import { CameraHandlesOverlay } from '@/components/canvas/CameraHandlesOverlay';
import { CameraFrustumOverlay } from '@/components/canvas/CameraFrustumOverlay';
import { LightHandlesOverlay } from '@/components/canvas/LightHandlesOverlay';
import { computeCompMatteRect, type OrbitOffset } from '@/engine/webgl/CameraController';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { hasVectorPath } from '@/engine/vector/normalize-vector-geometry';
import { useViewportPointerInteraction } from '@/engine/webgl/useViewportPointerInteraction';
import { useWebGLCanvasLifecycle } from '@/engine/webgl/useWebGLCanvasLifecycle';
import { findLayerById } from '@/lib/layer-tree-ops';
import type { EyedropperSampleSize } from '@/engine/paint/sample-color';
import type { CompNode } from '@/model/project-document';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useEyedropperStore } from '@/stores/eyedropper-store';
import { usePlaybackStore } from '@/stores/playback-store';
import type { ColorGradeState } from '@/stores/video-grade-store';
import { useWebGLStore, type PreviewResolution } from '@/stores/webgl-store';

export interface WebGLCanvasProps {
  comp: CompNode;
  className?: string;
  interactive?: boolean;
  /** Publish the editor's global render diagnostics for this viewport. */
  diagnostics?: boolean;
  showCameraHandles?: boolean;
  /** Render full-bleed across the viewport with a centered CSS aspect-ratio matte cutout (matches raylight.app). */
  fullBleedMatte?: boolean;
  /** Keep false on live interactive viewports for zero backbuffer-copy overhead; enable only when reading pixels (Video ⌥4 Scopes). */
  preserveDrawingBuffer?: boolean;
  /** Optional explicit grade override (used by Video ⌥4 workspace; null = bypassed). */
  gradeOverride?: ColorGradeState | null;
}

/**
 * Interactive 60fps Three.js WebGL2 viewport.
 * - Keeps a single persistent WebGLRenderer across document edits (0 context recreation).
 * - Re-evaluates scene graph declaratively when comp or playback time changes.
 * - Supports 3D raycast selection & tilted-plane gizmo dragging (V, G, K, Y, Orbit/Alt+Drag).
 */
export function WebGLCanvas({
  comp,
  className,
  interactive = true,
  diagnostics = false,
  showCameraHandles = false,
  fullBleedMatte = false,
  preserveDrawingBuffer = false,
  gradeOverride,
}: WebGLCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const compRef = useRef(comp);
  compRef.current = comp;
  const gradeOverrideRef = useRef(gradeOverride);
  gradeOverrideRef.current = gradeOverride;

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const hostSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;

  const previewResolution = useWebGLStore((s) => s.previewResolution);
  const previewResRef = useRef<PreviewResolution>(previewResolution);
  previewResRef.current = previewResolution;
  const requestedEngine = useWebGLStore((s) => s.rendererEngine);
  const [nativeFailed, setNativeFailed] = useState(false);
  useEffect(() => {
    if (requestedEngine === 'current') setNativeFailed(false);
  }, [requestedEngine]);
  const rendererEngine = nativeFailed ? 'current' : requestedEngine;
  const setWebGLAvailable = useWebGLStore((s) => s.setWebGLAvailable);
  const setContextLost = useWebGLStore((s) => s.setContextLost);
  const setActiveBackend = useWebGLStore((s) => s.setActiveBackend);
  const setWebGLHardwareClass = useWebGLStore((s) => s.setWebGLHardwareClass);
  const setGpuProfile = useWebGLStore((s) => s.setGpuProfile);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const canvasMode = useEditorUIStore((s) => s.canvasMode);
  const eyedropperActive = useEyedropperStore((s) => s.active);
  const sampleColorAtClientRef = useRef<
    ((clientX: number, clientY: number, sampleSize: EyedropperSampleSize) => string | null) | null
  >(null);
  const suppressEyedropperClickRef = useRef(false);
  const [preparing, setPreparing] = useState(true);
  const fullBleedMatteRef = useRef(fullBleedMatte);
  fullBleedMatteRef.current = fullBleedMatte;

  const freeOrbit = useEditorUIStore((s) => s.freeOrbit);
  const pinnedCamera = useEditorUIStore((s) => s.pinnedCamera);
  const cameraViewMode = useEditorUIStore((s) => s.cameraViewMode);
  const returnToAuthoredCamera = useEditorUIStore((s) => s.returnToAuthoredCamera);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const pan = useEditorUIStore((s) => s.viewportPan);
  const setPan = useEditorUIStore((s) => s.setViewportPan);
  const orbit = useMemo<OrbitOffset>(() => interactive ? ({
    ...freeOrbit, ...pan, pinnedCamera,
  }) : ({ yawDeg: 0, pitchDeg: 0 }), [interactive, freeOrbit, pan, pinnedCamera]);
  const orbitRef = useRef<OrbitOffset>(orbit);
  orbitRef.current = orbit;

  const {
    cursor,
    marqueeRect,
    snapGuides,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  } = useViewportPointerInteraction({
    activeTool,
    compRef,
    cameraRef,
    sceneRef,
    orbitRef,
    fullBleedMatteRef,
    setPan,
  });

  useWebGLCanvasLifecycle({
    hostRef,
    canvasRef,
    compRef,
    gradeOverrideRef,
    cameraRef,
    sceneRef,
    hostSizeRef,
    orbitRef,
    interactiveRef,
    diagnostics,
    fullBleedMatteRef,
    previewResRef,
    rendererEngine,
    onNativeFailure: setNativeFailed,
    preserveDrawingBuffer,
    previewResolution,
    comp,
    gradeOverride,
    freeOrbit: orbit,
    pan,
    setPreparing,
    setViewportSize,
    setWebGLAvailable,
    setContextLost,
    setActiveBackend,
    setWebGLHardwareClass,
    setGpuProfile,
    sampleColorAtClientRef,
  });
  return (
    <div ref={hostRef} className={className ?? 'relative h-full w-full overflow-hidden'}>
      <canvas
        key={rendererEngine}
        ref={canvasRef}
        data-ui="canvas.webgl"
        data-engine={rendererEngine === 'new-engine' ? 'webgpu-tsl' : 'webgl2'}
        onPointerDown={
          interactive
            ? (e) => {
                const eyedropper = useEyedropperStore.getState();
                if (eyedropper.active) {
                  e.preventDefault();
                  e.stopPropagation();
                  suppressEyedropperClickRef.current = true;
                  const hex = sampleColorAtClientRef.current?.(e.clientX, e.clientY, eyedropper.sampleSize);
                  if (hex) {
                    eyedropper.commitSample(hex);
                  } else {
                    eyedropper.cancelSampling();
                  }
                  return;
                }
                handlePointerDown(e);
              }
            : undefined
        }
        onClick={
          interactive
            ? (e) => {
                if (suppressEyedropperClickRef.current) {
                  suppressEyedropperClickRef.current = false;
                  e.stopPropagation();
                }
              }
            : undefined
        }
        onPointerMove={interactive ? handlePointerMove : undefined}
        onPointerUp={interactive ? handlePointerUp : undefined}
        onPointerCancel={interactive ? handlePointerCancel : undefined}
        onLostPointerCapture={interactive ? handlePointerCancel : undefined}
        onDoubleClick={
          interactive
            ? () => {
                const ui = useEditorUIStore.getState();
                if (ui.cameraViewMode === 'free-inspection') {
                  returnToAuthoredCamera();
                  setPan({ panX: 0, panY: 0 });
                  return;
                }
                if (ui.selectedLayerIds.length === 1) {
                  const shot = resolveTargetShot(
                    compRef.current,
                    ui.activeShotId,
                    ui.selectedShotId,
                    usePlaybackStore.getState().getPreviewTime(),
                  );
                  const hit = shot ? findLayerById(shot.layers, ui.selectedLayerIds[0]) : null;
                  if (hit && !hit.locked && hasVectorPath(hit)) {
                    ui.setVectorEditLayerId(hit.id);
                    return;
                  }
                }
                setPan({ panX: 0, panY: 0 });
              }
            : undefined
        }
        className={interactive ? 'block h-full w-full touch-none' : 'block h-full w-full'}
        style={{ cursor: interactive ? (eyedropperActive ? 'crosshair' : cursor) : 'default' }}
      />
      {preparing ? (
        <div
          data-ui="canvas.preparing-playback"
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-sidebar/90 px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-lg backdrop-blur-md"
        >
          <span className="size-1.5 animate-pulse rounded-full bg-primary" />
          <span>Preparing playback</span>
        </div>
      ) : null}
      {nativeFailed && requestedEngine === 'new-engine' && interactive ? (
        <div role="status" className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-md border border-border bg-sidebar/90 px-2 py-1 text-[11px] text-muted-foreground">
          WebGL fallback · WebGPU rendering unavailable
        </div>
      ) : null}
      {fullBleedMatte && viewportSize.width > 0 && viewportSize.height > 0 ? (() => {
        const matte = computeCompMatteRect(viewportSize.width, viewportSize.height, comp.width, comp.height, 12);
        const matteAlpha = canvasMode === 'design' ? '50%' : '82%';
        return (
          <div
            data-ui="canvas.matte-cutout"
            className="pointer-events-none absolute z-10 rounded-xs border border-white/10"
            style={{
              left: matte.left,
              top: matte.top,
              width: matte.width,
              height: matte.height,
              boxShadow: `0 0 0 100000px color-mix(in srgb, var(--canvas) ${matteAlpha}, transparent)`,
            }}
          />
        );
      })() : null}
      {interactive && snapGuides && (snapGuides.horizontal || snapGuides.vertical) && viewportSize.width > 0 && viewportSize.height > 0 ? (() => {
        const m = fullBleedMatte
          ? computeCompMatteRect(viewportSize.width, viewportSize.height, comp.width, comp.height, 12)
          : { left: 0, top: 0, width: viewportSize.width, height: viewportSize.height };
        return (
          <div data-ui="canvas.center-snap-guides" className="pointer-events-none absolute inset-0 z-25">
            {snapGuides.horizontal ? (
              <div
                style={{ left: m.left, top: m.top + m.height / 2, width: m.width, height: 1, backgroundColor: '#ff2e93' }}
                className="absolute"
              />
            ) : null}
            {snapGuides.vertical ? (
              <div
                style={{ left: m.left + m.width / 2, top: m.top, width: 1, height: m.height, backgroundColor: '#ff2e93' }}
                className="absolute"
              />
            ) : null}
          </div>
        );
      })() : null}
      {interactive && marqueeRect && marqueeRect.width > 1 && marqueeRect.height > 1 ? (
        <div
          data-ui="canvas.marquee-box"
          style={{
            left: marqueeRect.left,
            top: marqueeRect.top,
            width: marqueeRect.width,
            height: marqueeRect.height,
          }}
          className="pointer-events-none absolute z-25 border border-primary bg-primary/15"
        />
      ) : null}
      {interactive ? (
        <SelectionOverlay
          comp={comp}
          orbit={orbit}
          viewportWidth={viewportSize.width}
          viewportHeight={viewportSize.height}
          fullBleedMatte={fullBleedMatte}
        />
      ) : null}
      {interactive && showCameraHandles ? (
        <CameraHandlesOverlay
          comp={comp}
          orbit={orbit}
          viewportWidth={viewportSize.width}
          viewportHeight={viewportSize.height}
          fullBleedMatte={fullBleedMatte}
        />
      ) : null}
      {interactive && showCameraHandles && cameraViewMode === 'free-inspection' ? (
        <CameraFrustumOverlay comp={comp}
          orbit={orbit}
          width={viewportSize.width} height={viewportSize.height} fullBleed={fullBleedMatte} />
      ) : null}
      {interactive && showCameraHandles ? (
        <LightHandlesOverlay
          comp={comp}
          orbit={orbit}
          viewportWidth={viewportSize.width}
          viewportHeight={viewportSize.height}
          fullBleedMatte={fullBleedMatte}
        />
      ) : null}
    </div>
  );
}
