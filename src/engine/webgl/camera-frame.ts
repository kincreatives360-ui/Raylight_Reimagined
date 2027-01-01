import { evaluateCameraAtTime } from '@/engine/webgl/camera-evaluation';
import type { CompNode, ShotNode } from '@/model/project-document';

export function findActiveShot(comp: CompNode, timeSec: number): ShotNode | null {
  return comp.shots.find((shot) => timeSec >= shot.startTime && timeSec < shot.startTime + shot.duration)
    ?? comp.shots[comp.shots.length - 1] ?? null;
}

/** Resolve the same shot and stepped time for rendering and editor geometry. */
export function resolveCameraFrame(comp: CompNode, timeSec: number) {
  const shot = findActiveShot(comp, timeSec);
  const fxLayer = shot?.layers.find((layer) => layer.type === 'effects' && layer.visible);
  const stop = fxLayer?.adjustmentEffects?.find((effect) =>
    effect.effectId === 'Stop motion' && effect.visible && effect.mix > 0,
  );
  let evalTimeSec = timeSec;
  if (stop && (fxLayer?.adjustmentStrength ?? 100) > 0) {
    const rate = String(stop.params.rate ?? 'On 3s (10 fps)');
    const fps = rate.includes('15') ? 15 : rate.includes('7.5') ? 7.5 : 10;
    evalTimeSec = Math.floor(timeSec * fps) / fps;
  }
  const evaluatedShot = findActiveShot(comp, evalTimeSec);
  const localTimeSec = evaluatedShot ? Math.max(0, evalTimeSec - evaluatedShot.startTime) : 0;
  return {
    shot: evaluatedShot,
    evalTimeSec,
    localTimeSec,
    camera: evaluateCameraAtTime(evaluatedShot?.camera, localTimeSec),
  };
}
