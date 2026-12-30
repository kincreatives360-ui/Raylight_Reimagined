import type { ReactNode } from 'react';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface ModeControllerContext {
  isDesignMode: boolean;
  isAnimateMode: boolean;
  showBottomDock: boolean;
  showOffFrameGhosts: boolean;
  showKeyframeDiamonds: boolean;
  showFrameRateField: boolean;
  exportAriaLabel: 'Export image' | 'Export project';
}

/**
 * Enforces all 6 empirically observed behavioral rules between Raylight's
 * Design mode (`toolbar.mode.design`) and Animate mode (`toolbar.mode.animate`).
 */
export function useCanvasModeRules(inComp: boolean): ModeControllerContext {
  const canvasMode = useEditorUIStore((s) => s.canvasMode);
  const showTimeline = useEditorUIStore((s) => s.showTimeline);
  const previewMode = useEditorUIStore((s) => s.previewMode);

  const isDesignMode = canvasMode === 'design';
  const isAnimateMode = canvasMode === 'animate';

  return {
    isDesignMode,
    isAnimateMode,
    showBottomDock: inComp && isAnimateMode && showTimeline && !previewMode,
    showOffFrameGhosts: inComp && isDesignMode,
    showKeyframeDiamonds: inComp && isAnimateMode,
    showFrameRateField: !inComp || isAnimateMode,
    exportAriaLabel: !inComp || isDesignMode ? 'Export image' : 'Export project',
  };
}

export function ModeController({
  inComp,
  children,
}: {
  inComp: boolean;
  children: (rules: ModeControllerContext) => ReactNode;
}) {
  const rules = useCanvasModeRules(inComp);
  return <>{children(rules)}</>;
}
