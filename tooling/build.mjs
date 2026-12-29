#!/usr/bin/env node
// MCP 패키지용 esbuild 빌드 스크립트. 의존성까지 dist/index.js 하나로 묶는다.
// 패키지 폴더에서 실행: node ../../../tooling/build.mjs
import { build } from 'esbuild';
import { mkdir } from 'fs/promises';
import { dirname } from 'path';

const outfile = process.argv[2] ?? 'dist/index.js';
const outdir = dirname(outfile);

await mkdir(outdir, { recursive: true });

await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile,
  // CJS 모듈(dotenv, mssql 등)이 require()를 사용할 수 있도록 shim 주입
  banner: {
    js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
  },
});

console.log(`✅ build complete → ${outfile}`);
