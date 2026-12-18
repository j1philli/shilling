const minimums = { 22: [24, 0], 24: [24, 0], 26: [15, 1] };

function isSupportedVersion(version) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) return false;
  const [major, minor, patch] = match.slice(1).map(Number);
  const minimum = minimums[major];
  return Boolean(minimum && (minor > minimum[0] || (minor === minimum[0] && patch >= minimum[1])));
}

if (require.main === module) {
  if (!isSupportedVersion(process.version)) {
    console.error(`FAIL: Node.js ${process.version}; install 22.24.0+, 24.24.0+, or 26.15.1+ on the corresponding release line (December 2026 security fixes).`);
    process.exitCode = 1;
  } else {
    console.log(`OK: Node.js ${process.version}`);
  }
}

module.exports = { isSupportedVersion };
