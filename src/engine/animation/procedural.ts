import { findGuideLayer, sampleGuidePath3D } from '@/engine/animation/follow-path';
import type { AnimationBlock, LayerNode } from '@/model/project-document';

function seededNoise1D(seed: number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const hash = (n: number) => {
    const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453123;
    return (s - Math.floor(s)) * 2 - 1;
  };
  return hash(i) * (1 - u) + hash(i + 1) * u;
}

function seedFromId(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Deterministic procedural animations (`wiggle`, `followPath`, `morphInto`)
 * so live scrubbing and offline WebCodecs export produce bit-identical frames.
 */
export function applyProceduralBlock(
  target: LayerNode,
  block: AnimationBlock,
  localTimeSec: number,
  eased: number,
  shotLayers?: LayerNode[],
): void {
  const v = block.values;
  const num = (key: string, fallback: number) => (typeof v[key] === 'number' ? (v[key] as number) : fallback);

  if (block.property === 'wiggle') {
    const amp = num('amount', num('amplitude', 21));
    const freq = num('hz', num('frequency', 2));
    const seed = num('seed', seedFromId(block.id));
    const envelope = Math.sin(Math.min(1, Math.max(0, eased)) * Math.PI);
    const noiseX = seededNoise1D(seed, localTimeSec * freq) * amp * envelope;
    const noiseY = seededNoise1D(seed + 17, localTimeSec * freq) * amp * envelope;
    const wiggleTarget = String(v.target ?? 'Position');
    if (wiggleTarget === 'Position') {
      target.transform.x += noiseX;
      target.transform.y += noiseY;
    } else if (wiggleTarget === 'Rotation') {
      target.transform.rotation += noiseX;
    } else if (wiggleTarget === 'Scale') {
      target.transform.scale += noiseX;
    } else if (wiggleTarget === 'Opacity') {
      target.opacity = Math.min(100, Math.max(0, target.opacity + noiseX));
    } else if (wiggleTarget.toLowerCase().endsWith(' mix')) {
      const effectName = wiggleTarget.slice(0, -4).trim().toLowerCase();
      const effect = target.adjustmentEffects?.find((item) => item.effectId.toLowerCase() === effectName);
      if (effect) effect.mix = Math.min(100, Math.max(0, effect.mix + noiseX));
    }
    return;
  }

  if (block.property === 'followPath') {
    const guideRef = typeof v.guideId === 'string' ? v.guideId : typeof v.guide === 'string' ? v.guide : '';
    const guide = shotLayers ? findGuideLayer(shotLayers, guideRef) : null;
    if (guide) {
      const startPct = num('start', 0);
      const endPct = num('end', 100);
      const factor = block.direction === 'settle-into-rest' ? 1 - eased : eased;
      const travelPct = startPct + (endPct - startPct) * factor;
      const pt = sampleGuidePath3D(guide, travelPct);
      const ride = String(v.ride ?? 'On the path');

      if (ride === 'From where it is') {
        const restPt = sampleGuidePath3D(guide, startPct);
        target.transform.x += pt.x - restPt.x;
        target.transform.y += pt.y - restPt.y;
        target.transform.z += pt.z - restPt.z;
      } else {
        target.transform.x = pt.x;
        target.transform.y = pt.y;
        target.transform.z = pt.z;
      }

      if (v.rotateAlongPath) {
        target.transform.rotation += pt.rotationDeg;
      }
      return;
    }

    // Legacy fallback when no guide layer is bound
    const radiusX = num('radiusX', 160);
    const radiusY = num('radiusY', 80);
    const angle = eased * Math.PI * 2;
    target.transform.x += Math.cos(angle) * radiusX - radiusX;
    target.transform.y += Math.sin(angle) * radiusY;
    return;
  }

  if (block.property === 'morphInto') {
    const targetRadius = num('targetCornerRadius', 100);
    target.cornerRadius = target.cornerRadius + (targetRadius - target.cornerRadius) * eased;
  }
}
