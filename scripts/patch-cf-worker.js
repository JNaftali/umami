/**
 * Post-build patch for Cloudflare Worker deployment.
 *
 * Turbopack compiles WASM imports using `compileWebAssemblyFromPath`, which
 * calls `readWebAssemblyAsResponse` (Node.js fs.createReadStream). This is
 * not available in Cloudflare Workers. This script patches handler.mjs to
 * use a static WASM import instead, which Wrangler bundles as a native
 * WebAssembly module binding.
 */

import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { glob } from 'node:fs/promises';

const PROJECT_ROOT = resolve(import.meta.dirname, '..');
const CHUNKS_DIR = join(PROJECT_ROOT, '.next/server/chunks');
const SERVER_FN_DIR = join(PROJECT_ROOT, '.open-next/server-functions/default');
const HANDLER_PATH = join(SERVER_FN_DIR, 'handler.mjs');

// Find the Prisma query engine WASM file in the Turbopack chunks
async function findWasmFile() {
  for await (const entry of glob('*query_engine_bg*.wasm', { cwd: CHUNKS_DIR })) {
    return join(CHUNKS_DIR, entry);
  }
  return null;
}

const wasmSrc = await findWasmFile();
if (!wasmSrc) {
  console.error('Could not find Prisma WASM file in', CHUNKS_DIR);
  process.exit(1);
}

const WASM_OUTPUT_NAME = 'prisma-query-engine.wasm';
const wasmDest = join(SERVER_FN_DIR, WASM_OUTPUT_NAME);
copyFileSync(wasmSrc, wasmDest);
console.log(`Copied WASM: ${wasmSrc} → ${wasmDest}`);

let handler = readFileSync(HANDLER_PATH, 'utf8');

// 1. Prepend static WASM import so Wrangler bundles it as a native module binding
const WASM_IMPORT = `import __prismaQueryEngineWasm from './${WASM_OUTPUT_NAME}';\n`;
if (!handler.includes(WASM_IMPORT.trim())) {
  handler = WASM_IMPORT + handler;
  console.log('Added static WASM import to handler.mjs');
}

// 2. Replace Turbopack's Node.js-specific compileWebAssemblyFromPath with a
//    Cloudflare-compatible version that returns the pre-imported WASM module.
const OLD_FN =
  'compileWebAssemblyFromPath(path3){let response=readWebAssemblyAsResponse(path3);return await WebAssembly.compileStreaming(response)}';
const NEW_FN =
  'compileWebAssemblyFromPath(path3){return Promise.resolve(__prismaQueryEngineWasm)}';

if (handler.includes(OLD_FN)) {
  handler = handler.replaceAll(OLD_FN, NEW_FN);
  console.log('Patched compileWebAssemblyFromPath in handler.mjs');
} else {
  console.warn('WARNING: Could not find compileWebAssemblyFromPath to patch — it may have changed');
}

writeFileSync(HANDLER_PATH, handler);
console.log('Done patching handler.mjs');
