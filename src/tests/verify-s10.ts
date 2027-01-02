import { RAYLIGHT_COMMANDS } from '@/data/commands';
import { resolveExportDimensions } from '@/engine/export/video-exporter';
import { importFigmaFrame } from '@/importers/figma-importer';
import { createDefaultComp } from '@/model/factories';
import { isCloudProCodec } from '@/services/cloud-render';
import { verifyMilestoneFReusableSystemsAndImport } from '@/tests/verify-milestone-f';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`Stage S10 Verification Failed: ${msg}`);
}

export function runStageS10Verification(): string {
  // 1. Command Menu catalog (at least 37 Raylight commands)
  assert(
    RAYLIGHT_COMMANDS.length >= 37,
    `Expected >= 37 commands, got ${RAYLIGHT_COMMANDS.length}`,
  );
  const commandIds = new Set(RAYLIGHT_COMMANDS.map((c) => c.id));
  assert(commandIds.size === RAYLIGHT_COMMANDS.length, 'Command IDs must be unique');
  assert(commandIds.has('command.export-mp4'), 'Missing command.export-mp4');
  assert(commandIds.has('command.keyboard-shortcuts'), 'Missing command.keyboard-shortcuts');
  assert(commandIds.has('command.editor-settings'), 'Missing command.editor-settings');

  // 2. Export resolution math (16:9 comp)
  const comp = createDefaultComp('Export Test');
  comp.width = 1920;
  comp.height = 1080;

  const d720 = resolveExportDimensions(comp, '720p');
  assert(d720.width === 1280 && d720.height === 720, `720p mismatch: ${d720.width}x${d720.height}`);

  const d1080 = resolveExportDimensions(comp, '1080p');
  assert(d1080.width === 1920 && d1080.height === 1080, `1080p mismatch: ${d1080.width}x${d1080.height}`);

  const d4k = resolveExportDimensions(comp, '4K');
  assert(d4k.width === 3840 && d4k.height === 2160, `4K mismatch: ${d4k.width}x${d4k.height}`);

  // 3. Cloud Pro Codec routing rules
  assert(isCloudProCodec('prores-422-hq', '1080p') === true, 'ProRes 422 HQ should route to cloud');
  assert(isCloudProCodec('prores-4444', '1080p') === true, 'ProRes 4444 should route to cloud');
  assert(isCloudProCodec('dnxhr-hqx', '1080p') === true, 'DNxHR HQX should route to cloud');
  assert(isCloudProCodec('standard-mp4', '4K') === true, '4K resolution should route to cloud');
  assert(isCloudProCodec('standard-mp4', '1080p') === false, 'Standard MP4 1080p should run in browser');
  assert(isCloudProCodec('vp9-10bit', '1080p') === false, 'VP9 10-bit 1080p should run in browser');

  // 4. Figma JSON -> Raylight CompNode/LayerNode importer
  const imported = importFigmaFrame({
    name: 'Hero Screen',
    type: 'FRAME',
    width: 1440,
    height: 900,
    children: [
      {
        name: 'Card BG',
        type: 'RECTANGLE',
        x: 100,
        y: 120,
        width: 400,
        height: 240,
        cornerRadius: 24,
        fillHex: '#2563EB',
      },
      {
        name: 'Headline',
        type: 'TEXT',
        x: 120,
        y: 150,
        width: 360,
        height: 48,
        characters: 'Ship Faster',
        fontSize: 42,
        fillHex: '#FFFFFF',
      },
      {
        name: 'Nested frame',
        type: 'FRAME',
        x: 650,
        y: 100,
        width: 500,
        height: 500,
        children: [
          { name: 'Nested card', type: 'RECTANGLE', x: 700, y: 150, width: 100, height: 80 },
        ],
      },
    ],
  });

  assert(imported.kind === 'screen', `Expected screen comp kind, got ${imported.kind}`);
  assert(imported.width === 1440 && imported.height === 900, 'Imported comp dimensions mismatch');
  assert(imported.shots[0].layers.length === 3, 'Expected 3 imported layers');
  assert(imported.shots[0].layers[0].type === 'rectangle', 'First layer should be rectangle');
  assert(imported.shots[0].layers[0].cornerRadius === 24, 'Corner radius should transfer');
  assert(imported.shots[0].layers[0].transform.x === -420, 'Shape is centered from its Figma top-left position');
  assert(imported.shots[0].layers[0].transform.y === -210, 'Shape vertical center is aligned to the Figma frame');
  assert(imported.shots[0].layers[1].type === 'text', 'Second layer should be text');
  assert(imported.shots[0].layers[1].typography?.text === 'Ship Faster', 'Text content should transfer');
  assert(imported.shots[0].layers[1].transform.x === -420, 'Text is centered from its Figma top-left position');
  assert(imported.shots[0].layers[2].type === 'group', 'Nested Figma frame imports as a group');
  assert(imported.shots[0].layers[2].children?.[0].name === 'Nested card', 'Nested frame children are retained');

  // 5. Milestone F — Components, Variants, Shared Styles, Variables & Expanded Figma Parity
  verifyMilestoneFReusableSystemsAndImport();

  return `Stage S10 PASS: ${RAYLIGHT_COMMANDS.length} commands, 720p/1080p/4K export dimensions, cloud/browser codec routing, and Figma frame importer verified.`;
}
