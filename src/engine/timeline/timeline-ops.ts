import { createId } from '@/model/factories';
import { clonePlain } from '@/lib/clone-plain';
import { cloneLayerWithFreshIds } from '@/lib/layer-tree-ops';
import type { CompNode, LayerNode, ShotNode } from '@/model/project-document';

function cloneShotWithFreshIds(source: ShotNode): ShotNode {
  const clone = clonePlain(source);
  const layerIds = new Map<string, string>();
  clone.id = createId('shot');
  clone.layers = clone.layers.map((layer) => cloneLayerWithFreshIds(layer, layerIds, 0, false));
  clone.lights = clone.lights.map((light) => ({
    ...light,
    id: createId('light'),
    animations: light.animations?.map((animation) => ({ ...animation, id: createId('anim') })),
  }));
  clone.camera.animations = clone.camera.animations.map((animation) => ({ ...animation, id: createId('anim') }));
  clone.camera.moves = clone.camera.moves?.map((move) => ({ ...move, id: createId('cam') }));
  if (clone.room.animations) {
    clone.room.animations = clone.room.animations.map((animation) => ({ ...animation, id: createId('anim') }));
  }
  const remapEffects = (layers: LayerNode[]) => {
    for (const layer of layers) {
      layer.adjustmentEffects?.forEach((effect) => {
        effect.maskSource = layerIds.get(effect.maskSource) ?? effect.maskSource;
      });
      if (layer.children) remapEffects(layer.children);
    }
  };
  remapEffects(clone.layers);
  return clone;
}

/**
 * Recomputes sequential startTime values across all shots in a Comp (ripple edit).
 */
export function rippleShotStartTimes(comp: CompNode): number {
  let cursor = 0;
  for (const shot of comp.shots) {
    shot.startTime = Math.round(cursor * 1000) / 1000;
    cursor += Math.max(0.2, shot.duration);
  }
  return Math.round(cursor * 1000) / 1000;
}

/** Removes a shot and closes the resulting gap in the comp timeline. */
export function deleteShot(comp: CompNode, shotId: string): boolean {
  const idx = comp.shots.findIndex((shot) => shot.id === shotId);
  if (idx < 0) return false;
  comp.shots.splice(idx, 1);
  rippleShotStartTimes(comp);
  return true;
}

/**
 * Splits a shot at playhead time (`⌘B` / `⌘⇧B`) into two sequential shots.
 */
export function splitShotAtTime(comp: CompNode, shotId: string, timeSec: number): ShotNode | null {
  const idx = comp.shots.findIndex((s) => s.id === shotId);
  if (idx === -1) return null;
  const target = comp.shots[idx];
  const localT = timeSec - target.startTime;
  if (localT <= 0.15 || localT >= target.duration - 0.15) return null;

  const rightDuration = Math.round((target.duration - localT) * 1000) / 1000;
  target.duration = Math.round(localT * 1000) / 1000;

  const clone = cloneShotWithFreshIds(target);
  clone.name = `${target.name} (2)`;
  clone.duration = rightDuration;

  comp.shots.splice(idx + 1, 0, clone);
  rippleShotStartTimes(comp);
  return clone;
}

/**
 * Duplicates a shot immediately after itself (`⌘D`).
 */
export function duplicateShot(comp: CompNode, shotId: string): ShotNode | null {
  const idx = comp.shots.findIndex((s) => s.id === shotId);
  if (idx === -1) return null;
  const clone = cloneShotWithFreshIds(comp.shots[idx]);
  clone.name = `${comp.shots[idx].name} copy`;
  comp.shots.splice(idx + 1, 0, clone);
  rippleShotStartTimes(comp);
  return clone;
}

/**
 * Trims a layer clip's in-point (`Q`) or out-point (`W`) to localTimeSec.
 */
export function trimClipIn(layer: LayerNode, localTimeSec: number): void {
  const end = layer.clipStart + layer.clipDuration;
  const clampedStart = Math.max(0, Math.min(end - 0.1, localTimeSec));
  layer.clipStart = Math.round(clampedStart * 1000) / 1000;
  layer.clipDuration = Math.round((end - clampedStart) * 1000) / 1000;
}

export function trimClipOut(layer: LayerNode, localTimeSec: number): void {
  const minEnd = layer.clipStart + 0.1;
  const nextEnd = Math.max(minEnd, localTimeSec);
  layer.clipDuration = Math.round((nextEnd - layer.clipStart) * 1000) / 1000;
}

/**
 * Slides a layer clip by deltaFrames (`⌥,` / `⌥.` or `⇧` 5f).
 */
export function slideClipFrames(layer: LayerNode, deltaFrames: number, fps: number): void {
  const dt = deltaFrames / Math.max(1, fps);
  layer.clipStart = Math.max(0, Math.round((layer.clipStart + dt) * 1000) / 1000);
}

/**
 * Staggers an ordered list of layers by `stepSec` (`⌥ Drag`).
 */
export function staggerLayerClips(layers: LayerNode[], stepSec: number): void {
  layers.forEach((layer, i) => {
    layer.clipStart = Math.max(0, Math.round(i * stepSec * 1000) / 1000);
  });
}

/**
 * Adds a timeline marker at `timeSec` (`M`) and sorts markers chronologically.
 */
export function addCompMarker(comp: CompNode, timeSec: number, label = ''): void {
  comp.markers.push({
    id: createId('mkr'),
    time: Math.max(0, Math.round(timeSec * 1000) / 1000),
    label: label || `Marker ${comp.markers.length + 1}`,
  });
  comp.markers.sort((a, b) => a.time - b.time);
}

/**
 * Finds next (`⇧M`) or previous (`⌘⇧M`) marker relative to `currentTime`.
 */
export function findAdjacentMarkerTime(
  comp: CompNode,
  currentTime: number,
  direction: 'next' | 'prev',
): number | null {
  const eps = 0.01;
  if (direction === 'next') {
    const next = comp.markers.find((m) => m.time > currentTime + eps);
    return next ? next.time : null;
  }
  const prev = [...comp.markers].reverse().find((m) => m.time < currentTime - eps);
  return prev ? prev.time : null;
}
