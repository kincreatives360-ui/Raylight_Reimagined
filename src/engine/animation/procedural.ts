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

/**
 * Deterministic procedural animations (`wiggle`, `followPath`, `morphInto`)
 * so live scrubbing and offline WebCodecs export produce bit-identical frames.
 */
export function applyProceduralBlock(
  target: LayerNode,
  block: AnimationBlock,
  localTimeSec: number,
  eased: number,
): void {
  const v = block.values;
  const num = (key: string, fallback: number) => (typeof v[key] === 'number' ? (v[key] as number) : fallback);

  if (block.property === 'wiggle') {
    const amp = num('amplitude', 18);
    const freq = num('frequency', 3.0);
    const seed = num('seed', 42);
    const envelope = Math.sin(Math.min(1, Math.max(0, eased)) * Math.PI);
    target.transform.x += seededNoise1D(seed, localTimeSec * freq) * amp * envelope;
    target.transform.y += seededNoise1D(seed + 17, localTimeSec * freq) * amp * envelope;
    return;
  }

  if (block.property === 'followPath') {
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
