import assert from 'node:assert/strict';
import { COMP_PRESETS, FRAME_RATES } from '@/components/inspector/CompInspectorPanel';

export function runStageS06Verification() {
  assert.equal(COMP_PRESETS.length, 14, 'all 14 observed Raylight Comp presets present');
  assert.equal(FRAME_RATES.length, 5, 'all 5 observed Frame Rates (24,25,30,50,60) present');
  assert.equal(COMP_PRESETS.find((p) => p.id === 'Landscape')?.w, 1920);
  assert.equal(COMP_PRESETS.find((p) => p.id === 'Story')?.h, 1920);
  return 'ALL STAGE S06 ASSERTIONS PASSED';
}
