import assert from 'node:assert/strict';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export function verifyCameraViewMode(): void {
  const ui = () => useEditorUIStore.getState();
  const document = useDocumentStore.getState().document;
  const history = useDocumentStore.getState().history;

  ui().setActiveComp('camera-test-comp');
  assert.equal(ui().cameraViewMode, 'authored');
  ui().setActiveTool('orbit');
  assert.equal(ui().cameraViewMode, 'free-inspection');
  ui().setCameraHandleDragging(true);
  ui().returnToAuthoredCamera();
  assert.equal(ui().cameraViewMode, 'authored', 'the view toggle returns to the active camera');
  assert.equal(ui().cameraHandleDragging, false, 'view changes clear camera-handle drag ownership');
  ui().setActiveTool('orbit');
  assert.equal(ui().cameraViewMode, 'free-inspection', 'the Orbit tool enters editor/orbit view');
  ui().setFreeOrbit({ yawDeg: 0, pitchDeg: 0, preset: 'Front' });
  assert.equal(ui().cameraViewMode, 'free-inspection', 'zero angles retain inspection');
  ui().setFreeOrbit({ yawDeg: 32, pitchDeg: -12 });
  ui().setActiveTool('hand');
  assert.equal(ui().cameraViewMode, 'free-inspection', 'switching tools preserves inspection');
  ui().selectCameraMove('move-1');
  assert.equal(ui().cameraViewMode, 'move-edit');
  assert.deepEqual(ui().freeOrbit, { yawDeg: 0, pitchDeg: 0, preset: null });
  ui().setCameraFrameScope('start');
  ui().setActiveTool('orbit');
  assert.equal(ui().cameraViewMode, 'move-edit');
  ui().escapeSelection();
  assert.equal(ui().activeTool, 'select');
  assert.equal(ui().selectedCameraMoveId, 'move-1');
  ui().escapeSelection();
  assert.equal(ui().cameraViewMode, 'authored');
  assert.equal(ui().selectedCameraMoveId, null);
  assert.equal(ui().cameraFrameScope, 'both');
  ui().selectCameraMove('move-owned', 'shot-owned');
  assert.equal(ui().selectedCameraMoveShotId, 'shot-owned');
  ui().setFreeOrbit({ yawDeg: 0, pitchDeg: 0 });
  ui().setViewportPan({ panX: 42, panY: -10 });
  ui().returnToAuthoredCamera();
  assert.deepEqual(ui().viewportPan, { panX: 0, panY: 0 });
  assert.equal(ui().selectedCameraMoveShotId, null);

  const otherSelections = [
    () => ui().selectLayer('layer'),
    () => ui().selectBlock('block'),
    () => ui().selectLight('light'),
    () => ui().selectRoom(),
    () => ui().selectShot('shot'),
    () => ui().rangeSelectLayers(['layer'], 'layer'),
    () => ui().clearSelection(),
    () => ui().selectCameraMove(null),
  ];
  for (const select of otherSelections) {
    ui().selectCameraMove('move-2');
    select();
    assert.equal(ui().cameraViewMode, 'authored');
    assert.equal(ui().selectedCameraMoveId, null);
  }
  ui().returnToAuthoredCamera();
  ui().setActiveTool('orbit');
  ui().setFreeOrbit({ yawDeg: 20, pitchDeg: 10 });
  ui().escapeSelection();
  assert.equal(ui().cameraViewMode, 'authored');
  assert.equal(ui().activeTool, 'select');
  ui().setFreeOrbit({ yawDeg: 20, pitchDeg: 10 });
  ui().escapeSelection();
  assert.equal(ui().cameraViewMode, 'authored', 'Escape exits inspection with another tool active');
  ui().selectCameraMove('move-3');
  ui().setActiveShot('shot-2');
  assert.equal(ui().cameraViewMode, 'authored');
  ui().selectCameraMove('move-4');
  ui().setCanvasMode('design');
  assert.equal(ui().cameraViewMode, 'authored');
  assert.equal(ui().selectedCameraMoveId, null);
  ui().setCanvasMode('animate');
  ui().setFreeOrbit({ yawDeg: 5, pitchDeg: 6 });
  ui().setActiveComp(null);
  assert.equal(ui().cameraViewMode, 'authored');
  assert.equal(useDocumentStore.getState().document, document, 'view changes never mutate the document');
  assert.equal(useDocumentStore.getState().history, history, 'view changes never create undo entries');
}
