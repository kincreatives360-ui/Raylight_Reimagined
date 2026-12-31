import { createDefaultComp, createLayer } from '@/model/factories';
import type { CompNode, LayerNode } from '@/model/project-document';

export interface FigmaNodeInput {
  name?: string;
  type: 'FRAME' | 'RECTANGLE' | 'TEXT' | 'GROUP';
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  cornerRadius?: number;
  fillHex?: string;
  characters?: string;
  fontSize?: number;
  children?: FigmaNodeInput[];
}

/**
 * Clean-room Figma JSON -> Raylight CompNode/LayerNode importer.
 */
export function importFigmaFrame(frame: FigmaNodeInput): CompNode {
  const comp = createDefaultComp(frame.name || 'Imported Figma Screen');
  comp.kind = 'screen';
  comp.width = Math.max(64, Math.round(frame.width ?? 1440));
  comp.height = Math.max(64, Math.round(frame.height ?? 900));

  const convert = (node: FigmaNodeInput): LayerNode => {
    if (node.type === 'TEXT') {
      const t = createLayer('text', node.name || 'Text');
      const w = node.width ?? 320;
      const h = node.height ?? 60;
      t.transform.x = (node.x ?? 0) + w / 2 - comp.width / 2;
      t.transform.y = (node.y ?? 0) + h / 2 - comp.height / 2;
      t.transform.width = w;
      t.transform.height = h;
      if (t.typography) {
        t.typography.text = node.characters ?? node.name ?? 'Text';
        if (node.fontSize) t.typography.fontSize = node.fontSize;
      }
      if (node.fillHex) t.fill.color = node.fillHex.replace(/^#/, '');
      return t;
    }
    if ((node.type === 'GROUP' || node.type === 'FRAME') && node.children) {
      const g = createLayer('group', node.name || 'Group');
      g.children = node.children.map(convert);
      return g;
    }
    const r = createLayer('rectangle', node.name || 'Rectangle');
    const w = node.width ?? 200;
    const h = node.height ?? 120;
    r.transform.x = (node.x ?? 0) + w / 2 - comp.width / 2;
    r.transform.y = (node.y ?? 0) + h / 2 - comp.height / 2;
    r.transform.width = w;
    r.transform.height = h;
    if (node.cornerRadius) r.cornerRadius = Math.min(100, node.cornerRadius);
    if (node.fillHex) r.fill.color = node.fillHex.replace(/^#/, '');
    return r;
  };

  comp.shots[0].layers = (frame.children ?? []).map(convert);
  return comp;
}
