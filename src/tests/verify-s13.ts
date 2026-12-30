import { parseCubeLut, sampleCubeLut } from '@/engine/postfx/lut-parser';
import {
  PRIMARY_GRADE_FRAGMENT_SHADER,
  applyFullGradeToRgba,
  buildCurvesLutData,
} from '@/engine/postfx/shaders/grading/primary-grade.glsl';
import { evaluateCameraAtTime } from '@/engine/webgl/CameraController';
import { analyzePixelsForScopes } from '@/engine/video/scope-analyzer';
import { createAnimationBlock } from '@/model/factories';
import { createDefaultGrade, isGradeModified, useVideoGradeStore } from '@/stores/video-grade-store';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`Stage S13 Verification Failed: ${msg}`);
}

export function runStageS13Verification(): string {
  // 1. WebGL2 GLSL3 grading shader & 256x1 curves LUT builder
  assert(PRIMARY_GRADE_FRAGMENT_SHADER.includes('acesToneMap'), 'Missing ACES tone map in primary shader');
  assert(PRIMARY_GRADE_FRAGMENT_SHADER.includes('sampler3D tLut3D'), 'Missing WebGL2 sampler3D LUT in primary shader');
  const curveLut = buildCurvesLutData(createDefaultGrade().curves);
  assert(curveLut.length === 256 * 4 && curveLut[0] === 0 && curveLut[255 * 4] === 255, 'Curves 256x1 LUT endpoints mismatch');

  // 1b. 3D Camera animation evaluation (P0-1)
  const camBlock = createAnimationBlock('position', 0, 2);
  camBlock.values = { x: 100, y: -50, z: -200 };
  const camStart = evaluateCameraAtTime({ position: { x: 0, y: 0, z: 1800 }, target: { x: 0, y: 0, z: 0 }, animations: [camBlock] }, 0);
  const camEnd = evaluateCameraAtTime({ position: { x: 0, y: 0, z: 1800 }, target: { x: 0, y: 0, z: 0 }, animations: [camBlock] }, 2);
  assert(Math.abs(camStart.offsetX - 100) < 1e-3 && Math.abs(camEnd.offsetX) < 1e-3, 'Camera settle-into-rest animation evaluation failed');

  // 2. .cube 3D LUT parser & trilinear lookup (2x2x2 identity LUT)
  const sampleCube = [
    'TITLE "Identity 2x2x2"',
    'LUT_3D_SIZE 2',
    '0.0 0.0 0.0',
    '1.0 0.0 0.0',
    '0.0 1.0 0.0',
    '1.0 1.0 0.0',
    '0.0 0.0 1.0',
    '1.0 0.0 1.0',
    '0.0 1.0 1.0',
    '1.0 1.0 1.0',
  ].join('\n');
  const lut = parseCubeLut(sampleCube);
  assert(lut.size === 2 && lut.title === 'Identity 2x2x2', 'LUT header parse failed');
  const [r, g, b] = sampleCubeLut(lut, 0.5, 0.25, 0.75);
  assert(
    Math.abs(r - 0.5) < 1e-5 && Math.abs(g - 0.25) < 1e-5 && Math.abs(b - 0.75) < 1e-5,
    `Trilinear LUT lookup mismatch: ${r},${g},${b}`,
  );

  // 3. Full pixel grading pipeline (Wheels + Curves + .cube LUT + Tone Mapping + Bypass)
  const buf = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = 200;
    buf[i + 1] = 100;
    buf[i + 2] = 50;
    buf[i + 3] = 255;
  }
  const bypassOut = applyFullGradeToRgba(buf, { ...createDefaultGrade(), exposure: 2 }, true);
  assert(bypassOut[0] === 200 && bypassOut[1] === 100 && bypassOut[2] === 50, 'Bypass pixel output must be identical');
  const gradedOut = applyFullGradeToRgba(
    buf,
    {
      ...createDefaultGrade(),
      exposure: 1.0,
      wheelsEnabled: true,
      gain: { x: 0.4, y: -0.2, luma: 10 },
      curvesEnabled: true,
      lutEnabled: true,
      parsedLut: lut,
      toneMapping: 'ACES',
    },
    false,
  );
  assert(gradedOut[0] !== buf[0] || gradedOut[1] !== buf[1], 'Full grade pipeline must transform pixel RGB');

  // 4. Scope analyzer (Parade, Vectorscope, Histogram)
  const scopes = analyzePixelsForScopes(buf, 16, 16, 16);
  assert(scopes.histR[200] === 256 && scopes.histG[100] === 256 && scopes.histB[50] === 256, 'Histogram bin count mismatch');
  assert(scopes.vectorPoints.length > 0, 'Vectorscope points empty');

  // 5. Video grade store patch/copy/paste/reset & keyframes
  const store = useVideoGradeStore.getState();
  store.patchGrade('shot:s1', { exposure: 0.75, temp: 15, wheelsEnabled: true });
  assert(isGradeModified(useVideoGradeStore.getState().getGrade('shot:s1')) === true, 'Grade should be marked modified');
  useVideoGradeStore.getState().copyGrade('shot:s1');
  useVideoGradeStore.getState().pasteGrade('shot:s2');
  assert(useVideoGradeStore.getState().getGrade('shot:s2').exposure === 0.75, 'Copy/Paste grade failed');
  useVideoGradeStore.getState().resetGrade('shot:s2');
  assert(isGradeModified(useVideoGradeStore.getState().getGrade('shot:s2')) === false, 'Reset grade failed');

  const added = useVideoGradeStore.getState().toggleGradeKeyframe('shot:s1', 'exposure', 1.25);
  assert(added === true && (useVideoGradeStore.getState().keyframesByKey['shot:s1']?.exposure?.length ?? 0) === 1, 'Grade keyframe add failed');
  const removed = useVideoGradeStore.getState().toggleGradeKeyframe('shot:s1', 'exposure', 1.25);
  assert(removed === false && (useVideoGradeStore.getState().keyframesByKey['shot:s1']?.exposure?.length ?? 0) === 0, 'Grade keyframe remove failed');

  return 'ALL STAGE S13 ASSERTIONS PASSED (.cube 3D LUT parser, full pixel grade pipeline, Parade/Vectorscope/Histogram scopes, keyframes, copy/paste/reset)';
}
