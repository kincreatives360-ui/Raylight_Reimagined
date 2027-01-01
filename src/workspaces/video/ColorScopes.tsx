import { useEffect, useRef, useState, type RefObject } from 'react';
import { ResizeHandle } from '@/components/shell/ResizeHandle';
import { subscribeMediaTextureReady } from '@/engine/media/VideoTexturePool';
import { useDocumentStore } from '@/stores/document-store';
import { usePlaybackStore } from '@/stores/playback-store';
import type { ColorGradeState } from '@/stores/video-grade-store';
import { HistogramScopeRenderer } from './scopes/HistogramScopeRenderer';
import { ParadeScopeRenderer } from './scopes/ParadeScopeRenderer';
import { ScopeSampler } from './scopes/scope-sampler';
import { VectorscopeRenderer } from './scopes/VectorscopeRenderer';

export interface ColorScopesProps {
  grade: ColorGradeState;
  bypass: boolean;
  visible?: boolean;
  viewportHostRef?: RefObject<HTMLDivElement | null>;
}

/** Resizable broadcast scopes sharing one downscaled viewport readback. */
export function ColorScopes({ grade, bypass, visible = true, viewportHostRef }: ColorScopesProps) {
  const [height, setHeight] = useState(196);
  const paradeRef = useRef<HTMLCanvasElement>(null);
  const vectorRef = useRef<HTMLCanvasElement>(null);
  const histRef = useRef<HTMLCanvasElement>(null);
  const scheduleRedrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    scheduleRedrawRef.current?.();
  }, [grade, bypass]);

  useEffect(() => {
    if (!visible) return;
    const canvases = [paradeRef.current, vectorRef.current, histRef.current];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    let lastTick = 0;
    let forceSample = true;
    const sampler = new ScopeSampler();
    const paradeRenderer = new ParadeScopeRenderer();
    const vectorscopeRenderer = new VectorscopeRenderer();
    const histogramRenderer = new HistogramScopeRenderer();

    const resizeScopes = () => {
      for (const canvas of canvases) {
        if (!canvas) continue;
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const size = canvas === vectorRef.current ? Math.min(rect.width, rect.height) : null;
        const width = Math.max(1, Math.round((size ?? rect.width) * dpr));
        const height = Math.max(1, Math.round((size ?? rect.height) * dpr));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
      }
      scheduleRedrawRef.current?.();
    };
    const resizeObserver = new ResizeObserver(resizeScopes);
    for (const canvas of canvases) {
      if (canvas?.parentElement) resizeObserver.observe(canvas.parentElement);
    }
    resizeScopes();

    const renderScopes = (now: number) => {
      rafId = 0;
      const isPlaying = usePlaybackStore.getState().isPlaying;
      if (forceSample || now - lastTick >= 40) {
        forceSample = false;
        lastTick = now;
        const source = viewportHostRef?.current?.querySelector('canvas') ?? null;
        const sample = sampler.read(source);
        paradeRenderer.draw(paradeRef.current, sample);
        vectorscopeRenderer.draw(vectorRef.current, sample);
        histogramRenderer.draw(histRef.current, sample);
      }
      if (!document.hidden && isPlaying) rafId = requestAnimationFrame(renderScopes);
    };

    const scheduleRedraw = () => {
      forceSample = true;
      if (document.hidden || rafId !== 0) return;
      rafId = requestAnimationFrame(() => {
        rafId = requestAnimationFrame(renderScopes);
      });
    };
    scheduleRedrawRef.current = scheduleRedraw;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        scheduleRedraw();
      }
    };
    const unsubscribePreview = usePlaybackStore.getState().subscribePreviewTime(scheduleRedraw);
    const unsubscribePlayback = usePlaybackStore.subscribe((state, previous) => {
      if (state.isPlaying !== previous.isPlaying) scheduleRedraw();
    });
    const unsubscribeDocument = useDocumentStore.subscribe((state, previous) => {
      if (state.document !== previous.document) scheduleRedraw();
    });
    const unsubscribeMedia = subscribeMediaTextureReady(scheduleRedraw);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    scheduleRedraw();

    return () => {
      scheduleRedrawRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      unsubscribePreview();
      unsubscribePlayback();
      unsubscribeDocument();
      unsubscribeMedia();
      resizeObserver.disconnect();
      if (rafId !== 0) cancelAnimationFrame(rafId);
      sampler.dispose();
      paradeRenderer.dispose();
    };
  }, [viewportHostRef, visible]);

  if (!visible) return null;

  return (
    <section
      data-ui="footage.scopes"
      aria-label="Color scopes"
      style={{ height }}
      className="relative flex shrink-0 gap-2 border-t border-border bg-[#0b0b0e] p-2 text-[11px]"
    >
      <ResizeHandle
        orientation="horizontal"
        ariaLabel="Resize scopes"
        onResizeDelta={(dy) => setHeight((current) => Math.max(120, Math.min(340, current - dy)))}
        className="absolute left-0 top-0 w-full -translate-y-1/2"
      />
      <div className="relative flex min-w-0 flex-[1.35] flex-col overflow-hidden rounded-lg bg-[#141417]">
        <canvas ref={paradeRef} className="h-full w-full" />
        <span className="pointer-events-none absolute bottom-2 right-2.5 text-[11px] font-medium text-muted-foreground/85">Parade</span>
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-lg bg-[#141417]">
        <canvas ref={vectorRef} className="h-full aspect-square max-w-full" />
        <span className="pointer-events-none absolute bottom-2 right-2.5 text-[11px] font-medium text-muted-foreground/85">Vectorscope</span>
      </div>
      <div className="relative flex min-w-0 flex-[0.85] flex-col overflow-hidden rounded-lg bg-[#141417]">
        <canvas ref={histRef} className="h-full w-full" />
        <span className="pointer-events-none absolute bottom-2 right-2.5 text-[11px] font-medium text-muted-foreground/85">Histogram</span>
      </div>
    </section>
  );
}
