// Kotlin 0.15 expects a platform archive from an HTTP mirror. Serve only a
// launcher so pnpm runs on the checked Node instead of the standalone binary's
// embedded Node 26.12.1. Never replace files in the shared JetBrains cache.
const { execFileSync, spawn } = require('node:child_process');
const { once } = require('node:events');
const { createServer } = require('node:http');
const path = require('node:path');
const { isSupportedVersion } = require('./check-node-version.cjs');

async function withPnpm(run) {
  if (!isSupportedVersion(process.version)) throw new Error('Unsupported Node ' + process.version);
  const version = require('../../package.json').devDependencies.pnpm;
  const installed = require('../../node_modules/pnpm/package.json');
  if (installed.version !== version) throw new Error('Expected pnpm ' + version + '. Run npm ci.');
  const cli = path.resolve(__dirname, '../../node_modules/pnpm', installed.bin.pnpm);
  const archive = execFileSync('tar', ['-czf', '-', 'pnpm'], {
    cwd: __dirname, env: { ...process.env, COPYFILE_DISABLE: '1' },
  });
  const filename = '/v' + version + '/pnpm-' + process.platform + '-' + process.arch + '.tar.gz';
  const server = createServer((req, res) => {
    if (req.method !== 'GET' || req.url !== filename) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Length': archive.length, 'Content-Type': 'application/gzip' });
    res.end(archive);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await run({
      ...process.env,
      SHILLING_NODE: process.execPath,
      SHILLING_PNPM: cli,
      KOTLIN_TOOLCHAIN_PNPM_DOWNLOAD_ROOT_URL: 'http://127.0.0.1:' + server.address().port,
    });
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

if (require.main === module) {
  withPnpm(async env => {
    const child = spawn('./kotlin', process.argv.slice(2), { env, stdio: 'inherit' });
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal));
    const [code] = await once(child, 'close');
    process.exitCode = code ?? 1;
  }).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { withPnpm };
