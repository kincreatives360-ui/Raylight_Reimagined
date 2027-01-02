import { create } from 'zustand';
import type { BottomPanelMode, CanvasMode, LayerNode, WorkspaceId } from '@/model/project-document';
import type { EvaluatedCamera } from '@/engine/webgl/camera-evaluation';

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
  | 'place-spot'
  | 'place-point'
  | 'place-area'
  | 'place-sun'
  | 'eyedropper';

export type SidebarTab = 'file' | 'assets' | 'agent' | 'insert';
export type RightPanelMode = 'inspector' | 'version-history' | 'comments';
/** Transient viewport ownership. Camera moves themselves remain in the document. */
export type CameraViewMode = 'authored' | 'free-inspection' | 'move-edit';

const REST_ORBIT = { yawDeg: 0, pitchDeg: 0, preset: null };
const REST_PAN = { panX: 0, panY: 0 };

function withoutMoveEdit(mode: CameraViewMode): CameraViewMode {
  return mode === 'move-edit' ? 'authored' : mode;
}

export interface EditorUIState {
  activeWorkspace: WorkspaceId;
  activeCompId: string | null;
  activeShotId: string | null;
  selectedShotId: string | null;
  focusedGroupId: string | null;
  collapsedTimelineIds: string[];
  selectedLayerIds: string[];
  selectedBlockIds: string[];
  selectedLightId: string | null;
  selectedRoom: boolean;
  selectedCameraMoveId: string | null;
  cameraFrameScope: 'both' | 'start' | 'end';
  cameraViewMode: CameraViewMode;
  freeOrbit: { yawDeg: number; pitchDeg: number; preset: string | null; absoluteAngles?: boolean; relativeToYawDeg?: number; relativeToPitchDeg?: number };
  pinnedCamera: EvaluatedCamera | null;
  viewportPan: { panX: number; panY: number };
  cameraHandleDragging: boolean;
  selectedCameraMoveShotId: string | null;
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
  toggleTimelineCollapse: (id: string) => void;
  selectLayer: (layerId: string, opts?: { additive?: boolean }) => void;
  rangeSelectLayers: (orderedIds: string[], targetId: string) => void;
  selectBlock: (blockId: string, opts?: { additive?: boolean }) => void;
  selectLight: (lightId: string | null) => void;
  selectRoom: () => void;
  selectCameraMove: (moveId: string | null, shotId?: string) => void;
  setViewportPan: (pan: { panX: number; panY: number }) => void;
  setCameraHandleDragging: (dragging: boolean) => void;
  setCameraFrameScope: (scope: 'both' | 'start' | 'end') => void;
  cycleCameraFrameScope: () => 'start' | 'end';
  setFreeOrbit: (orbit: { yawDeg: number; pitchDeg: number; preset?: string | null; absoluteAngles?: boolean; relativeToYawDeg?: number; relativeToPitchDeg?: number }) => void;
  toggleOrbitPin: (camera: EvaluatedCamera) => void;
  returnToAuthoredCamera: () => void;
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
  collapsedTimelineIds: [],
  selectedLayerIds: [],
  selectedBlockIds: [],
  selectedLightId: null,
  selectedRoom: false,
  selectedCameraMoveId: null, selectedCameraMoveShotId: null,
  cameraFrameScope: 'both',
  cameraViewMode: 'authored',
  freeOrbit: REST_ORBIT,
  pinnedCamera: null,
  viewportPan: REST_PAN,
  cameraHandleDragging: false,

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
      selectedCameraMoveId: null, selectedCameraMoveShotId: null,
      cameraFrameScope: 'both',
      cameraViewMode: 'authored',
      freeOrbit: REST_ORBIT,
      pinnedCamera: null,
      viewportPan: REST_PAN,
      cameraHandleDragging: false,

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
      selectedCameraMoveId: null, selectedCameraMoveShotId: null,
      cameraViewMode: 'authored',
      freeOrbit: REST_ORBIT,
      pinnedCamera: null,
      viewportPan: REST_PAN,
      cameraHandleDragging: false,

      cameraFrameScope: 'both',
    })),

  selectShot: (selectedShotId) =>
    set((state) => ({
      selectedShotId,
      selectedLayerIds: [],
      selectedBlockIds: [],
      selectedLightId: null,
      selectedRoom: false,
      selectedCameraMoveId: null, selectedCameraMoveShotId: null,
      cameraViewMode: withoutMoveEdit(state.cameraViewMode),
      cameraFrameScope: 'both',
    })),

  setFocusedGroupId: (focusedGroupId) => set({ focusedGroupId }),

  toggleTimelineCollapse: (id) =>
    set((state) => ({
      collapsedTimelineIds: state.collapsedTimelineIds.includes(id)
        ? state.collapsedTimelineIds.filter((item) => item !== id)
        : [...state.collapsedTimelineIds, id],
    })),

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
          selectedCameraMoveId: null, selectedCameraMoveShotId: null,
          cameraViewMode: withoutMoveEdit(state.cameraViewMode),
          cameraFrameScope: 'both',
        };
      }
      return {
        selectedShotId: null,
        selectedLayerIds: [layerId],
        selectedBlockIds: [],
        selectedLightId: null,
        selectedRoom: false,
        selectedCameraMoveId: null, selectedCameraMoveShotId: null,
        cameraViewMode: withoutMoveEdit(state.cameraViewMode),
        cameraFrameScope: 'both',
      };
    }),

  rangeSelectLayers: (orderedIds, targetId) =>
    set((state) => {
      const anchor = state.selectedLayerIds[state.selectedLayerIds.length - 1];
      const a = orderedIds.indexOf(anchor);
      const b = orderedIds.indexOf(targetId);
      if (a === -1 || b === -1) return {
        selectedLayerIds: [targetId], selectedShotId: null, selectedBlockIds: [],
        selectedLightId: null, selectedRoom: false, selectedCameraMoveId: null, selectedCameraMoveShotId: null,
        cameraViewMode: withoutMoveEdit(state.cameraViewMode), cameraFrameScope: 'both',
      };
      const [start, end] = a < b ? [a, b] : [b, a];
      return {
        selectedShotId: null,
        selectedLayerIds: orderedIds.slice(start, end + 1),
        selectedBlockIds: [],
        selectedLightId: null,
        selectedRoom: false,
        selectedCameraMoveId: null, selectedCameraMoveShotId: null,
        cameraViewMode: withoutMoveEdit(state.cameraViewMode),
        cameraFrameScope: 'both',
      };
    }),

  selectBlock: (blockId, opts) =>
    set((state) => ({
      selectedBlockIds: opts?.additive
        ? state.selectedBlockIds.includes(blockId)
          ? state.selectedBlockIds.filter((id) => id !== blockId)
          : [...state.selectedBlockIds, blockId]
        : [blockId],
      selectedCameraMoveId: null, selectedCameraMoveShotId: null,
      cameraViewMode: withoutMoveEdit(state.cameraViewMode),
      cameraFrameScope: 'both',
      inspectorTab: 'animate',
    })),

  selectLight: (selectedLightId) =>
    set((state) => ({ selectedShotId: null, selectedLightId, selectedRoom: false, selectedCameraMoveId: null, selectedCameraMoveShotId: null, selectedLayerIds: [], selectedBlockIds: [], cameraViewMode: withoutMoveEdit(state.cameraViewMode), cameraFrameScope: 'both' })),

  selectRoom: () =>
    set((state) => ({ selectedShotId: null, selectedRoom: true, selectedLightId: null, selectedCameraMoveId: null, selectedCameraMoveShotId: null, selectedLayerIds: [], selectedBlockIds: [], cameraViewMode: withoutMoveEdit(state.cameraViewMode), cameraFrameScope: 'both' })),

  selectCameraMove: (selectedCameraMoveId, shotId) =>
    set((state) => ({
      selectedShotId: null,
      selectedCameraMoveId,
      selectedCameraMoveShotId: selectedCameraMoveId
        ? shotId ?? (selectedCameraMoveId === state.selectedCameraMoveId ? state.selectedCameraMoveShotId : null)
        : null,
      cameraViewMode: selectedCameraMoveId ? 'move-edit' : withoutMoveEdit(state.cameraViewMode),
      freeOrbit: selectedCameraMoveId ? REST_ORBIT : state.freeOrbit,
      pinnedCamera: selectedCameraMoveId ? null : state.pinnedCamera,
      viewportPan: selectedCameraMoveId ? REST_PAN : state.viewportPan,
      cameraFrameScope: 'both',
      selectedLightId: null,
      selectedRoom: false,
      selectedLayerIds: [],
      selectedBlockIds: [],
    })),

  setCameraFrameScope: (cameraFrameScope) => set({ cameraFrameScope }),
  setViewportPan: (viewportPan) => set({ viewportPan }),
  setCameraHandleDragging: (cameraHandleDragging) => set({ cameraHandleDragging }),

  cycleCameraFrameScope: () => {
    const cur = get().cameraFrameScope;
    const next: 'start' | 'end' = cur === 'start' ? 'end' : 'start';
    set({ cameraFrameScope: next });
    return next;
  },

  setFreeOrbit: ({ yawDeg, pitchDeg, preset = null, absoluteAngles, relativeToYawDeg, relativeToPitchDeg }) =>
    set((state) => ({
      cameraViewMode: 'free-inspection',
      selectedCameraMoveId: null, selectedCameraMoveShotId: null,
      cameraFrameScope: 'both',
      freeOrbit: { yawDeg, pitchDeg, preset,
        ...(absoluteAngles ? { absoluteAngles: true, relativeToYawDeg: relativeToYawDeg ?? 0, relativeToPitchDeg: relativeToPitchDeg ?? 0 } : {}) },
      pinnedCamera: state.cameraViewMode === 'free-inspection' ? state.pinnedCamera : null,
    })),

  toggleOrbitPin: (camera) => set((state) => state.cameraViewMode === 'free-inspection'
    ? { pinnedCamera: state.pinnedCamera ? null : { ...camera } }
    : state),

  returnToAuthoredCamera: () =>
    set({
      cameraViewMode: 'authored', freeOrbit: REST_ORBIT, selectedCameraMoveId: null, selectedCameraMoveShotId: null,
      pinnedCamera: null,
      cameraFrameScope: 'both', activeTool: 'select',
      viewportPan: REST_PAN,
      cameraHandleDragging: false,
    }),

  setVectorEditLayerId: (vectorEditLayerId) => set({ vectorEditLayerId }),
  setEditingDofEffectId: (editingDofEffectId) => set({ editingDofEffectId }),

  clearSelection: () =>
    set((state) => ({ selectedShotId: null, selectedLayerIds: [], selectedBlockIds: [], selectedLightId: null, selectedRoom: false, selectedCameraMoveId: null, selectedCameraMoveShotId: null, vectorEditLayerId: null, cameraViewMode: withoutMoveEdit(state.cameraViewMode), cameraFrameScope: 'both' })),

  /**
   * Unwinds Raylight's observed Escape hierarchy:
   * AnimationBlock -> Layer/Light/Room/CameraMove -> Shot selection -> FreeOrbit -> Shot drill-down -> Comp -> Infinite Canvas
   */
  escapeSelection: () =>
    set((state) => {
      if (state.activeTool !== 'select') {
        return state.cameraViewMode === 'free-inspection'
          ? { activeTool: 'select', cameraViewMode: 'authored', freeOrbit: REST_ORBIT, pinnedCamera: null, viewportPan: REST_PAN, cameraHandleDragging: false }
          : { activeTool: 'select' };
      }
      if (state.vectorEditLayerId) return { vectorEditLayerId: null };
      if (state.editingDofEffectId) return { editingDofEffectId: null };
      if (state.selectedBlockIds.length > 0) return { selectedBlockIds: [] };
      if (state.selectedLayerIds.length > 0 || state.selectedLightId || state.selectedRoom || state.selectedCameraMoveId) {
        return {
          selectedLayerIds: [], selectedLightId: null, selectedRoom: false, selectedCameraMoveId: null, selectedCameraMoveShotId: null,
          cameraViewMode: withoutMoveEdit(state.cameraViewMode), cameraFrameScope: 'both',
        };
      }
      if (state.selectedShotId) return { selectedShotId: null };
      if (state.cameraViewMode === 'free-inspection') {
        return { cameraViewMode: 'authored', freeOrbit: REST_ORBIT, pinnedCamera: null, viewportPan: REST_PAN, cameraHandleDragging: false };
      }
      if (state.focusedGroupId) return { focusedGroupId: null };
      if (state.activeShotId) return { activeShotId: null };
      if (state.activeCompId) return { activeCompId: null };
      return state;
    }),

  setActiveTool: (activeTool) => set((state) => {
    if (activeTool === 'orbit' && state.cameraViewMode === 'authored') {
      return { activeTool, cameraViewMode: 'free-inspection', freeOrbit: REST_ORBIT, pinnedCamera: null };
    }
    return { activeTool };
  }),

  setCanvasMode: (canvasMode) =>
    set((state) => ({
      canvasMode,
      activeShotId: canvasMode === 'design' ? null : state.activeShotId,
      selectedCameraMoveId: canvasMode === 'design' ? null : state.selectedCameraMoveId,
      cameraViewMode: canvasMode === 'design' ? 'authored' : state.cameraViewMode,
      freeOrbit: canvasMode === 'design' ? REST_ORBIT : state.freeOrbit,
      pinnedCamera: canvasMode === 'design' ? null : state.pinnedCamera,
      viewportPan: canvasMode === 'design' ? REST_PAN : state.viewportPan,
      cameraHandleDragging: canvasMode === 'design' ? false : state.cameraHandleDragging,
      selectedCameraMoveShotId: canvasMode === 'design' ? null : state.selectedCameraMoveShotId,
      cameraFrameScope: canvasMode === 'design' ? 'both' : state.cameraFrameScope,
      focusedGroupId: canvasMode === 'design' ? null : state.focusedGroupId,
      inspectorTab: canvasMode === 'design' ? 'design' : state.inspectorTab,
      activeTool: canvasMode === 'design' && (state.activeTool === 'animate' || state.activeTool === 'orbit') ? 'select' : state.activeTool,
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
