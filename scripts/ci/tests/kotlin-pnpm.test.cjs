const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { withPnpm } = require('../kotlin-with-pnpm.cjs');

test('Kotlin provisions only a launcher for locked pnpm on the checked Node', async t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'shilling pnpm '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const version = require('../../../package.json').devDependencies.pnpm;
  await withPnpm(async env => {
    assert.equal(env.SHILLING_NODE, process.execPath);
    const root = env.KOTLIN_TOOLCHAIN_PNPM_DOWNLOAD_ROOT_URL;
    assert.equal(new URL(root).hostname, '127.0.0.1');
    const file = 'pnpm-' + process.platform + '-' + process.arch + '.tar.gz';
    const res = await fetch(root + '/v' + version + '/' + file);
    assert.equal(res.status, 200);
    const input = Buffer.from(await res.arrayBuffer());
    assert.equal(execFileSync('tar', ['-tzf', '-'], { input, encoding: 'utf8' }).trim(), 'pnpm');
    execFileSync('tar', ['-xzf', '-'], { input, cwd: dir });
    const launcher = path.join(dir, 'pnpm');
    assert.deepEqual(readFileSync(launcher), readFileSync(path.join(__dirname, '../pnpm')));
    assert.equal(execFileSync(launcher, ['--version'], { cwd: dir, env, encoding: 'utf8' }).trim(), version);

    // Fail closed on a new upstream pin. Never fall back to the bundled runtime.
    assert.equal((await fetch(root + '/v0.0.0/' + file)).status, 404);
  });
});
