import { ColorRow } from '@/components/ui/ColorRow';
import {
  ensureLayerFills,
  ensureLayerStrokes,
  resolveLayerFills,
  resolveLayerStrokes,
  syncLegacyFill,
  syncLegacyStroke,
} from '@/engine/paint/paint-model';
import type { LayerNode } from '@/model/project-document';

export interface SelectionColorsSectionProps {
  layer: LayerNode;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

interface ColorEntry {
  hex: string;
  opacity: number;
}

function collectDescendantColors(root: LayerNode): ColorEntry[] {
  const map = new Map<string, ColorEntry>();
  const add = (rawHex: string, opacity: number) => {
    const hex = rawHex.replace(/^#/, '').toUpperCase();
    const op = Math.round(opacity);
    const key = `${hex}|${op}`;
    if (!map.has(key)) map.set(key, { hex, opacity: op });
  };
  const walk = (nodes: LayerNode[]) => {
    for (const node of nodes) {
      for (const fill of resolveLayerFills(node)) {
        if (!fill.enabled) continue;
        if (fill.type === 'solid') {
          add(fill.color, fill.opacity);
        } else if (fill.type !== 'image') {
          for (const stop of fill.stops) add(stop.color, stop.opacity);
        }
      }
      for (const stroke of resolveLayerStrokes(node)) {
        if (!stroke.enabled) continue;
        add(stroke.color, stroke.opacity);
      }
      if (node.children?.length) walk(node.children);
    }
  };
  if (root.children?.length) walk(root.children);
  return Array.from(map.values());
}

function replaceDescendantColor(
  root: LayerNode,
  fromHex: string,
  fromOpacity: number,
  nextHex: string,
  nextOpacity: number,
): void {
  const matchHex = fromHex.toUpperCase();
  const walk = (nodes: LayerNode[]) => {
    for (const node of nodes) {
      const fills = resolveLayerFills(node);
      let fillTouched = false;
      for (const fill of fills) {
        if (!fill.enabled) continue;
        if (
          fill.type === 'solid' &&
          fill.color.replace(/^#/, '').toUpperCase() === matchHex &&
          Math.round(fill.opacity) === fromOpacity
        ) {
          fillTouched = true;
        } else if (fill.type !== 'solid' && fill.type !== 'image') {
          if (
            fill.stops.some(
              (s) =>
                s.color.replace(/^#/, '').toUpperCase() === matchHex &&
                Math.round(s.opacity) === fromOpacity,
            )
          ) {
            fillTouched = true;
          }
        }
      }
      if (fillTouched) {
        const list = ensureLayerFills(node);
        for (const fill of list) {
          if (!fill.enabled) continue;
          if (
            fill.type === 'solid' &&
            fill.color.replace(/^#/, '').toUpperCase() === matchHex &&
            Math.round(fill.opacity) === fromOpacity
          ) {
            fill.color = nextHex;
            fill.opacity = nextOpacity;
          } else if (fill.type !== 'solid' && fill.type !== 'image') {
            for (const stop of fill.stops) {
              if (
                stop.color.replace(/^#/, '').toUpperCase() === matchHex &&
                Math.round(stop.opacity) === fromOpacity
              ) {
                stop.color = nextHex;
                stop.opacity = nextOpacity;
              }
            }
          }
        }
        syncLegacyFill(node);
      }

      const strokes = resolveLayerStrokes(node);
      const strokeTouched = strokes.some(
        (s) =>
          s.enabled &&
          s.color.replace(/^#/, '').toUpperCase() === matchHex &&
          Math.round(s.opacity) === fromOpacity,
      );
      if (strokeTouched) {
        const list = ensureLayerStrokes(node);
        for (const s of list) {
          if (
            s.enabled &&
            s.color.replace(/^#/, '').toUpperCase() === matchHex &&
            Math.round(s.opacity) === fromOpacity
          ) {
            s.color = nextHex;
            s.opacity = nextOpacity;
          }
        }
        syncLegacyStroke(node);
      }

      if (node.children?.length) walk(node.children);
    }
  };
  if (root.children?.length) walk(root.children);
}

/**
 * Raylight Group `Selection colors` inspector section:
 * Lists unique fill/stroke/gradient-stop swatches from descendants and updates matching children in 1 edit.
 */
export function SelectionColorsSection({ layer, onUpdateLayer }: SelectionColorsSectionProps) {
  const entries = collectDescendantColors(layer);
  if (entries.length === 0) return null;

  return (
    <div data-ui="inspector.selection-colors" className="space-y-2 border-b border-border pb-3">
      <span className="text-[11px] font-semibold text-foreground">Selection colors</span>
      <div className="space-y-1.5">
        {entries.map((entry) => (
          <ColorRow
            key={`${entry.hex}-${entry.opacity}`}
            hex={entry.hex}
            opacity={entry.opacity}
            onChangeHex={(nextHex) =>
              onUpdateLayer('Edit selection color', (l) => {
                replaceDescendantColor(l, entry.hex, entry.opacity, nextHex, entry.opacity);
              })
            }
            onChangeOpacity={(nextOpacity) =>
              onUpdateLayer('Edit selection color opacity', (l) => {
                replaceDescendantColor(l, entry.hex, entry.opacity, entry.hex, nextOpacity);
              })
            }
          />
        ))}
      </div>
    </div>
  );
}
