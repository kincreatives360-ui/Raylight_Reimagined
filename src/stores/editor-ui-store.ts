import { create } from 'zustand';
import type { BottomPanelMode, CanvasMode, LayerNode, WorkspaceId } from '@/model/project-document';

export type ActiveTool =
  | 'select'
  | 'scale'
  | 'hand'
  | 'orbit'
  | 'tilt'
  | 'move'
  | 'cut'
  | 'split'
  | 'animate'
  | 'rectangle'
  | 'ellipse'
  | 'polygon'
  | 'line'
  | 'arrow'
  | 'text'
  | 'pen'
  | 'comment'
  | 'frame'
  | 'comp'
  | 'screen'
  | 'effects-layer'
  | 'eyedropper';

export type SidebarTab = 'file' | 'assets' | 'agent' | 'insert';
export type RightPanelMode = 'inspector' | 'version-history' | 'comments';

export interface EditorUIState {
  activeWorkspace: WorkspaceId;
  activeCompId: string | null;
  activeShotId: string | null;
  selectedShotId: string | null;
  focusedGroupId: string | null;
  selectedLayerIds: string[];
  selectedBlockIds: string[];
  selectedLightId: string | null;
  selectedRoom: boolean;
  selectedCameraMoveId: string | null;
  cameraFrameScope: 'both' | 'start' | 'end';
  freeOrbit: { yawDeg: number; pitchDeg: number; active: boolean; preset: string | null };
  vectorEditLayerId: string | null;
  editingDofEffectId: string | null;
  hoveredLayerId: string | null;
  activeTool: ActiveTool;
  canvasMode: CanvasMode;
  bottomPanel: BottomPanelMode;
  sidebarTab: SidebarTab;
  rightPanelMode: RightPanelMode;
  inspectorTab: 'design' | 'animate';
  showLeftSidebar: boolean;
  showRightSidebar: boolean;
  showTimeline: boolean;
  showCanvas: boolean;
  showCommentsOnCanvas: boolean;
  previewMode: boolean;
  canvasZoom: number;
  canvasPan: { x: number; y: number };
  clipboardLayers: LayerNode[];

  setActiveWorkspace: (ws: WorkspaceId) => void;
  setActiveComp: (compId: string | null) => void;
  setActiveShot: (shotId: string | null) => void;
  selectShot: (shotId: string | null) => void;
  setFocusedGroupId: (groupId: string | null) => void;
  selectLayer: (layerId: string, opts?: { additive?: boolean }) => void;
  rangeSelectLayers: (orderedIds: string[], targetId: string) => void;
  selectBlock: (blockId: string, opts?: { additive?: boolean }) => void;
  selectLight: (lightId: string | null) => void;
  selectRoom: () => void;
  selectCameraMove: (moveId: string | null) => void;
  setCameraFrameScope: (scope: 'both' | 'start' | 'end') => void;
  cycleCameraFrameScope: () => 'start' | 'end';
  setFreeOrbit: (orbit: { yawDeg: number; pitchDeg: number; active: boolean; preset?: string | null }) => void;
  resetFreeOrbit: () => void;
  setVectorEditLayerId: (layerId: string | null) => void;
  setEditingDofEffectId: (effectId: string | null) => void;
  clearSelection: () => void;
  escapeSelection: () => void;
  setActiveTool: (tool: ActiveTool) => void;
  setCanvasMode: (mode: CanvasMode) => void;
  setBottomPanel: (panel: BottomPanelMode) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  setRightPanelMode: (mode: RightPanelMode) => void;
  setInspectorTab: (tab: 'design' | 'animate') => void;
  setCanvasCamera: (camera: { zoom: number; pan: { x: number; y: number } }) => void;
  setCanvasZoom: (zoom: number) => void;
  togglePane: (pane: 'leftSidebar' | 'rightSidebar' | 'timeline' | 'canvas' | 'comments' | 'previewMode') => void;
  setClipboardLayers: (layers: LayerNode[]) => void;
}

export const useEditorUIStore = create<EditorUIState>((set, get) => ({
  activeWorkspace: 'canvas',
  activeCompId: null,
  activeShotId: null,
  selectedShotId: null,
  focusedGroupId: null,
  selectedLayerIds: [],
  selectedBlockIds: [],
  selectedLightId: null,
  selectedRoom: false,
  selectedCameraMoveId: null,
  cameraFrameScope: 'both',
  freeOrbit: { yawDeg: 0, pitchDeg: 0, active: false, preset: null },
  vectorEditLayerId: null,
  editingDofEffectId: null,
  hoveredLayerId: null,
  activeTool: 'select',
  canvasMode: 'animate',
  bottomPanel: 'timeline',
  sidebarTab: 'file',
  rightPanelMode: 'inspector',
  inspectorTab: 'design',
  showLeftSidebar: true,
  showRightSidebar: true,
  showTimeline: true,
  showCanvas: true,
  showCommentsOnCanvas: true,
  previewMode: false,
  canvasZoom: 0.2,
  canvasPan: { x: 0, y: 0 },
  clipboardLayers: [],

  setActiveWorkspace: (activeWorkspace) => set({ activeWorkspace }),

  setActiveComp: (activeCompId) =>
    set({
      activeCompId,
      activeShotId: null,
      selectedShotId: null,
      focusedGroupId: null,
      selectedLayerIds: [],
      selectedBlockIds: [],
      selectedLightId: null,
      selectedRoom: false,
      selectedCameraMoveId: null,
      cameraFrameScope: 'both',
      freeOrbit: { yawDeg: 0, pitchDeg: 0, active: false, preset: null },
    }),

  setActiveShot: (activeShotId) =>
    set((state) => ({
      activeShotId,
      selectedShotId: activeShotId ?? state.selectedShotId,
      focusedGroupId: null,
      selectedLayerIds: activeShotId ? [] : state.selectedLayerIds,
      selectedBlockIds: [],
      selectedLightId: null,
      selectedRoom: false,
      selectedCameraMoveId: null,
    })),

  selectShot: (selectedShotId) =>
    set({
      selectedShotId,
      selectedLayerIds: [],
      selectedBlockIds: [],
      selectedLightId: null,
      selectedRoom: false,
      selectedCameraMoveId: null,
    }),

  setFocusedGroupId: (focusedGroupId) => set({ focusedGroupId }),

  selectLayer: (layerId, opts) =>
    set((state) => {
      if (opts?.additive) {
        const exists = state.selectedLayerIds.includes(layerId);
        return {
          selectedShotId: null,
          selectedLayerIds: exists
            ? state.selectedLayerIds.filter((id) => id !== layerId)
            : [...state.selectedLayerIds, layerId],
          selectedBlockIds: [],
          selectedLightId: null,
          selectedRoom: false,
          selectedCameraMoveId: null,
        };
      }
      return {
        selectedShotId: null,
        selectedLayerIds: [layerId],
        selectedBlockIds: [],
        selectedLightId: null,
        selectedRoom: false,
        selectedCameraMoveId: null,
      };
    }),

  rangeSelectLayers: (orderedIds, targetId) =>
    set((state) => {
      const anchor = state.selectedLayerIds[state.selectedLayerIds.length - 1];
      const a = orderedIds.indexOf(anchor);
      const b = orderedIds.indexOf(targetId);
      if (a === -1 || b === -1) return { selectedLayerIds: [targetId] };
      const [start, end] = a < b ? [a, b] : [b, a];
      return {
        selectedShotId: null,
        selectedLayerIds: orderedIds.slice(start, end + 1),
        selectedBlockIds: [],
        selectedLightId: null,
        selectedRoom: false,
        selectedCameraMoveId: null,
      };
    }),

  selectBlock: (blockId, opts) =>
    set((state) => ({
      selectedBlockIds: opts?.additive
        ? state.selectedBlockIds.includes(blockId)
          ? state.selectedBlockIds.filter((id) => id !== blockId)
          : [...state.selectedBlockIds, blockId]
        : [blockId],
      selectedCameraMoveId: null,
      inspectorTab: 'animate',
    })),

  selectLight: (selectedLightId) =>
    set({ selectedShotId: null, selectedLightId, selectedRoom: false, selectedCameraMoveId: null, selectedLayerIds: [], selectedBlockIds: [] }),

  selectRoom: () =>
    set({ selectedShotId: null, selectedRoom: true, selectedLightId: null, selectedCameraMoveId: null, selectedLayerIds: [], selectedBlockIds: [] }),

  selectCameraMove: (selectedCameraMoveId) =>
    set({
      selectedShotId: null,
      selectedCameraMoveId,
      cameraFrameScope: 'both',
      selectedLightId: null,
      selectedRoom: false,
      selectedLayerIds: [],
      selectedBlockIds: [],
    }),

  setCameraFrameScope: (cameraFrameScope) => set({ cameraFrameScope }),

  cycleCameraFrameScope: () => {
    const cur = get().cameraFrameScope;
    const next: 'start' | 'end' = cur === 'start' ? 'end' : 'start';
    set({ cameraFrameScope: next });
    return next;
  },

  setFreeOrbit: ({ yawDeg, pitchDeg, active, preset = null }) =>
    set({ freeOrbit: { yawDeg, pitchDeg, active, preset } }),

  resetFreeOrbit: () =>
    set({ freeOrbit: { yawDeg: 0, pitchDeg: 0, active: false, preset: null } }),

  setVectorEditLayerId: (vectorEditLayerId) => set({ vectorEditLayerId }),
  setEditingDofEffectId: (editingDofEffectId) => set({ editingDofEffectId }),

  clearSelection: () =>
    set({ selectedShotId: null, selectedLayerIds: [], selectedBlockIds: [], selectedLightId: null, selectedRoom: false, selectedCameraMoveId: null, vectorEditLayerId: null }),

  /**
   * Unwinds Raylight's observed Escape hierarchy:
   * AnimationBlock -> Layer/Light/Room/CameraMove -> Shot selection -> FreeOrbit -> Shot drill-down -> Comp -> Infinite Canvas
   */
  escapeSelection: () =>
    set((state) => {
      if (state.activeTool !== 'select') return { activeTool: 'select' };
      if (state.vectorEditLayerId) return { vectorEditLayerId: null };
      if (state.editingDofEffectId) return { editingDofEffectId: null };
      if (state.selectedBlockIds.length > 0) return { selectedBlockIds: [] };
      if (state.selectedLayerIds.length > 0 || state.selectedLightId || state.selectedRoom || state.selectedCameraMoveId) {
        return { selectedLayerIds: [], selectedLightId: null, selectedRoom: false, selectedCameraMoveId: null };
      }
      if (state.selectedShotId) return { selectedShotId: null };
      if (state.freeOrbit.active) {
        return { freeOrbit: { yawDeg: 0, pitchDeg: 0, active: false, preset: null } };
      }
      if (state.focusedGroupId) return { focusedGroupId: null };
      if (state.activeShotId) return { activeShotId: null };
      if (state.activeCompId) return { activeCompId: null };
      return state;
    }),

  setActiveTool: (activeTool) => set({ activeTool }),

  setCanvasMode: (canvasMode) =>
    set((state) => ({
      canvasMode,
      activeShotId: canvasMode === 'design' ? null : state.activeShotId,
      focusedGroupId: canvasMode === 'design' ? null : state.focusedGroupId,
      inspectorTab: canvasMode === 'design' ? 'design' : state.inspectorTab,
      activeTool: canvasMode === 'design' && state.activeTool === 'animate' ? 'select' : state.activeTool,
    })),

  setBottomPanel: (bottomPanel) => set({ bottomPanel }),
  setSidebarTab: (sidebarTab) => set({ sidebarTab }),
  setRightPanelMode: (rightPanelMode) => set({ rightPanelMode }),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),

  setCanvasCamera: ({ zoom, pan }) =>
    set({
      canvasZoom: Math.min(16, Math.max(0.05, zoom)),
      canvasPan: pan,
    }),

  setCanvasZoom: (zoom) =>
    set({ canvasZoom: Math.min(16, Math.max(0.05, zoom)) }),

  togglePane: (pane) =>
    set((state) => {
      if (pane === 'leftSidebar') return { showLeftSidebar: !state.showLeftSidebar };
      if (pane === 'rightSidebar') return { showRightSidebar: !state.showRightSidebar };
      if (pane === 'timeline') return { showTimeline: !state.showTimeline };
      if (pane === 'canvas') return { showCanvas: !state.showCanvas };
      if (pane === 'comments') return { showCommentsOnCanvas: !state.showCommentsOnCanvas };
      return { previewMode: !state.previewMode };
    }),

  setClipboardLayers: (clipboardLayers) => set({ clipboardLayers }),
}));
