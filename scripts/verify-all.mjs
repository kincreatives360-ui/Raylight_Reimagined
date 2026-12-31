import { createServer } from 'vite';

const TOTAL_STAGES = 15;

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

let failed = 0;

try {
  for (let i = 0; i < TOTAL_STAGES; i++) {
    const id = String(i).padStart(2, '0');
    const mod = await server.ssrLoadModule(`/src/tests/verify-s${id}.ts`);
    const fnName = `runStageS${id}Verification`;
    const run = mod[fnName];
    if (typeof run !== 'function') {
      console.error(`S${id}: FAIL — missing export ${fnName}`);
      failed++;
      continue;
    }
    const result = await run();
    const ok = result?.ok !== false && (result?.failed ?? 0) === 0;
    console.log(`S${id}:`, JSON.stringify(result));
    if (!ok) failed++;
  }
} finally {
  await server.close();
}

if (failed > 0) {
  console.error(`\nVerification failed: ${failed} of ${TOTAL_STAGES} stage suites failed.`);
  process.exit(1);
}

console.log(`\nAll ${TOTAL_STAGES} stage verification suites (S00-S14) passed.`);
