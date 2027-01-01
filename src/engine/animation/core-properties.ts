import type { AnimationBlock, LayerNode } from '@/model/project-document';

/**
 * Applies core property deltas (`position`, `rotation`, `tilt`, `scale`, `opacity`, `size`, `appearance`)
 * scaled by `factor` (where `factor = 1 - eased` for Settle-into-rest, `factor = eased` for Move-away-from-rest).
 */
export function applyCorePropertyBlock(
  target: LayerNode,
  block: AnimationBlock,
  factor: number,
  eased: number,
): void {
  const v = block.values;
  const num = (key: string, fallback = 0) => (typeof v[key] === 'number' ? (v[key] as number) : fallback);

  switch (block.property) {
    case 'position': {
      const dx = num('x', 0);
      const dy = num('y', 0);
      const dz = num('z', 0);
      if (block.mode === 'pinned') {
        // Pinned locks the absolute start point regardless of rest design edits
        target.transform.x = dx * factor + target.transform.x * (1 - factor);
        target.transform.y = dy * factor + target.transform.y * (1 - factor);
        target.transform.z = dz * factor + target.transform.z * (1 - factor);
      } else {
        target.transform.x += dx * factor;
        target.transform.y += dy * factor;
        target.transform.z += dz * factor;
      }
      return;
    }
    case 'rotation': {
      const r = num('rotation', 0);
      target.transform.rotation =
        block.mode === 'pinned'
          ? r * factor + target.transform.rotation * (1 - factor)
          : target.transform.rotation + r * factor;
      return;
    }
    case 'tilt': {
      const tx = num('tiltX', 0);
      const ty = num('tiltY', 0);
      if (block.mode === 'pinned') {
        target.transform.tiltX = tx * factor + target.transform.tiltX * (1 - factor);
        target.transform.tiltY = ty * factor + target.transform.tiltY * (1 - factor);
      } else {
        target.transform.tiltX += tx * factor;
        target.transform.tiltY += ty * factor;
      }
      return;
    }
    case 'scale': {
      const val = num('scale', block.mode === 'pinned' ? 80 : -20);
      target.transform.scale = Math.max(
        1,
        block.mode === 'pinned'
          ? val * factor + target.transform.scale * (1 - factor)
          : target.transform.scale + val * factor,
      );
      return;
    }
    case 'opacity': {
      const val = num('opacity', block.mode === 'pinned' ? 0 : -100);
      const next =
        block.mode === 'pinned'
          ? val * factor + target.opacity * (1 - factor)
          : target.opacity + val * factor;
      target.opacity = Math.min(100, Math.max(0, next));
      return;
    }
    case 'size': {
      const width = num('width', 0);
      const height = num('height', 0);
      const depth = num('depth', 0);
      if (block.mode === 'pinned') {
        target.transform.width = Math.max(4, width * factor + target.transform.width * (1 - factor));
        target.transform.height = Math.max(4, height * factor + target.transform.height * (1 - factor));
        target.transform.depth = Math.max(0, depth * factor + target.transform.depth * (1 - factor));
      } else {
        target.transform.width = Math.max(4, target.transform.width + width * factor);
        target.transform.height = Math.max(4, target.transform.height + height * factor);
        target.transform.depth = Math.max(0, target.transform.depth + depth * factor);
      }
      return;
    }
    case 'appearance': {
      const radiusDelta = num('cornerRadius', 0);
      target.cornerRadius = Math.min(100, Math.max(0, target.cornerRadius + radiusDelta * factor));
      if (eased < 0) target.cornerRadius = Math.max(0, target.cornerRadius);
      return;
    }
  }
}
