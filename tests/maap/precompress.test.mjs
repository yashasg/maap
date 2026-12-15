import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

test('precompresses only immutable scripts and styles, retaining originals', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'maap-static-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const chunks = join(cwd, '.next/static/chunks');
  mkdirSync(chunks, { recursive: true });
  mkdirSync(join(cwd, 'public'));
  writeFileSync(join(cwd, 'public/script.js'), 'tracker');
  for (const file of ['app.js', 'styles.css']) writeFileSync(join(chunks, file), file);
  execFileSync(
    process.execPath,
    [fileURLToPath(new URL('../../scripts/precompress.mjs', import.meta.url))],
    { cwd },
  );
  assert.deepEqual(readdirSync(join(cwd, 'public')), ['script.js']);
  for (const file of ['app.js', 'styles.css']) {
    const path = join(chunks, file);
    assert.equal(readFileSync(path, 'utf8'), file);
    assert.equal(gunzipSync(readFileSync(`${path}.gz`)).toString(), file);
    assert.equal(brotliDecompressSync(readFileSync(`${path}.br`)).toString(), file);
  }
});
