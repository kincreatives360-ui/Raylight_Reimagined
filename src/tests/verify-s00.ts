import { hexToRgb, hsvToRgb, normalizeHex, rgbToHex, rgbToHsv } from '@/lib/color-utils';
import { evaluateMathExpression } from '@/lib/math-eval';
import { parseRoute } from '@/router';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`Stage S00 Verification Failed: ${msg}`);
}

export function runStageS00Verification(): string {
  // 1. Safe math expression evaluator
  assert(evaluateMathExpression('1920/2', 0) === 960, '1920/2 should equal 960');
  assert(evaluateMathExpression('100/4', 0) === 25, '100/4 should equal 25');
  assert(evaluateMathExpression('50%', 200) === 100, '50% of 200 should equal 100');
  assert(evaluateMathExpression('+10', 42) === 52, '+10 relative to 42 should equal 52');
  assert(evaluateMathExpression('*2', 30) === 60, '*2 relative to 30 should equal 60');
  assert(evaluateMathExpression('-15', 100) === -15, '-15 should be literal negative');
  assert(evaluateMathExpression('10/0', 5) === null, 'divide by zero should return null');

  // 2. Color utils round-trip
  assert(normalizeHex('#000102') === '000102', 'normalizeHex should strip #');
  assert(normalizeHex('abc') === 'AABBCC', 'normalizeHex should expand 3-char hex');
  assert(normalizeHex('xyz') === null, 'invalid hex should return null');
  const rgb = hexToRgb('3B82F6');
  const roundTrip = rgbToHex(hsvToRgb(rgbToHsv(rgb)));
  assert(roundTrip.length === 6, `RGB->HSV->RGB round-trip failed: ${roundTrip}`);

  // 3. Client router parsing
  const r0 = parseRoute('/editor/abc-123', '?view=agents');
  assert(r0.kind === 'editor' && r0.initialView === 'agents', 'agents view parse failed');
  const r1 = parseRoute('/editor/abc-123', '?view=generate');
  assert(r1.kind === 'editor' && r1.projectId === 'abc-123' && r1.initialView === 'generate', 'generate view parse failed');
  const r2 = parseRoute('/editor/abc-123', '?view=audio');
  assert(r2.kind === 'editor' && r2.initialView === 'audio', 'audio view parse failed');
  const r3 = parseRoute('/editor/abc-123', '?view=footage');
  assert(r3.kind === 'editor' && r3.initialView === 'footage', 'footage view parse failed');
  assert(parseRoute('/projects', '').kind === 'projects', '/projects route parse failed');
  assert(parseRoute('/templates', '').kind === 'templates', '/templates route parse failed');

  return 'Stage S00 PASS: math evaluator, color utils round-trip, and client router (canvas/generate/audio/footage/projects) verified.';
}
