// Bundles the page and places the encryption module next to it.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('dist/pkg', { recursive: true });
await build({ entryPoints: ['app.js'], bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: 'dist/app.js', define: { global: 'globalThis' }, logLevel: 'error' });
copyFileSync('index.html', 'dist/index.html');
copyFileSync('node_modules/@matrix-org/matrix-sdk-crypto-wasm/pkg/matrix_sdk_crypto_wasm_bg.wasm', 'dist/pkg/matrix_sdk_crypto_wasm_bg.wasm');
